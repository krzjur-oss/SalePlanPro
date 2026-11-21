/**
 * SalePlan Pro – System Planowania Lekcji, Sal i Dyżurów Nauczycielskich
 * Moduł: Statystyki, Higiena Planu i Analiza Pensum (Statystyki)
 * Opis: Weryfikacja okienek kadry, bilansu godzin nauczycieli, obciążenia sal oraz automatyczny audyt higieny planu.
 */

import React, { useMemo, useState, useEffect } from 'react';
import { AppState, SchedData, AppEventLog, DyzurEntry, AppErrorLog, Przerwa, MiejsceDyzuru, SchedCell } from '../types';
import { 
  BarChart as LucideBarChart, Users, BookOpen, MapPin, Building, Shield, AlertTriangle, AlertCircle, CheckCircle, TrendingUp, Info, HelpCircle,
  Clock, History, Search, Trash2, Activity, Camera, Upload, Undo2, Redo2, RotateCcw, RefreshCw, XCircle, ShieldAlert
} from 'lucide-react';
import { getStorageSize, formatBytes, colKey, flattenColumns } from '../utils';
import { STORAGE_KEYS, getStorageItemSync, removeStorageItem, getStorageItem } from '../services/dbStorage';
import { 
  BarChart as RechartsBarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer 
} from 'recharts';
import { calculateTeacherWorkload, calculateSchoolWorkloadKPI, round } from '../utils/workloadUtils';
import { requestConfirm } from '../services/confirmDialog';

interface StatystykiProps {
  appState: AppState;
  schedData: SchedData;
  historyLogs?: AppEventLog[];
  onClearHistoryLogs?: () => void;
  onNavigateToTab?: (tab: string) => void;
}

const DAYS = ['Poniedziałek', 'Wtorek', 'Środa', 'Czwartek', 'Piątek'];

