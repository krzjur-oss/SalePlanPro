/**
 * SalePlan Pro – System Planowania Lekcji, Sal i Dyżurów Nauczycielskich
 * Moduł: Towarzysząca Matryca Sal dla Planu Klas (DualScreen2PlanKlas)
 * Opis: Podgląd obłożenia gabinetów w czasie rzeczywistym podczas układania lekcji oddziałów na ekranie głównym.
 */

import React, { useState, useMemo, useRef, useEffect } from 'react';
import { 
  AppState, SchedData, Class, Teacher, Subject, ClassRoom, Assignment, Lesson 
} from '../types';
import { 
  dualScreenService, DualScreenMessage, DualScreenCommandAction, FocusChangePayload
} from '../services/dualScreenService';
import { detectConflicts } from '../utils/conflictEngine';
import { evaluatePoolSlotAvailability, SlotAvailabilityStatus } from '../utils/dualScreenCommands';
import { requestConfirm } from '../services/confirmDialog';
import { useFitScale } from '../hooks/useFitScale';
import { 
  Maximize2, Minimize2, ZoomIn, ZoomOut, RotateCcw, X, Plus, 
  Trash2, Check, Sparkles, AlertCircle, Info, Calendar, Clock,
  Layers, User, BookOpen, DoorOpen, HelpCircle
} from 'lucide-react';

interface DualScreen2PlanKlasProps {
  appState: AppState;
  schedData: SchedData;
  onUpdateLessons: (newLessons: Record<string, Lesson>) => void;
  onCommand?: (command: DualScreenCommandAction) => void;
  focusedTarget?: FocusChangePayload | null;
}

interface PoolLessonPayload {
  assignmentId: string;
  classId: string;
  className: string;
  subjectId: string;
  subjectName: string;
  subjectShort: string;
  subjectColor: string;
  teacherAbbr: string;
}

interface PlaceableLessonData {
  assignmentId?: string;
  id?: string;
}

interface HoveredCellInfo {
  className: string;
  dayName: string;
  hourNum: number;
  subjectName: string;
  teacherName: string;
  roomName: string;
}

const DAYS = ['Poniedziałek', 'Wtorek', 'Środa', 'Czwartek', 'Piątek'];
const DEFAULT_HOURS = [
  { num: 1, range: '8:00 - 8:45' },
  { num: 2, range: '8:55 - 9:40' },
  { num: 3, range: '9:50 - 10:35' },
  { num: 4, range: '10:50 - 11:35' },
  { num: 5, range: '11:45 - 12:30' },
  { num: 6, range: '12:45 - 13:30' },
  { num: 7, range: '13:40 - 14:25' },
  { num: 8, range: '14:35 - 15:20' }
];

const SLOT_AVAILABILITY_STYLES: Record<SlotAvailabilityStatus, string> = {
  free: 'bg-emerald-50/90 hover:bg-emerald-100 ring-1 ring-inset ring-emerald-300',
  teacher_busy: 'bg-amber-100/80 hover:bg-amber-200/80 ring-1 ring-inset ring-amber-400',
  class_busy: 'bg-rose-100/80 hover:bg-rose-200/80 ring-1 ring-inset ring-rose-400',
  room_busy: 'bg-purple-100/80 hover:bg-purple-200/80 ring-1 ring-inset ring-purple-400',
  unavailable: 'bg-slate-200/80 hover:bg-slate-300/70 ring-1 ring-inset ring-slate-400',
};

const SLOT_AVAILABILITY_LABELS: Record<SlotAvailabilityStatus, string> = {
  free: 'Wolny slot',
  teacher_busy: 'Zajęty nauczyciel',
  class_busy: 'Zajęta klasa',
  room_busy: 'Zajęta sala',
  unavailable: 'Niedostępny',
};

