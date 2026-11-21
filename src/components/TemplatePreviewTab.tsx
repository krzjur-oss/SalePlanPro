import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle,
  Link2,
  Search,
  Settings,
  Table2,
} from 'lucide-react';
import {
  SchoolStructureTemplate,
  SchoolStructureTemplateContents,
} from '../types';
import {
  TemplateDependencyAnalysis,
  TemplateSelectedItemIds,
} from '../utils/structureTemplate';

type PreviewCategoryKey =
  | 'all'
  | 'classes'
  | 'teachers'
  | 'rooms'
  | 'subjects'
  | 'dutySpots'
  | 'schoolGroups'
  | 'specialStudents'
  | 'supportStaff'
  | 'homerooms'
  | 'assignments'
  | 'settings';

interface PreviewTableRow {
  rowKey: string;
  category: Exclude<PreviewCategoryKey, 'all' | 'settings'>;
  categoryLabel: string;
  selectionField: keyof TemplateSelectedItemIds;
  itemId: string;
  name: string;
  details: string;
  isSelected: boolean;
  impactText?: string;
}

interface TemplatePreviewTabProps {
  template: SchoolStructureTemplate;
  templateContents: Required<SchoolStructureTemplateContents>;
  applyOptions: SchoolStructureTemplateContents;
  selectedIds: TemplateSelectedItemIds;
  dependencyAnalysis: TemplateDependencyAnalysis;
  onChangeSelectedIds: (next: TemplateSelectedItemIds) => void;
  onResolveMissingDependencies: () => void;
  onBackToBrowse: () => void;
  onPrepareApplyFromPreview: () => void;
  targetYear: string;
}

const PREVIEW_CATEGORY_LABELS: Record<PreviewCategoryKey, string> = {
  all: 'Wszystkie elementy',
  classes: 'Klasy',
  teachers: 'Nauczyciele',
  rooms: 'Sale',
  subjects: 'Przedmioty',
  dutySpots: 'Miejsca dyżurów',
  schoolGroups: 'Grupy szkolne',
  specialStudents: 'Uczniowie SPE',
  supportStaff: 'Personel niepedagogiczny',
  homerooms: 'Gabinety domowe',
  assignments: 'Przydziały lekcji',
  settings: 'Ustawienia i konfiguracja',
};