export default function Statystyki({ appState, schedData, historyLogs = [], onClearHistoryLogs, onNavigateToTab }: StatystykiProps) {
  const [activeTab, setActiveTab] = useState<'general' | 'teachers' | 'rooms' | 'gaps' | 'audit' | 'history' | 'errors'>('audit');
  const [isScanning, setIsScanning] = useState(false);
  const [logSearch, setLogSearch] = useState('');
  const [logFilterType, setLogFilterType] = useState<string>('all');
  const [selectedDayFilter, setSelectedDayFilter] = useState<number | 'all'>('all');
  const [teacherGapFilter, setTeacherGapFilter] = useState<'all' | 'excessive'>('all');
  const [teacherLoadFilter, setTeacherLoadFilter] = useState<'all' | 'excessive_gaps'>('all');
  const [teacherViewMode, setTeacherViewMode] = useState<'table' | 'cards' | 'charts'>('table');

  const [errorLogs, setErrorLogs] = useState<AppErrorLog[]>(() => {
    const saved = getStorageItemSync<AppErrorLog[]>(STORAGE_KEYS.ERROR_LOGS);
    if (saved && Array.isArray(saved)) {
      return saved;
    }
    return [];
  });

  useEffect(() => {
    const handleNewError = (e: Event) => {
      const customEvent = e as CustomEvent<AppErrorLog>;
      if (customEvent.detail) {
        setErrorLogs(prev => {
          // Unikanie duplikowania błędów
          if (prev.some(err => err.id === customEvent.detail.id)) return prev;
          return [customEvent.detail, ...prev];
        });
      }
    };
    window.addEventListener('app-error-added', handleNewError);
    return () => window.removeEventListener('app-error-added', handleNewError);
  }, []);

  const pl = appState.planLekcji;

  const handleExportErrorLogs = () => {
    const lessonsCount = Object.keys(pl.lessons || {}).length;
    const systemInfo = {
      timestamp: new Date().toISOString(),
      userAgent: navigator.userAgent,
      language: navigator.language,
      platform: navigator.platform,
      online: navigator.onLine,
      screen: {
        width: window.screen.width,
        height: window.screen.height,
        availWidth: window.screen.availWidth,
        availHeight: window.screen.availHeight,
        pixelRatio: window.devicePixelRatio,
        orientation: window.screen.orientation ? window.screen.orientation.type : 'unknown'
      },
      window: {
        width: window.innerWidth,
        height: window.innerHeight
      },
      pwa: {
        standalone: window.matchMedia('(display-mode: standalone)').matches,
        isProduction: import.meta.env.PROD
      },
      storage: {
        localStorageBytes: getStorageSize()
      },
      anonymizedStats: {
        classesCount: pl.classes?.length || 0,
        teachersCount: pl.teachers?.length || 0,
        roomsCount: pl.rooms?.length || 0,
        subjectsCount: pl.subjects?.length || 0,
        assignmentsCount: pl.assignments?.length || 0,
        lessonsScheduledCount: lessonsCount,
        specialStudentsCount: pl.specialStudents?.length || 0,
        specialAssignmentsCount: pl.specialAssignments?.length || 0,
        buildingsCount: appState.buildings?.length || 0,
        floorsCount: appState.floors?.length || 0,
        dutiesCount: Object.keys(appState.dyzury?.harmonogram || {}).length,
        snapshotsCount: (() => {
          try {
            const saved = localStorage.getItem('saleplan_v3_snapshots');
            if (saved) {
              const parsed = JSON.parse(saved);
              return Array.isArray(parsed) ? parsed.length : 0;
            }
          } catch (e) {}
          return 0;
        })()
      }
    };

    const anonymizedSystemLogs = historyLogs.map(log => ({
      id: log.id,
      timestamp: log.timestamp,
      actionType: log.actionType,
      description: log.description
    }));

    const exportData = {
      title: "SalePlan Pro v3 - Bezpieczny Eksport Diagnostyczny (Zgodny z RODO/GDPR)",
      description: "Ten plik zawiera wyłącznie dane diagnostyczne i logi błędów. Nie zawiera żadnych danych osobowych, nazwisk nauczycieli, nazw klas, sal lekcyjnych ani planów lekcji.",
      systemInfo,
      errorLogs,
      systemEventLogs: anonymizedSystemLogs
    };

    try {
      const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(exportData, null, 2));
      const downloadAnchor = document.createElement('a');
      downloadAnchor.setAttribute("href", dataStr);
      downloadAnchor.setAttribute("download", `saleplan_diagnostyka_${new Date().toISOString().slice(0, 10)}.json`);
      document.body.appendChild(downloadAnchor);
      downloadAnchor.click();
      downloadAnchor.remove();
    } catch (e) {
      console.error("Export failed:", e);
    }
  };

  const getHourLabel = (hIdx: number) => {
    const h = pl.hours[hIdx];
    return h ? `${h.num}. lekcja (${h.start}-${h.end})` : `${hIdx + 1}. lekcja`;
  };

  const filteredLogs = useMemo(() => {
    return historyLogs.filter(log => {
      if (!log) return false;
      const matchesSearch = 
        log.description.toLowerCase().includes(logSearch.toLowerCase()) || 
        (log.details && log.details.toLowerCase().includes(logSearch.toLowerCase()));
      const matchesType = logFilterType === 'all' || log.actionType === logFilterType;
      return matchesSearch && matchesType;
    });
  }, [historyLogs, logSearch, logFilterType]);

  const historyStats = useMemo(() => {
    let undoRedo = 0;
    let snapshots = 0;
    let imports = 0;
    let resets = 0;
    let others = 0;

    historyLogs.forEach(log => {
      if (!log) return;
      if (log.actionType === 'undo' || log.actionType === 'redo') {
        undoRedo++;
      } else if (log.actionType === 'snapshot_create' || log.actionType === 'snapshot_delete' || log.actionType === 'restore') {
        snapshots++;
      } else if (log.actionType === 'import') {
        imports++;
      } else if (log.actionType === 'reset') {
        resets++;
      } else {
        others++;
      }
    });

    return { total: historyLogs.length, undoRedo, snapshots, imports, resets, others };
  }, [historyLogs]);

  const getLogIconAndColor = (type: string) => {
    switch (type) {
      case 'restore':
        return { icon: <RotateCcw size={15} className="text-emerald-600" />, bg: 'bg-emerald-100', text: 'Punkt przywracania', badgeBg: 'bg-emerald-50 text-emerald-700 border-emerald-200' };
      case 'import':
        return { icon: <Upload size={15} className="text-blue-600" />, bg: 'bg-blue-100', text: 'Import / Kopia', badgeBg: 'bg-blue-50 text-blue-700 border-blue-200' };
      case 'reset':
        return { icon: <Trash2 size={15} className="text-red-500" />, bg: 'bg-red-100', text: 'Reset danych', badgeBg: 'bg-red-50 text-red-700 border-red-200' };
      case 'snapshot_create':
        return { icon: <Camera size={15} className="text-emerald-600" />, bg: 'bg-emerald-100', text: 'Utworzenie kopii', badgeBg: 'bg-emerald-50 text-emerald-750 border-emerald-200' };
      case 'snapshot_delete':
        return { icon: <Trash2 size={15} className="text-emerald-600" />, bg: 'bg-emerald-50', text: 'Usunięcie kopii', badgeBg: 'bg-emerald-50 text-emerald-800 border-emerald-200' };
      case 'undo':
        return { icon: <Undo2 size={15} className="text-slate-600" />, bg: 'bg-slate-100', text: 'Cofnij (Undo)', badgeBg: 'bg-slate-100 text-slate-700 border-slate-200' };
      case 'redo':
        return { icon: <Redo2 size={15} className="text-slate-600" />, bg: 'bg-slate-100', text: 'Ponów (Redo)', badgeBg: 'bg-slate-100 text-slate-750 border-slate-200' };
      default:
        return { icon: <Activity size={15} className="text-slate-600" />, bg: 'bg-slate-100', text: 'Inne', badgeBg: 'bg-slate-100 text-slate-700 border-slate-200' };
    }
  };

  // --- Map and Lookups ---
  const classesMap = useMemo(() => new Map(pl.classes.map(c => [c.id, c])), [pl.classes]);
  const teachersMap = useMemo(() => new Map(pl.teachers.map(t => [t.id, t])), [pl.teachers]);
  const subjectsMap = useMemo(() => new Map(pl.subjects.map(s => [s.id, s])), [pl.subjects]);
  const roomsMap = useMemo(() => new Map(pl.rooms.map(r => [r.id, r])), [pl.rooms]);

  const hoursList = useMemo(() => {
    return pl.hours || [];
  }, [pl.hours]);

  // --- Obliczenia zaplanowanych lekcji i obciążeń ---
  const scheduledLessonsList = useMemo(() => {
    // Collect all scheduled lessons in Plan Klas (Etap 1)
    const list: Array<{ 
      classId: string; 
      dayIdx: number; 
      hourIdx: number; 
      teacherId: string | null; 
      supportTeacherId?: string | null;
      subjectId: string; 
      roomId: string | null;
      assignmentId: string;
      groupId?: string | null;
      linkedClassIds?: string[];
    }> = [];
    Object.entries(pl.lessons).forEach(([key, lesson]) => {
      const parts = key.split('|');
      if (parts.length >= 3) {
        const classId = parts[0];
        const dayIdx = parseInt(parts[1], 10);
        const hourIdx = parseInt(parts[2], 10);
        const asg = pl.assignments.find(a => a.id === lesson.assignmentId);
        if (asg) {
          list.push({
            classId,
            dayIdx,
            hourIdx,
            teacherId: asg.teacherId,
            supportTeacherId: lesson.supportTeacherId || null,
            subjectId: asg.subjectId,
            roomId: asg.roomId,
            assignmentId: asg.id,
            groupId: asg.groupId,
            linkedClassIds: asg.linkedClassIds
          });
        }
      }
    });
    return list;
  }, [pl.lessons, pl.assignments]);

  // --- Calculation: Schedule Gaps ("Okienka") & Teacher Gap Diagnostics ---
  const gapsStats = useMemo(() => {
    const classGaps: Array<{ className: string; dayName: string; missingHours: number[] }> = [];
    const teacherGaps: Array<{ 
      teacherId: string;
      teacherName: string; 
      teacherAbbr: string;
      dayIdx: number;
      dayName: string; 
      missingHours: number[];
      gapCount: number;
      teacherTotalGaps: number;
      hasExcessiveGaps: boolean;
    }> = [];

    // 1. Weryfikacja okienek w oddziałach klasowych
    pl.classes.forEach(c => {
      for (let dayIdx = 0; dayIdx < 5; dayIdx++) {
        const dayHours: Record<number, boolean> = {};
        let minHour = 999;
        let maxHour = -1;

        hoursList.forEach((_, hIdx) => {
          const key = `${c.id}|${dayIdx}|${hIdx}`;
          const lesson = pl.lessons[key];
          if (lesson) {
            dayHours[hIdx] = true;
            if (hIdx < minHour) minHour = hIdx;
            if (hIdx > maxHour) maxHour = hIdx;
          }
        });

        if (maxHour > minHour) {
          const missing: number[] = [];
          for (let i = minHour + 1; i < maxHour; i++) {
            if (!dayHours[i]) {
              const hourNumber = (pl.hours[i]?.num || (i + 1));
              missing.push(hourNumber);
            }
          }
          if (missing.length > 0) {
            classGaps.push({
              className: c.name,
              dayName: DAYS[dayIdx],
              missingHours: missing
            });
          }
        }
      }
    });

    // 2. Weryfikacja okienek nauczycieli i agregacja wyników
    const teacherGapSummaries: Record<string, {
      teacherId: string;
      teacherName: string;
      teacherAbbr: string;
      totalGapHours: number;
      hasExcessiveGaps: boolean;
      days: Array<{ dayIdx: number; dayName: string; missingHours: number[]; gapCount: number }>;
    }> = {};

    pl.teachers.forEach(t => {
      const teacherDays: Array<{ dayIdx: number; dayName: string; missingHours: number[]; gapCount: number }> = [];
      let totalGaps = 0;

      for (let dayIdx = 0; dayIdx < 5; dayIdx++) {
        const teacherDayHours: Record<number, boolean> = {};
        let minHour = 999;
        let maxHour = -1;

        Object.entries(pl.lessons).forEach(([key, lesson]) => {
          const parts = key.split('|');
          const dIdx = parseInt(parts[1], 10);
          const hIdx = parseInt(parts[2], 10);
          
          if (dIdx === dayIdx) {
            const asg = pl.assignments.find(a => a.id === lesson.assignmentId);
            const isTeacherPresent = (asg && asg.teacherId === t.id) || (lesson.supportTeacherId === t.id);
            if (isTeacherPresent) {
              teacherDayHours[hIdx] = true;
              if (hIdx < minHour) minHour = hIdx;
              if (hIdx > maxHour) maxHour = hIdx;
            }
          }
        });

        if (maxHour > minHour) {
          const missing: number[] = [];
          for (let i = minHour + 1; i < maxHour; i++) {
            if (!teacherDayHours[i]) {
              const hourNumber = (pl.hours[i]?.num || (i + 1));
              missing.push(hourNumber);
            }
          }
          if (missing.length > 0) {
            totalGaps += missing.length;
            teacherDays.push({
              dayIdx,
              dayName: DAYS[dayIdx],
              missingHours: missing,
              gapCount: missing.length
            });
          }
        }
      }

      const hasExcessive = totalGaps > 2;
      teacherGapSummaries[t.id] = {
        teacherId: t.id,
        teacherName: `${t.last} ${t.first}`,
        teacherAbbr: t.abbr,
        totalGapHours: totalGaps,
        hasExcessiveGaps: hasExcessive,
        days: teacherDays
      };

      teacherDays.forEach(dayInfo => {
        teacherGaps.push({
          teacherId: t.id,
          teacherName: `${t.last} ${t.first} (${t.abbr})`,
          teacherAbbr: t.abbr,
          dayIdx: dayInfo.dayIdx,
          dayName: dayInfo.dayName,
          missingHours: dayInfo.missingHours,
          gapCount: dayInfo.gapCount,
          teacherTotalGaps: totalGaps,
          hasExcessiveGaps: hasExcessive || dayInfo.gapCount > 2
        });
      });
    });

    const excessiveTeachers = Object.values(teacherGapSummaries)
      .filter(t => t.totalGapHours > 2)
      .sort((a, b) => b.totalGapHours - a.totalGapHours);

    // Sort teacher gaps: excessive first, then by totalGapHours desc
    teacherGaps.sort((a, b) => {
      if (a.hasExcessiveGaps !== b.hasExcessiveGaps) {
        return a.hasExcessiveGaps ? -1 : 1;
      }
      return b.teacherTotalGaps - a.teacherTotalGaps;
    });

    return { 
      classGaps, 
      teacherGaps,
      teacherGapsByTeacher: teacherGapSummaries,
      excessiveTeachers,
      excessiveTeachersCount: excessiveTeachers.length
    };
  }, [pl.classes, pl.teachers, pl.lessons, pl.assignments, hoursList, pl.hours]);

  // --- Calculation: Teacher loads ---
  const teacherStats = useMemo(() => {
    const hoursScheduled: Record<string, number> = {};
    
    // Inicjalizacja liczników wszystkich nauczycieli wartością 0
    pl.teachers.forEach(t => {
      hoursScheduled[t.id] = 0;
    });

    const countedTeacherSlots = new Set<string>();
    scheduledLessonsList.forEach(l => {
      if (l.teacherId && hoursScheduled[l.teacherId] !== undefined) {
        const slotKey = `${l.teacherId}|${l.dayIdx}|${l.hourIdx}`;
        if (!countedTeacherSlots.has(slotKey)) {
          countedTeacherSlots.add(slotKey);
          hoursScheduled[l.teacherId] += 1;
        }
      }
    });

    const dutiesMap: Record<string, number> = {};
    Object.values(appState.dyzury?.harmonogram || {}).forEach(d => {
      if (d?.teacherAbbr) {
        dutiesMap[d.teacherAbbr] = (dutiesMap[d.teacherAbbr] || 0) + 1;
      }
    });

    return pl.teachers.map(t => {
      const scheduled = hoursScheduled[t.id] || 0;
      const dutyCount = dutiesMap[t.abbr] || 0;
      const workloadAnalysis = calculateTeacherWorkload(
        t,
        pl.assignments,
        pl.specialAssignments,
        dutyCount,
        3
      );

      const max = workloadAnalysis.basePensum;
      const overtime = workloadAnalysis.overtimeHours;
      const ratio = max > 0 ? (scheduled / max) * 100 : 0;
      const gapInfo = gapsStats.teacherGapsByTeacher[t.id];
      const gapHours = gapInfo?.totalGapHours || 0;
      const hasExcessiveGaps = gapHours > 2;

      return {
        ...t,
        scheduled,
        max,
        overtime,
        ratio,
        isOverloaded: scheduled > 40 || workloadAnalysis.totalAssignedHours > 40,
        hasOvertime: overtime > 0,
        gapHours,
        hasExcessiveGaps,
        gapInfo,
        workloadAnalysis,
        dutyCount
      };
    }).sort((a, b) => b.scheduled - a.scheduled);
  }, [pl.teachers, pl.assignments, pl.specialAssignments, appState.dyzury?.harmonogram, scheduledLessonsList, gapsStats.teacherGapsByTeacher]);

  // Zbiorcze wskaźniki obciążenia kadry w całej szkole
  const schoolWorkloadKPI = useMemo(() => {
    const dutiesCountMap: Record<string, number> = {};
    Object.values(appState.dyzury?.harmonogram || {}).forEach(d => {
      if (d?.teacherAbbr) {
        const teacher = pl.teachers.find(t => t.abbr === d.teacherAbbr);
        if (teacher) {
          dutiesCountMap[teacher.id] = (dutiesCountMap[teacher.id] || 0) + 1;
        }
      }
    });

    return calculateSchoolWorkloadKPI(
      pl.teachers,
      pl.assignments,
      pl.specialAssignments,
      dutiesCountMap,
      3
    );
  }, [pl.teachers, pl.assignments, pl.specialAssignments, appState.dyzury?.harmonogram]);

  // --- Calculation: Room Occupancy ---
  const roomStats = useMemo(() => {
    // Teoretyczna maksymalna pojemność wynosi 5 dni * liczba slotów lekcyjnych
    const timeslotsCount = hoursList.length || 5;
    const maxCapacity = 5 * timeslotsCount;
    
    const usageCount: Record<string, number> = {};
    pl.rooms.forEach(r => {
      usageCount[r.id] = 0;
    });

    const countedRoomSlots = new Set<string>();
    scheduledLessonsList.forEach(l => {
      if (l.roomId && usageCount[l.roomId] !== undefined) {
        const slotKey = `${l.roomId}|${l.dayIdx}|${l.hourIdx}`;
        if (!countedRoomSlots.has(slotKey)) {
          countedRoomSlots.add(slotKey);
          usageCount[l.roomId] += 1;
        }
      }
    });

    return pl.rooms.map(r => {
      const count = usageCount[r.id] || 0;
      const ratio = maxCapacity > 0 ? (count / maxCapacity) * 100 : 0;
      return {
        ...r,
        scheduledHours: count,
        capacityMax: maxCapacity,
        ratio
      };
    }).sort((a, b) => b.scheduledHours - a.scheduledHours);
  }, [pl.rooms, scheduledLessonsList, hoursList]);

  // --- Calculation: Subject Distribution ---
  const subjectStats = useMemo(() => {
    const countMap: Record<string, number> = {};
    pl.subjects.forEach(s => {
      countMap[s.id] = 0;
    });

    const countedSubjectSlots = new Set<string>();
    scheduledLessonsList.forEach(l => {
      if (l.subjectId && countMap[l.subjectId] !== undefined) {
        const slotKey = `${l.subjectId}|${l.dayIdx}|${l.hourIdx}|${l.assignmentId}`;
        if (!countedSubjectSlots.has(slotKey)) {
          countedSubjectSlots.add(slotKey);
          countMap[l.subjectId] += 1;
        }
      }
    });

    const total = Object.values(countMap).reduce((a, b) => a + b, 0) || 1;

    return pl.subjects.map(s => {
      const count = countMap[s.id] || 0;
      const ratio = (count / total) * 100;
      return {
        ...s,
        count,
        ratio
      };
    }).sort((a, b) => b.count - a.count);
  }, [pl.subjects, scheduledLessonsList]);

  // --- Calculation: Duties statistics ---
  const teacherDutiesStats = useMemo(() => {
    const allDutyPersons = [
      ...pl.teachers.map(t => ({
        id: t.id,
        first: t.first,
        last: t.last,
        abbr: t.abbr,
        color: t.color,
        isStaff: false,
        role: (t.nonTeachingRoles && t.nonTeachingRoles.length > 0) ? t.nonTeachingRoles.join(', ') : 'Nauczyciel',
        nonTeachingHours: t.nonTeachingHours
      })),
      ...(appState.supportStaff || []).map(s => ({
        id: s.id,
        first: s.first,
        last: s.last,
        abbr: s.abbr,
        color: s.color,
        isStaff: true,
        role: s.role || 'Pracownik obsługi',
        nonTeachingHours: s.weeklyHours
      }))
    ];

    const countMap: Record<string, number> = {};
    allDutyPersons.forEach(t => {
      countMap[t.abbr] = 0;
    });

    const minutesMap: { [abbr: string]: number } = {};

    const getBreakDurationLocal = (p: Przerwa): number => {
      if (!p || !p.start || !p.end) return 0;
      const [sh, sm] = p.start.split(':').map(Number);
      const [eh, em] = p.end.split(':').map(Number);
      if (isNaN(sh) || isNaN(sm) || isNaN(eh) || isNaN(em)) return 0;
      const diff = (eh * 60 + em) - (sh * 60 + sm);
      return diff < 0 ? diff + 24 * 60 : diff;
    };

    Object.entries(appState.dyzury.harmonogram).forEach(([key, entry]) => {
      if (entry && entry.teacherAbbr) {
        const abbr = entry.teacherAbbr;
        countMap[abbr] = (countMap[abbr] || 0) + 1;

        const parts = key.split('|'); // [miejsceId, day, przerwaNum]
        const przerwaNum = parseInt(parts[2]);
        const przerwa = appState.dyzury.przerwy.find(p => p.num === przerwaNum);
        if (przerwa) {
          minutesMap[abbr] = (minutesMap[abbr] || 0) + getBreakDurationLocal(przerwa);
        }
      }
    });

    const maxMinutesLimit = appState.dyzury.settings.maxMinutesPerTeacher || 60;

    return allDutyPersons.map(t => {
      const count = countMap[t.abbr] || 0;
      const mins = minutesMap[t.abbr] || 0;
      return {
        ...t,
        dutiesCount: count,
        dutiesMinutes: mins,
        limit: maxMinutesLimit,
        isOverLimit: mins > maxMinutesLimit
      };
    }).sort((a, b) => b.dutiesMinutes - a.dutiesMinutes);
  }, [pl.teachers, appState.supportStaff, appState.dyzury]);

  // --- Calculation: Break-wise Duty Demand & Peak Hours ---
  const breakDemandStats = useMemo(() => {
    const dyzury = appState.dyzury;
    if (!dyzury) return [];
    const przerwy = dyzury.przerwy || [];
    const miejsca = dyzury.miejsca || [];
    const harmonogram = dyzury.harmonogram || {};

    const checkPlaceActive = (miejsce: MiejsceDyzuru, dayIdx: number, przerwa: Przerwa): boolean => {
      if (!dyzury.settings?.skipDutyIfNoClassesOnCorridor) return true;

      const yk = appState.yearKey;
      const hourBeforeKey = String(przerwa.num);
      const hourAfterKey = String(przerwa.num + 1);

      const dayData = schedData[yk]?.[dayIdx] || {};
      const hourBeforeData = dayData[hourBeforeKey] || {};
      const hourAfterData = dayData[hourAfterKey] || {};

      let roomsToCheck: string[] = miejsce.connectedRooms || [];

      if (miejsce.isTransitional || roomsToCheck.length === 0) {
        if (miejsce.floor) {
          const cols = flattenColumns(appState.floors || []);
          roomsToCheck = cols
            .filter(col => col.floor?.name === miejsce.floor)
            .map(col => col.room.num);
        }
        
        if (roomsToCheck.length === 0) {
          const hasAnyLessonInSchool = 
            Object.values(hourBeforeData).some(cell => {
              const cells = Array.isArray(cell) ? cell : [cell];
              return cells.some((c: SchedCell) => c?.teacherAbbr);
            }) ||
            Object.values(hourAfterData).some(cell => {
              const cells = Array.isArray(cell) ? cell : [cell];
              return cells.some((c: SchedCell) => c?.teacherAbbr);
            });
          return hasAnyLessonInSchool;
        }
      }

      const cols = flattenColumns(appState.floors || []);
      const targetColKeys = cols
        .filter(col => roomsToCheck.includes(col.room.num))
        .map(col => colKey(col));

      if (targetColKeys.length === 0) return false;

      const hasClassBefore = targetColKeys.some(cKey => {
        const cell = hourBeforeData[cKey];
        if (!cell) return false;
        const cells = Array.isArray(cell) ? cell : [cell];
        return cells.some((c: SchedCell) => c?.teacherAbbr);
      });

      const hasClassAfter = targetColKeys.some(cKey => {
        const cell = hourAfterData[cKey];
        if (!cell) return false;
        const cells = Array.isArray(cell) ? cell : [cell];
        return cells.some((c: SchedCell) => c?.teacherAbbr);
      });

      return hasClassBefore || hasClassAfter;
    };

    return przerwy.map(przerwa => {
      let totalDemand = 0;
      let totalAssigned = 0;

      const daysToCalculate = selectedDayFilter === 'all' ? [0, 1, 2, 3, 4] : [selectedDayFilter];

      daysToCalculate.forEach(dayIdx => {
        miejsca.forEach(miejsce => {
          const key = `${miejsce.id}|${dayIdx}|${przerwa.num}`;
          if (harmonogram[key]?.isUnneeded) {
            // Dyżur ręcznie oznaczony jako zbędny – nie generuje zapotrzebowania
            return;
          }
          if (checkPlaceActive(miejsce, dayIdx, przerwa)) {
            totalDemand += (miejsce.teachersNeeded || 1);

            if (harmonogram[key]?.teacherAbbr) {
              totalAssigned += 1;
            }
          }
        });
      });

      const label = `${przerwa.name || `P. ${przerwa.num}`} (${przerwa.start}-${przerwa.end})`;

      return {
        id: przerwa.num,
        name: label,
        shortName: przerwa.name || `Przerwa ${przerwa.num}`,
        times: `${przerwa.start}-${przerwa.end}`,
        demand: totalDemand,
        assigned: totalAssigned,
        deficit: Math.max(0, totalDemand - totalAssigned),
        occupancyRatio: totalDemand > 0 ? Math.round((totalAssigned / totalDemand) * 100) : 0
      };
    }).sort((a, b) => a.id - b.id);
  }, [appState.dyzury, appState.floors, appState.yearKey, schedData, selectedDayFilter]);

  // Statystyki dla filtrów wyboru
  const chartSummary = useMemo(() => {
    let totalDemand = 0;
    let totalAssigned = 0;
    let peakBreakName = 'Brak';
    let maxDemand = 0;

    breakDemandStats.forEach(b => {
      totalDemand += b.demand;
      totalAssigned += b.assigned;
      if (b.demand > maxDemand) {
        maxDemand = b.demand;
        peakBreakName = `${b.shortName} (${b.times})`;
      }
    });

    const coverage = totalDemand > 0 ? Math.round((totalAssigned / totalDemand) * 100) : 100;
    const deficit = Math.max(0, totalDemand - totalAssigned);

    return { totalDemand, totalAssigned, deficit, coverage, peakBreakName };
  }, [breakDemandStats]);

  const CustomChartTooltip = ({ active, payload }: { active?: boolean; payload?: { payload?: { name?: string; demand?: number; assigned?: number; deficit?: number; occupancyRatio?: string } }[]; label?: string }) => {
    if (active && payload && payload.length) {
      const data = payload[0].payload;
      if (!data) return null;
      const deficit = data.deficit ?? 0;
      return (
        <div className="bg-slate-900 border border-slate-850 text-white rounded-xl p-3 shadow-lg space-y-1.5 max-w-xs text-xs">
          <p className="font-extrabold text-indigo-300 uppercase tracking-wide border-b border-slate-800 pb-1">{data.name || ''}</p>
          <div className="space-y-1">
            <div className="flex justify-between gap-6">
              <span className="text-slate-400">Wymagane dyżury:</span>
              <span className="font-mono font-bold text-white">{data.demand ?? 0}</span>
            </div>
            <div className="flex justify-between gap-6">
              <span className="text-slate-400">Obsadzone dyżury:</span>
              <span className="font-mono font-bold text-emerald-400">
                {data.assigned ?? 0} <span className="text-[10px] text-slate-500">({data.occupancyRatio ?? '0'}%)</span>
              </span>
            </div>
            <div className="flex justify-between gap-6 border-t border-slate-800 pt-1 mt-1">
              <span className="text-slate-400">Brakująca obsada:</span>
              <span className={`font-mono font-bold ${deficit > 0 ? 'text-rose-400' : 'text-emerald-400'}`}>
                {deficit}
              </span>
            </div>
          </div>
        </div>
      );
    }
    return null;
  };

  // --- Calculation: Automatic Audit (Automatyczny audyt) ---
  const teacherConflicts = useMemo(() => {
    const conflicts: Array<{
      teacher: { name: string; abbr: string };
      dayIdx: number;
      hourIdx: number;
      lessons: Array<{ className: string; subjectName: string }>;
    }> = [];

    const groups: Record<string, typeof scheduledLessonsList> = {};
    scheduledLessonsList.forEach(l => {
      if (l.teacherId) {
        const key = `${l.teacherId}|${l.dayIdx}|${l.hourIdx}`;
        if (!groups[key]) groups[key] = [];
        groups[key].push(l);
      }
    });

    Object.entries(groups).forEach(([key, list]) => {
      if (list.length > 1) {
        // Grupowanie lekcji należących do tego samego przydziału łączonego międzyoddziałowego
        const distinctAssignmentGroups: typeof scheduledLessonsList[] = [];
        list.forEach(item => {
          const matchingGroup = distinctAssignmentGroups.find(grp =>
            grp.some(g =>
              g.assignmentId === item.assignmentId ||
              (g.linkedClassIds && g.linkedClassIds.includes(item.classId)) ||
              (item.linkedClassIds && item.linkedClassIds.includes(g.classId))
            )
          );
          if (matchingGroup) {
            matchingGroup.push(item);
          } else {
            distinctAssignmentGroups.push([item]);
          }
        });

        // Kolizja występuje TYLKO wtedy, gdy nauczyciel ma 2 lub więcej niepowiązanych przydziałów w tym samym czasie
        if (distinctAssignmentGroups.length > 1) {
          const parts = key.split('|');
          const teacherId = parts[0];
          const dayIdx = parseInt(parts[1], 10);
          const hourIdx = parseInt(parts[2], 10);
          const teacher = teachersMap.get(teacherId);

          conflicts.push({
            teacher: teacher ? { name: `${teacher.first} ${teacher.last}`, abbr: teacher.abbr } : { name: 'Nieznany', abbr: '?' },
            dayIdx,
            hourIdx,
            lessons: distinctAssignmentGroups.map(grp => {
              const classNames = Array.from(new Set(grp.map(l => classesMap.get(l.classId)?.name || '?'))).join(' + ');
              const sub = subjectsMap.get(grp[0].subjectId);
              return {
                className: classNames,
                subjectName: sub ? sub.name : '?'
              };
            })
          });
        }
      }
    });

    return conflicts;
  }, [scheduledLessonsList, teachersMap, classesMap, subjectsMap]);

  const missingRoomLessons = useMemo(() => {
    const missing: Array<{
      className: string;
      dayIdx: number;
      hourIdx: number;
      subjectName: string;
      teacherAbbr: string;
    }> = [];

    const seenSessions = new Set<string>();

    scheduledLessonsList.forEach(l => {
      if (!l.roomId) {
        const sessionKey = `${l.assignmentId}|${l.dayIdx}|${l.hourIdx}`;
        if (seenSessions.has(sessionKey)) return;
        seenSessions.add(sessionKey);

        const asg = pl.assignments.find(a => a.id === l.assignmentId);
        let classLabel = classesMap.get(l.classId)?.name || '?';
        if (asg && asg.linkedClassIds && asg.linkedClassIds.length > 0) {
          const allNames = [classesMap.get(asg.classId)?.name, ...asg.linkedClassIds.map(id => classesMap.get(id)?.name)].filter(Boolean);
          classLabel = allNames.join(' + ');
        }

        const sub = subjectsMap.get(l.subjectId);
        const teacher = l.teacherId ? teachersMap.get(l.teacherId) : null;
        missing.push({
          className: classLabel,
          dayIdx: l.dayIdx,
          hourIdx: l.hourIdx,
          subjectName: sub ? sub.name : '?',
          teacherAbbr: teacher ? teacher.abbr : 'Brak'
        });
      }
    });

    return missing;
  }, [scheduledLessonsList, classesMap, subjectsMap, teachersMap, pl.assignments]);

  const overlappingDuties = useMemo(() => {
    const overlaps: Array<{
      teacher: { name: string; abbr: string };
      dayIdx: number;
      breakIdx: number;
      breakName: string;
      places: string[];
    }> = [];

    const groups: Record<string, Array<{ miejsceId: string; entry: DyzurEntry }>> = {};
    
    Object.entries(appState.dyzury.harmonogram).forEach(([key, entry]) => {
      if (entry && entry.teacherAbbr) {
        const parts = key.split('|');
        if (parts.length >= 3) {
          const miejsceId = parts[0];
          const dayIdx = parseInt(parts[1], 10);
          const breakIdx = parseInt(parts[2], 10);

          const groupKey = `${entry.teacherAbbr}|${dayIdx}|${breakIdx}`;
          if (!groups[groupKey]) groups[groupKey] = [];
          groups[groupKey].push({ miejsceId, entry });
        }
      }
    });

    const placesMap = new Map(appState.dyzury.miejsca.map(m => [m.id, m]));

    Object.entries(groups).forEach(([groupKey, list]) => {
      if (list.length > 1) {
        const parts = groupKey.split('|');
        const teacherAbbr = parts[0];
        const dayIdx = parseInt(parts[1], 10);
        const breakIdx = parseInt(parts[2], 10);

        const teacher = pl.teachers.find(t => t.abbr === teacherAbbr) || (appState.supportStaff || []).find(s => s.abbr === teacherAbbr);
        const prw = appState.dyzury.przerwy[breakIdx];
        const breakLabel = prw ? `${prw.name} (${prw.start}-${prw.end})` : `Przerwa nr ${breakIdx + 1}`;

        const placeNames = list.map(item => {
          const p = placesMap.get(item.miejsceId);
          return p ? p.name : 'Nieznane miejsce';
        });

        overlaps.push({
          teacher: teacher ? { name: `${teacher.first} ${teacher.last}`, abbr: teacher.abbr } : { name: teacherAbbr, abbr: teacherAbbr },
          dayIdx,
          breakIdx,
          breakName: breakLabel,
          places: placeNames
        });
      }
    });

    return overlaps;
  }, [appState.dyzury, pl.teachers, appState.supportStaff]);

  const classConflicts = useMemo(() => {
    const conflicts: Array<{
      className: string;
      dayIdx: number;
      hourIdx: number;
      lessons: Array<{ subjectName: string; teacherAbbr: string }>;
    }> = [];

    const groups: Record<string, typeof scheduledLessonsList> = {};
    scheduledLessonsList.forEach(l => {
      const key = `${l.classId}|${l.dayIdx}|${l.hourIdx}`;
      if (!groups[key]) groups[key] = [];
      groups[key].push(l);
    });

    Object.entries(groups).forEach(([key, list]) => {
      if (list.length > 1) {
        // Jeśli lekcje mają różne grupy (np. gr1 vs gr2), podział jest poprawny
        const distinctAssignments = Array.from(new Set(list.map(l => l.assignmentId)));
        const allHaveDistinctGroups = distinctAssignments.length > 1 && 
          list.every(l => l.groupId) && 
          new Set(list.map(l => l.groupId)).size === list.length;

        if (!allHaveDistinctGroups && distinctAssignments.length > 1) {
          const parts = key.split('|');
          const classId = parts[0];
          const dayIdx = parseInt(parts[1], 10);
          const hourIdx = parseInt(parts[2], 10);
          const cls = classesMap.get(classId);

          conflicts.push({
            className: cls ? cls.name : '?',
            dayIdx,
            hourIdx,
            lessons: list.map(l => {
              const sub = subjectsMap.get(l.subjectId);
              const teacher = l.teacherId ? teachersMap.get(l.teacherId) : null;
              return {
                subjectName: sub ? sub.name : '?',
                teacherAbbr: teacher ? teacher.abbr : 'Brak'
              };
            })
          });
        }
      }
    });

    return conflicts;
  }, [scheduledLessonsList, classesMap, subjectsMap, teachersMap]);

  const roomConflicts = useMemo(() => {
    const conflicts: Array<{
      roomName: string;
      dayIdx: number;
      hourIdx: number;
      lessons: Array<{ className: string; subjectName: string; teacherAbbr: string }>;
    }> = [];

    const groups: Record<string, typeof scheduledLessonsList> = {};
    scheduledLessonsList.forEach(l => {
      if (l.roomId) {
        const key = `${l.roomId}|${l.dayIdx}|${l.hourIdx}`;
        if (!groups[key]) groups[key] = [];
        groups[key].push(l);
      }
    });

    Object.entries(groups).forEach(([key, list]) => {
      if (list.length > 1) {
        // Grupowanie lekcji należących do tego samego przydziału łączonego międzyoddziałowego
        const distinctAssignmentGroups: typeof scheduledLessonsList[] = [];
        list.forEach(item => {
          const matchingGroup = distinctAssignmentGroups.find(grp =>
            grp.some(g =>
              g.assignmentId === item.assignmentId ||
              (g.linkedClassIds && g.linkedClassIds.includes(item.classId)) ||
              (item.linkedClassIds && item.linkedClassIds.includes(g.classId))
            )
          );
          if (matchingGroup) {
            matchingGroup.push(item);
          } else {
            distinctAssignmentGroups.push([item]);
          }
        });

        // Room conflict occurs ONLY when 2 or more distinct unlinked assignments book the same room
        if (distinctAssignmentGroups.length > 1) {
          const parts = key.split('|');
          const roomId = parts[0];
          const dayIdx = parseInt(parts[1], 10);
          const hourIdx = parseInt(parts[2], 10);
          const room = roomsMap.get(roomId);

          conflicts.push({
            roomName: room ? room.name : '?',
            dayIdx,
            hourIdx,
            lessons: distinctAssignmentGroups.map(grp => {
              const classNames = Array.from(new Set(grp.map(l => classesMap.get(l.classId)?.name || '?'))).join(' + ');
              const sub = subjectsMap.get(grp[0].subjectId);
              const teacher = grp[0].teacherId ? teachersMap.get(grp[0].teacherId) : null;
              return {
                className: classNames,
                subjectName: sub ? sub.name : '?',
                teacherAbbr: teacher ? teacher.abbr : 'Brak'
              };
            })
          });
        }
      }
    });

    return conflicts;
  }, [scheduledLessonsList, roomsMap, classesMap, subjectsMap, teachersMap]);

  // --- General Summary Statistics Metrics ---
  const totalClasses = pl.classes.length;
  const totalTeachers = pl.teachers.length;
  const totalRooms = pl.rooms.length;
  const totalHoursScheduled = useMemo(() => {
    const uniqueSessions = new Set<string>();
    scheduledLessonsList.forEach(l => {
      uniqueSessions.add(`${l.dayIdx}|${l.hourIdx}|${l.assignmentId}`);
    });
    return uniqueSessions.size;
  }, [scheduledLessonsList]);
  
  const totalOveloadedTeachers = teacherStats.filter(t => t.isOverloaded).length;
  const totalOverassignedDuties = teacherDutiesStats.filter(t => t.isOverLimit).length;
  const totalExcessiveGapTeachers = gapsStats.excessiveTeachersCount;

  const displayedTeacherLoadStats = teacherLoadFilter === 'excessive_gaps'
    ? teacherStats.filter(t => t.hasExcessiveGaps)
    : teacherStats;

  const displayedTeacherGaps = teacherGapFilter === 'excessive'
    ? gapsStats.teacherGaps.filter(g => g.hasExcessiveGaps)
    : gapsStats.teacherGaps;

  return (
    <div className="flex-1 overflow-y-auto px-6 py-6 bg-slate-50 relative">
      <div className="max-w-7xl mx-auto space-y-6">
        
        {/* --- TITLE CARD --- */}
        <div className="bg-gradient-to-r from-indigo-900 to-slate-900 text-white rounded-2xl p-6 shadow-md flex justify-between items-center">
          <div>
            <div className="flex items-center gap-2">
              <TrendingUp size={22} className="text-indigo-400" />
              <h2 className="text-base font-extrabold text-white uppercase tracking-wider">Statystyki & Diagnostyka Szkolna</h2>
            </div>
            <p className="text-xs text-slate-300 mt-1 max-w-xl">
              Analityka obciążenia kadry, współczynnika obłożenia gabinetów, rozkładu przedmiotów oraz automatyczne wykrywanie okienek w planie lekcji {appState.school.name}.
            </p>
          </div>
          <span className="hidden sm:inline-block bg-indigo-500/30 text-indigo-300 font-bold border border-indigo-500/20 px-3 py-1.5 rounded-lg text-[10px] uppercase font-mono tracking-wider">
            Plan Lekcji V3
          </span>
        </div>

        {/* --- KPI TILES GRID --- */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs flex items-center gap-3">
            <div className="p-2.5 bg-blue-50 text-blue-600 rounded-lg shrink-0">
              <Users size={18} />
            </div>
            <div>
              <span className="text-[10px] text-slate-400 font-bold uppercase block">Oddziały</span>
              <span className="text-lg font-black text-slate-900 font-mono">{totalClasses}</span>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs flex items-center gap-3">
            <div className="p-2.5 bg-emerald-50 text-emerald-600 rounded-lg shrink-0">
              <Users size={18} />
            </div>
            <div>
              <span className="text-[10px] text-slate-400 font-bold uppercase block">Nauczyciele</span>
              <span className="text-lg font-black text-slate-900 font-mono">{totalTeachers}</span>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs flex items-center gap-3">
            <div className="p-2.5 bg-amber-50 text-amber-600 rounded-lg shrink-0">
              <MapPin size={18} />
            </div>
            <div>
              <span className="text-[10px] text-slate-400 font-bold uppercase block">Gabinety</span>
              <span className="text-lg font-black text-slate-900 font-mono">{totalRooms}</span>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs flex items-center gap-3">
            <div className="p-2.5 bg-purple-50 text-purple-600 rounded-lg shrink-0">
              <BookOpen size={18} />
            </div>
            <div>
              <span className="text-[10px] text-slate-400 font-bold uppercase block">Suma godzin/tydz.</span>
              <span className="text-lg font-black text-slate-900 font-mono">{totalHoursScheduled}</span>
            </div>
          </div>
        </div>

        {/* ——— TAB BUTTONS ——— */}
        <div className="flex border-b border-slate-200 overflow-x-auto whitespace-nowrap">
          <button
            onClick={() => setActiveTab('audit')}
            className={`px-5 py-2.5 text-xs font-black uppercase tracking-wider border-b-2 transition flex items-center gap-1.5 shrink-0 ${
              activeTab === 'audit' ? 'border-red-600 text-red-700 bg-red-50/20 font-extrabold' : 'border-transparent text-slate-500 hover:text-red-650'
            }`}
          >
            🔍 Automatyczny Audyt ({teacherConflicts.length + missingRoomLessons.length + overlappingDuties.length + classConflicts.length + roomConflicts.length})
          </button>
          <button
            onClick={() => setActiveTab('general')}
            className={`px-5 py-2.5 text-xs font-black uppercase tracking-wider border-b-2 transition shrink-0 ${
              activeTab === 'general' ? 'border-blue-600 text-blue-700' : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            Siatka Ogólna & Przedmioty
          </button>
          <button
            onClick={() => setActiveTab('teachers')}
            className={`px-5 py-2.5 text-xs font-black uppercase tracking-wider border-b-2 transition shrink-0 flex items-center gap-1.5 ${
              activeTab === 'teachers' ? 'border-blue-600 text-blue-700' : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            <span>Praca & Dyżury Kadry ({totalOveloadedTeachers + totalOverassignedDuties} uwag)</span>
            {totalExcessiveGapTeachers > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-black">
                ⚠️ {totalExcessiveGapTeachers} &gt;2h
              </span>
            )}
          </button>
          <button
            onClick={() => setActiveTab('rooms')}
            className={`px-5 py-2.5 text-xs font-black uppercase tracking-wider border-b-2 transition shrink-0 ${
              activeTab === 'rooms' ? 'border-blue-600 text-blue-700' : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            Obłożenie Sal (Gabinety)
          </button>
          <button
            onClick={() => setActiveTab('gaps')}
            className={`px-5 py-2.5 text-xs font-black uppercase tracking-wider border-b-2 transition shrink-0 flex items-center gap-1.5 ${
              activeTab === 'gaps' ? 'border-blue-600 text-blue-700' : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            <span>Analiza Okienek ({gapsStats.classGaps.length + gapsStats.teacherGaps.length})</span>
            {totalExcessiveGapTeachers > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-black">
                ⚠️ {totalExcessiveGapTeachers} kadry &gt;2h
              </span>
            )}
          </button>
          <button
            onClick={() => setActiveTab('history')}
            className={`px-5 py-2.5 text-xs font-black uppercase tracking-wider border-b-2 transition flex items-center gap-1.5 shrink-0 ${
              activeTab === 'history' ? 'border-indigo-600 text-indigo-700 animate-pulse' : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            <History size={13} /> Dziennik Zdarzeń ({historyLogs.length})
          </button>
          <button
            onClick={() => setActiveTab('errors')}
            className={`px-5 py-2.5 text-xs font-black uppercase tracking-wider border-b-2 transition flex items-center gap-1.5 shrink-0 ${
              activeTab === 'errors' ? 'border-red-600 text-red-700 bg-red-50/20' : 'border-transparent text-slate-500 hover:text-red-600'
            }`}
          >
            <ShieldAlert size={13} className="text-red-500" /> Dziennik Błędów ({errorLogs.length})
          </button>
        </div>

        {/* ======================= TAB: AUTOMATIC AUDIT CONTENT ======================= */}
        {activeTab === 'audit' && (
          <div className="space-y-6">
            {/* Header / Control Card */}
            <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <h3 className="text-sm font-black text-slate-900 uppercase tracking-wider flex items-center gap-2">
                  <ShieldAlert className="text-red-500" size={18} />
                  Diagnostyka i Audyt Harmonogramu
                </h3>
                <p className="text-xs text-slate-500 font-medium">
                  Inteligentny silnik analityczny skanuje plan pod kątem konfliktów godzinowych, braków lokalowych oraz błędów w dyżurach.
                </p>
              </div>

              <button
                onClick={() => {
                  setIsScanning(true);
                  setTimeout(() => {
                    setIsScanning(false);
                  }, 600);
                }}
                disabled={isScanning}
                className="flex items-center justify-center gap-2 px-4 py-2 bg-slate-900 hover:bg-slate-800 disabled:bg-slate-300 text-white font-extrabold rounded-xl text-xs uppercase tracking-wider transition cursor-pointer select-none shadow-xs shrink-0"
              >
                <RefreshCw size={14} className={`transition ${isScanning ? 'animate-spin' : ''}`} />
                {isScanning ? 'Skanowanie...' : 'Skanuj ponownie'}
              </button>
            </div>

            {/* Dedykowany baner przejścia do Audytora Higieny MEN */}
            <div className="bg-gradient-to-r from-emerald-950/40 via-slate-900 to-blue-950/40 border border-emerald-500/30 rounded-2xl p-4 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="p-2.5 bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 rounded-xl shrink-0">
                  <Activity size={20} />
                </div>
                <div>
                  <h4 className="text-xs font-black text-white uppercase tracking-wider flex items-center gap-2">
                    <span>Nowość: Dedykowany Audytor Higieny Planu Ucznia (MEN & Sanepid)</span>
                    <span className="bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-[9px] px-2 py-0.2 rounded-full font-bold">Standard MEN</span>
                  </h4>
                  <p className="text-[11px] text-slate-400 font-medium mt-0.5">
                    Szczegółowa ocena zmęczenia poznawczego, pozycji przedmiotów trudnych, przerw obiadowych i eliminacji okienek uczniowskich.
                  </p>
                </div>
              </div>

              {onNavigateToTab && (
                <button
                  type="button"
                  onClick={() => onNavigateToTab('higiena_men')}
                  className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-extrabold shadow-sm transition cursor-pointer shrink-0 text-center"
                >
                  Otwórz Audytor Higieny MEN →
                </button>
              )}
            </div>

            {isScanning ? (
              <div className="bg-white border border-slate-200 rounded-2xl p-16 shadow-xs flex flex-col items-center justify-center text-center space-y-4">
                <div className="relative">
                  <div className="w-12 h-12 border-4 border-red-200 border-t-red-650 rounded-full animate-spin"></div>
                  <Search size={18} className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-red-600 animate-pulse" />
                </div>
                <div className="space-y-1">
                  <h4 className="text-sm font-extrabold text-slate-800 uppercase tracking-wider">Trwa generowanie raportu audytu</h4>
                  <p className="text-[11px] text-slate-450 uppercase font-black tracking-widest font-mono">Przetwarzanie reguł poprawności...</p>
                </div>
              </div>
            ) : (
              <>
                {/* Audit summary message */}
                {(teacherConflicts.length + missingRoomLessons.length + overlappingDuties.length + classConflicts.length + roomConflicts.length) === 0 ? (
                  <div className="bg-emerald-50/60 border border-emerald-200 rounded-2xl p-6 flex items-start gap-4 shadow-xs">
                    <div className="p-3 bg-emerald-100/80 text-emerald-700 rounded-2xl shrink-0">
                      <CheckCircle className="w-6 h-6" />
                    </div>
                    <div className="space-y-1 flex-1">
                      <h4 className="text-sm font-black text-emerald-900 uppercase tracking-wider">Brak wykrytych konfliktów!</h4>
                      <p className="text-xs text-emerald-750 font-medium leading-relaxed">
                        Gratulacje! Twój plan lekcji jest w pełni spójny i wolny od błędów. Wszyscy nauczyciele uczą tylko w jednym miejscu naraz, każda zaplanowana lekcja ma przydzielony gabinet, a dyżury nauczycieli nie nakładają się na siebie.
                      </p>
                      {gapsStats.excessiveTeachersCount > 0 && (
                        <div className="mt-2.5 pt-2.5 border-t border-emerald-200/80 flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs text-amber-900 font-bold flex items-center gap-1.5">
                            <span>⚠️</span>
                            <span>Zwróć uwagę: <strong>{gapsStats.excessiveTeachersCount} nauczycieli</strong> ma ponad 2 godziny okienek w planie pracy.</span>
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setActiveTab('gaps');
                              setTeacherGapFilter('excessive');
                            }}
                            className="text-xs font-black text-amber-950 underline hover:text-amber-900 cursor-pointer"
                          >
                            Zobacz analizę okienek &rarr;
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="bg-red-50/60 border border-red-200 rounded-2xl p-6 flex items-start gap-4 shadow-xs">
                    <div className="p-3 bg-red-100 text-red-750 rounded-2xl shrink-0">
                      <AlertTriangle className="w-6 h-6" />
                    </div>
                    <div className="space-y-1 flex-1">
                      <h4 className="text-sm font-black text-red-950 uppercase tracking-wider">Wykryto niespójności w harmonogramie</h4>
                      <p className="text-xs text-red-800 font-medium leading-relaxed">
                        Znaleziono łącznie <strong className="font-extrabold">{teacherConflicts.length + missingRoomLessons.length + overlappingDuties.length + classConflicts.length + roomConflicts.length} błędy/ów</strong>, które wymagają Twojej uwagi w celu zapewnienia prawidłowego funkcjonowania szkoły.
                      </p>
                      <div className="flex flex-wrap gap-2 mt-3">
                        {teacherConflicts.length > 0 && (
                          <span className="bg-red-100 text-red-800 font-bold font-mono px-2.5 py-1 rounded-md text-[10px] uppercase">
                            Nauczyciele: {teacherConflicts.length}
                          </span>
                        )}
                        {overlappingDuties.length > 0 && (
                          <span className="bg-amber-100 text-amber-950 font-bold font-mono px-2.5 py-1 rounded-md text-[10px] uppercase">
                            Nakładające się dyżury: {overlappingDuties.length}
                          </span>
                        )}
                        {missingRoomLessons.length > 0 && (
                          <span className="bg-blue-100 text-blue-800 font-bold font-mono px-2.5 py-1 rounded-md text-[10px] uppercase">
                            Klasy bez sali: {missingRoomLessons.length}
                          </span>
                        )}
                        {classConflicts.length > 0 && (
                          <span className="bg-orange-100 text-orange-950 font-bold font-mono px-2.5 py-1 rounded-md text-[10px] uppercase">
                            Klasy w dwóch miejscach: {classConflicts.length}
                          </span>
                        )}
                        {roomConflicts.length > 0 && (
                          <span className="bg-purple-100 text-purple-950 font-bold font-mono px-2.5 py-1 rounded-md text-[10px] uppercase">
                            Zajęte sale: {roomConflicts.length}
                          </span>
                        )}
                        {gapsStats.excessiveTeachersCount > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setActiveTab('gaps');
                              setTeacherGapFilter('excessive');
                            }}
                            className="bg-amber-100 hover:bg-amber-200 text-amber-950 border border-amber-300 font-bold font-mono px-2.5 py-1 rounded-md text-[10px] uppercase cursor-pointer transition flex items-center gap-1"
                          >
                            ⚠️ Kadra &gt;2h okienek: {gapsStats.excessiveTeachersCount}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {/* Audit Grid Details */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">

                  {/* SECTION 1: TEACHER IN TWO PLACES */}
                  <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs flex flex-col space-y-4">
                    <div className="border-b border-slate-100 pb-3">
                      <div className="flex justify-between items-center">
                        <h4 className="text-xs font-black text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                          <Users size={14} className="text-red-500" />
                          Nauczyciel w dwóch miejscach naraz
                        </h4>
                        <span className={`text-[10px] font-black font-mono px-2 py-0.5 rounded-full ${teacherConflicts.length > 0 ? 'bg-red-100 text-red-700' : 'bg-emerald-100 text-emerald-800'}`}>
                          {teacherConflicts.length}
                        </span>
                      </div>
                      <p className="text-[10px] text-slate-400 font-bold uppercase mt-1">
                        Sytuacje, w których ten sam nauczyciel ma zaplanowane zajęcia z różnymi klasami w tej samej godzinie lekcyjnej
                      </p>
                    </div>

                    {teacherConflicts.length === 0 ? (
                      <div className="p-8 text-center text-xs text-slate-400 font-medium italic">
                        Brak konfliktów. Wszyscy nauczyciele prowadzą maksymalnie jedną lekcję naraz.
                      </div>
                    ) : (
                      <div className="space-y-3 max-h-[350px] overflow-y-auto pr-1">
                        {teacherConflicts.map((conf, idx) => (
                          <div key={idx} className="bg-red-50/40 border border-red-200/60 p-3.5 rounded-xl text-xs space-y-2">
                            <div className="flex justify-between items-center font-bold text-slate-900">
                              <span className="text-red-900 font-extrabold">
                                {conf.teacher.name} ({conf.teacher.abbr})
                              </span>
                              <span className="bg-red-100 text-red-950 font-mono font-black px-2 py-0.5 rounded text-[9.5px]">
                                {DAYS[conf.dayIdx]}, {getHourLabel(conf.hourIdx)}
                              </span>
                            </div>
                            <div className="border-t border-red-100 pt-2 text-[11px] text-slate-600 space-y-1">
                              <p className="font-semibold text-slate-500 uppercase text-[9px] tracking-wider mb-1">Nakładające się zajęcia:</p>
                              {conf.lessons.map((les, lidx) => (
                                <div key={lidx} className="flex justify-between items-center bg-white border border-red-100 rounded p-1.5">
                                  <span className="font-extrabold text-slate-800">Klasa {les.className}</span>
                                  <span className="text-slate-500 italic font-medium">{les.subjectName}</span>
                                </div>
                              ))}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* SECTION 2: OVERLAPPING DUTIES */}
                  <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs flex flex-col space-y-4">
                    <div className="border-b border-slate-100 pb-3">
                      <div className="flex justify-between items-center">
                        <h4 className="text-xs font-black text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                          <Shield size={14} className="text-amber-500" />
                          Nakładające się dyżury
                        </h4>
                        <span className={`text-[10px] font-black font-mono px-2 py-0.5 rounded-full ${overlappingDuties.length > 0 ? 'bg-amber-100 text-amber-950' : 'bg-emerald-100 text-emerald-800'}`}>
                          {overlappingDuties.length}
                        </span>
                      </div>
                      <p className="text-[10px] text-slate-450 font-bold uppercase mt-1">
                        Konflikty polegające na przypisaniu nauczycielowi wielu dyżurów w różnych miejscach na tej samej przerwie
                      </p>
                    </div>

                    {overlappingDuties.length === 0 ? (
                      <div className="p-8 text-center text-xs text-slate-400 font-medium italic">
                        Brak konfliktów dyżurów. Każdy nauczyciel ma maksymalnie jedno miejsce dyżurowania na danej przerwie.
                      </div>
                    ) : (
                      <div className="space-y-3 max-h-[350px] overflow-y-auto pr-1">
                        {overlappingDuties.map((conf, idx) => (
                          <div key={idx} className="bg-amber-50/30 border border-amber-200/50 p-3.5 rounded-xl text-xs space-y-2">
                            <div className="flex justify-between items-center font-bold text-slate-900">
                              <span className="text-amber-900 font-extrabold">
                                {conf.teacher.name} ({conf.teacher.abbr})
                              </span>
                              <span className="bg-amber-100 text-amber-950 font-mono font-black px-2 py-0.5 rounded text-[9.5px]">
                                {DAYS[conf.dayIdx]}, {conf.breakName}
                              </span>
                            </div>
                            <div className="border-t border-amber-100 pt-2 text-[11px] text-slate-600 space-y-1">
                              <p className="font-semibold text-slate-500 uppercase text-[9px] tracking-wider mb-1">Kolidujące miejsca dyżurowania:</p>
                              <div className="flex flex-wrap gap-1.5">
                                {conf.places.map((place, pidx) => (
                                  <span key={pidx} className="bg-white border border-amber-150 px-2 py-1 rounded font-bold text-amber-950">
                                    📍 {place}
                                  </span>
                                ))}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* SECTION 3: CLASS WITHOUT ROOM */}
                  <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs flex flex-col space-y-4">
                    <div className="border-b border-slate-100 pb-3">
                      <div className="flex justify-between items-center">
                        <h4 className="text-xs font-black text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                          <MapPin size={14} className="text-blue-500" />
                          Lekcje klas bez przypisanej sali
                        </h4>
                        <span className={`text-[10px] font-black font-mono px-2 py-0.5 rounded-full ${missingRoomLessons.length > 0 ? 'bg-blue-100 text-blue-700' : 'bg-emerald-100 text-emerald-800'}`}>
                          {missingRoomLessons.length}
                        </span>
                      </div>
                      <p className="text-[10px] text-slate-400 font-bold uppercase mt-1">
                        Sytuacje, w których zaplanowano zajęcia lekcyjne, ale nie przydzielono im żadnego gabinetu (Etap 2)
                      </p>
                    </div>

                    {missingRoomLessons.length === 0 ? (
                      <div className="p-8 text-center text-xs text-slate-400 font-medium italic">
                        Brak brakujących sal. Każda zaplanowana lekcja ma swój gabinet.
                      </div>
                    ) : (
                      <div className="space-y-2 max-h-[350px] overflow-y-auto pr-1">
                        {missingRoomLessons.map((m, idx) => (
                          <div key={idx} className="bg-blue-50/40 border border-blue-100 p-3 rounded-xl text-xs flex justify-between items-center">
                            <div>
                              <div className="font-extrabold text-slate-900">
                                Klasa <span className="text-blue-600">{m.className}</span> — {m.subjectName}
                              </div>
                              <span className="text-[10px] text-slate-400 font-semibold block uppercase mt-0.5">
                                Nauczyciel: {m.teacherAbbr}
                              </span>
                            </div>
                            <span className="bg-blue-100 text-blue-900 font-mono font-black px-2 py-0.5 rounded text-[9px] shrink-0">
                              {DAYS[m.dayIdx]}, lekcja {m.hourIdx + 1}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* SECTION 4: CLASS IN TWO PLACES (EXTRA VALUE) */}
                  <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs flex flex-col space-y-4">
                    <div className="border-b border-slate-100 pb-3">
                      <div className="flex justify-between items-center">
                        <h4 className="text-xs font-black text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                          <AlertTriangle size={14} className="text-orange-500" />
                          Klasa w dwóch miejscach naraz
                        </h4>
                        <span className={`text-[10px] font-black font-mono px-2 py-0.5 rounded-full ${classConflicts.length > 0 ? 'bg-orange-100 text-orange-950' : 'bg-emerald-100 text-emerald-800'}`}>
                          {classConflicts.length}
                        </span>
                      </div>
                      <p className="text-[10px] text-slate-400 font-bold uppercase mt-1">
                        Wykryte błędy, w których jedna klasa ma zaplanowane kilka zajęć w tym samym czasie
                      </p>
                    </div>

                    {classConflicts.length === 0 ? (
                      <div className="p-8 text-center text-xs text-slate-400 font-medium italic">
                        Brak konfliktów klasowych. Żadna klasa nie ma nałożonych lekcji.
                      </div>
                    ) : (
                      <div className="space-y-3 max-h-[350px] overflow-y-auto pr-1">
                        {classConflicts.map((conf, idx) => (
                          <div key={idx} className="bg-orange-50/40 border border-orange-200/50 p-3.5 rounded-xl text-xs space-y-2">
                            <div className="flex justify-between items-center font-bold text-slate-900">
                              <span className="text-orange-900 font-extrabold">
                                Klasa {conf.className}
                              </span>
                              <span className="bg-orange-100 text-orange-950 font-mono font-black px-2 py-0.5 rounded text-[9.5px]">
                                {DAYS[conf.dayIdx]}, {getHourLabel(conf.hourIdx)}
                              </span>
                            </div>
                            <div className="border-t border-orange-100 pt-2 text-[11px] text-slate-600 space-y-1">
                              <p className="font-semibold text-slate-500 uppercase text-[9px] tracking-wider mb-1">Nałożone lekcje:</p>
                              {conf.lessons.map((les, lidx) => (
                                <div key={lidx} className="flex justify-between items-center bg-white border border-orange-100 rounded p-1.5">
                                  <span className="font-extrabold text-slate-800">{les.subjectName}</span>
                                  <span className="text-slate-500 font-bold font-mono">Nauczyciel: {les.teacherAbbr}</span>
                                </div>
                              ))}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* SECTION 5: ROOM DOUBLE BOOKED (EXTRA VALUE) */}
                  <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs flex flex-col space-y-4 lg:col-span-2">
                    <div className="border-b border-slate-100 pb-3">
                      <div className="flex justify-between items-center">
                        <h4 className="text-xs font-black text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                          <Building size={14} className="text-purple-500" />
                          Sala lekcyjna zajęta przez wiele lekcji naraz
                        </h4>
                        <span className={`text-[10px] font-black font-mono px-2 py-0.5 rounded-full ${roomConflicts.length > 0 ? 'bg-purple-100 text-purple-950' : 'bg-emerald-100 text-emerald-800'}`}>
                          {roomConflicts.length}
                        </span>
                      </div>
                      <p className="text-[10px] text-slate-400 font-bold uppercase mt-1">
                        Sytuacje podwójnego obłożenia, gdzie ta sama sala została przydzielona dwóm lub więcej klasom w tej samej godzinie lekcyjnej
                      </p>
                    </div>

                    {roomConflicts.length === 0 ? (
                      <div className="p-8 text-center text-xs text-slate-400 font-medium italic">
                        Brak konfliktów sal. Żaden gabinet nie jest zajęty przez więcej niż jedną klasę w tym samym czasie.
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-[350px] overflow-y-auto pr-1">
                        {roomConflicts.map((conf, idx) => (
                          <div key={idx} className="bg-purple-50/40 border border-purple-200/50 p-3.5 rounded-xl text-xs space-y-2">
                            <div className="flex justify-between items-center font-bold text-slate-900">
                              <span className="text-purple-950 font-black">
                                🏫 Sala {conf.roomName}
                              </span>
                              <span className="bg-purple-100 text-purple-950 font-mono font-black px-2 py-0.5 rounded text-[9.5px]">
                                {DAYS[conf.dayIdx]}, {getHourLabel(conf.hourIdx)}
                              </span>
                            </div>
                            <div className="border-t border-purple-100 pt-2 text-[11px] text-slate-600 space-y-1">
                              <p className="font-semibold text-slate-400 uppercase text-[9px] tracking-wider mb-1">Lekcje zaplanowane w tej sali:</p>
                              {conf.lessons.map((les, lidx) => (
                                <div key={lidx} className="flex justify-between items-center bg-white border border-purple-100 rounded p-1.5">
                                  <span className="font-extrabold text-slate-800">Klasa {les.className}</span>
                                  <span className="text-slate-500 italic">{les.subjectName} ({les.teacherAbbr})</span>
                                </div>
                              ))}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* SECTION 6: TEACHERS WITH >2H GAPS (OPTIMIZATION WARNING) */}
                  <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs flex flex-col space-y-4 lg:col-span-2">
                    <div className="border-b border-slate-100 pb-3">
                      <div className="flex justify-between items-center">
                        <h4 className="text-xs font-black text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                          <Clock size={14} className="text-amber-500" />
                          Optymalizacja higieny pracy: Nauczyciele z ponad 2h okienek w planie
                        </h4>
                        <span className={`text-[10px] font-black font-mono px-2.5 py-0.5 rounded-full ${gapsStats.excessiveTeachersCount > 0 ? 'bg-amber-100 text-amber-950 border border-amber-300' : 'bg-emerald-100 text-emerald-800'}`}>
                          {gapsStats.excessiveTeachersCount}
                        </span>
                      </div>
                      <p className="text-[10px] text-slate-400 font-bold uppercase mt-1">
                        Przypadki nauczycieli, którzy w swoim tygodniowym rozkładzie zajęć mają łącznie więcej niż 2 godziny przestoju (okienek)
                      </p>
                    </div>

                    {gapsStats.excessiveTeachersCount === 0 ? (
                      <div className="p-6 text-center text-xs text-emerald-750 bg-emerald-50 rounded-xl font-bold border-l-4 border-emerald-500">
                        Wszyscy nauczyciele mają zwarte plany lekcji (maksymalnie 2 godziny okienek w tygodniu lub brak okienek). Wzorcowy rozkład!
                      </div>
                    ) : (
                      <div className="space-y-3">
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 max-h-[300px] overflow-y-auto pr-1">
                          {gapsStats.excessiveTeachers.map(t => (
                            <div key={t.teacherId} className="bg-gradient-to-r from-amber-50 via-orange-50/50 to-amber-50 border-2 border-amber-300/80 p-3 rounded-xl text-xs space-y-2 shadow-xs ring-1 ring-amber-200/50">
                              <div className="flex justify-between items-center">
                                <span className="font-extrabold text-slate-900">{t.teacherName}</span>
                                <span className="bg-amber-200 text-amber-950 font-black font-mono px-2 py-0.5 rounded text-[10px] border border-amber-300">
                                  ⚠️ {t.totalGapHours}h okienek
                                </span>
                              </div>
                              <div className="text-[11px] text-slate-600 space-y-0.5">
                                <p className="text-[10px] font-bold text-amber-900">Rozkład dni z przerwami:</p>
                                <div className="flex flex-wrap gap-1">
                                  {t.days.map(d => (
                                    <span key={d.dayIdx} className="bg-white border border-amber-200 px-1.5 py-0.5 rounded text-[10px] font-medium text-slate-700">
                                      {d.dayName.slice(0, 3)}: {d.missingHours.length}h (lekcje #{d.missingHours.join(', ')})
                                    </span>
                                  ))}
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                        <div className="flex justify-end pt-1">
                          <button
                            type="button"
                            onClick={() => {
                              setActiveTab('gaps');
                              setTeacherGapFilter('excessive');
                            }}
                            className="text-xs font-black text-amber-900 hover:text-amber-950 underline flex items-center gap-1 cursor-pointer"
                          >
                            Przejdź do pełnej analizy okienek &rarr;
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                </div>
              </>
            )}
          </div>
        )}

        {/* ======================= TAB: GENERAL CONTENT ======================= */}
        {activeTab === 'general' && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            
            {/* Subject popularity charts */}
            <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm md:col-span-2 space-y-4">
              <div>
                <h3 className="text-xs font-black text-slate-900 uppercase tracking-wider">Rozkład lekcji według przedmiotów</h3>
                <p className="text-[10px] text-slate-400 font-bold uppercase mt-0.5">Liczba przydzielonych godzin i ich udział procentowy w planie</p>
              </div>

              {totalHoursScheduled === 0 ? (
                <div className="p-8 text-center text-xs text-slate-400">Brak zarejestrowanych godzin w planie lekcji.</div>
              ) : (
                <div className="space-y-3">
                  {subjectStats.map(sub => {
                    return (
                      <div key={sub.id} className="space-y-1">
                        <div className="flex justify-between items-center text-xs">
                          <div className="flex items-center gap-2">
                            <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: sub.color || '#ccc' }} />
                            <span className="font-semibold text-slate-700">{sub.name} ({sub.short})</span>
                          </div>
                          <span className="font-mono font-bold text-slate-900">{sub.count} h/tydz. ({sub.ratio.toFixed(1)}%)</span>
                        </div>
                        {/* Custom progress bar */}
                        <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                          <div 
                            className="h-full rounded-full transition-all" 
                            style={{ 
                              backgroundColor: sub.color || '#3b82f6',
                              width: `${sub.ratio}%`
                            }} 
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Timetable compliance and warnings */}
            <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-4">
              <div>
                <h3 className="text-xs font-black text-slate-900 uppercase tracking-wider">Walidacja & Higiena Planu</h3>
                <p className="text-[10px] text-slate-400 font-bold uppercase mt-0.5">Informacje kontrolne dla dyrektora</p>
              </div>

              <div className="space-y-4 text-xs font-medium text-slate-600">
                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                  <span className="font-black text-slate-800 text-[10px] uppercase block">Dyrektorskie Limity:</span>
                  <p>Maksymalny czas dyżurów: <strong className="text-slate-900">{appState.dyzury.settings.maxMinutesPerTeacher || 60} min.</strong> na osobę.</p>
                  <p>Średni wymiar lekcyjny klasy: <strong className="text-slate-900">{(totalHoursScheduled / (totalClasses || 1)).toFixed(1)} h/tydz.</strong></p>
                </div>

                <div className="space-y-2">
                  <span className="font-black text-slate-800 text-[10px] uppercase block">Status Systemowy:</span>
                  
                  {totalOveloadedTeachers > 0 ? (
                    <div className="flex items-start gap-2 text-rose-700 bg-rose-50 border-l-4 border-rose-500 p-2.5 rounded">
                      <AlertTriangle className="shrink-0 mt-0.5" size={14} />
                      <div>
                        <strong>Nauczyciele z przekroczeniem normy (&gt;40h): {totalOveloadedTeachers}</strong>
                        <span className="block text-[10px] mt-0.5">Tygodniowy czas pracy dydaktycznej przekracza maksymalny dopuszczalny limit 40h.</span>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 text-emerald-700 bg-emerald-50 border-l-4 border-emerald-500 p-2.5 rounded">
                      <CheckCircle className="shrink-0" size={14} />
                      <span>Obciążenie kadry w normie (brak przeciążeń &gt;40h)!</span>
                    </div>
                  )}

                  {totalOverassignedDuties > 0 ? (
                    <div className="flex items-start gap-2 text-amber-700 bg-amber-50 border-l-4 border-amber-500 p-2.5 rounded">
                      <AlertCircle className="shrink-0 mt-0.5" size={14} />
                      <div>
                        <strong>Przeciążenia dyżurów: {totalOverassignedDuties}</strong>
                        <span className="block text-[10px] mt-0.5">Część nauczycieli ma przypisane więcej dyżurów niż wprowadzony limit.</span>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 text-emerald-700 bg-emerald-50 border-l-4 border-emerald-500 p-2.5 rounded">
                      <CheckCircle className="shrink-0" size={14} />
                      <span>Brak przeciążeń w harmonogramie dyżurów!</span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ======================= TAB: TEACHERS CONTENT ======================= */}
        {activeTab === 'teachers' && (
          <div className="space-y-6">

            {/* KPI Banner: Rozliczenie pensum i etatów szkoły podstawowej */}
            <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white rounded-2xl p-5 shadow-sm space-y-4">
              <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 border-b border-indigo-900/60 pb-3.5">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xl">⚖️</span>
                    <h3 className="text-sm font-black text-white uppercase tracking-wider">
                      Bilans Pensum i Czasu Pracy Kadry (Karta Nauczyciela)
                    </h3>
                  </div>
                  <p className="text-[11px] text-indigo-200 mt-0.5">
                    Rozliczanie etatów, pensum łączonego, nadgodzin i limitu 40h tygodnia pracy w szkole podstawowej
                  </p>
                </div>

                {/* Widok: Tabela vs Karty vs Wykres */}
                <div className="flex bg-slate-800/90 p-1 rounded-xl border border-indigo-800/60 select-none">
                  <button
                    type="button"
                    onClick={() => setTeacherViewMode('table')}
                    className={`px-3 py-1.5 text-xs font-black rounded-lg transition cursor-pointer flex items-center gap-1.5 ${
                      teacherViewMode === 'table'
                        ? 'bg-amber-500 text-slate-950 shadow-xs'
                        : 'text-indigo-200 hover:text-white'
                    }`}
                  >
                    <span>📋</span> Tabela Pensum i Nadgodzin
                  </button>
                  <button
                    type="button"
                    onClick={() => setTeacherViewMode('cards')}
                    className={`px-3 py-1.5 text-xs font-black rounded-lg transition cursor-pointer flex items-center gap-1.5 ${
                      teacherViewMode === 'cards'
                        ? 'bg-amber-500 text-slate-950 shadow-xs'
                        : 'text-indigo-200 hover:text-white'
                    }`}
                  >
                    <span>🗂️</span> Karty i Okienka
                  </button>
                  <button
                    type="button"
                    onClick={() => setTeacherViewMode('charts')}
                    className={`px-3 py-1.5 text-xs font-black rounded-lg transition cursor-pointer flex items-center gap-1.5 ${
                      teacherViewMode === 'charts'
                        ? 'bg-amber-500 text-slate-950 shadow-xs'
                        : 'text-indigo-200 hover:text-white'
                    }`}
                  >
                    <span>📊</span> Szczyty Dyżurów
                  </button>
                </div>
              </div>

              {/* KPI metrics */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                <div className="bg-white/10 backdrop-blur-xs rounded-xl p-3 border border-white/10">
                  <span className="text-[9px] text-indigo-300 font-bold uppercase block">Łączny wymiar etatów</span>
                  <div className="text-base font-black text-white mt-0.5 font-mono">
                    {schoolWorkloadKPI.totalFte} <span className="text-[10px] text-indigo-300 font-normal">FTE</span>
                  </div>
                  <span className="text-[9px] text-indigo-300/80">{schoolWorkloadKPI.activeTeachersCount} aktywnych pedagogów</span>
                </div>

                <div className="bg-white/10 backdrop-blur-xs rounded-xl p-3 border border-white/10">
                  <span className="text-[9px] text-indigo-300 font-bold uppercase block">Godziny 45m (lekcyjne)</span>
                  <div className="text-base font-black text-sky-400 mt-0.5 font-mono">
                    {schoolWorkloadKPI.totalHours45min} <span className="text-[10px] text-indigo-300 font-normal">godz.</span>
                  </div>
                  <span className="text-[9px] text-indigo-300/80">tablica dydaktyczna</span>
                </div>

                <div className="bg-white/10 backdrop-blur-xs rounded-xl p-3 border border-white/10">
                  <span className="text-[9px] text-indigo-300 font-bold uppercase block">Godziny 60m (zegarowe)</span>
                  <div className="text-base font-black text-amber-400 mt-0.5 font-mono">
                    {schoolWorkloadKPI.totalHours60min} <span className="text-[10px] text-indigo-300 font-normal">godz.</span>
                  </div>
                  <span className="text-[9px] text-indigo-300/80">świetlica / biblioteka / gabinet</span>
                </div>

                <div className="bg-white/10 backdrop-blur-xs rounded-xl p-3 border border-white/10">
                  <span className="text-[9px] text-indigo-300 font-bold uppercase block">Suma nadgodzin</span>
                  <div className={`text-base font-black mt-0.5 font-mono ${schoolWorkloadKPI.totalOvertimeHours > 0 ? 'text-rose-400' : 'text-emerald-400'}`}>
                    +{schoolWorkloadKPI.totalOvertimeHours} <span className="text-[10px] text-indigo-300 font-normal">godz.</span>
                  </div>
                  <span className="text-[9px] text-indigo-300/80">{schoolWorkloadKPI.teachersWithOvertime} osób z nadgodzinami</span>
                </div>

                <div className="bg-white/10 backdrop-blur-xs rounded-xl p-3 border border-white/10">
                  <span className="text-[9px] text-indigo-300 font-bold uppercase block">Pensum łączone</span>
                  <div className="text-base font-black text-amber-300 mt-0.5 font-mono">
                    {schoolWorkloadKPI.teachersWithCombinedPensum} <span className="text-[10px] text-indigo-300 font-normal">osób</span>
                  </div>
                  <span className="text-[9px] text-indigo-300/80">różne stanowiska w SP</span>
                </div>

                <div className="bg-white/10 backdrop-blur-xs rounded-xl p-3 border border-white/10">
                  <span className="text-[9px] text-indigo-300 font-bold uppercase block">Dyżury na przerwach</span>
                  <div className="text-base font-black text-emerald-400 mt-0.5 font-mono">
                    {schoolWorkloadKPI.totalAssignedDuties} <span className="text-[10px] text-indigo-300 font-normal">/ {schoolWorkloadKPI.totalSuggestedDuties}</span>
                  </div>
                  <span className="text-[9px] text-indigo-300/80">przypisane / limit</span>
                </div>
              </div>
            </div>

            {/* WIDOK 1: TABELA ROZLICZENIA PENSUM, 45/60 MIN, NADGODZIN I DYŻURÓW */}
            {teacherViewMode === 'table' && (
              <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
                  <div>
                    <h3 className="text-xs font-black text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                      <span>Tabela Rozliczenia Pensum, Nadgodzin i Dyżurów (Karta Nauczyciela)</span>
                    </h3>
                    <p className="text-[10px] text-slate-400 font-bold uppercase mt-0.5">
                      Osobne kolumny dla godzin lekcyjnych (45 min) oraz opiekuńczych (60 min) z uśrednionym pensum łączonym
                    </p>
                  </div>

                  <div className="text-xs font-bold text-slate-600 bg-slate-50 px-3 py-1.5 rounded-lg border border-slate-200">
                    Razem: <strong className="text-slate-900">{teacherStats.length} nauczycieli</strong> ({schoolWorkloadKPI.totalFte} etatów)
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-black text-slate-500 uppercase tracking-wider">
                        <th className="py-2.5 px-3">Nauczyciel</th>
                        <th className="py-2.5 px-2">Stanowiska / Przydziały</th>
                        <th className="py-2.5 px-2 text-right">Godz. 45m (lekcyjne)</th>
                        <th className="py-2.5 px-2 text-right">Godz. 60m (zegarowe)</th>
                        <th className="py-2.5 px-2 text-right">Suma godzin</th>
                        <th className="py-2.5 px-2 text-center">Wymiar etatu (FTE)</th>
                        <th className="py-2.5 px-2 text-center">Pensum</th>
                        <th className="py-2.5 px-2 text-right">Nadgodziny</th>
                        <th className="py-2.5 px-2 text-center">Dyżury (przyp./limit)</th>
                        <th className="py-2.5 px-3">Tygodniowy budżet 40h</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {teacherStats.map(t => {
                        const w = t.workloadAnalysis;
                        const isCombined = w.isCombinedPensum;
                        const hasOvertime = w.overtimeHours > 0;
                        const dutyLimit = w.effectiveDutyLimit;
                        const dutyCount = t.dutyCount;
                        const dutyExceeded = dutyLimit > 0 && dutyCount > dutyLimit;

                        // 40h envelope percent
                        const usedMinutes = w.timeEnvelope40h.directTeachingMinutes + w.timeEnvelope40h.breakDutiesMinutes;
                        const envelopePercent = Math.min(100, Math.round((usedMinutes / 2400) * 100));

                        return (
                          <tr key={t.id} className="hover:bg-slate-50/80 transition">
                            <td className="py-2.5 px-3">
                              <div className="flex items-center gap-2">
                                <span 
                                  className="w-3 h-3 rounded-full shrink-0" 
                                  style={{ backgroundColor: t.color || '#3b82f6' }} 
                                />
                                <div>
                                  <span className="font-extrabold text-slate-900 block leading-tight">
                                    {t.last} {t.first}
                                  </span>
                                  <span className="font-mono text-[10px] text-blue-600 font-bold">
                                    {t.abbr}
                                  </span>
                                </div>
                              </div>
                            </td>

                            <td className="py-2.5 px-2 max-w-[220px]">
                              <div className="flex flex-wrap gap-1">
                                {w.positions.map((pos, pIdx) => (
                                  <span 
                                    key={pIdx} 
                                    className={`text-[9px] font-bold px-1.5 py-0.5 rounded border leading-tight ${
                                      pos.unitMinutes === 45
                                        ? 'bg-blue-50 text-blue-800 border-blue-200'
                                        : 'bg-amber-50 text-amber-800 border-amber-200'
                                    }`}
                                    title={`${pos.title}: ${pos.hours}h tygodniowo przy pensum ${pos.basePensum}h (${pos.unitMinutes} min)`}
                                  >
                                    {pos.title} ({pos.hours}h/P{pos.basePensum})
                                  </span>
                                ))}
                              </div>
                            </td>

                            <td className="py-2.5 px-2 text-right font-mono font-bold text-blue-700">
                              {w.hours45min}h
                            </td>

                            <td className="py-2.5 px-2 text-right font-mono font-bold text-amber-700">
                              {w.hours60min}h
                            </td>

                            <td className="py-2.5 px-2 text-right font-mono font-black text-slate-900">
                              {w.nominalHours}h
                            </td>

                            <td className="py-2.5 px-2 text-center">
                              <span className="font-mono font-black text-indigo-700 bg-indigo-50 border border-indigo-150 px-2 py-0.5 rounded-md text-[11px]">
                                {w.totalFte.toFixed(2)} ({w.ftePercent}%)
                              </span>
                            </td>

                            <td className="py-2.5 px-2 text-center">
                              <span className={`text-[11px] font-mono font-bold px-1.5 py-0.5 rounded ${
                                isCombined 
                                  ? 'bg-amber-100 text-amber-950 border border-amber-300 font-black' 
                                  : 'text-slate-700'
                              }`}>
                                {w.averagedPensum}h {isCombined ? '(łączone)' : ''}
                              </span>
                            </td>

                            <td className="py-2.5 px-2 text-right">
                              {hasOvertime ? (
                                <span className="font-mono font-black text-rose-600 bg-rose-50 border border-rose-200 px-1.5 py-0.5 rounded">
                                  +{w.overtimeHours}h
                                </span>
                              ) : (
                                <span className="font-mono text-slate-400">0h</span>
                              )}
                            </td>

                            <td className="py-2.5 px-2 text-center">
                              {w.dutyExempt ? (
                                <span className="text-[10px] font-bold text-slate-400 italic">zwolniony</span>
                              ) : (
                                <span className={`font-mono text-[11px] font-bold px-1.5 py-0.5 rounded ${
                                  dutyExceeded 
                                    ? 'bg-rose-100 text-rose-800 border border-rose-300 font-black' 
                                    : dutyCount > 0 
                                      ? 'bg-slate-100 text-slate-800' 
                                      : 'text-slate-400'
                                }`}>
                                  {dutyCount} / {dutyLimit}
                                </span>
                              )}
                            </td>

                            <td className="py-2.5 px-3 min-w-[140px]">
                              <div className="space-y-1">
                                <div className="flex justify-between text-[9px] font-bold text-slate-500">
                                  <span>{Math.round(usedMinutes / 60)}h pracy bezpośredniej</span>
                                  <span>{envelopePercent}% z 40h</span>
                                </div>
                                <div className="w-full bg-slate-150 h-2 rounded-full overflow-hidden">
                                  <div 
                                    className={`h-full rounded-full ${
                                      envelopePercent > 80 ? 'bg-amber-500' : 'bg-indigo-600'
                                    }`}
                                    style={{ width: `${envelopePercent}%` }}
                                  />
                                </div>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <div className="p-3 bg-blue-50/50 border border-blue-200 rounded-xl text-[10.5px] text-blue-900 leading-relaxed font-medium">
                  ⚖️ <strong>Zasada rozliczania pensum w szkole podstawowej:</strong> Dla nauczycieli łączących stanowiska (np. przedmiot 18h + świetlica 26h), pensum jest uśredniane proporcjonalnie według wzoru <em>P = sum(h_i) / sum(h_i / P_i)</em>. Nadgodziny przysługują po zrealizowaniu pensum uśrednionego przy etacie &ge; 1.0. Limit dyżurów na przerwach wyliczany jest proporcjonalnie do godzin bezpośrednio przy tablicy (h_tablica / 18).
                </div>
              </div>
            )}

            {/* WIDOK 2: WYKRES ZAPOTRZEBOWANIA NA DYŻURY */}
            {teacherViewMode === 'charts' && (
            <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-5">
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-slate-100 pb-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <div className="p-1.5 bg-indigo-50 text-indigo-600 rounded-lg shrink-0">
                      <LucideBarChart size={16} />
                    </div>
                    <h3 className="text-xs font-black text-slate-900 uppercase tracking-wider">Rozkład Zapotrzebowania na Dyżury</h3>
                  </div>
                  <p className="text-[10px] text-slate-400 font-bold uppercase">Analiza przerw pod kątem zagęszczenia dyżurów ("godziny szczytu")</p>
                </div>

                {/* Day selector */}
                <div className="flex bg-slate-100 p-0.5 rounded-lg select-none">
                  <button
                    onClick={() => setSelectedDayFilter('all')}
                    className={`px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider rounded-md transition cursor-pointer ${
                      selectedDayFilter === 'all' 
                        ? 'bg-white text-slate-900 shadow-xs font-black' 
                        : 'text-slate-500 hover:text-slate-900'
                    }`}
                  >
                    Tydzień
                  </button>
                  {['Pon', 'Wt', 'Śr', 'Czw', 'Pt'].map((day, idx) => (
                    <button
                      key={idx}
                      onClick={() => setSelectedDayFilter(idx)}
                      className={`px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider rounded-md transition cursor-pointer ${
                        selectedDayFilter === idx 
                          ? 'bg-white text-slate-900 shadow-xs font-black' 
                          : 'text-slate-500 hover:text-slate-900'
                      }`}
                    >
                      {day}
                    </button>
                  ))}
                </div>
              </div>

              {/* KPI indicators inside the chart card */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
                <div className="bg-slate-50/50 border border-slate-150 rounded-xl p-3 flex items-center gap-3">
                  <div className="p-2 bg-rose-50 text-rose-500 rounded-lg">
                    <span className="text-sm">🔥</span>
                  </div>
                  <div className="min-w-0">
                    <span className="text-[9px] text-slate-400 font-bold uppercase block">Godzina szczytu</span>
                    <span className="text-xs font-extrabold text-slate-800 truncate block" title={chartSummary.peakBreakName}>
                      {chartSummary.peakBreakName}
                    </span>
                  </div>
                </div>

                <div className="bg-slate-50/50 border border-slate-150 rounded-xl p-3 flex items-center gap-3">
                  <div className="p-2 bg-indigo-50 text-indigo-500 rounded-lg">
                    <span className="text-sm">⏱️</span>
                  </div>
                  <div>
                    <span className="text-[9px] text-slate-400 font-bold uppercase block">Wymagane dyżury</span>
                    <span className="text-xs font-black text-slate-800 font-mono">
                      {chartSummary.totalDemand} <span className="text-[10px] text-slate-400 font-normal">obsad</span>
                    </span>
                  </div>
                </div>

                <div className="bg-slate-50/50 border border-slate-150 rounded-xl p-3 flex items-center gap-3">
                  <div className={`p-2 rounded-lg ${chartSummary.coverage === 100 ? 'bg-emerald-50 text-emerald-500' : 'bg-amber-50 text-amber-500'}`}>
                    <span className="text-sm">🛡️</span>
                  </div>
                  <div>
                    <span className="text-[9px] text-slate-400 font-bold uppercase block">Pokrycie dyżurów</span>
                    <span className={`text-xs font-black font-mono ${chartSummary.coverage === 100 ? 'text-emerald-600' : 'text-amber-600'}`}>
                      {chartSummary.coverage}%
                    </span>
                  </div>
                </div>

                <div className="bg-slate-50/50 border border-slate-150 rounded-xl p-3 flex items-center gap-3">
                  <div className="p-2 bg-amber-50 text-amber-500 rounded-lg">
                    <span className="text-sm">⚠️</span>
                  </div>
                  <div>
                    <span className="text-[9px] text-slate-400 font-bold uppercase block">Nieobsadzone</span>
                    <span className={`text-xs font-black font-mono ${chartSummary.deficit > 0 ? 'text-rose-600 font-black' : 'text-slate-700'}`}>
                      {chartSummary.deficit} <span className="text-[10px] text-slate-400 font-normal">wakatów</span>
                    </span>
                  </div>
                </div>
              </div>

              {/* The Recharts Bar Chart */}
              {breakDemandStats.length === 0 ? (
                <div className="py-12 text-center text-xs text-slate-400 italic font-semibold">
                  Brak zdefiniowanych przerw lub miejsc dyżurów. Przejdź do zakładki "Dyżury", aby je dodać.
                </div>
              ) : (
                <div className="w-full h-72">
                  <ResponsiveContainer width="100%" height="100%">
                    <RechartsBarChart
                      data={breakDemandStats}
                      margin={{ top: 10, right: 10, left: -25, bottom: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                      <XAxis 
                        dataKey="shortName" 
                        tick={{ fill: '#64748b', fontSize: 10, fontWeight: 600 }}
                        axisLine={{ stroke: '#cbd5e1' }}
                        tickLine={false}
                      />
                      <YAxis 
                        tick={{ fill: '#64748b', fontSize: 10, fontWeight: 600 }}
                        axisLine={{ stroke: '#cbd5e1' }}
                        tickLine={false}
                        allowDecimals={false}
                      />
                      <Tooltip content={<CustomChartTooltip />} cursor={{ fill: '#f8fafc' }} />
                      <Legend 
                        verticalAlign="top" 
                        height={36} 
                        iconType="circle"
                        iconSize={8}
                        wrapperStyle={{ fontSize: 11, fontWeight: 700, color: '#334155' }}
                      />
                      <Bar 
                        dataKey="demand" 
                        name="Wymagane dyżury (zapotrzebowanie)" 
                        fill="#6366f1" 
                        radius={[4, 4, 0, 0]} 
                        maxBarSize={45}
                      />
                      <Bar 
                        dataKey="assigned" 
                        name="Obsadzone dyżury" 
                        fill="#10b981" 
                        radius={[4, 4, 0, 0]} 
                        maxBarSize={45}
                      />
                    </RechartsBarChart>
                  </ResponsiveContainer>
                </div>
              )}

              {/* Informative footer */}
              <div className="bg-blue-50/40 border border-blue-100 rounded-xl p-3 text-[10px] text-blue-800 leading-relaxed font-medium">
                💡 <strong>Wskazówka:</strong> Godziny szczytu ("szczyty słupków") pokazują przerwy o największym zagęszczeniu zajęć lekcyjnych na korytarzach szkolnych. Dopasuj liczbę dyżurów i obsadę w sekcji "Dyżury", aby zapewnić optymalne bezpieczeństwo uczniów w tych okresach.
              </div>
            </div>
            )}

            {/* WIDOK 3: KARTY NAUCZYCIELI I OKIENEK */}
            {teacherViewMode === 'cards' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            
            {/* Lesson Loads */}
            <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div>
                  <h3 className="text-xs font-black text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                    <span>Wymiar godzin lekcyjnych kadry</span>
                    {gapsStats.excessiveTeachersCount > 0 && (
                      <span className="bg-amber-100 text-amber-950 border border-amber-300 font-extrabold text-[10px] px-2 py-0.5 rounded-full flex items-center gap-1 shadow-xs">
                        ⚠️ {gapsStats.excessiveTeachersCount} kadry &gt;2h okienek
                      </span>
                    )}
                  </h3>
                  <p className="text-[10px] text-slate-400 font-bold uppercase mt-0.5">Pensum kontraktowe (maxHours) vs zaplanowane lekcje</p>
                </div>

                {/* Filter toggle */}
                <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg shrink-0">
                  <button
                    type="button"
                    onClick={() => setTeacherLoadFilter('all')}
                    className={`px-2.5 py-1 text-[10px] font-bold rounded-md transition ${
                      teacherLoadFilter === 'all'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-500 hover:text-slate-900'
                    }`}
                  >
                    Wszyscy ({teacherStats.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setTeacherLoadFilter('excessive_gaps')}
                    className={`px-2.5 py-1 text-[10px] font-black rounded-md transition flex items-center gap-1 ${
                      teacherLoadFilter === 'excessive_gaps'
                        ? 'bg-amber-500 text-white shadow-xs'
                        : 'text-amber-800 hover:bg-amber-100'
                    }`}
                  >
                    ⚠️ &gt;2h okienek ({gapsStats.excessiveTeachersCount})
                  </button>
                </div>
              </div>

              <div className="space-y-3 max-h-[480px] overflow-y-auto pr-2">
                {displayedTeacherLoadStats.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-400 font-medium bg-slate-50 rounded-xl">
                    {teacherLoadFilter === 'excessive_gaps'
                      ? 'Brak nauczycieli z ponad 2 godzinami okienek w planie pracy! Wzorcowy rozkład.'
                      : 'Brak nauczycieli w bazie danych.'}
                  </div>
                ) : (
                  displayedTeacherLoadStats.map(t => {
                    const hasExcessiveGaps = t.hasExcessiveGaps;
                    const gapInfo = t.gapInfo;

                    return (
                      <div 
                        key={t.id} 
                        className={`rounded-xl transition-all space-y-1.5 ${
                          hasExcessiveGaps 
                            ? 'bg-gradient-to-r from-amber-50/95 via-orange-50/40 to-amber-50/90 border-2 border-amber-400 p-3.5 shadow-xs ring-1 ring-amber-200' 
                            : 'p-3 bg-white border border-slate-150 hover:border-slate-300'
                        }`}
                      >
                        <div className="flex justify-between items-center text-xs">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-extrabold text-slate-900">
                              {t.last} {t.first} (<span className="font-mono text-blue-600 font-bold">{t.abbr}</span>)
                            </span>
                            {hasExcessiveGaps && (
                              <span 
                                className="bg-amber-100 text-amber-950 border border-amber-400 font-black text-[9.5px] px-2 py-0.5 rounded-md flex items-center gap-1 shadow-xs"
                                title={`Nauczyciel ma ${t.gapHours}h okienek w planie pracy (${gapInfo?.days.map(d => `${d.dayName.slice(0, 3)}: ${d.gapCount}h`).join(', ')})`}
                              >
                                <span>⚠️</span>
                                <span>{t.gapHours}h okienek w planie</span>
                              </span>
                            )}
                            {gapInfo && gapInfo.totalGapHours > 0 && gapInfo.totalGapHours <= 2 && (
                              <span 
                                className="text-slate-500 text-[9px] font-medium bg-slate-100 px-1.5 py-0.5 rounded"
                                title={`${gapInfo.totalGapHours}h okienek w tygodniu (w normie)`}
                              >
                                ☕ {gapInfo.totalGapHours}h okienek
                              </span>
                            )}
                            {gapInfo && gapInfo.totalGapHours === 0 && t.scheduled > 0 && (
                              <span className="text-emerald-700 text-[9px] font-bold bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded">
                                ✓ ciągły plan
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-1.5 font-mono text-[11px] shrink-0">
                            {t.scheduled === 0 ? (
                              <span className="text-slate-400">0h / {t.max}h</span>
                            ) : t.scheduled <= t.max ? (
                              <span className="font-bold text-emerald-700">{t.scheduled}h / {t.max}h</span>
                            ) : t.isOverloaded ? (
                              <span className="font-bold text-rose-600">{t.scheduled}h ({t.max}h + {t.overtime}h &gt;40h)</span>
                            ) : (
                              <span className="font-bold text-indigo-700">{t.scheduled}h ({t.max}h etat + {t.overtime}h nadg.)</span>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-3">
                          <div className="flex-1 bg-slate-100 h-2 rounded-full overflow-hidden">
                            <div 
                              className={`h-full rounded-full transition-all ${t.isOverloaded ? 'bg-rose-500' : t.hasOvertime ? 'bg-indigo-600' : t.ratio >= 100 ? 'bg-emerald-500' : 'bg-amber-500'}`} 
                              style={{ width: `${Math.min((t.scheduled / Math.max(t.max, 1)) * 100, 100)}%` }}
                            />
                          </div>
                          <span className={`text-[10px] font-black font-mono w-10 text-right ${t.isOverloaded ? 'text-rose-600' : t.hasOvertime ? 'text-indigo-700' : 'text-slate-500'}`}>
                            {t.ratio.toFixed(0)}%
                          </span>
                        </div>

                        {hasExcessiveGaps && (
                          <div className="flex items-center justify-between text-[10px] text-amber-900 bg-amber-100/70 border border-amber-200/80 rounded-lg px-2.5 py-1 mt-1">
                            <span className="truncate">
                              <strong>Rozkład okienek:</strong> {gapInfo?.days.map(d => `${d.dayName.slice(0, 3)}: lekcje [${d.missingHours.join(', ')}] (${d.gapCount}h)`).join(' · ')}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setActiveTab('gaps');
                                setTeacherGapFilter('excessive');
                              }}
                              className="text-amber-950 font-black underline hover:text-amber-900 shrink-0 ml-2 cursor-pointer"
                            >
                              Analizuj w okienkach &rarr;
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Duty Loads */}
            <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-4">
              <div>
                <h3 className="text-xs font-black text-slate-900 uppercase tracking-wider">Obciążenie dyżurami nauczycielskimi</h3>
                <p className="text-[10px] text-slate-400 font-bold uppercase mt-0.5">Rozkład dyżurów w minutach. Limit: {appState.dyzury.settings.maxMinutesPerTeacher || 60} min. na nauczyciela.</p>
              </div>

              <div className="space-y-4 max-h-[480px] overflow-y-auto pr-2 divide-y divide-slate-100">
                {teacherDutiesStats.map(t => {
                  const percent = t.limit > 0 ? (t.dutiesMinutes / t.limit) * 100 : 0;
                  return (
                    <div key={t.id} className="pt-3 first:pt-0 space-y-1.5">
                      <div className="flex justify-between items-center text-xs">
                        <span className="font-extrabold text-slate-900">{t.last} {t.first} (<span className="font-mono text-purple-600 font-bold">{t.abbr}</span>)</span>
                        <div className="flex items-center gap-1 font-mono">
                          <span className={`font-bold ${t.isOverLimit ? 'text-amber-600' : 'text-slate-900'}`}>{t.dutiesMinutes} min.</span>
                          <span className="text-slate-300">/</span>
                          <span className="text-slate-400">{t.limit} min.</span>
                          <span className="text-[10px] text-slate-400">({t.dutiesCount} dyż.)</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-3">
                        <div className="flex-1 bg-slate-100 h-2 rounded-full overflow-hidden">
                          <div 
                            className={`h-full rounded-full transition-all ${t.isOverLimit ? 'bg-amber-500' : 'bg-purple-500'}`} 
                            style={{ width: `${Math.min(percent, 100)}%` }}
                          />
                        </div>
                        <span className={`text-[10px] font-black font-mono w-10 text-right ${t.isOverLimit ? 'text-amber-600 font-extrabold' : 'text-slate-500'}`}>
                          {percent.toFixed(0)}%
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

          </div>
          )}
        </div>
        )}

        {/* ======================= TAB: ROOMS CONTENT ======================= */}
        {activeTab === 'rooms' && (
          <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-4">
            <div>
              <h3 className="text-xs font-black text-slate-900 uppercase tracking-wider">Poziom eksploatacji gabinetów szkolnych</h3>
              <p className="text-[10px] text-slate-400 font-bold uppercase mt-0.5">Wskaźnik wykorzystania sal oparty na 5-dniowej puli godzin lekcyjnych</p>
            </div>

            {roomStats.length === 0 ? (
              <p className="text-xs text-slate-400 py-8 text-center">Brak zdefiniowanych sal dla celów diagnostycznych.</p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {roomStats.map(room => {
                  return (
                    <div key={room.id} className="border border-slate-200 rounded-xl p-4 bg-slate-50/50 hover:bg-slate-50 transition flex flex-col justify-between space-y-3">
                      <div>
                        <div className="flex justify-between items-start">
                          <span className="bg-slate-900 text-white font-mono text-[10.5px] font-black px-2 py-0.5 rounded">
                            Sala {room.name}
                          </span>
                          <span className="text-[9px] text-slate-400 font-bold uppercase">
                            {room.desc || 'Sala lekcyjna'}
                          </span>
                        </div>
                        <div className="mt-3 text-xs flex justify-between items-center">
                          <span className="text-slate-500 font-medium">Użycie tygodniowe:</span>
                          <span className="font-extrabold text-slate-950 font-mono">{room.scheduledHours} / {room.capacityMax} godz.</span>
                        </div>
                      </div>

                      <div className="space-y-1">
                        <div className="flex justify-between text-[9px] text-slate-400 font-bold">
                          <span>Wskaźnik obłożenia:</span>
                          <span className={room.ratio > 80 ? 'text-amber-600' : 'text-slate-600'}>{room.ratio.toFixed(1)}%</span>
                        </div>
                        <div className="w-full bg-slate-200 h-1.5 rounded-full overflow-hidden">
                          <div 
                            className={`h-full rounded-full transition-all ${room.ratio > 80 ? 'bg-amber-500' : room.ratio > 40 ? 'bg-blue-600' : 'bg-slate-400'}`} 
                            style={{ width: `${room.ratio}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ======================= TAB: GAPS CONTENT ======================= */}
        {activeTab === 'gaps' && (
          <div className="space-y-6">
            {/* Executive Highlight Banner for Teachers with >2h gaps */}
            {gapsStats.excessiveTeachersCount > 0 && (
              <div className="bg-gradient-to-r from-amber-50 via-orange-50/60 to-amber-50 border-2 border-amber-400 rounded-2xl p-5 shadow-sm space-y-3 ring-1 ring-amber-200">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-amber-200/80 pb-3">
                  <div className="flex items-center gap-2.5">
                    <div className="p-2 bg-amber-500 text-white rounded-xl shadow-xs shrink-0">
                      <AlertTriangle size={18} />
                    </div>
                    <div>
                      <h3 className="text-sm font-black text-amber-950 uppercase tracking-wider flex items-center gap-2 flex-wrap">
                        <span>Wykryto {gapsStats.excessiveTeachersCount} nauczycieli z ponad 2h okienek w planie pracy</span>
                      </h3>
                      <p className="text-[11px] text-amber-800 font-medium">
                        Zgodnie z zasadami higieny pracy i ergonomii planu lekcji, nauczyciele z przestojami powyżej 2 godzin tygodniowo zostali specjalnie wyróżnieni.
                      </p>
                    </div>
                  </div>
                  <span className="self-start sm:self-auto bg-amber-200 text-amber-950 font-mono font-black text-xs px-3 py-1 rounded-lg border border-amber-400 shrink-0">
                    Wymaga optymalizacji
                  </span>
                </div>

                {/* Quick teacher cards */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 pt-1">
                  {gapsStats.excessiveTeachers.map(t => (
                    <div 
                      key={t.teacherId}
                      className="bg-white/95 border border-amber-300 hover:border-amber-400 rounded-xl p-3 text-xs shadow-xs space-y-1.5 transition"
                    >
                      <div className="flex items-center justify-between font-extrabold text-slate-900">
                        <span className="truncate">{t.teacherName}</span>
                        <span className="bg-amber-100 text-amber-950 border border-amber-300 font-black text-[10px] px-2 py-0.5 rounded-md shrink-0 ml-1">
                          ⚠️ {t.totalGapHours}h okienek
                        </span>
                      </div>
                      <div className="text-[10px] text-slate-600 flex flex-wrap gap-1">
                        {t.days.map(d => (
                          <span key={d.dayIdx} className="bg-amber-50 border border-amber-200/80 px-1.5 py-0.5 rounded font-medium text-amber-900">
                            {d.dayName.slice(0, 3)}: lekcje [{d.missingHours.join(', ')}] ({d.gapCount}h)
                          </span>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              
              {/* Class Timetable gaps */}
              <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-4">
                <div className="flex items-center gap-2">
                  <div className="p-1.5 bg-amber-100 text-amber-700 rounded-lg shrink-0">
                    <AlertTriangle size={16} />
                  </div>
                  <div>
                    <h3 className="text-xs font-black text-slate-900 uppercase tracking-wider">Okienka Lekcyjne Oddziałów (Klasy)</h3>
                    <p className="text-[10px] text-slate-400 font-bold uppercase mt-0.5">Wykryto {gapsStats.classGaps.length} pustych slotów lekcyjnych rozdzielających lekcje</p>
                  </div>
                </div>

                {gapsStats.classGaps.length === 0 ? (
                  <div className="p-8 text-center rounded-xl bg-emerald-50 text-emerald-800 text-xs font-bold border-l-4 border-emerald-500">
                    Wszystkie klasy mają ciągłe plany lekcji! Brak wykrytych okienek. Perfect!
                  </div>
                ) : (
                  <div className="space-y-2.5 max-h-[440px] overflow-y-auto pr-2">
                    {gapsStats.classGaps.map((gap, gIdx) => (
                      <div key={gIdx} className="bg-slate-50 border border-slate-200 p-3 rounded-xl text-xs hover:bg-slate-100 transition space-y-1">
                        <div className="flex justify-between font-bold text-slate-800">
                          <span>Klasa {gap.className}</span>
                          <span className="text-amber-700 font-black">{gap.dayName}</span>
                        </div>
                        <p className="text-[11px] text-slate-500">
                          Bariera wolnego czasu na lekcjach oznaczonych numerami:{' '}
                          <strong className="text-slate-900 font-mono">
                            {gap.missingHours.join(', ')}
                          </strong>
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Teacher gaps */}
              <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
                  <div className="flex items-center gap-2">
                    <div className="p-1.5 bg-amber-100 text-amber-700 rounded-lg shrink-0">
                      <Clock size={16} />
                    </div>
                    <div>
                      <h3 className="text-xs font-black text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                        <span>Okienka Lekcyjne Nauczycieli</span>
                        {gapsStats.excessiveTeachersCount > 0 && (
                          <span className="bg-amber-100 text-amber-950 border border-amber-300 font-extrabold text-[9.5px] px-2 py-0.5 rounded-full">
                            ⚠️ {gapsStats.excessiveTeachersCount} &gt;2h
                          </span>
                        )}
                      </h3>
                      <p className="text-[10px] text-slate-400 font-bold uppercase mt-0.5">
                        Wykryto {gapsStats.teacherGaps.length} przestojów między lekcjami w ciągu dnia
                      </p>
                    </div>
                  </div>

                  {/* Filter toggle */}
                  <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg shrink-0">
                    <button
                      type="button"
                      onClick={() => setTeacherGapFilter('all')}
                      className={`px-2.5 py-1 text-[10px] font-bold rounded-md transition ${
                        teacherGapFilter === 'all'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-500 hover:text-slate-900'
                      }`}
                    >
                      Wszystkie ({gapsStats.teacherGaps.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setTeacherGapFilter('excessive')}
                      className={`px-2.5 py-1 text-[10px] font-black rounded-md transition flex items-center gap-1 ${
                        teacherGapFilter === 'excessive'
                          ? 'bg-amber-500 text-white shadow-xs'
                          : 'text-amber-800 hover:bg-amber-100'
                      }`}
                    >
                      ⚠️ &gt;2h ({gapsStats.excessiveTeachersCount})
                    </button>
                  </div>
                </div>

                {gapsStats.teacherGaps.length === 0 ? (
                  <div className="p-8 text-center rounded-xl bg-emerald-50 text-emerald-800 text-xs font-bold border-l-4 border-emerald-500">
                    Nauczyciele mają ciągłe i zwięzłe plany lekcji! Brak okienek przestojowych.
                  </div>
                ) : displayedTeacherGaps.length === 0 ? (
                  <div className="p-8 text-center rounded-xl bg-slate-50 text-slate-600 text-xs font-medium">
                    Brak pozycji spełniających wybrany filtr.
                  </div>
                ) : (
                  <div className="space-y-3 max-h-[440px] overflow-y-auto pr-2">
                    {displayedTeacherGaps.map((gap, gIdx) => {
                      const isExcessive = gap.hasExcessiveGaps;
                      return (
                        <div 
                          key={gIdx} 
                          className={`p-3.5 rounded-xl text-xs transition-all space-y-2 ${
                            isExcessive 
                              ? 'bg-gradient-to-r from-amber-50 via-orange-50/60 to-amber-50/90 border-2 border-amber-400 shadow-xs ring-1 ring-amber-300/60' 
                              : 'bg-slate-50 border border-slate-200 hover:bg-slate-100/80'
                          }`}
                        >
                          <div className="flex justify-between items-start gap-2">
                            <div className="space-y-0.5">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-black text-slate-900 text-xs">{gap.teacherName}</span>
                                {isExcessive ? (
                                  <span className="bg-amber-100 text-amber-950 border border-amber-300 font-extrabold text-[9.5px] px-2 py-0.5 rounded-full flex items-center gap-1 shadow-xs">
                                    <span>⚠️</span>
                                    <span>&gt;2h okienek (łącznie {gap.teacherTotalGaps}h w planie)</span>
                                  </span>
                                ) : (
                                  <span className="text-slate-500 text-[9px] font-semibold bg-slate-200/70 px-1.5 py-0.5 rounded">
                                    w normie (łącznie {gap.teacherTotalGaps}h)
                                  </span>
                                )}
                              </div>
                              <p className="text-[10px] text-slate-500">
                                Dzień tygodnia: <span className="font-bold text-slate-800">{gap.dayName}</span> • Długość okienka w tym dniu: <strong className="font-mono text-slate-900">{gap.gapCount}h</strong>
                              </p>
                            </div>

                            <span className={`px-2 py-0.5 rounded font-black font-mono text-[10px] shrink-0 ${
                              isExcessive 
                                ? 'bg-amber-200 text-amber-950 border border-amber-300' 
                                : 'bg-purple-100 text-purple-700'
                            }`}>
                              {gap.dayName}
                            </span>
                          </div>

                          <div className="flex items-center gap-2 pt-1 border-t border-slate-200/60">
                            <span className="text-[10.5px] text-slate-600 font-medium shrink-0">
                              Puste godziny lekcyjne:
                            </span>
                            <div className="flex flex-wrap gap-1.5">
                              {gap.missingHours.map(hourNum => (
                                <span 
                                  key={hourNum} 
                                  className={`font-mono font-black text-xs px-2 py-0.5 rounded shadow-xs ${
                                    isExcessive 
                                      ? 'bg-amber-500 text-white ring-1 ring-amber-600/30' 
                                      : 'bg-slate-700 text-white'
                                  }`}
                                >
                                  lekcja #{hourNum}
                                </span>
                              ))}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

            </div>
          </div>
        )}

        {/* ======================= TAB: HISTORY LOG CONTENT ======================= */}
        {activeTab === 'history' && (
          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-6 shadow-sm space-y-6">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 pb-5 select-none">
              <div>
                <h3 className="text-sm font-black text-slate-900 uppercase tracking-wider flex items-center gap-2">
                  <History size={18} className="text-indigo-650 animate-spin-slow" />
                  Wizualny Panel Historii Zmian
                </h3>
                <p className="text-xs text-slate-550 mt-0.5 font-medium">
                  Pełny podgląd działań użytkownika, operacji cofania (Undo), importu oraz punktów przywracania stanu bazy lekcyjnej.
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                {errorLogs.length > 0 && (
                  <button
                    type="button"
                    onClick={async () => {
                      if (await requestConfirm({
                        title: 'Wyczyść logi błędów',
                        message: 'Czy na pewno chcesz bezpowrotnie wyczyścić wszystkie logi błędów systemowych z pamięci przeglądarki?',
                        confirmLabel: 'Wyczyść logi',
                        tone: 'danger',
                      })) {
                        await removeStorageItem(STORAGE_KEYS.ERROR_LOGS);
                        setErrorLogs([]);
                      }
                    }}
                    className="flex items-center gap-1.5 px-4 py-2 bg-rose-50 hover:bg-rose-100 text-rose-650 font-black border border-rose-200 hover:border-rose-300 rounded-xl text-[11px] uppercase tracking-wider cursor-pointer transition shadow-xs"
                    id="clear-system-error-logs-btn"
                  >
                    <ShieldAlert size={13} className="text-rose-600" />
                    Usuń błędy systemowe ({errorLogs.length})
                  </button>
                )}

                {historyLogs.length > 0 && (
                  <button
                    type="button"
                    onClick={async () => {
                      if (await requestConfirm({
                        title: 'Wyczyść dziennik zdarzeń',
                        message: 'Czy na pewno chcesz bezpowrotnie wyczyścić cały dziennik zdarzeń?',
                        confirmLabel: 'Wyczyść dziennik',
                        tone: 'danger',
                      })) {
                        onClearHistoryLogs?.();
                      }
                    }}
                    className="flex items-center gap-1.5 px-4 py-2 bg-red-50 hover:bg-red-100 text-red-650 font-black border border-red-200 hover:border-red-300 rounded-xl text-[11px] uppercase tracking-wider cursor-pointer transition shadow-xs"
                    id="clear-history-logs-btn"
                  >
                    <Trash2 size={13} className="text-red-600" />
                    Wyczyść dziennik
                  </button>
                )}
              </div>
            </div>

            {/* QUICK STATS CARDS (Interactive filters) */}
            <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
              {/* Card 1: ALL */}
              <button
                type="button"
                onClick={() => setLogFilterType('all')}
                className={`p-4 rounded-xl border text-left transition duration-200 flex flex-col justify-between h-24 ${
                  logFilterType === 'all'
                    ? 'bg-indigo-600 text-white border-indigo-700 shadow-sm'
                    : 'bg-white text-slate-900 border-slate-200 hover:border-indigo-300 hover:bg-slate-50/50'
                }`}
              >
                <div className="flex items-center justify-between w-full">
                  <span className={`text-[10px] font-black uppercase tracking-wider ${logFilterType === 'all' ? 'text-indigo-100' : 'text-slate-450'}`}>
                    Wszystkie zdarzenia
                  </span>
                  <History size={16} className={logFilterType === 'all' ? 'text-indigo-200' : 'text-indigo-650'} />
                </div>
                <span className="text-2xl font-black mt-2 leading-none">{historyStats.total}</span>
              </button>

              {/* Card 2: UNDO / REDO */}
              <button
                type="button"
                onClick={() => setLogFilterType('undo')}
                className={`p-4 rounded-xl border text-left transition duration-200 flex flex-col justify-between h-24 ${
                  logFilterType === 'undo' || logFilterType === 'redo'
                    ? 'bg-slate-800 text-white border-slate-900 shadow-sm'
                    : 'bg-white text-slate-900 border-slate-200 hover:border-slate-400 hover:bg-slate-50/50'
                }`}
              >
                <div className="flex items-center justify-between w-full">
                  <span className={`text-[10px] font-black uppercase tracking-wider ${logFilterType === 'undo' || logFilterType === 'redo' ? 'text-slate-350' : 'text-slate-450'}`}>
                    Operacje Cofnij
                  </span>
                  <Undo2 size={16} className={logFilterType === 'undo' || logFilterType === 'redo' ? 'text-slate-200' : 'text-slate-550'} />
                </div>
                <span className="text-2xl font-black mt-2 leading-none">{historyStats.undoRedo}</span>
              </button>

              {/* Card 3: SNAPSHOTS */}
              <button
                type="button"
                onClick={() => setLogFilterType('snapshot_create')}
                className={`p-4 rounded-xl border text-left transition duration-200 flex flex-col justify-between h-24 ${
                  logFilterType === 'snapshot_create' || logFilterType === 'snapshot_delete' || logFilterType === 'restore'
                    ? 'bg-emerald-600 text-white border-emerald-700 shadow-sm'
                    : 'bg-white text-slate-900 border-slate-200 hover:border-emerald-300 hover:bg-slate-50/50'
                }`}
              >
                <div className="flex items-center justify-between w-full">
                  <span className={`text-[10px] font-black uppercase tracking-wider ${logFilterType === 'snapshot_create' || logFilterType === 'snapshot_delete' || logFilterType === 'restore' ? 'text-emerald-100' : 'text-slate-400'}`}>
                    Kopie i Migawki
                  </span>
                  <Camera size={16} className={logFilterType === 'snapshot_create' || logFilterType === 'snapshot_delete' || logFilterType === 'restore' ? 'text-emerald-200' : 'text-emerald-600'} />
                </div>
                <span className="text-2xl font-black mt-2 leading-none">{historyStats.snapshots}</span>
              </button>

              {/* Card 4: IMPORTS */}
              <button
                type="button"
                onClick={() => setLogFilterType('import')}
                className={`p-4 rounded-xl border text-left transition duration-200 flex flex-col justify-between h-24 ${
                  logFilterType === 'import'
                    ? 'bg-blue-600 text-white border-blue-700 shadow-sm'
                    : 'bg-white text-slate-900 border-slate-200 hover:border-blue-300 hover:bg-slate-50/50'
                }`}
              >
                <div className="flex items-center justify-between w-full">
                  <span className={`text-[10px] font-black uppercase tracking-wider ${logFilterType === 'import' ? 'text-blue-100' : 'text-slate-400'}`}>
                    Importy i Pliki
                  </span>
                  <Upload size={16} className={logFilterType === 'import' ? 'text-blue-200' : 'text-blue-600'} />
                </div>
                <span className="text-2xl font-black mt-2 leading-none">{historyStats.imports}</span>
              </button>

              {/* Card 5: OTHER / RESETS */}
              <button
                type="button"
                onClick={() => setLogFilterType('reset')}
                className={`p-4 rounded-xl border text-left transition duration-200 flex flex-col justify-between h-24 col-span-2 lg:col-span-1 ${
                  logFilterType === 'reset'
                    ? 'bg-red-600 text-white border-red-700 shadow-sm'
                    : 'bg-white text-slate-900 border-slate-200 hover:border-red-300 hover:bg-slate-50/50'
                }`}
              >
                <div className="flex items-center justify-between w-full">
                  <span className={`text-[10px] font-black uppercase tracking-wider ${logFilterType === 'reset' ? 'text-red-100' : 'text-slate-400'}`}>
                    Resety i Inne
                  </span>
                  <RefreshCw size={16} className={logFilterType === 'reset' ? 'text-red-200' : 'text-red-500'} />
                </div>
                <span className="text-2xl font-black mt-2 leading-none">{historyStats.resets + historyStats.others}</span>
              </button>
            </div>

            {/* Filter Bar with Search Input & Dropdown */}
            <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col md:flex-row items-center gap-3 shadow-xs">
              <div className="relative flex-1 w-full">
                <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={logSearch}
                  onChange={e => setLogSearch(e.target.value)}
                  placeholder="Wyszukaj w dzienniku zmian (np. 'sala', 'nauczyciel', 'cofnięto')..."
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2 pl-9 pr-4 text-xs font-semibold text-slate-800 placeholder-slate-400 focus:outline-hidden focus:ring-2 focus:ring-indigo-550/10 focus:border-indigo-500 transition"
                />
              </div>

              <div className="w-full md:w-64 shrink-0 flex items-center gap-2">
                <span className="text-[10px] font-bold text-slate-400 uppercase select-none whitespace-nowrap">Typ:</span>
                <select
                  value={logFilterType}
                  onChange={e => setLogFilterType(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2 px-3 text-xs font-bold text-slate-700 outline-none focus:ring-2 focus:ring-indigo-550/10 focus:border-indigo-500 cursor-pointer transition"
                >
                  <option value="all">Wszystkie kategorie</option>
                  <option value="restore">Przywracanie stanu (Restore)</option>
                  <option value="import">Import planu / plików</option>
                  <option value="reset">Resety konfiguracji</option>
                  <option value="snapshot_create">Tworzenie snapshotów</option>
                  <option value="snapshot_delete">Usuwanie snapshotów</option>
                  <option value="undo">Cofanie zmian (Undo)</option>
                  <option value="redo">Ponawianie zmian (Redo)</option>
                  <option value="other">Inne operacje</option>
                </select>
              </div>
            </div>

            {/* List area with vertical timeline line */}
            {filteredLogs.length === 0 ? (
              <div className="bg-white py-16 border border-slate-200 rounded-2xl flex flex-col items-center justify-center text-center p-6 shadow-sm">
                <div className="p-4 bg-slate-100 rounded-full mb-3 text-slate-400">
                  <History size={36} />
                </div>
                <p className="text-sm text-slate-700 font-bold">Brak wpisów dla wybranej kategorii</p>
                <p className="text-xs text-slate-450 mt-1 max-w-md">
                  Wykonaj jakąś operację (np. edycja dyżuru, cofanie zmian, utworzenie snapshotu) lub zmień filtry wyszukiwania powyżej.
                </p>
                {(logSearch || logFilterType !== 'all') && (
                  <button
                    type="button"
                    onClick={() => {
                      setLogSearch('');
                      setLogFilterType('all');
                    }}
                    className="mt-4 px-4 py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold text-xs rounded-xl border border-indigo-200 transition"
                  >
                    Resetuj filtry
                  </button>
                )}
              </div>
            ) : (
            <div className="relative pl-3 md:pl-8 space-y-4 max-h-[500px] overflow-y-auto pr-2 scrollbar-thin">
                {/* Vertical timeline track line */}
                <div className="absolute left-[19px] md:left-[39px] top-4 bottom-4 w-[2px] bg-indigo-100 border-dashed border-l border-indigo-200/60 select-none pointer-events-none" />

                {filteredLogs.map((log, index) => {
                  const meta = getLogIconAndColor(log.actionType);
                  const logDate = new Date(log.timestamp);
                  return (
                    <div 
                      key={log.id} 
                      className="relative flex items-start gap-4 group animate-fade-in"
                    >
                      {/* Timeline dot / icon badge container */}
                      <div className="relative z-10 shrink-0 select-none">
                        <div className={`p-2.5 rounded-full ${meta.bg} border-2 border-white shadow-xs transition-transform duration-250 group-hover:scale-110 flex items-center justify-center w-9 h-9 md:w-10 md:h-10`}>
                          {meta.icon}
                        </div>
                        {/* Sequence indicator */}
                        <span className="absolute -bottom-1 -right-1 bg-slate-800 text-white text-[7.5px] font-mono px-1 rounded-full border border-white font-extrabold shadow-xs">
                          {filteredLogs.length - index}
                        </span>
                      </div>

                      {/* Timeline Content card */}
                      <div className="flex-1 bg-white border border-slate-200 hover:border-indigo-200 rounded-xl p-4 shadow-xs hover:shadow-sm transition-all duration-200 hover:-translate-y-0.5 space-y-2">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-50 pb-2">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-extrabold text-xs text-slate-900 leading-tight">
                              {log.description}
                            </span>
                          </div>
                          
                          {/* Beautiful Date & Time Badge */}
                          <div className="text-[10px] text-slate-400 font-bold font-mono bg-slate-50 border border-slate-150 px-2 py-0.5 rounded-md flex items-center gap-1 shrink-0">
                            <Clock size={10} className="text-slate-400" />
                            {logDate.toLocaleDateString('pl-PL')} o {logDate.toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                          </div>
                        </div>

                        {log.details && (
                          <div className="text-[11px] text-slate-500 font-semibold leading-relaxed bg-slate-50 border border-slate-150 rounded-lg p-2.5 font-mono overflow-x-auto whitespace-pre-wrap max-h-32 scrollbar-thin">
                            {log.details}
                          </div>
                        )}

                        <div className="flex items-center justify-between pt-1">
                          <span className="text-[9px] text-slate-400 font-bold uppercase tracking-wider select-none">
                            ID: <span className="font-mono text-slate-500">{log.id.slice(0, 8)}...</span>
                          </span>
                          
                          {/* Right tag badge */}
                          <span className={`font-mono font-black text-[8px] uppercase tracking-wider px-2 py-0.5 rounded border ${meta.badgeBg} select-none`}>
                            {meta.text}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ======================= TAB: ERROR LOG CONTENT ======================= */}
        {activeTab === 'errors' && (
          <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-6">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-100 pb-4 select-none">
              <div>
                <h3 className="text-xs font-black text-slate-900 uppercase tracking-wider flex items-center gap-1.5 font-sans">
                  <ShieldAlert size={15} className="text-red-500 animate-pulse" />
                  Dziennik Diagnostyki i Błędów Programu
                </h3>
                <p className="text-[10px] text-slate-400 font-bold uppercase mt-0.5 font-sans">
                  Automatyczne przechwytywanie błędów działania aplikacji, instalacji i trybu offline (Zgodne z RODO/GDPR)
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  onClick={handleExportErrorLogs}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl text-[10.5px] uppercase tracking-wide cursor-pointer transition select-none shadow-xs"
                >
                  <Upload size={12} className="rotate-180" />
                  Eksportuj bezpieczny log
                </button>

                {errorLogs.length > 0 && (
                  <button
                    onClick={async () => {
                      if (await requestConfirm({
                        title: 'Wyczyść dziennik błędów',
                        message: 'Czy na pewno chcesz bezpowrotnie wyczyścić cały dziennik błędów diagnostycznych?',
                        confirmLabel: 'Wyczyść błędy',
                        tone: 'danger',
                      })) {
                        await removeStorageItem(STORAGE_KEYS.ERROR_LOGS);
                        setErrorLogs([]);
                      }
                    }}
                    className="flex items-center gap-1.5 px-3 py-1.5 bg-red-50 hover:bg-red-100 text-red-650 font-bold border border-red-200 hover:border-red-300 rounded-xl text-[10.5px] uppercase tracking-wide cursor-pointer transition select-none"
                  >
                    <Trash2 size={12} />
                    Wyczyść błędy
                  </button>
                )}

                <button
                  onClick={() => {
                    try {
                      throw new Error("Testowy błąd wygenerowany ręcznie przez użytkownika w celach diagnostycznych.");
                    } catch (e: unknown) {
                      const err = e instanceof Error ? e : new Error(String(e));
                      const win = window as unknown as { __addAppError?: (msg: string, stack?: string, type?: string) => void };
                      if (win.__addAppError) {
                        win.__addAppError(err.message, err.stack, 'manual');
                      }
                    }
                  }}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-50 hover:bg-slate-100 text-slate-650 font-bold border border-slate-200 hover:border-slate-300 rounded-xl text-[10.5px] uppercase tracking-wide cursor-pointer transition select-none"
                >
                  <Activity size={12} />
                  Generuj błąd testowy
                </button>
              </div>
            </div>

            {/* GDPR / Compliance notice */}
            <div className="bg-emerald-50/60 border border-emerald-200 rounded-xl p-4 flex items-start gap-3 font-sans">
              <Shield className="text-emerald-700 shrink-0 mt-0.5" size={16} />
              <div className="space-y-0.5">
                <h4 className="text-[11px] font-bold text-emerald-900 uppercase">Pełna ochrona danych osobowych (RODO/GDPR)</h4>
                <p className="text-[10.5px] text-emerald-800 leading-relaxed">
                  Log diagnostyczny nie zapisuje ani nie eksportuje żadnych danych wprowadzonych przez Ciebie do bazy programu. Nazwy szkół, nazwiska nauczycieli, nazwy klas i sal są całkowicie pomijane. Eksport zawiera wyłącznie numeryczne statystyki rozmiaru bazy danych, informacje o Twojej przeglądarce, rozdzielczości ekranu (przydatne do diagnozy orientacji pion/poziom) oraz komunikaty techniczne błędów systemowych.
                </p>
              </div>
            </div>

            {/* Diagnostics Stats grid */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 bg-slate-50 border border-slate-200 rounded-xl p-4 font-sans">
              <div>
                <span className="text-[9px] text-slate-400 font-bold block uppercase">Przeglądarka i System</span>
                <span className="text-[11px] font-bold text-slate-800 truncate block mt-0.5" title={navigator.userAgent}>
                  {navigator.userAgent.includes("Chrome") && !navigator.userAgent.includes("Edg") ? "Chrome / Chromium" : 
                   navigator.userAgent.includes("Firefox") ? "Firefox" : 
                   navigator.userAgent.includes("Safari") && !navigator.userAgent.includes("Chrome") ? "Safari" : "Inna (np. Brave / Vivaldi)"}
                </span>
              </div>
              <div>
                <span className="text-[9px] text-slate-400 font-bold block uppercase">Ekran i Orientacja</span>
                <span className="text-[11px] font-bold text-slate-800 block mt-0.5 font-mono">
                  {window.screen.width}x{window.screen.height} ({window.screen.orientation ? window.screen.orientation.type : 'nieznana'})
                </span>
              </div>
              <div>
                <span className="text-[9px] text-slate-400 font-bold block uppercase">Rozmiar danych w pamięci</span>
                <span className="text-[11px] font-bold text-slate-800 block mt-0.5 font-mono">
                  {formatBytes(getStorageSize())}
                </span>
              </div>
              <div>
                <span className="text-[9px] text-slate-400 font-bold block uppercase">Status sieci / PWA</span>
                <span className="text-[11px] font-bold text-slate-800 block mt-0.5">
                  {navigator.onLine ? "🌐 Online" : "📴 Offline"} ({window.matchMedia('(display-mode: standalone)').matches ? "Aplikacja PWA" : "Przeglądarka"})
                </span>
              </div>
            </div>

            {/* Error logs list */}
            <div className="space-y-3 font-sans">
              <h4 className="text-[11px] font-black text-slate-700 uppercase tracking-wide">
                Zarejestrowane Błędy ({errorLogs.length})
              </h4>

              {errorLogs.length === 0 ? (
                <div className="py-12 border-2 border-dashed border-slate-200 rounded-2xl flex flex-col items-center justify-center text-center">
                  <CheckCircle className="text-emerald-500 mb-2" />
                  <p className="text-xs text-slate-500 font-bold select-none">Brak zarejestrowanych błędów systemowych!</p>
                  <p className="text-[10px] text-slate-400 font-semibold uppercase mt-1 text-center px-4">Aplikacja działa stabilnie. Kliknij przycisk „Generuj błąd testowy”, aby sprawdzić logowanie.</p>
                </div>
              ) : (
                <div className="space-y-3 max-h-[500px] overflow-y-auto pr-1">
                  {errorLogs.map(err => {
                    const errDate = new Date(err.timestamp);
                    const isSW = err.type === 'sw';
                    const isManual = err.type === 'manual';
                    const isPromise = err.type === 'promise';
                    return (
                      <div 
                        key={err.id} 
                        className="border border-red-200/80 bg-red-50/10 hover:bg-red-50/20 p-4 rounded-xl space-y-3 transition text-left"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className={`font-mono font-bold text-[9px] uppercase tracking-wider px-2 py-0.5 rounded border ${
                                isSW ? "bg-purple-100 text-purple-750 border-purple-200" :
                                isManual ? "bg-blue-100 text-blue-750 border-blue-200" :
                                isPromise ? "bg-amber-100 text-amber-800 border-amber-200" :
                                "bg-red-100 text-red-800 border-red-200"
                              }`}>
                                {isSW ? "Service Worker" : isManual ? "Ręczny test" : isPromise ? "Promise Rejection" : "Krytyczny JS"}
                              </span>
                              <span className="text-xs font-black text-slate-900 leading-snug break-all">
                                {err.message}
                              </span>
                            </div>
                            <p className="text-[10px] text-slate-400 font-medium break-all mt-1">
                              URL: <span className="font-mono">{err.url}</span>
                            </p>
                          </div>

                          <div className="text-[10px] text-slate-400 font-semibold font-mono flex items-center gap-1 shrink-0 whitespace-nowrap">
                            <Clock size={10} />
                            {errDate.toLocaleDateString('pl-PL')} o {errDate.toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                          </div>
                        </div>

                        {err.stack && (
                          <details className="group border border-slate-200 rounded-lg overflow-hidden">
                            <summary className="bg-slate-50 hover:bg-slate-100 px-3 py-1.5 text-[10px] font-bold text-slate-600 cursor-pointer select-none transition flex items-center justify-between">
                              <span>Pokaż stos wywołań (Stack trace)</span>
                              <span className="transition-transform duration-200 group-open:rotate-180">▼</span>
                            </summary>
                            <div className="bg-slate-900 text-slate-300 p-3 text-[10.5px] font-mono leading-relaxed overflow-x-auto max-h-60 border-t border-slate-200 whitespace-pre">
                              {err.stack}
                            </div>
                          </details>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

      </div>
    </div>
  );
}