export default function DualScreen2PlanKlas({
  appState,
  schedData,
  onUpdateLessons,
  onCommand,
  focusedTarget = null
}: DualScreen2PlanKlasProps) {
  const pl = appState.planLekcji;

  // Wybrana lekcja z puli przydziałów (przesłana z Ekranu 1)
  const [selectedPoolLesson, setSelectedPoolLesson] = useState<PoolLessonPayload | null>(null);

  // Quick add modal state for empty cells
  const [quickAddCell, setQuickAddCell] = useState<{
    classId: string;
    className: string;
    dayIdx: number;
    hourIdx: number;
  } | null>(null);

  // Auto-fit & Zoom controls
  const [isAutoFit, setIsAutoFit] = useState<boolean>(true);
  const [zoomLevel, setZoomLevel] = useState<number>(1);
  const [isCompact, setIsCompact] = useState<boolean>(false);
  const [hoveredCell, setHoveredCell] = useState<HoveredCellInfo | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);
  const tableRef = useRef<HTMLTableElement>(null);

  // Listen to pool selections from Master window
  useEffect(() => {
    const unsub = dualScreenService.subscribe((msg: DualScreenMessage) => {
      if (msg.type === 'SELECT_LESSON_POOL' && msg.payload) {
        setSelectedPoolLesson(msg.payload as PoolLessonPayload);
      }
    });
    return () => unsub();
  }, []);

  // Przewiń do aktywnego elementu z FOCUS_CHANGE
  useEffect(() => {
    if (!focusedTarget || !tableRef.current) return;
    const selector =
      focusedTarget.kind === 'class'
        ? `[data-focus-class-id="${focusedTarget.id}"]`
        : focusedTarget.kind === 'lesson'
          ? `[data-focus-lesson-key="${focusedTarget.id}"]`
          : null;
    if (!selector) return;
    const el = tableRef.current.querySelector(selector);
    if (el && typeof (el as HTMLElement).scrollIntoView === 'function') {
      (el as HTMLElement).scrollIntoView({ block: 'center', inline: 'center', behavior: 'smooth' });
    }
  }, [focusedTarget]);

  const fit = useFitScale(containerRef, tableRef, isAutoFit, { padding: 16, maxScale: 1.25 });
  const effectiveScale = isAutoFit ? (fit.scale ?? 1) : zoomLevel;

  // Funkcja pomocnicza mapy lekcji
  const lessonsMap = pl.lessons || {};

  // Pre-kalkulacja dostępności slotów dla wybranej lekcji z puli (kolorowanie przed kliknięciem)
  const slotAvailabilityMap = useMemo(() => {
    const map = new Map<string, SlotAvailabilityStatus>();
    if (!selectedPoolLesson) return map;
    for (const cls of pl.classes) {
      if (cls.id !== selectedPoolLesson.classId) continue;
      for (let d = 0; d < DAYS.length; d++) {
        for (let h = 0; h < DEFAULT_HOURS.length; h++) {
          const status = evaluatePoolSlotAvailability(
            pl,
            selectedPoolLesson.assignmentId,
            cls.id,
            d,
            h
          );
          map.set(`${cls.id}|${d}|${h}`, status);
        }
      }
    }
    return map;
  }, [pl, selectedPoolLesson]);

  // Handle placing a lesson into a specific cell with overwrite & conflict checks
  const handlePlaceLesson = async (
    asgData: PlaceableLessonData,
    classId: string,
    dayIdx: number,
    hourIdx: number
  ) => {
    const assignmentId = asgData.assignmentId ?? asgData.id;
    if (!assignmentId) return;

    const cellKey = `${classId}|${dayIdx}|${hourIdx}`;
    const existingLesson = lessonsMap[cellKey];
    const targetClass = pl.classes.find(c => c.id === classId);
    const dayLabel = DAYS[dayIdx] ?? `Dzień ${dayIdx + 1}`;
    const hourLabel = `Lekcja ${hourIdx + 1}`;

    if (existingLesson && existingLesson.assignmentId !== assignmentId) {
      const prevAsg = pl.assignments.find(a => a.id === existingLesson.assignmentId);
      const prevSubj = prevAsg ? pl.subjects.find(s => s.id === prevAsg.subjectId) : undefined;
      const confirmedOverwrite = await requestConfirm({
        title: 'Zastąpić istniejącą lekcję?',
        message: `W slocie ${targetClass?.name ?? classId} (${dayLabel}, ${hourLabel}) znajduje się już lekcja: ${prevSubj?.name ?? 'nieznany przedmiot'}. Czy chcesz ją nadpisać?`,
        confirmLabel: 'Nadpisz lekcję',
        cancelLabel: 'Anuluj',
        tone: 'warning'
      });
      if (!confirmedOverwrite) return;
    }

    const newLessons: Record<string, Lesson> = {
      ...lessonsMap,
      [cellKey]: {
        assignmentId,
        locked: false
      }
    };

    const candidatePl = {
      ...pl,
      lessons: newLessons
    };
    const cellConflicts = detectConflicts(candidatePl).filter(c => c.lessonKeys.includes(cellKey));
    if (cellConflicts.length > 0) {
      const uniqueMessages = Array.from(new Set(cellConflicts.map(c => c.message)));
      const preview = uniqueMessages.slice(0, 5).map(m => `• ${m}`).join('\n');
      const moreCount = uniqueMessages.length > 5 ? `\n… oraz ${uniqueMessages.length - 5} innych kolizji.` : '';
      const confirmedConflict = await requestConfirm({
        title: 'Wykryto kolizje w planie',
        message: `Wstawienie lekcji do ${targetClass?.name ?? classId} (${dayLabel}, ${hourLabel}) powoduje konflikty:\n${preview}${moreCount}\n\nCzy mimo to chcesz wstawić tę lekcję?`,
        confirmLabel: 'Wstaw mimo konfliktu',
        cancelLabel: 'Anuluj',
        tone: 'warning'
      });
      if (!confirmedConflict) return;
    }

    if (onCommand) {
      onCommand({
        action: 'PLACE_LESSON',
        classId,
        dayIdx,
        hourIdx,
        assignmentId,
        allowOverwrite: Boolean(existingLesson && existingLesson.assignmentId !== assignmentId),
        allowConflict: cellConflicts.length > 0,
      });
    } else {
      onUpdateLessons(newLessons);
    }

    // Reset wybranej lekcji z puli w przypadku dopasowania
    if (selectedPoolLesson && selectedPoolLesson.assignmentId === assignmentId) {
      setSelectedPoolLesson(null);
    }
  };

  // Handle removing a lesson from a cell
  const handleRemoveLesson = (cellKey: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (onCommand) {
      onCommand({ action: 'REMOVE_LESSON', cellKey });
      return;
    }
    const newLessons = { ...lessonsMap };
    delete newLessons[cellKey];

    onUpdateLessons(newLessons);
  };

  return (
    <div className="flex-1 flex flex-col h-full app-workspace-canvas overflow-hidden select-none">
      
      {/* ── PASEK KONTROLNY DLA SIATKI KLAS NA EKRANIE 2 ── */}
      <div className="bg-white border-b border-slate-300 px-4 py-2 flex flex-wrap items-center justify-between gap-3 shrink-0 shadow-2xs">
        
        {/* Lewa sekcja: Informacja i aktywny wybór z puli */}
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-xs font-black uppercase tracking-wider text-blue-700 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded-md">
              Siatka Klas (Plan Klas)
            </span>
            <span className="text-xs text-slate-500 hidden sm:inline">
              Oddziałów: <strong className="text-slate-800">{pl.classes.length}</strong> • Dni: 5 • Godzin: 8
            </span>
          </div>

          {/* Plakietka aktywnej lekcji wybranej z Ekranu 1 */}
          {selectedPoolLesson && (
            <div className="flex items-center gap-2 bg-blue-50 border border-blue-300 text-blue-900 px-3 py-1 rounded-xl text-xs shadow-2xs animate-pulse">
              <span 
                className="w-2.5 h-2.5 rounded-full shrink-0 shadow-2xs" 
                style={{ backgroundColor: selectedPoolLesson.subjectColor }} 
              />
              <span className="font-extrabold text-blue-950 truncate max-w-[200px]">
                {selectedPoolLesson.subjectName} ({selectedPoolLesson.className})
              </span>
              <span className="text-[11px] text-blue-700">
                — kliknij pustą komórkę, aby wstawić
              </span>
              <button
                onClick={() => setSelectedPoolLesson(null)}
                className="p-0.5 hover:bg-blue-100 rounded text-blue-700 hover:text-blue-900 cursor-pointer ml-1"
                title="Anuluj wybór"
              >
                <X size={13} />
              </button>
            </div>
          )}
        </div>

        {/* Prawa sekcja: Narzędzia dopasowania i zoomu */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={() => setIsCompact(!isCompact)}
            className={`px-2.5 py-1 rounded-lg text-xs font-bold transition cursor-pointer border ${
              isCompact ? 'bg-indigo-600 border-indigo-600 text-white' : 'bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200'
            }`}
          >
            {isCompact ? 'Tryb Standard' : 'Kompaktowy'}
          </button>

          <button
            onClick={() => {
              if (isAutoFit) {
                setZoomLevel(effectiveScale);
                setIsAutoFit(false);
              } else {
                setIsAutoFit(true);
              }
            }}
            className={`px-2.5 py-1 rounded-lg text-xs font-bold transition cursor-pointer border ${
              isAutoFit ? 'bg-blue-600 border-blue-600 text-white shadow-2xs' : 'bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200'
            }`}
            title="Automatycznie dopasuj do 100% szerokości i wysokości ekranu bez przewijania"
          >
            {isAutoFit ? 'Dopasowano (100% ekranu)' : 'Dopasuj do ekranu'}
          </button>

          <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-lg border border-slate-200">
            <button
              onClick={() => { setZoomLevel(Math.max(0.2, effectiveScale - 0.1)); setIsAutoFit(false); }}
              className="p-1 hover:bg-white rounded text-slate-600 hover:text-slate-900 cursor-pointer"
              title="Oddal (Zoom -)"
            >
              <ZoomOut size={14} />
            </button>
            <span className="text-[11px] font-mono font-bold text-slate-700 px-1">
              {Math.round(effectiveScale * 100)}%
            </span>
            <button
              onClick={() => { setZoomLevel(Math.min(2.0, effectiveScale + 0.1)); setIsAutoFit(false); }}
              className="p-1 hover:bg-white rounded text-slate-600 hover:text-slate-900 cursor-pointer"
              title="Przybliż (Zoom +)"
            >
              <ZoomIn size={14} />
            </button>
            <button
              onClick={() => { setZoomLevel(1); setIsAutoFit(false); }}
              className="p-1 hover:bg-white rounded text-slate-600 hover:text-slate-900 cursor-pointer"
              title="Resetuj zoom (100%)"
            >
              <RotateCcw size={12} />
            </button>
          </div>
        </div>
      </div>

      {/* ── LEGENDA KOLOROWANIA SLOTÓW PRZED KLIKNIĘCIEM ── */}
      {selectedPoolLesson && (
        <div
          data-testid="pool-conflict-legend"
          className="bg-slate-50 border-b border-slate-200 px-4 py-1.5 flex flex-wrap items-center gap-3 text-[11px] font-bold text-slate-700 shrink-0"
        >
          <span className="text-slate-500 uppercase tracking-wider text-[10px]">Dostępność slotów ({selectedPoolLesson.className}):</span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded bg-emerald-100 border border-emerald-400" />
            Wolny
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded bg-amber-200 border border-amber-500" />
            Zajęty nauczyciel
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded bg-rose-200 border border-rose-500" />
            Zajęta klasa
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded bg-purple-200 border border-purple-500" />
            Zajęta sala
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded bg-slate-300 border border-slate-500" />
            Niedostępny
          </span>
        </div>
      )}

      {/* ── KONTENER SIATKI TABELARYCZNEJ (KLASY X DNI X GODZINY) ── */}
      <div 
        ref={containerRef}
        className={`flex-1 min-h-0 min-w-0 p-2 relative app-workspace-canvas flex items-start justify-center ${
          isAutoFit ? 'overflow-hidden' : 'overflow-auto'
        }`}
      >
        <div
          data-testid="plan-klas-scale-box"
          style={{
            width: fit.size.width ? fit.size.width * effectiveScale : undefined,
            height: fit.size.height ? fit.size.height * effectiveScale : undefined,
          }}
          className="shrink-0 mx-auto"
        >
          <div
            style={{
              transform: `scale(${effectiveScale})`,
              transformOrigin: 'top left',
              width: 'max-content',
              ...(isAutoFit ? {} : { transition: 'transform 0.15s ease-out' }),
            }}
          >
            <table 
              ref={tableRef}
              className="border-collapse text-left plan-table-container shadow-xs rounded-xl overflow-hidden"
            >
            <thead>
              {/* WIERSZ 1 NAGŁÓWKA: DNI TYGODNIA */}
              <tr className="border-b border-slate-300">
                <th 
                  rowSpan={2}
                  className="px-3 py-2 text-center text-xs font-black uppercase tracking-wider plan-grid-header-day sticky left-0 z-20 min-w-[110px]"
                >
                  Klasa (Oddział)
                </th>
                {DAYS.map((dayName, dIdx) => (
                  <th 
                    key={dIdx}
                    colSpan={8}
                    className="px-2 py-1.5 text-center text-xs font-black uppercase tracking-wider plan-grid-header-day border-r border-slate-700"
                  >
                    {dayName}
                  </th>
                ))}
              </tr>

              {/* WIERSZ 2 NAGŁÓWKA: GODZINY LEKCJI (DLA KAŻDEGO DNIA) */}
              <tr className="border-b border-slate-300 text-[10px] font-bold">
                {DAYS.map((_, dIdx) => 
                  DEFAULT_HOURS.map(h => (
                    <th 
                      key={`${dIdx}_${h.num}`}
                      className={`px-1 py-1 text-center border-r border-slate-300 font-mono plan-grid-header-time ${
                        isCompact ? 'w-[50px] min-w-[50px]' : 'w-[64px] min-w-[64px]'
                      }`}
                    >
                      <span className="block text-slate-900 font-black">{h.num}</span>
                      <span className="text-[9px] text-slate-500 hidden sm:block truncate">{h.range.split(' ')[0]}</span>
                    </th>
                  ))
                )}
              </tr>
            </thead>

            {/* POZOSTAŁE WIERSZE: WSZYSTKIE KLASY / ODDZIAŁY */}
            <tbody className="divide-y divide-slate-200">
              {pl.classes.map(cls => {
                const isFocusedClass = focusedTarget?.kind === 'class' && focusedTarget.id === cls.id;
                return (
                <tr
                  key={cls.id}
                  data-focus-class-id={cls.id}
                  className={`transition ${isFocusedClass ? 'ring-2 ring-inset ring-indigo-500 bg-indigo-50/50' : 'hover:bg-blue-50/30'}`}
                >
                  
                  {/* Stała pierwsza kolumna: Nazwa klasy */}
                  <td
                    onClick={() => dualScreenService.sendFocusChange('class', cls.id)}
                    className={`px-3 py-1.5 sticky left-0 z-10 border-r border-slate-300 font-black text-xs text-slate-900 shadow-2xs cursor-pointer ${
                      isFocusedClass ? 'bg-indigo-100 text-indigo-950' : 'bg-white'
                    }`}
                    title="Kliknij, aby zsynchronizować fokus na Ekranie 1"
                  >
                    <div className="flex items-center gap-2">
                      <span 
                        className="w-2.5 h-2.5 rounded-full shrink-0 shadow-2xs" 
                        style={{ backgroundColor: cls.color || '#3b82f6' }} 
                      />
                      <span className="truncate">{cls.name}</span>
                    </div>
                  </td>

                  {/* Komórki siatki: dni i godziny */}
                  {DAYS.map((_, dayIdx) => 
                    DEFAULT_HOURS.map((_, hourIdx) => {
                      const cellKey = `${cls.id}|${dayIdx}|${hourIdx}`;
                      const lesson = lessonsMap[cellKey];
                      const slotStatus = slotAvailabilityMap.get(cellKey);
                      const isFocusedLesson = focusedTarget?.kind === 'lesson' && focusedTarget.id === cellKey;

                      let subject: Subject | undefined;
                      let teacher: Teacher | undefined;
                      let room: ClassRoom | undefined;

                      if (lesson && lesson.assignmentId) {
                        const asg = pl.assignments.find(a => a.id === lesson.assignmentId);
                        if (asg) {
                          subject = pl.subjects.find(s => s.id === asg.subjectId);
                          teacher = pl.teachers.find(t => t.id === asg.teacherId);
                          if (asg.roomId) {
                            room = pl.rooms.find(r => r.id === asg.roomId);
                          }
                        }
                      }

                      return (
                        <td
                          key={cellKey}
                          data-focus-lesson-key={cellKey}
                          data-slot-status={slotStatus}
                          title={
                            slotStatus
                              ? SLOT_AVAILABILITY_LABELS[slotStatus]
                              : lesson
                                ? `${cls.name} • ${DAYS[dayIdx]}, L${hourIdx + 1}: ${subject?.name || 'Lekcja'}${teacher ? ` (${teacher.abbr})` : ''}${room ? `, s. ${room.name}` : ''}`
                                : undefined
                          }
                          onDragOver={(e) => {
                            e.preventDefault();
                            e.dataTransfer.dropEffect = 'copy';
                          }}
                          onDrop={(e) => {
                            e.preventDefault();
                            let data: PlaceableLessonData | null = null;
                            try {
                              const raw = e.dataTransfer.getData('application/json') || e.dataTransfer.getData('text/plain');
                              if (raw) data = JSON.parse(raw) as PlaceableLessonData;
                            } catch {
                              data = null;
                            }

                            if (data && (data.assignmentId || data.id)) {
                              void handlePlaceLesson(data, cls.id, dayIdx, hourIdx);
                            } else if (selectedPoolLesson) {
                              void handlePlaceLesson(selectedPoolLesson, cls.id, dayIdx, hourIdx);
                            }
                          }}
                          onClick={() => {
                            if (selectedPoolLesson) {
                              void handlePlaceLesson(selectedPoolLesson, cls.id, dayIdx, hourIdx);
                            } else if (!lesson) {
                              setQuickAddCell({
                                classId: cls.id,
                                className: cls.name,
                                dayIdx,
                                hourIdx
                              });
                            }
                          }}
                          onMouseEnter={() => {
                            if (lesson) {
                              setHoveredCell({
                                className: cls.name,
                                dayName: DAYS[dayIdx],
                                hourNum: hourIdx + 1,
                                subjectName: subject?.name || 'Przedmiot',
                                teacherName: teacher ? `${teacher.first} ${teacher.last} (${teacher.abbr})` : 'Nieprzypisany',
                                roomName: room?.name || 'Brak sali'
                              });
                            }
                          }}
                          onMouseLeave={() => setHoveredCell(null)}
                          className={`p-0.5 border-r border-b border-slate-200 transition relative group cursor-pointer ${
                            slotStatus
                              ? SLOT_AVAILABILITY_STYLES[slotStatus]
                              : lesson 
                              ? 'bg-white hover:bg-slate-50' 
                              : selectedPoolLesson 
                              ? 'hover:bg-blue-50/60' 
                              : 'hover:bg-slate-100/70'
                          } ${isFocusedLesson ? 'ring-2 ring-inset ring-indigo-600' : ''} ${isCompact ? 'h-8 max-h-8' : 'h-10 max-h-10'}`}
                        >
                          {lesson ? (
                            <div 
                              className="w-full h-full rounded-md p-1 flex flex-col justify-between overflow-hidden shadow-2xs border border-slate-200"
                              style={{ 
                                backgroundColor: subject?.color ? `${subject.color}15` : '#3b82f615',
                                borderLeftColor: subject?.color || '#3b82f6',
                                borderLeftWidth: '3px'
                              }}
                            >
                              <div className="flex items-center justify-between gap-0.5 leading-none">
                                <span className="font-extrabold text-[10px] text-slate-900 truncate">
                                  {subject?.short || subject?.name?.slice(0, 4) || 'Lekcja'}
                                </span>
                                <button
                                  type="button"
                                  onClick={(e) => handleRemoveLesson(cellKey, e)}
                                  className="opacity-0 group-hover:opacity-100 hover:bg-rose-500 rounded p-0.5 text-slate-400 hover:text-white transition cursor-pointer"
                                  title="Usuń lekcję z tego slotu"
                                >
                                  <X size={10} />
                                </button>
                              </div>

                              <div className="flex items-center justify-between text-[9px] text-slate-600 font-mono leading-none">
                                <span className="font-black text-indigo-700">{teacher?.abbr || '—'}</span>
                                {room && (
                                  <span className="text-[8px] bg-white border border-slate-200 px-1 rounded text-slate-600 font-bold">
                                    {room.name}
                                  </span>
                                )}
                              </div>
                            </div>
                          ) : (
                            <div className="w-full h-full flex items-center justify-center opacity-0 group-hover:opacity-80 transition text-slate-400">
                              <Plus size={12} />
                            </div>
                          )}
                        </td>
                      );
                    })
                  )}
                </tr>
                );
              })}
            </tbody>
          </table>
          </div>
        </div>
      </div>

      {/* ── PASEK INSPEKTORA NA ŻYWO (LIVE INSPECTOR) ── */}
      <div className="bg-white border-t border-slate-200 px-4 py-1.5 text-xs text-slate-600 flex items-center justify-between shrink-0 shadow-2xs">
        <div>
          {hoveredCell ? (
            <div className="flex items-center gap-3">
              <span className="font-black text-slate-900">Klasa {hoveredCell.className}</span>
              <span>•</span>
              <span className="text-slate-700">{hoveredCell.dayName}, Lekcja {hoveredCell.hourNum}</span>
              <span>•</span>
              <span className="font-bold text-blue-700">{hoveredCell.subjectName}</span>
              <span>•</span>
              <span className="text-indigo-700 font-medium">{hoveredCell.teacherName}</span>
              <span>•</span>
              <span className="text-emerald-700 font-bold">Sala: {hoveredCell.roomName}</span>
            </div>
          ) : (
            <span>Najedź na komórkę, aby wyświetlić szczegóły lekcji. Przeciągaj lekcje z Ekranu 1 lub klikaj komórki, aby wstawiać zajęcia.</span>
          )}
        </div>

        <div className="text-[11px] text-slate-400 font-mono hidden md:block">
          Siatka zsynchronizowana z Ekranem 1
        </div>
      </div>

      {/* ── SZYBKI MODAL DODAWANIA PRZEDMIOTU DO KOMÓRKI ── */}
      {quickAddCell && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-2xs flex items-center justify-center z-50 p-4">
          <div className="bg-white border border-slate-200 rounded-2xl p-5 max-w-md w-full shadow-2xl space-y-4 animate-scale-in">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-sm font-black text-slate-900">
                  Wstaw lekcję do planu
                </h3>
                <p className="text-xs text-slate-500">
                  Klasa: <strong className="text-slate-800">{quickAddCell.className}</strong> • {DAYS[quickAddCell.dayIdx]}, Lekcja {quickAddCell.hourIdx + 1}
                </p>
              </div>
              <button
                onClick={() => setQuickAddCell(null)}
                className="p-1 hover:bg-slate-100 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            {/* Lista przydziałów dla tej klasy */}
            <div className="max-h-72 overflow-y-auto space-y-2 pr-1">
              {pl.assignments.filter(a => a.classId === quickAddCell.classId).length === 0 ? (
                <div className="text-xs text-slate-500 text-center py-6">
                  Brak zdefiniowanych przydziałów przedmiotów dla tej klasy w kreatorze.
                </div>
              ) : (
                pl.assignments
                  .filter(a => a.classId === quickAddCell.classId)
                  .map(asg => {
                    const subject = pl.subjects.find(s => s.id === asg.subjectId);
                    const teacher = pl.teachers.find(t => t.id === asg.teacherId);
                    const currentPlaced = Object.values(lessonsMap).filter(l => l && l.assignmentId === asg.id).length;

                    return (
                      <button
                        key={asg.id}
                        type="button"
                        onClick={() => {
                          const target = quickAddCell;
                          setQuickAddCell(null);
                          void handlePlaceLesson(asg, target.classId, target.dayIdx, target.hourIdx);
                        }}
                        className="w-full p-2.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-blue-50/60 hover:border-blue-300 text-left transition flex items-center justify-between gap-3 cursor-pointer"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span 
                            className="w-3 h-3 rounded-full shrink-0 shadow-2xs" 
                            style={{ backgroundColor: subject?.color || '#3b82f6' }} 
                          />
                          <div className="min-w-0">
                            <span className="font-extrabold text-xs text-slate-900 block truncate">
                              {subject?.name || 'Przedmiot'}
                            </span>
                            <span className="text-[11px] text-slate-500 block truncate">
                              {teacher ? `${teacher.first} ${teacher.last} (${teacher.abbr})` : 'Brak nauczyciela'}
                            </span>
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <span className="text-[11px] font-bold text-indigo-600 block">
                            {currentPlaced} / {asg.hoursPerWeek || 0} godz.
                          </span>
                          <span className="text-[10px] text-slate-400 block">Wybierz →</span>
                        </div>
                      </button>
                    );
                  })
              )}
            </div>

            <div className="pt-2 border-t border-slate-200 flex justify-end">
              <button
                type="button"
                onClick={() => setQuickAddCell(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold cursor-pointer border border-slate-200"
              >
                Anuluj
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