export const TemplatePreviewTab: React.FC<TemplatePreviewTabProps> = ({
  template,
  templateContents,
  applyOptions,
  selectedIds,
  dependencyAnalysis,
  onChangeSelectedIds,
  onResolveMissingDependencies,
  onBackToBrowse,
  onPrepareApplyFromPreview,
  targetYear,
}) => {
  const [categoryFilter, setCategoryFilter] = useState<PreviewCategoryKey>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const s = template.structure;

  const impactLookup = useMemo(() => {
    const map = new Map<string, string>();
    dependencyAnalysis.removalImpacts.forEach((imp) => {
      map.set(`${imp.category}|${imp.itemId}`, imp.effects.join(', '));
    });
    return map;
  }, [dependencyAnalysis]);

  const classMap = useMemo(
    () => new Map((s.classes || []).map((c) => [c.id, c.name])),
    [s.classes]
  );
  const teacherMap = useMemo(
    () => new Map((s.teachers || []).map((t) => [t.id, `${t.first} ${t.last} (${t.abbr})`])),
    [s.teachers]
  );
  const subjectMap = useMemo(
    () => new Map((s.subjects || []).map((sub) => [sub.id, `${sub.name} (${sub.short})`])),
    [s.subjects]
  );
  const roomMap = useMemo(
    () => new Map((s.rooms || []).map((r) => [r.id, r.name])),
    [s.rooms]
  );

  const rows: PreviewTableRow[] = useMemo(() => {
    const list: PreviewTableRow[] = [];

    const classSet = new Set(selectedIds.classIds);
    (s.classes || []).forEach((cl) => {
      list.push({
        rowKey: `classes:${cl.id}`,
        category: 'classes',
        categoryLabel: 'Klasy',
        selectionField: 'classIds',
        itemId: cl.id,
        name: cl.name,
        details: cl.students ? `Liczba uczniów: ${cl.students}` : 'Oddział szkolny',
        isSelected: applyOptions.classes && classSet.has(cl.id),
        impactText: impactLookup.get(`classes|${cl.id}`),
      });
    });

    const teacherSet = new Set(selectedIds.teacherIds);
    (s.teachers || []).forEach((t) => {
      list.push({
        rowKey: `teachers:${t.id}`,
        category: 'teachers',
        categoryLabel: 'Nauczyciele',
        selectionField: 'teacherIds',
        itemId: t.id,
        name: `${t.first} ${t.last} (${t.abbr})`,
        details: t.maxHours ? `Pensum/max: ${t.maxHours}h` : 'Nauczyciel',
        isSelected: applyOptions.teachers && teacherSet.has(t.id),
        impactText: impactLookup.get(`teachers|${t.id}`),
      });
    });

    const roomSet = new Set(selectedIds.roomIds);
    (s.rooms || []).forEach((rm) => {
      list.push({
        rowKey: `rooms:${rm.id}`,
        category: 'rooms',
        categoryLabel: 'Sale',
        selectionField: 'roomIds',
        itemId: rm.id,
        name: `Sala ${rm.name}`,
        details: [rm.desc, rm.capacity ? `miejsc: ${rm.capacity}` : undefined]
          .filter(Boolean)
          .join(' · ') || 'Pomieszczenie dydaktyczne',
        isSelected: applyOptions.infrastructure && roomSet.has(rm.id),
        impactText: impactLookup.get(`rooms|${rm.id}`),
      });
    });

    const subjectSet = new Set(selectedIds.subjectIds);
    (s.subjects || []).forEach((sub) => {
      list.push({
        rowKey: `subjects:${sub.id}`,
        category: 'subjects',
        categoryLabel: 'Przedmioty',
        selectionField: 'subjectIds',
        itemId: sub.id,
        name: `${sub.name} (${sub.short})`,
        details: sub.defaultGroupPattern ? `Podział: ${sub.defaultGroupPattern}` : 'Przedmiot',
        isSelected: applyOptions.subjects && subjectSet.has(sub.id),
        impactText: impactLookup.get(`subjects|${sub.id}`),
      });
    });

    const spotSet = new Set(selectedIds.dutySpotIds);
    (s.dutySpots || []).forEach((sp) => {
      list.push({
        rowKey: `dutySpots:${sp.id}`,
        category: 'dutySpots',
        categoryLabel: 'Miejsca dyżurów',
        selectionField: 'dutySpotIds',
        itemId: sp.id,
        name: sp.name,
        details: [
          sp.desc,
          sp.teachersNeeded ? `dyżurnych: ${sp.teachersNeeded}` : undefined,
        ]
          .filter(Boolean)
          .join(' · ') || 'Miejsce dyżuru',
        isSelected: applyOptions.dutySpots && spotSet.has(sp.id),
      });
    });

    const groupSet = new Set(selectedIds.schoolGroupIds);
    (s.schoolGroups || []).forEach((g) => {
      list.push({
        rowKey: `schoolGroups:${g.id}`,
        category: 'schoolGroups',
        categoryLabel: 'Grupy szkolne',
        selectionField: 'schoolGroupIds',
        itemId: g.id,
        name: g.name,
        details: g.classId ? `Klasa: ${classMap.get(g.classId) || g.classId}` : 'Grupa międzyklasowa',
        isSelected: applyOptions.schoolGroups && groupSet.has(g.id),
        impactText: impactLookup.get(`schoolGroups|${g.id}`),
      });
    });

    const studentSet = new Set(selectedIds.specialStudentIds);
    (s.specialStudents || []).forEach((st) => {
      list.push({
        rowKey: `specialStudents:${st.id}`,
        category: 'specialStudents',
        categoryLabel: 'Uczniowie SPE',
        selectionField: 'specialStudentIds',
        itemId: st.id,
        name: `${st.firstName} ${st.lastName}`,
        details: `Typ: ${st.type}${st.classId ? ` · Klasa: ${classMap.get(st.classId) || st.classId}` : ''}`,
        isSelected: applyOptions.specialStudents && studentSet.has(st.id),
      });
    });

    const staffSet = new Set(selectedIds.supportStaffIds);
    (s.supportStaff || []).forEach((st) => {
      list.push({
        rowKey: `supportStaff:${st.id}`,
        category: 'supportStaff',
        categoryLabel: 'Personel niepedagogiczny',
        selectionField: 'supportStaffIds',
        itemId: st.id,
        name: `${st.first} ${st.last} (${st.abbr})`,
        details: st.role || 'Pracownik niepedagogiczny',
        isSelected: applyOptions.supportStaff && staffSet.has(st.id),
      });
    });

    const hrSet = new Set(selectedIds.homeroomKeys);
    Object.entries(s.homerooms || {}).forEach(([roomKey, hr]) => {
      list.push({
        rowKey: `homerooms:${roomKey}`,
        category: 'homerooms',
        categoryLabel: 'Gabinety domowe',
        selectionField: 'homeroomKeys',
        itemId: roomKey,
        name: `${roomKey} → ${hr.className}`,
        details: [
          hr.teacherAbbr ? `Wychowawca: ${hr.teacherAbbr}` : undefined,
          hr.className2 ? `2. klasa: ${hr.className2}` : undefined,
        ]
          .filter(Boolean)
          .join(' · ') || 'Gabinet domowy',
        isSelected: applyOptions.homerooms && hrSet.has(roomKey),
      });
    });

    const asgSet = new Set(selectedIds.assignmentIds);
    (s.assignments || []).forEach((asg) => {
      const clsName = classMap.get(asg.classId) || asg.classId;
      const subName = subjectMap.get(asg.subjectId) || asg.subjectId;
      const tName = asg.teacherId ? teacherMap.get(asg.teacherId) || asg.teacherId : 'Wakat';
      const rName = asg.roomId ? `s. ${roomMap.get(asg.roomId) || asg.roomId}` : 'dowolna sala';
      list.push({
        rowKey: `assignments:${asg.id}`,
        category: 'assignments',
        categoryLabel: 'Przydziały lekcji',
        selectionField: 'assignmentIds',
        itemId: asg.id,
        name: `${clsName} · ${subName}`,
        details: `${tName} · ${rName} · ${asg.hoursPerWeek}h/tyg.`,
        isSelected: applyOptions.assignments && asgSet.has(asg.id),
      });
    });

    return list;
  }, [s, selectedIds, applyOptions, impactLookup, classMap, teacherMap, subjectMap, roomMap]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return rows.filter((row) => {
      if (categoryFilter !== 'all' && row.category !== categoryFilter) {
        return false;
      }
      if (!q) return true;
      return (
        row.name.toLowerCase().includes(q) ||
        row.details.toLowerCase().includes(q) ||
        row.categoryLabel.toLowerCase().includes(q)
      );
    });
  }, [rows, categoryFilter, searchQuery]);

  const handleToggleRow = (row: PreviewTableRow) => {
    const currentList = selectedIds[row.selectionField] || [];
    const nextSet = new Set(currentList);
    if (nextSet.has(row.itemId)) {
      nextSet.delete(row.itemId);
    } else {
      nextSet.add(row.itemId);
    }
    onChangeSelectedIds({
      ...selectedIds,
      [row.selectionField]: Array.from(nextSet),
    });
  };

  const handleSelectAllVisible = () => {
    const next: TemplateSelectedItemIds = {
      ...selectedIds,
      classIds: [...selectedIds.classIds],
      teacherIds: [...selectedIds.teacherIds],
      roomIds: [...selectedIds.roomIds],
      subjectIds: [...selectedIds.subjectIds],
      dutySpotIds: [...selectedIds.dutySpotIds],
      supportStaffIds: [...selectedIds.supportStaffIds],
      schoolGroupIds: [...selectedIds.schoolGroupIds],
      specialStudentIds: [...selectedIds.specialStudentIds],
      homeroomKeys: [...selectedIds.homeroomKeys],
      assignmentIds: [...selectedIds.assignmentIds],
    };

    const grouped = new Map<keyof TemplateSelectedItemIds, Set<string>>();
    filteredRows.forEach((row) => {
      if (!grouped.has(row.selectionField)) {
        grouped.set(row.selectionField, new Set(next[row.selectionField]));
      }
      grouped.get(row.selectionField)!.add(row.itemId);
    });
    grouped.forEach((setVal, field) => {
      next[field] = Array.from(setVal);
    });
    onChangeSelectedIds(next);
  };

  const handleInvertVisible = () => {
    const next: TemplateSelectedItemIds = {
      ...selectedIds,
      classIds: [...selectedIds.classIds],
      teacherIds: [...selectedIds.teacherIds],
      roomIds: [...selectedIds.roomIds],
      subjectIds: [...selectedIds.subjectIds],
      dutySpotIds: [...selectedIds.dutySpotIds],
      supportStaffIds: [...selectedIds.supportStaffIds],
      schoolGroupIds: [...selectedIds.schoolGroupIds],
      specialStudentIds: [...selectedIds.specialStudentIds],
      homeroomKeys: [...selectedIds.homeroomKeys],
      assignmentIds: [...selectedIds.assignmentIds],
    };

    const grouped = new Map<keyof TemplateSelectedItemIds, Set<string>>();
    filteredRows.forEach((row) => {
      if (!grouped.has(row.selectionField)) {
        grouped.set(row.selectionField, new Set(next[row.selectionField]));
      }
      const setVal = grouped.get(row.selectionField)!;
      if (setVal.has(row.itemId)) {
        setVal.delete(row.itemId);
      } else {
        setVal.add(row.itemId);
      }
    });
    grouped.forEach((setVal, field) => {
      next[field] = Array.from(setVal);
    });
    onChangeSelectedIds(next);
  };

  const selectedCount = rows.filter((r) => r.isSelected).length;
  const teacherConfigsCount = Object.keys(s.generatorSettings?.teacherConfigs || {}).length;

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden bg-white">
      {/* Header Bar */}
      <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50/80 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBackToBrowse}
            className="px-2.5 py-1.5 bg-white hover:bg-slate-100 border border-slate-200 rounded-lg text-xs font-bold text-slate-700 flex items-center gap-1 cursor-pointer"
          >
            <ArrowLeft size={13} /> Wróć
          </button>
          <div className="min-w-0">
            <h4 className="text-sm font-black text-slate-900 truncate flex items-center gap-1.5">
              <Table2 size={15} className="text-indigo-600 shrink-0" />
              Podgląd zawartości: {template.name}
            </h4>
            <p className="text-[11px] text-slate-500 font-medium">
              Odznacz elementy, których nie chcesz wdrażać do roku {targetYear} · Wybrano{' '}
              <strong>
                {selectedCount} / {rows.length}
              </strong>{' '}
              elementów list
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onPrepareApplyFromPreview}
          className="px-4 py-2 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white text-xs font-black rounded-xl shadow-sm transition flex items-center gap-1.5 cursor-pointer"
        >
          <CheckCircle size={14} /> Zastosuj wybrane elementy ({targetYear})
        </button>
      </div>

      {/* Category Filter Pills & Search */}
      <div className="px-5 py-3 border-b border-slate-200 bg-white space-y-2.5 shrink-0">
        <div className="flex flex-wrap items-center gap-1.5">
          {(Object.keys(PREVIEW_CATEGORY_LABELS) as PreviewCategoryKey[]).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => setCategoryFilter(key)}
              className={`px-2.5 py-1 rounded-lg text-[10px] font-bold transition cursor-pointer ${
                categoryFilter === key
                  ? 'bg-indigo-600 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {PREVIEW_CATEGORY_LABELS[key]}
            </button>
          ))}
        </div>

        {categoryFilter !== 'settings' && (
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[200px]">
              <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Szukaj w tabeli zawartości szablonu..."
                aria-label="Szukaj w tabeli zawartości szablonu"
                className="w-full pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium text-slate-800 focus:border-indigo-500 outline-none"
              />
            </div>

            <button
              type="button"
              onClick={handleSelectAllVisible}
              className="px-3 py-1.5 bg-white hover:bg-blue-50 text-blue-700 border border-slate-200 rounded-lg text-[11px] font-bold transition cursor-pointer"
            >
              Zaznacz wszystko (widoczne)
            </button>

            <button
              type="button"
              onClick={handleInvertVisible}
              className="px-3 py-1.5 bg-white hover:bg-indigo-50 text-indigo-700 border border-slate-200 rounded-lg text-[11px] font-bold transition cursor-pointer"
            >
              Odwróć zaznaczenie
            </button>
          </div>
        )}

        {/* Dependency Alerts inside Preview */}
        {dependencyAnalysis.missingForAssignments.totalMissing > 0 && (
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900">
            <div className="flex items-start gap-2">
              <Link2 size={14} className="text-amber-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold">
                  Zaznaczone przydziały wymagają brakujących powiązanych elementów (
                  {dependencyAnalysis.missingForAssignments.totalMissing}):
                </p>
                <p className="text-[11px] text-amber-800">
                  {[
                    dependencyAnalysis.missingForAssignments.classLabels.length > 0
                      ? `Klasy: ${dependencyAnalysis.missingForAssignments.classLabels.join(', ')}`
                      : '',
                    dependencyAnalysis.missingForAssignments.teacherLabels.length > 0
                      ? `Nauczyciele: ${dependencyAnalysis.missingForAssignments.teacherLabels.join(', ')}`
                      : '',
                    dependencyAnalysis.missingForAssignments.subjectLabels.length > 0
                      ? `Przedmioty: ${dependencyAnalysis.missingForAssignments.subjectLabels.join(', ')}`
                      : '',
                    dependencyAnalysis.missingForAssignments.roomLabels.length > 0
                      ? `Sale: ${dependencyAnalysis.missingForAssignments.roomLabels.join(', ')}`
                      : '',
                    dependencyAnalysis.missingForAssignments.schoolGroupLabels.length > 0
                      ? `Grupy: ${dependencyAnalysis.missingForAssignments.schoolGroupLabels.join(', ')}`
                      : '',
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onResolveMissingDependencies}
              className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-[11px] font-bold cursor-pointer shrink-0"
            >
              Dołącz brakujące elementy
            </button>
          </div>
        )}

        {dependencyAnalysis.removalImpacts.length > 0 && (
          <div className="bg-rose-50 border border-rose-200 rounded-xl p-2.5 text-[11px] text-rose-900 space-y-1">
            <p className="font-black flex items-center gap-1.5">
              <AlertTriangle size={13} className="text-rose-600 shrink-0" />
              Skutki odznaczenia elementów ({dependencyAnalysis.removalImpacts.length}):
            </p>
            <ul className="list-disc pl-5 space-y-0.5 max-h-20 overflow-y-auto">
              {dependencyAnalysis.removalImpacts.map((imp) => (
                <li key={`${imp.category}-${imp.itemId}`}>
                  <strong>{imp.itemLabel}</strong> → dotyczy: {imp.effects.join(', ')}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {/* Main Preview Table or Settings Overview */}
      <div className="flex-1 overflow-y-auto p-5">
        {categoryFilter === 'settings' ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
              <div className="font-black text-slate-800 flex items-center gap-1.5">
                <Settings size={13} className="text-blue-600" /> Dane szkoły
              </div>
              <p className="text-slate-600">
                {templateContents.schoolInfo
                  ? `${s.school?.name || '—'} (${s.school?.short || '—'})`
                  : 'Sekcja nieujęta w szablonie'}
              </p>
            </div>
            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
              <div className="font-black text-slate-800">Dzwonki</div>
              <p className="text-slate-600">
                {templateContents.timeslots
                  ? `Liczba godzin lekcyjnych: ${(s.timeslots || []).length}`
                  : 'Sekcja nieujęta w szablonie'}
              </p>
            </div>
            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
              <div className="font-black text-slate-800">Pensum bazowe</div>
              <p className="text-slate-600">
                {templateContents.pensumConfig
                  ? `Zdefiniowane progi stanowisk: ${Object.keys(s.school?.basePensumConfig || {}).length}`
                  : 'Sekcja nieujęta w szablonie'}
              </p>
            </div>
            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
              <div className="font-black text-slate-800">Przerwy i ustawienia dyżurów</div>
              <p className="text-slate-600">
                {templateContents.dutyBreaksSettings
                  ? `Przerwy: ${(s.dutyBreaks || []).length} · Limit/naucz.: ${s.dutySettings?.maxPerTeacher ?? 'domyślny'}`
                  : 'Sekcja nieujęta w szablonie'}
              </p>
            </div>
            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-1 md:col-span-2">
              <div className="font-black text-slate-800">Ustawienia generatora i role (teacherConfigs)</div>
              <p className="text-slate-600">
                {templateContents.generatorSettings && s.generatorSettings
                  ? `Max okienek: ${s.generatorSettings.maxGapsPerTeacher}, role nauczycieli (teacherConfigs): ${teacherConfigsCount}`
                  : 'Sekcja nieujęta w szablonie'}
              </p>
            </div>
          </div>
        ) : (
          <div className="border border-slate-200 rounded-2xl overflow-hidden">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-slate-100 text-[10px] font-black uppercase tracking-wider text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="py-2.5 px-3 w-10">Wdróż</th>
                  <th className="py-2.5 px-3">Kategoria</th>
                  <th className="py-2.5 px-3">Element</th>
                  <th className="py-2.5 px-3">Szczegóły</th>
                  <th className="py-2.5 px-3">Status / Zależności</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredRows.map((row) => (
                  <tr
                    key={row.rowKey}
                    className={row.isSelected ? 'bg-white hover:bg-slate-50' : 'bg-slate-50/70 text-slate-400'}
                  >
                    <td className="py-2 px-3">
                      <input
                        type="checkbox"
                        checked={row.isSelected}
                        onChange={() => handleToggleRow(row)}
                        aria-label={`Wdróż element ${row.name}`}
                        className="rounded border-slate-300 text-indigo-600"
                      />
                    </td>
                    <td className="py-2 px-3 font-bold whitespace-nowrap">{row.categoryLabel}</td>
                    <td className="py-2 px-3 font-bold text-slate-800">{row.name}</td>
                    <td className="py-2 px-3 text-slate-500">{row.details}</td>
                    <td className="py-2 px-3">
                      {row.isSelected ? (
                        <span className="inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                          Wybrano
                        </span>
                      ) : row.impactText ? (
                        <span className="inline-flex px-2 py-0.5 rounded-lg text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                          Wpływa na: {row.impactText}
                        </span>
                      ) : (
                        <span className="inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-500">
                          Pominięto
                        </span>
                      )}
                    </td>
                  </tr>
                ))}

                {filteredRows.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-slate-400 font-semibold">
                      Brak elementów w tej kategorii lub spełniających kryteria wyszukiwania.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
