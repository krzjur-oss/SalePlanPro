/**
 * SalePlan Pro – System Planowania Lekcji, Sal i Dyżurów Nauczycielskich
 * Moduł: Szablony Struktury Szkoły (StructureTemplatesModal)
 * Opis: Wczytywanie i zapisywanie gotowych konfiguracji typów szkół (SP, LO, Technikum) oraz awans roczników.
 */

import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  AppState,
  ArchiveEntry,
  SchedData,
  SchoolStructureTemplate,
  SchoolStructureTemplateContents,
} from '../types';
import {
  Sparkles, Download, Upload, Trash2, CheckCircle, X,
  Plus, Bookmark, Landmark, Users, GraduationCap,
  ArrowRight, Search, AlertTriangle, Copy, Edit3,
  RefreshCw, Table2, Link2, Tag, Lock, ShieldAlert, UserX,
} from 'lucide-react';
import { getStorageItem, setStorageItem, STORAGE_KEYS } from '../services/dbStorage';
import { encryptText, decryptText, isEncryptedBackup } from '../lib/crypto';
import { Z_INDEX_CLASSES } from '../styles/zIndex';
import { uid } from '../utils';
import {
  analyzeTemplateSelectionDependencies,
  appStateToTemplateStructure,
  buildAppStateFromTemplate,
  BuildAppStateResult,
  buildFullSelectedItemIds,
  buildTemplateStructureFromSelection,
  computeTemplateStats,
  computeTemplateTags,
  filterTemplateForPreviewApply,
  generateUniqueTemplateName,
  hasTemplatePersonalSpecialStudents,
  inferTemplateContentsFromStructure,
  isDuplicateTemplateName,
  MAX_TEMPLATE_FILE_SIZE_BYTES,
  resolveMissingAssignmentDependencies,
  resolveTemplateContents,
  sanitizeCustomTags,
  stripSpecialStudentsFromTemplate,
  TEMPLATE_SECTION_KEYS,
  TemplateRemovalImpactItem,
  TemplateSectionKey,
  TemplateSelectedItemIds,
  validateTargetYear,
  validateTemplate,
} from '../utils/structureTemplate';
import {
  inferDefaultMaxGrade,
  promoteClasses,
  PromoteClassesResult,
} from '../utils/classPromotion';
import { SelectableTemplateItem, TemplateItemSelectionList } from './TemplateItemSelectionList';
import { TemplatePreviewTab } from './TemplatePreviewTab';
import BackupPasswordModal from './BackupPasswordModal';

import { BUILT_IN_TEMPLATES } from '../data/builtinStructureTemplates';

export { BUILT_IN_TEMPLATES };

export function getDefaultApplyMode(
  template: Pick<SchoolStructureTemplate, 'isBuiltIn' | 'sourceYear'>,
  currentYearLabel?: string
): 'promote' | 'exact' {
  if (template.isBuiltIn) return 'exact';
  const srcYear = template.sourceYear?.trim();
  if (!srcYear || srcYear === 'Wzorzec') return 'exact';
  if (currentYearLabel && currentYearLabel.trim() && srcYear !== currentYearLabel.trim()) {
    return 'exact';
  }
  return 'promote';
}

interface StructureTemplatesModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentAppState: AppState;
  onApplyTemplate: (
    newAppState: AppState,
    targetYearLabel: string,
    templateName: string,
    nextSchedData?: SchedData
  ) => void;
  onShowNotification?: (text: string, type?: 'info' | 'success' | 'error') => void;
  archive?: ArchiveEntry[];
  schedData?: SchedData;
}

const DEFAULT_TEMPLATE_OPTIONS: Required<SchoolStructureTemplateContents> = {
  schoolInfo: true,
  timeslots: true,
  pensumConfig: true,
  infrastructure: true,
  subjects: true,
  teachers: true,
  supportStaff: true,
  classes: true,
  schoolGroups: true,
  specialStudents: false,
  homerooms: true,
  assignments: true,
  dutySpots: true,
  dutyBreaksSettings: true,
  generatorSettings: true,
};

const TEMPLATE_SECTION_LABELS: Record<TemplateSectionKey, string> = {
  schoolInfo: 'Dane szkoły',
  timeslots: 'Dzwonki',
  pensumConfig: 'Pensum bazowe',
  infrastructure: 'Budynki, piętra i sale',
  subjects: 'Przedmioty',
  teachers: 'Nauczyciele',
  supportStaff: 'Personel niepedagogiczny',
  classes: 'Klasy',
  schoolGroups: 'Grupy szkolne',
  specialStudents: 'Uczniowie ze wsparciem (dane osobowe)',
  homerooms: 'Gabinety domowe',
  assignments: 'Przydziały lekcji',
  dutySpots: 'Miejsca dyżurów',
  dutyBreaksSettings: 'Przerwy i ustawienia dyżurów',
  generatorSettings: 'Ustawienia generatora i role (teacherConfigs)',
};

const SECTION_TO_ID_FIELD: Partial<Record<TemplateSectionKey, keyof TemplateSelectedItemIds>> = {
  classes: 'classIds',
  teachers: 'teacherIds',
  infrastructure: 'roomIds',
  subjects: 'subjectIds',
  dutySpots: 'dutySpotIds',
  supportStaff: 'supportStaffIds',
  schoolGroups: 'schoolGroupIds',
  specialStudents: 'specialStudentIds',
  homerooms: 'homeroomKeys',
  assignments: 'assignmentIds',
};

const SECTION_TO_IMPACT_CATEGORY: Partial<Record<TemplateSectionKey, TemplateRemovalImpactItem['category']>> = {
  classes: 'classes',
  teachers: 'teachers',
  infrastructure: 'rooms',
  subjects: 'subjects',
  schoolGroups: 'schoolGroups',
};

function buildSelectableItemsBySection(
  source: Partial<SchoolStructureTemplate['structure']> | null | undefined
): Partial<Record<TemplateSectionKey, SelectableTemplateItem[]>> {
  const s = source ?? {};
  const classMap = new Map((s.classes || []).map((c) => [c.id, c.name]));
  const teacherMap = new Map((s.teachers || []).map((t) => [t.id, `${t.first} ${t.last} (${t.abbr})`]));
  const subjectMap = new Map((s.subjects || []).map((sub) => [sub.id, `${sub.name} (${sub.short})`]));
  const roomMap = new Map((s.rooms || []).map((r) => [r.id, r.name]));

  return {
    classes: (s.classes || []).map((c) => ({
      id: c.id,
      label: c.name,
      sublabel: c.students ? `Uczniów: ${c.students}` : undefined,
      badge: 'Klasa',
    })),
    teachers: (s.teachers || []).map((t) => ({
      id: t.id,
      label: `${t.first} ${t.last} (${t.abbr})`,
      sublabel: t.maxHours ? `Pensum/max: ${t.maxHours}h` : undefined,
      badge: t.abbr,
    })),
    infrastructure: (s.rooms || []).map((r) => ({
      id: r.id,
      label: `Sala ${r.name}`,
      sublabel: r.desc || undefined,
      badge: r.capacity ? `${r.capacity} os.` : undefined,
    })),
    subjects: (s.subjects || []).map((sub) => ({
      id: sub.id,
      label: `${sub.name} (${sub.short})`,
      sublabel: sub.defaultGroupPattern ? `Podział: ${sub.defaultGroupPattern}` : undefined,
      badge: sub.short,
    })),
    dutySpots: (s.dutySpots || []).map((sp) => ({
      id: sp.id,
      label: sp.name,
      sublabel: sp.desc || undefined,
      badge: sp.teachersNeeded ? `${sp.teachersNeeded} dyż.` : undefined,
    })),
    supportStaff: (s.supportStaff || []).map((st) => ({
      id: st.id,
      label: `${st.first} ${st.last} (${st.abbr})`,
      sublabel: st.role || undefined,
      badge: st.abbr,
    })),
    schoolGroups: (s.schoolGroups || []).map((g) => ({
      id: g.id,
      label: g.name,
      sublabel: g.classId ? `Klasa: ${classMap.get(g.classId) || g.classId}` : 'Międzyklasowa',
    })),
    specialStudents: (s.specialStudents || []).map((st) => ({
      id: st.id,
      label: `${st.firstName} ${st.lastName}`,
      sublabel: `${st.type}${st.classId ? ` · ${classMap.get(st.classId) || st.classId}` : ''}`,
      badge: st.type,
    })),
    homerooms: Object.entries(s.homerooms || {}).map(([roomKey, hr]) => ({
      id: roomKey,
      label: `${roomKey} → ${hr.className}`,
      sublabel: hr.teacherAbbr ? `Wychowawca: ${hr.teacherAbbr}` : undefined,
    })),
    assignments: (s.assignments || []).map((asg) => ({
      id: asg.id,
      label: `${classMap.get(asg.classId) || asg.classId} · ${subjectMap.get(asg.subjectId) || asg.subjectId}`,
      sublabel: `${asg.teacherId ? teacherMap.get(asg.teacherId) || asg.teacherId : 'Wakat'}${
        asg.roomId ? ` · s. ${roomMap.get(asg.roomId) || asg.roomId}` : ''
      }`,
      badge: `${asg.hoursPerWeek}h`,
    })),
  };
}

export default function StructureTemplatesModal({
  isOpen,
  onClose,
  currentAppState,
  onApplyTemplate,
  onShowNotification,
  archive,
  schedData,
}: StructureTemplatesModalProps) {
  const [activeTab, setActiveTab] = useState<'browse' | 'save' | 'preview'>('browse');
  const [userTemplates, setUserTemplates] = useState<SchoolStructureTemplate[]>([]);
  const [selectedTemplate, setSelectedTemplate] = useState<SchoolStructureTemplate | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState<string>('all');

  // --- Save Template Form State ---
  const [saveName, setSaveName] = useState(() => {
    return `Szablon struktury – ${currentAppState.school?.short || currentAppState.school?.name || 'Moja Szkoła'} (${currentAppState.yearLabel || 'Bieżący'})`;
  });
  const [saveDesc, setSaveDesc] = useState('');
  const [saveTagsInput, setSaveTagsInput] = useState('');
  const [saveSchoolType, setSaveSchoolType] = useState<'sp' | 'lo' | 'tech' | 'bs' | 'zsp' | 'custom'>('sp');
  const [saveNameError, setSaveNameError] = useState<string | null>(null);

  const [importError, setImportError] = useState<string | null>(null);
  const [storageError, setStorageError] = useState<string | null>(null);

  const [saveOptions, setSaveOptions] = useState<Required<SchoolStructureTemplateContents>>(() => ({
    ...DEFAULT_TEMPLATE_OPTIONS,
  }));

  const currentAppSourceStructure = useMemo(
    () => appStateToTemplateStructure(currentAppState),
    [currentAppState]
  );

  const [saveSelectedIds, setSaveSelectedIds] = useState<TemplateSelectedItemIds>(() =>
    buildFullSelectedItemIds(appStateToTemplateStructure(currentAppState))
  );
  const [expandedSaveSections, setExpandedSaveSections] = useState<Partial<Record<TemplateSectionKey, boolean>>>({});

  const saveSelectableItemsBySection = useMemo(
    () => buildSelectableItemsBySection(currentAppSourceStructure),
    [currentAppSourceStructure]
  );

  const saveDependencyAnalysis = useMemo(
    () => analyzeTemplateSelectionDependencies(currentAppSourceStructure, saveOptions, saveSelectedIds),
    [currentAppSourceStructure, saveOptions, saveSelectedIds]
  );

  const saveImpactsByCategory = useMemo(() => {
    const grouped: Partial<Record<TemplateRemovalImpactItem['category'], Record<string, string[]>>> = {};
    saveDependencyAnalysis.removalImpacts.forEach((imp) => {
      if (!grouped[imp.category]) {
        grouped[imp.category] = {};
      }
      grouped[imp.category]![imp.itemId] = imp.effects;
    });
    return grouped;
  }, [saveDependencyAnalysis]);

  useEffect(() => {
    if (!isOpen) return;
    setSaveSelectedIds(buildFullSelectedItemIds(currentAppSourceStructure));
    setSaveOptions({ ...DEFAULT_TEMPLATE_OPTIONS });
    setAnonymizeTeachers(false);
    setSaveNameError(null);
  }, [isOpen, currentAppSourceStructure]);

  // --- Privacy, Anonymization & Encrypted Export/Import State ---
  const [anonymizeTeachers, setAnonymizeTeachers] = useState(false);
  const [overwriteAnonymizeTeachers, setOverwriteAnonymizeTeachers] = useState(false);
  const [pendingSpeExportTemplate, setPendingSpeExportTemplate] = useState<SchoolStructureTemplate | null>(null);
  const [confirmSpeExportRodo, setConfirmSpeExportRodo] = useState(false);
  const [pendingPasswordExportTemplate, setPendingPasswordExportTemplate] = useState<SchoolStructureTemplate | null>(null);
  const [pendingEncryptedImport, setPendingEncryptedImport] = useState<{
    fileName: string;
    rawContent: string;
  } | null>(null);
  const [importPasswordError, setImportPasswordError] = useState('');

  // --- Edit / Overwrite / Delete Management State ---
  const [editingTemplateId, setEditingTemplateId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editTagsInput, setEditTagsInput] = useState('');
  const [editNameError, setEditNameError] = useState<string | null>(null);
  const [pendingOverwriteTemplate, setPendingOverwriteTemplate] = useState<SchoolStructureTemplate | null>(null);
  const [overwriteKeepExistingScope, setOverwriteKeepExistingScope] = useState(true);
  const [pendingDeleteTemplate, setPendingDeleteTemplate] = useState<SchoolStructureTemplate | null>(null);

  // --- Apply Template Options State ---
  const [targetYear, setTargetYear] = useState(() => {
    const current = currentAppState.yearLabel || '2026/2027';
    const match = current.match(/^(\d{4})\/(\d{4})$/);
    if (match) {
      const y1 = parseInt(match[1]) + 1;
      const y2 = parseInt(match[2]) + 1;
      return `${y1}/${y2}`;
    }
    const curYear = new Date().getFullYear();
    return `${curYear + 1}/${curYear + 2}`;
  });
  const targetYearInputRef = useRef<HTMLInputElement | null>(null);
  const [yearValidationError, setYearValidationError] = useState<string | null>(null);
  const [pendingApplyConfirm, setPendingApplyConfirm] = useState<BuildAppStateResult | null>(null);

  const [applyMode, setApplyMode] = useState<'promote' | 'exact'>('exact');
  const [applyMaxGrade, setApplyMaxGrade] = useState<number>(8);
  const [copyPreviousAssignments, setCopyPreviousAssignments] = useState<boolean>(true);
  const [clearLessons, setClearLessons] = useState(true);
  const [applyOptions, setApplyOptions] = useState<Required<SchoolStructureTemplateContents>>(() => ({
    ...DEFAULT_TEMPLATE_OPTIONS,
  }));
  const [previewSelectedIds, setPreviewSelectedIds] = useState<TemplateSelectedItemIds>(() =>
    buildFullSelectedItemIds(null)
  );

  const selectedTemplateContents = useMemo(
    () => (selectedTemplate ? resolveTemplateContents(selectedTemplate) : null),
    [selectedTemplate]
  );

  const previewDependencyAnalysis = useMemo(
    () =>
      selectedTemplate
        ? analyzeTemplateSelectionDependencies(selectedTemplate.structure, applyOptions, previewSelectedIds)
        : null,
    [selectedTemplate, applyOptions, previewSelectedIds]
  );

  const willPromoteClasses = Boolean(
    selectedTemplateContents?.classes && applyOptions.classes && applyMode === 'promote'
  );

  useEffect(() => {
    if (willPromoteClasses && !clearLessons) {
      setClearLessons(true);
    }
  }, [willPromoteClasses, clearLessons]);

  const applyPromotionPreview: PromoteClassesResult | null = useMemo(() => {
    if (!selectedTemplate || !selectedTemplateContents?.classes || !applyOptions.classes) {
      return null;
    }
    return promoteClasses(selectedTemplate.structure.classes || [], {
      maxGrade: applyMaxGrade,
      mode: applyMode,
      schoolType: selectedTemplate.schoolType,
    });
  }, [selectedTemplate, selectedTemplateContents, applyOptions.classes, applyMaxGrade, applyMode]);

  useEffect(() => {
    if (!selectedTemplate) return;
    setApplyOptions(resolveTemplateContents(selectedTemplate));
    setPreviewSelectedIds(buildFullSelectedItemIds(selectedTemplate.structure));
    setApplyMode(getDefaultApplyMode(selectedTemplate, currentAppState.yearLabel));
    setApplyMaxGrade(
      inferDefaultMaxGrade(selectedTemplate.structure.classes || [], selectedTemplate.schoolType)
    );
    setCopyPreviousAssignments(true);
    setPendingApplyConfirm(null);
    setYearValidationError(null);
    setEditingTemplateId(null);
    setEditNameError(null);
  }, [selectedTemplate, currentAppState.yearLabel]);

  // Load user templates from DB (validated element-by-element)
  useEffect(() => {
    if (!isOpen) return;
    setImportError(null);
    setStorageError(null);
    const loadTemplates = async () => {
      try {
        const stored = await getStorageItem<unknown>(STORAGE_KEYS.STRUCTURE_TEMPLATES);
        if (stored === null || stored === undefined) return;
        if (!Array.isArray(stored)) {
          console.warn('Nieprawidłowy format zapisanych szablonów struktury w bazie (oczekiwano tablicy).');
          return;
        }
        const validated: SchoolStructureTemplate[] = [];
        stored.forEach((rawItem, idx) => {
          const res = validateTemplate(rawItem);
          if (res.isValid && res.data) {
            validated.push(res.data);
          } else {
            console.warn(`Pominięto uszkodzony szablon struktury w pamięci (indeks ${idx}):`, res.errors);
          }
        });
        setUserTemplates(validated);
      } catch (err) {
        console.error('Error loading structure templates:', err);
      }
    };
    loadTemplates();
  }, [isOpen]);

  // Combine built-in + user templates
  const allTemplates = useMemo(() => {
    return [...userTemplates, ...BUILT_IN_TEMPLATES];
  }, [userTemplates]);

  const filteredTemplates = useMemo(() => {
    return allTemplates.filter(t => {
      const matchesSearch = 
        t.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (t.description && t.description.toLowerCase().includes(searchQuery.toLowerCase())) ||
        (t.tags && t.tags.some(tag => tag.toLowerCase().includes(searchQuery.toLowerCase())));

      if (!matchesSearch) return false;

      if (filterType === 'all') return true;
      if (filterType === 'builtin') return t.isBuiltIn;
      if (filterType === 'user') return !t.isBuiltIn;
      if (filterType === 'sp') return t.schoolType === 'sp';
      if (filterType === 'lo') return t.schoolType === 'lo';
      return true;
    });
  }, [allTemplates, searchQuery, filterType]);

  const notify = (msg: string, type: 'info' | 'success' | 'error' = 'success') => {
    if (onShowNotification) {
      onShowNotification(msg, type);
    }
  };

  const persistUserTemplates = async (
    nextTemplates: SchoolStructureTemplate[],
    errorLabel: string
  ): Promise<boolean> => {
    setStorageError(null);
    try {
      await setStorageItem(STORAGE_KEYS.STRUCTURE_TEMPLATES, nextTemplates);
      setUserTemplates(nextTemplates);
      return true;
    } catch (err) {
      console.error(errorLabel, err);
      const errMsg = `${errorLabel} Zmiany nie zostały zapisane w pamięci przeglądarki.`;
      setStorageError(errMsg);
      notify(errMsg, 'error');
      return false;
    }
  };

  // --- SAVE SELECTION HELPERS ---
  const handleToggleSaveSection = (key: TemplateSectionKey, checked: boolean) => {
    setSaveOptions((prev) => ({ ...prev, [key]: checked }));
    const idField = SECTION_TO_ID_FIELD[key];
    if (idField && checked && saveSelectedIds[idField].length === 0) {
      const full = buildFullSelectedItemIds(currentAppSourceStructure);
      if (full[idField].length > 0) {
        setSaveSelectedIds((prev) => ({ ...prev, [idField]: full[idField] }));
      }
    }
  };

  const handleChangeSaveItemIds = (
    key: TemplateSectionKey,
    field: keyof TemplateSelectedItemIds,
    nextIds: string[],
    totalCount: number
  ) => {
    setSaveSelectedIds((prev) => ({ ...prev, [field]: nextIds }));
    if (nextIds.length > 0 && !saveOptions[key]) {
      setSaveOptions((prev) => ({ ...prev, [key]: true }));
    } else if (nextIds.length === 0 && totalCount > 0 && saveOptions[key]) {
      setSaveOptions((prev) => ({ ...prev, [key]: false }));
    }
  };

  const handleResolveSaveMissingDependencies = () => {
    const resolved = resolveMissingAssignmentDependencies(
      currentAppSourceStructure,
      saveOptions,
      saveSelectedIds
    );
    setSaveOptions(resolved.contents as Required<SchoolStructureTemplateContents>);
    setSaveSelectedIds(resolved.selectedIds);
    notify('Dołączono brakujące klasy, nauczycieli, przedmioty, sale i grupy powiązane z przydziałami.', 'info');
  };

  // --- SAVE CURRENT STRUCTURE AS TEMPLATE ---
  const handleSaveCurrentAsTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = saveName.trim();
    if (!trimmedName) {
      setSaveNameError('Podaj nazwę dla nowego szablonu!');
      notify('Podaj nazwę dla nowego szablonu!', 'info');
      return;
    }

    if (isDuplicateTemplateName(trimmedName, allTemplates)) {
      const dupMsg = 'Szablon o takiej nazwie już istnieje. Wybierz inną nazwę.';
      setSaveNameError(dupMsg);
      notify(dupMsg, 'info');
      return;
    }

    setSaveNameError(null);
    const templateId = `tpl_usr_${uid()}`;
    const contents: Required<SchoolStructureTemplateContents> = { ...saveOptions };
    const structure = buildTemplateStructureFromSelection(
      currentAppSourceStructure,
      contents,
      saveSelectedIds,
      { anonymizeTeachers }
    );

    const customTags = sanitizeCustomTags(saveTagsInput.split(','));
    const computedTags = computeTemplateTags(structure, saveSchoolType);
    const tags = customTags.length > 0 ? Array.from(new Set([...computedTags, ...customTags])) : computedTags;

    const newTemplate: SchoolStructureTemplate = {
      id: templateId,
      name: trimmedName,
      description: saveDesc.trim() || undefined,
      createdAt: new Date().toISOString(),
      sourceYear: currentAppState.yearLabel || 'Bieżący',
      isBuiltIn: false,
      schoolType: saveSchoolType,
      schemaVersion: 2,
      contents,
      tags,
      ...(customTags.length > 0 ? { customTags } : {}),
      stats: computeTemplateStats(structure),
      structure,
    };

    const updated = [newTemplate, ...userTemplates];
    const saved = await persistUserTemplates(updated, 'Błąd zapisu nowego szablonu struktury.');
    if (!saved) return;

    notify(`Zapisano szablon struktury: „${newTemplate.name}”!`, 'success');
    setSaveTagsInput('');
    setSaveDesc('');
    setActiveTab('browse');
    setSelectedTemplate(newTemplate);
  };

  // --- EDIT TEMPLATE METADATA (NAME / DESCRIPTION / TAGS) ---
  const handleStartEditTemplate = (template: SchoolStructureTemplate) => {
    if (template.isBuiltIn) return;
    setEditingTemplateId(template.id);
    setEditName(template.name);
    setEditDesc(template.description || '');
    setEditTagsInput((template.customTags || []).join(', '));
    setEditNameError(null);
  };

  const handleSaveTemplateEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTemplateId) return;
    const trimmedName = editName.trim();
    if (!trimmedName) {
      setEditNameError('Nazwa szablonu nie może być pusta.');
      return;
    }
    if (isDuplicateTemplateName(trimmedName, allTemplates, editingTemplateId)) {
      const dupMsg = 'Szablon o takiej nazwie już istnieje. Wybierz inną nazwę.';
      setEditNameError(dupMsg);
      notify(dupMsg, 'info');
      return;
    }

    const customTags = sanitizeCustomTags(editTagsInput.split(','));
    let nextSelected: SchoolStructureTemplate | null = null;

    const updated = userTemplates.map((t) => {
      if (t.id !== editingTemplateId) return t;
      const computedTags = computeTemplateTags(t.structure, t.schoolType);
      const nextTags =
        customTags.length > 0 ? Array.from(new Set([...computedTags, ...customTags])) : computedTags;
      const nextTpl: SchoolStructureTemplate = {
        ...t,
        name: trimmedName,
        ...(editDesc.trim() ? { description: editDesc.trim() } : { description: undefined }),
        ...(customTags.length > 0 ? { customTags } : { customTags: undefined }),
        tags: nextTags,
        stats: computeTemplateStats(t.structure),
      };
      nextSelected = nextTpl;
      return nextTpl;
    });

    const saved = await persistUserTemplates(updated, 'Błąd zapisu metadanych szablonu.');
    if (!saved) return;

    if (nextSelected && selectedTemplate?.id === editingTemplateId) {
      setSelectedTemplate(nextSelected);
    }
    setEditingTemplateId(null);
    setEditNameError(null);
    notify(`Zaktualizowano metadane szablonu „${trimmedName}”.`, 'success');
  };

  // --- DUPLICATE TEMPLATE ---
  const handleDuplicateTemplate = async (template: SchoolStructureTemplate) => {
    const uniqueName = generateUniqueTemplateName(template.name, allTemplates, 'kopia');
    const clonedStructure: SchoolStructureTemplate['structure'] = JSON.parse(
      JSON.stringify(template.structure || {})
    );
    const contents = resolveTemplateContents(template);
    const customTags = sanitizeCustomTags(template.customTags);
    const computedTags = computeTemplateTags(clonedStructure, template.schoolType);
    const tags = customTags.length > 0 ? Array.from(new Set([...computedTags, ...customTags])) : computedTags;

    const duplicated: SchoolStructureTemplate = {
      ...template,
      id: `tpl_usr_${uid()}`,
      name: uniqueName,
      createdAt: new Date().toISOString(),
      isBuiltIn: false,
      schemaVersion: 2,
      contents,
      tags,
      ...(customTags.length > 0 ? { customTags } : {}),
      stats: computeTemplateStats(clonedStructure),
      structure: clonedStructure,
    };

    const updated = [duplicated, ...userTemplates];
    const saved = await persistUserTemplates(updated, 'Błąd zapisu kopii szablonu.');
    if (!saved) return;

    setSelectedTemplate(duplicated);
    setActiveTab('browse');
    notify(`Utworzono kopię szablonu: „${duplicated.name}”.`, 'success');
  };

  // --- OVERWRITE EXISTING TEMPLATE WITH CURRENT STRUCTURE ---
  const handleRequestOverwriteTemplate = (template: SchoolStructureTemplate) => {
    if (template.isBuiltIn) return;
    setOverwriteKeepExistingScope(true);
    setOverwriteAnonymizeTeachers(false);
    setPendingOverwriteTemplate(template);
  };

  const handleConfirmOverwriteTemplate = async () => {
    if (!pendingOverwriteTemplate) return;
    const target = pendingOverwriteTemplate;
    const targetContents: Required<SchoolStructureTemplateContents> = overwriteKeepExistingScope
      ? resolveTemplateContents(target)
      : { ...DEFAULT_TEMPLATE_OPTIONS };

    const structure = buildTemplateStructureFromSelection(
      currentAppSourceStructure,
      targetContents,
      buildFullSelectedItemIds(currentAppSourceStructure),
      { anonymizeTeachers: overwriteAnonymizeTeachers }
    );
    const customTags = sanitizeCustomTags(target.customTags);
    const computedTags = computeTemplateTags(structure, target.schoolType);
    const tags = customTags.length > 0 ? Array.from(new Set([...computedTags, ...customTags])) : computedTags;

    let updatedTarget: SchoolStructureTemplate | null = null;
    const updated = userTemplates.map((t) => {
      if (t.id !== target.id) return t;
      updatedTarget = {
        ...t,
        sourceYear: currentAppState.yearLabel || 'Bieżący',
        schemaVersion: 2,
        contents: targetContents,
        tags,
        stats: computeTemplateStats(structure),
        structure,
      };
      return updatedTarget;
    });

    const saved = await persistUserTemplates(updated, 'Błąd aktualizacji szablonu.');
    if (!saved) return;

    if (updatedTarget && selectedTemplate?.id === target.id) {
      setSelectedTemplate(updatedTarget);
      setPreviewSelectedIds(buildFullSelectedItemIds((updatedTarget as SchoolStructureTemplate).structure));
    }
    setPendingOverwriteTemplate(null);
    notify(`Zaktualizowano szablon „${target.name}” bieżącą strukturą szkoły.`, 'success');
  };

  // --- DELETE TEMPLATE ---
  const handleRequestDeleteTemplate = (template: SchoolStructureTemplate) => {
    if (template.isBuiltIn) return;
    setPendingDeleteTemplate(template);
  };

  const handleConfirmDeleteTemplate = async () => {
    if (!pendingDeleteTemplate) return;
    const target = pendingDeleteTemplate;
    const updated = userTemplates.filter((t) => t.id !== target.id);
    const saved = await persistUserTemplates(updated, 'Błąd usuwania szablonu z pamięci.');
    if (!saved) return;

    if (selectedTemplate?.id === target.id) {
      setSelectedTemplate(null);
      if (activeTab === 'preview') {
        setActiveTab('browse');
      }
    }
    setPendingDeleteTemplate(null);
    notify(`Usunięto szablon: ${target.name}`, 'info');
  };

  // --- APPLY / PREVIEW SELECTION HELPERS ---
  const handleToggleBrowseApplyOption = (key: TemplateSectionKey, checked: boolean) => {
    setApplyOptions((prev) => ({ ...prev, [key]: checked }));
    if (!selectedTemplate) return;
    const idField = SECTION_TO_ID_FIELD[key];
    if (!idField) return;
    const full = buildFullSelectedItemIds(selectedTemplate.structure);
    setPreviewSelectedIds((prev) => ({
      ...prev,
      [idField]: checked ? full[idField] : [],
    }));
  };

  const handlePreviewChangeSelectedIds = (nextIds: TemplateSelectedItemIds) => {
    setPreviewSelectedIds(nextIds);
    if (!selectedTemplate || !selectedTemplateContents) return;
    const full = buildFullSelectedItemIds(selectedTemplate.structure);
    setApplyOptions((prev) => {
      const next = { ...prev };
      (Object.keys(SECTION_TO_ID_FIELD) as TemplateSectionKey[]).forEach((sectionKey) => {
        if (!selectedTemplateContents[sectionKey]) return;
        const field = SECTION_TO_ID_FIELD[sectionKey]!;
        const total = full[field].length;
        if (total === 0) return;
        next[sectionKey] = nextIds[field].length > 0;
      });
      return next;
    });
  };

  const handleResolvePreviewMissingDependencies = () => {
    if (!selectedTemplate) return;
    const resolved = resolveMissingAssignmentDependencies(
      selectedTemplate.structure,
      applyOptions,
      previewSelectedIds
    );
    setApplyOptions(resolved.contents as Required<SchoolStructureTemplateContents>);
    setPreviewSelectedIds(resolved.selectedIds);
    notify('Dołączono brakujące powiązane elementy do wdrożenia.', 'info');
  };

  // --- PREPARE & CONFIRM APPLY TEMPLATE TO APP STATE ---
  const handlePrepareApply = () => {
    if (!selectedTemplate) return;

    const yearCheck = validateTargetYear(targetYear, { archive, schedData });
    if (!yearCheck.isValid) {
      const msg = yearCheck.error || 'Wpisz prawidłowy docelowy rok szkolny (np. 2027/2028)!';
      setYearValidationError(msg);
      notify(msg, 'info');
      return;
    }

    setYearValidationError(null);
    const filteredTemplate = filterTemplateForPreviewApply(
      selectedTemplate,
      applyOptions,
      previewSelectedIds
    );
    const built = buildAppStateFromTemplate(filteredTemplate, currentAppState, {
      targetYear: yearCheck.normalizedYear,
      applyMode,
      maxGrade: applyMaxGrade,
      applyOptions,
      copyPreviousAssignments,
      clearLessons: willPromoteClasses ? true : clearLessons,
      currentSchedData: schedData,
      archive,
    });

    setPendingApplyConfirm(built);
  };

  const handleConfirmApply = () => {
    if (!selectedTemplate || !pendingApplyConfirm) return;
    const { newAppState, nextSchedData, report } = pendingApplyConfirm;

    onApplyTemplate(newAppState, report.yearValidation.normalizedYear, selectedTemplate.name, nextSchedData);
    const skippedList = report.promotionSummary?.skippedClasses || [];
    const skippedNote =
      skippedList.length > 0 ? ` (Pominięte przy awansie: ${skippedList.join(', ')})` : '';
    notify(
      `Zastosowano szablon „${selectedTemplate.name}” dla roku ${report.yearValidation.normalizedYear}!${skippedNote}`,
      'success'
    );
    setPendingApplyConfirm(null);
    onClose();
  };

  // --- EXPORT TEMPLATE TO JSON FILE (WITH RODO & OPTIONAL ENCRYPTION) ---
  const downloadTemplatePayload = (template: SchoolStructureTemplate, encryptedContent?: string) => {
    const contentStr = encryptedContent ?? JSON.stringify(template, null, 2);
    const blob = new Blob([contentStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const safeName = template.name.toLowerCase().replace(/[^a-z0-9]/g, '_').replace(/_+/g, '_') || 'szablon';
    a.download = encryptedContent
      ? `szablon_struktury_${safeName}-secured.json`
      : `szablon_struktury_${safeName}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleExportTemplate = (template: SchoolStructureTemplate) => {
    if (hasTemplatePersonalSpecialStudents(template)) {
      setConfirmSpeExportRodo(false);
      setPendingSpeExportTemplate(template);
      return;
    }
    setPendingPasswordExportTemplate(template);
  };

  const handleExportPlaintextTemplate = () => {
    if (!pendingPasswordExportTemplate) return;
    downloadTemplatePayload(pendingPasswordExportTemplate);
    notify('Wyeksportowano szablon struktury do pliku JSON (nieszyfrowany).', 'info');
    setPendingPasswordExportTemplate(null);
  };

  const handleExportEncryptedTemplate = async (password: string) => {
    if (!pendingPasswordExportTemplate) return;
    try {
      const jsonStr = JSON.stringify(pendingPasswordExportTemplate, null, 2);
      const encrypted = await encryptText(jsonStr, password);
      downloadTemplatePayload(pendingPasswordExportTemplate, encrypted);
      notify('Wyeksportowano zaszyfrowany szablon struktury (AES-256 GCM).', 'success');
      setPendingPasswordExportTemplate(null);
    } catch (err) {
      console.error('Błąd szyfrowania szablonu:', err);
      notify('Nie udało się zaszyfrować pliku szablonu.', 'info');
    }
  };

  // --- IMPORT TEMPLATE FROM JSON FILE (SUPPORTS ENCRYPTED BACKUPS) ---
  const finalizeTemplateImport = async (rawDecodedContent: unknown): Promise<boolean> => {
    const validation = validateTemplate(rawDecodedContent);

    if (!validation.isValid || !validation.data) {
      const reason =
        validation.errors[0] || 'Wybrany plik nie jest prawidłowym szablonem struktury SalePlan Pro.';
      console.warn('Odrzucono importowany szablon struktury:', validation.errors);
      setImportError(reason);
      notify(reason, 'info');
      return false;
    }

    const baseImportedName = validation.data.name.includes('(Zaimportowany)')
      ? validation.data.name
      : `${validation.data.name} (Zaimportowany)`;
    const finalName = isDuplicateTemplateName(baseImportedName, allTemplates)
      ? generateUniqueTemplateName(baseImportedName, allTemplates, 'kopia')
      : baseImportedName;

    const importedTemplate: SchoolStructureTemplate = {
      ...validation.data,
      id: `tpl_usr_imp_${uid()}`,
      isBuiltIn: false,
      createdAt: new Date().toISOString(),
      name: finalName,
    };

    const updated = [importedTemplate, ...userTemplates];
    const saved = await persistUserTemplates(updated, 'Błąd zapisu zaimportowanego szablonu.');
    if (!saved) return false;

    setActiveTab('browse');
    setSelectedTemplate(importedTemplate);
    notify(`Zaimportowano szablon: „${importedTemplate.name}”!`, 'success');
    return true;
  };

  const handleImportTemplate = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    setImportError(null);

    if (file.size > MAX_TEMPLATE_FILE_SIZE_BYTES) {
      const errMsg = 'Wybrany plik przekracza maksymalny dopuszczalny rozmiar szablonu (5 MB).';
      console.warn(errMsg, { fileName: file.name, size: file.size });
      setImportError(errMsg);
      notify(errMsg, 'info');
      return;
    }

    const reader = new FileReader();
    reader.onload = async (evt) => {
      try {
        const rawContent = evt.target?.result;
        if (typeof rawContent === 'string' && isEncryptedBackup(rawContent)) {
          setImportPasswordError('');
          setPendingEncryptedImport({ fileName: file.name, rawContent });
          return;
        }
        await finalizeTemplateImport(rawContent);
      } catch (err) {
        const errMsg = 'Błąd podczas odczytu pliku JSON szablonu.';
        console.error(errMsg, err);
        setImportError(errMsg);
        notify(errMsg, 'info');
      }
    };
    reader.readAsText(file);
  };

  const handleDecryptAndImportTemplate = async (password: string) => {
    if (!pendingEncryptedImport) return;
    try {
      const decrypted = await decryptText(pendingEncryptedImport.rawContent, password);
      const byteLength = new TextEncoder().encode(decrypted).length;
      if (byteLength > MAX_TEMPLATE_FILE_SIZE_BYTES) {
        setImportPasswordError('Odszyfrowany szablon przekracza maksymalny rozmiar 5 MB.');
        return;
      }
      setPendingEncryptedImport(null);
      setImportPasswordError('');
      await finalizeTemplateImport(decrypted);
    } catch {
      setImportPasswordError('Nieprawidłowe hasło lub uszkodzony plik zaszyfrowanego szablonu.');
    }
  };

  if (!isOpen) return null;

  return (
    <>
    <div className={`fixed inset-0 ${Z_INDEX_CLASSES.MODAL} bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 overflow-hidden animate-fade-in`}>
      <div className="bg-white border border-slate-200 rounded-3xl shadow-2xl max-w-5xl w-full h-[90vh] flex flex-col overflow-hidden">
        
        {/* MODAL HEADER */}
        <div className="p-5 sm:p-6 bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white flex justify-between items-center shrink-0 border-b border-slate-800">
          <div className="flex items-center gap-3.5">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-blue-500 to-indigo-600 text-white flex items-center justify-center shadow-md font-black text-lg">
              <Bookmark size={20} className="text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base sm:text-lg font-black tracking-tight text-white flex items-center gap-2">
                  Szablony Struktury Szkoły
                </h3>
                <span className="text-[10px] bg-blue-500/30 text-blue-300 font-mono px-2 py-0.5 rounded-full border border-blue-400/30">
                  Klasy · Nauczyciele · Sale
                </span>
              </div>
              <p className="text-xs text-slate-300 mt-0.5 font-medium">
                Zapisuj kompletną bazę szkoły jako szablon i używaj jej w kolejnych latach szkolnych bez ręcznego wpisywania.
              </p>
            </div>
          </div>

          <button 
            type="button" 
            onClick={onClose}
            className="p-2 hover:bg-white/10 rounded-xl text-slate-400 hover:text-white transition cursor-pointer"
            title="Zamknij okno"
          >
            <X size={18} />
          </button>
        </div>

        {/* MODAL TABS BAR */}
        <div className="flex items-center justify-between px-6 bg-slate-100/80 border-b border-slate-200 shrink-0 text-xs font-bold">
          <div className="flex gap-1 py-2 overflow-x-auto">
            <button
              type="button"
              onClick={() => setActiveTab('browse')}
              className={`px-4 py-2 rounded-xl transition flex items-center gap-2 cursor-pointer shrink-0 ${
                activeTab === 'browse'
                  ? 'bg-white text-blue-700 shadow-xs border border-slate-200'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
              }`}
            >
              <Sparkles size={14} className={activeTab === 'browse' ? 'text-blue-600' : 'text-slate-400'} />
              Przeglądaj szablony ({allTemplates.length})
            </button>

            <button
              type="button"
              disabled={!selectedTemplate}
              onClick={() => {
                if (selectedTemplate) {
                  setActiveTab('preview');
                }
              }}
              title={
                selectedTemplate
                  ? 'Podgląd zawartości szablonu w tabeli i dobór elementów'
                  : 'Najpierw wybierz szablon z listy'
              }
              className={`px-4 py-2 rounded-xl transition flex items-center gap-2 shrink-0 ${
                !selectedTemplate
                  ? 'text-slate-400 cursor-not-allowed opacity-60'
                  : activeTab === 'preview'
                    ? 'bg-white text-indigo-700 shadow-xs border border-slate-200 cursor-pointer'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60 cursor-pointer'
              }`}
            >
              <Table2 size={14} className={activeTab === 'preview' ? 'text-indigo-600' : 'text-slate-400'} />
              Podgląd zawartości
            </button>

            <button
              type="button"
              onClick={() => {
                setSaveName(`Szablon struktury – ${currentAppState.school?.short || currentAppState.school?.name || 'Szkoła'} (${currentAppState.yearLabel || 'Bieżący'})`);
                setSaveNameError(null);
                setActiveTab('save');
              }}
              className={`px-4 py-2 rounded-xl transition flex items-center gap-2 cursor-pointer shrink-0 ${
                activeTab === 'save'
                  ? 'bg-white text-blue-700 shadow-xs border border-slate-200'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
              }`}
            >
              <Plus size={14} className={activeTab === 'save' ? 'text-blue-600' : 'text-slate-400'} />
              💾 Zapisz bieżącą strukturę jako Szablon
            </button>
          </div>

          <div className="flex items-center gap-2">
            <label className="px-3 py-1.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded-lg text-xs font-bold transition flex items-center gap-1.5 shadow-2xs cursor-pointer">
              <Upload size={13} className="text-blue-600" /> Importuj z pliku JSON
              <input 
                type="file" 
                accept=".json" 
                className="hidden" 
                onChange={handleImportTemplate} 
              />
            </label>
          </div>
        </div>

        {importError && (
          <div className="mx-6 mt-3 px-4 py-2.5 bg-red-50 border border-red-200 rounded-xl flex items-center justify-between gap-2 text-xs text-red-700 font-semibold shrink-0" role="alert">
            <span className="flex items-center gap-2">
              <AlertTriangle size={14} className="shrink-0 text-red-600" />
              {importError}
            </span>
            <button
              type="button"
              onClick={() => setImportError(null)}
              className="text-red-500 hover:text-red-700 p-0.5 cursor-pointer"
              aria-label="Zamknij komunikat błędu"
            >
              <X size={14} />
            </button>
          </div>
        )}

        {storageError && (
          <div className="mx-6 mt-3 px-4 py-2.5 bg-red-50 border border-red-200 rounded-xl flex items-center justify-between gap-2 text-xs text-red-700 font-semibold shrink-0" role="alert">
            <span className="flex items-center gap-2">
              <AlertTriangle size={14} className="shrink-0 text-red-600" />
              {storageError}
            </span>
            <button
              type="button"
              onClick={() => setStorageError(null)}
              className="text-red-500 hover:text-red-700 p-0.5 cursor-pointer"
              aria-label="Zamknij komunikat błędu zapisu"
            >
              <X size={14} />
            </button>
          </div>
        )}

        {/* MODAL BODY */}
        <div className="flex-1 overflow-hidden flex flex-col md:flex-row min-h-0">
          
          {/* TAB 1: BROWSE & APPLY TEMPLATES */}
          {activeTab === 'browse' && (
            <div className="flex-1 flex flex-col md:flex-row h-full overflow-hidden">
              
              {/* LEFT: TEMPLATES LIST */}
              <div className="w-full md:w-5/12 border-r border-slate-200 flex flex-col h-full bg-slate-50/50 overflow-hidden">
                
                {/* Search & Filter */}
                <div className="p-3.5 border-b border-slate-200 bg-white space-y-2 shrink-0">
                  <div className="relative">
                    <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input 
                      type="text" 
                      placeholder="Szukaj szablonu..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="w-full pl-9 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold focus:border-blue-500 outline-none"
                    />
                  </div>

                  <div className="flex gap-1 overflow-x-auto pb-1 scrollbar-none text-[10px]">
                    <button
                      type="button"
                      onClick={() => setFilterType('all')}
                      className={`px-2.5 py-1 rounded-md font-bold shrink-0 transition cursor-pointer ${
                        filterType === 'all' ? 'bg-slate-800 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      Wszystkie ({allTemplates.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setFilterType('user')}
                      className={`px-2.5 py-1 rounded-md font-bold shrink-0 transition cursor-pointer ${
                        filterType === 'user' ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      Moje szablony ({userTemplates.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setFilterType('builtin')}
                      className={`px-2.5 py-1 rounded-md font-bold shrink-0 transition cursor-pointer ${
                        filterType === 'builtin' ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      Wzorce systemowe ({BUILT_IN_TEMPLATES.length})
                    </button>
                  </div>
                </div>

                {/* Templates Scrollable List */}
                <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
                  {filteredTemplates.map((template) => {
                    const isSelected = selectedTemplate?.id === template.id;
                    return (
                      <div
                        key={template.id}
                        onClick={() => setSelectedTemplate(template)}
                        className={`p-3.5 rounded-2xl border transition-all cursor-pointer text-left ${
                          isSelected
                            ? 'bg-blue-50/80 border-blue-500 shadow-sm ring-1 ring-blue-500'
                            : 'bg-white border-slate-200 hover:border-slate-300 hover:shadow-xs'
                        }`}
                      >
                        <div className="flex justify-between items-start gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className={`text-[9px] font-black px-1.5 py-0.5 rounded uppercase tracking-wider ${
                                template.isBuiltIn ? 'bg-indigo-100 text-indigo-800' : 'bg-emerald-100 text-emerald-800'
                              }`}>
                                {template.isBuiltIn ? 'Wzorzec' : 'Własny'}
                              </span>
                              <h4 className="text-xs font-black text-slate-900 truncate">
                                {template.name}
                              </h4>
                            </div>
                            {template.description && (
                              <p className="text-[10px] text-slate-500 font-medium line-clamp-2 mt-1 leading-relaxed">
                                {template.description}
                              </p>
                            )}
                          </div>
                        </div>

                        {/* Quick Stats Pill Grid */}
                        <div className="grid grid-cols-3 gap-1 mt-2.5 pt-2 border-t border-slate-100 text-[10px] font-bold text-slate-600">
                          <span className="flex items-center gap-1">
                            <Users size={11} className="text-blue-500" /> {template.stats?.classesCount ?? template.structure.classes?.length ?? 0} klas
                          </span>
                          <span className="flex items-center gap-1">
                            <GraduationCap size={11} className="text-amber-500" /> {template.stats?.teachersCount ?? template.structure.teachers?.length ?? 0} naucz.
                          </span>
                          <span className="flex items-center gap-1">
                            <Landmark size={11} className="text-emerald-500" /> {template.stats?.roomsCount ?? template.structure.rooms?.length ?? 0} sal
                          </span>
                        </div>
                      </div>
                    );
                  })}

                  {filteredTemplates.length === 0 && (
                    <div className="text-center py-12 px-4 text-slate-400 space-y-2">
                      <Bookmark size={28} className="mx-auto text-slate-300" />
                      <p className="text-xs font-bold text-slate-600">Brak szablonów spełniających kryteria</p>
                      <p className="text-[10px]">Kliknij „Zapisz bieżącą strukturę jako Szablon” powyżej, aby utworzyć pierwszy szablon!</p>
                    </div>
                  )}
                </div>
              </div>

              {/* RIGHT: TEMPLATE DETAILS & APPLY FORM */}
              <div className="w-full md:w-7/12 flex flex-col h-full bg-white overflow-y-auto p-5 sm:p-6 space-y-5">
                {selectedTemplate ? (
                  <>
                    {/* Template Card Details */}
                    <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4.5 space-y-3">
                      <div className="flex justify-between items-start gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className={`text-[10px] font-black px-2 py-0.5 rounded-full uppercase ${
                              selectedTemplate.isBuiltIn ? 'bg-indigo-100 text-indigo-800' : 'bg-emerald-100 text-emerald-800'
                            }`}>
                              {selectedTemplate.isBuiltIn ? 'Wzorzec Systemowy' : 'Szablon Użytkownika'}
                            </span>
                            <span className="text-[10px] text-slate-400 font-bold">
                              Źródło: {selectedTemplate.sourceYear || 'Baza szkoły'}
                            </span>
                          </div>
                          <h3 className="text-base font-black text-slate-900 mt-1 break-words">
                            {selectedTemplate.name}
                          </h3>
                        </div>

                        {/* Actions */}
                        <div className="flex flex-wrap items-center justify-end gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => setActiveTab('preview')}
                            className="p-1.5 text-indigo-700 hover:text-indigo-900 bg-white hover:bg-indigo-50 border border-indigo-200 rounded-lg text-xs font-bold transition shadow-2xs cursor-pointer flex items-center gap-1"
                            title="Podgląd tabeli zawartości i wybór pojedynczych elementów"
                          >
                            <Table2 size={13} />
                            <span className="text-[10px]">Podgląd</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleDuplicateTemplate(selectedTemplate)}
                            className="p-1.5 text-slate-600 hover:text-emerald-700 bg-white hover:bg-emerald-50 border border-slate-200 rounded-lg text-xs font-bold transition shadow-2xs cursor-pointer flex items-center gap-1"
                            title="Duplikuj ten szablon"
                          >
                            <Copy size={13} />
                            <span className="text-[10px]">Duplikuj</span>
                          </button>

                          {!selectedTemplate.isBuiltIn && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleStartEditTemplate(selectedTemplate)}
                                className="p-1.5 text-slate-600 hover:text-amber-700 bg-white hover:bg-amber-50 border border-slate-200 rounded-lg text-xs font-bold transition shadow-2xs cursor-pointer flex items-center gap-1"
                                title="Edytuj nazwę, opis i tagi szablonu"
                              >
                                <Edit3 size={13} />
                                <span className="text-[10px]">Edytuj</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => handleRequestOverwriteTemplate(selectedTemplate)}
                                className="p-1.5 text-slate-600 hover:text-indigo-700 bg-white hover:bg-indigo-50 border border-slate-200 rounded-lg text-xs font-bold transition shadow-2xs cursor-pointer flex items-center gap-1"
                                title="Zaktualizuj ten szablon bieżącą strukturą szkoły"
                              >
                                <RefreshCw size={13} />
                                <span className="text-[10px]">Zaktualizuj ten szablon bieżącą strukturą</span>
                              </button>
                            </>
                          )}

                          <button
                            type="button"
                            onClick={() => handleExportTemplate(selectedTemplate)}
                            className="p-1.5 text-slate-600 hover:text-blue-600 bg-white hover:bg-blue-50 border border-slate-200 rounded-lg text-xs font-bold transition shadow-2xs cursor-pointer flex items-center gap-1"
                            title="Eksportuj do pliku JSON"
                          >
                            <Download size={13} />
                            <span className="hidden sm:inline text-[10px]">Pobierz JSON</span>
                          </button>

                          {!selectedTemplate.isBuiltIn && (
                            <button
                              type="button"
                              onClick={() => handleRequestDeleteTemplate(selectedTemplate)}
                              className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition cursor-pointer"
                              title="Usuń ten szablon"
                              aria-label="Usuń ten szablon"
                            >
                              <Trash2 size={14} />
                            </button>
                          )}
                        </div>
                      </div>

                      {selectedTemplate.description && (
                        <p className="text-xs text-slate-600 leading-relaxed font-medium">
                          {selectedTemplate.description}
                        </p>
                      )}

                      {hasTemplatePersonalSpecialStudents(selectedTemplate) && (
                        <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-[11px] font-bold text-amber-900">
                          <ShieldAlert size={13} className="text-amber-600 shrink-0" />
                          <span>
                            Zawiera dane osobowe uczniów SPE ({selectedTemplate.structure.specialStudents?.length || 0}) — chronione RODO
                          </span>
                        </div>
                      )}

                      {selectedTemplate.tags && selectedTemplate.tags.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Tag size={12} className="text-slate-400 shrink-0" />
                          {selectedTemplate.tags.map((tag) => (
                            <span
                              key={tag}
                              className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white border border-slate-200 text-slate-600"
                            >
                              {tag}
                            </span>
                          ))}
                        </div>
                      )}

                      {editingTemplateId === selectedTemplate.id && (
                        <form
                          onSubmit={handleSaveTemplateEdit}
                          className="bg-white border border-amber-200 rounded-xl p-3 space-y-2.5 text-left"
                        >
                          <div className="text-[11px] font-black text-slate-800 uppercase tracking-wider">
                            Edycja metadanych szablonu
                          </div>
                          <div className="space-y-1">
                            <label
                              htmlFor="tpl-edit-name"
                              className="text-[10px] font-bold text-slate-600 uppercase block"
                            >
                              Nazwa szablonu *
                            </label>
                            <input
                              id="tpl-edit-name"
                              type="text"
                              value={editName}
                              onChange={(e) => {
                                setEditName(e.target.value);
                                if (editNameError) setEditNameError(null);
                              }}
                              className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold text-slate-900 focus:border-amber-500 outline-none"
                            />
                            {editNameError && (
                              <p className="text-[11px] font-semibold text-red-600" role="alert">
                                {editNameError}
                              </p>
                            )}
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            <div className="space-y-1">
                              <label
                                htmlFor="tpl-edit-desc"
                                className="text-[10px] font-bold text-slate-600 uppercase block"
                              >
                                Opis
                              </label>
                              <input
                                id="tpl-edit-desc"
                                type="text"
                                value={editDesc}
                                onChange={(e) => setEditDesc(e.target.value)}
                                className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium text-slate-900 focus:border-amber-500 outline-none"
                              />
                            </div>
                            <div className="space-y-1">
                              <label
                                htmlFor="tpl-edit-tags"
                                className="text-[10px] font-bold text-slate-600 uppercase block"
                              >
                                Tagi własne (po przecinku)
                              </label>
                              <input
                                id="tpl-edit-tags"
                                type="text"
                                value={editTagsInput}
                                onChange={(e) => setEditTagsInput(e.target.value)}
                                placeholder="np. profilowany, dwuzmianowy"
                                className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium text-slate-900 focus:border-amber-500 outline-none"
                              />
                            </div>
                          </div>
                          <div className="flex justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingTemplateId(null);
                                setEditNameError(null);
                              }}
                              className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-[11px] rounded-lg cursor-pointer"
                            >
                              Anuluj
                            </button>
                            <button
                              type="submit"
                              className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white font-bold text-[11px] rounded-lg cursor-pointer"
                            >
                              Zapisz zmiany
                            </button>
                          </div>
                        </form>
                      )}

                      {/* Full Stats Matrix */}
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 text-center text-xs">
                        <div className="bg-white border border-slate-200/80 p-2 rounded-xl">
                          <span className="text-[9px] text-slate-400 font-bold block uppercase">Oddziały</span>
                          <span className="text-sm font-black text-slate-800">{selectedTemplate.stats?.classesCount ?? selectedTemplate.structure.classes?.length ?? 0}</span>
                        </div>
                        <div className="bg-white border border-slate-200/80 p-2 rounded-xl">
                          <span className="text-[9px] text-slate-400 font-bold block uppercase">Nauczyciele</span>
                          <span className="text-sm font-black text-slate-800">{selectedTemplate.stats?.teachersCount ?? selectedTemplate.structure.teachers?.length ?? 0}</span>
                        </div>
                        <div className="bg-white border border-slate-200/80 p-2 rounded-xl">
                          <span className="text-[9px] text-slate-400 font-bold block uppercase">Sale i Gabinety</span>
                          <span className="text-sm font-black text-slate-800">{selectedTemplate.stats?.roomsCount ?? selectedTemplate.structure.rooms?.length ?? 0}</span>
                        </div>
                        <div className="bg-white border border-slate-200/80 p-2 rounded-xl">
                          <span className="text-[9px] text-slate-400 font-bold block uppercase">Przedmioty</span>
                          <span className="text-sm font-black text-slate-800">{selectedTemplate.stats?.subjectsCount ?? selectedTemplate.structure.subjects?.length ?? 0}</span>
                        </div>
                      </div>
                    </div>

                    {/* APPLY TEMPLATE CONFIGURATION SECTION */}
                    <div className="border border-indigo-150 bg-indigo-50/40 rounded-2xl p-4.5 space-y-4">
                      <div className="flex items-center gap-2">
                        <ArrowRight size={16} className="text-indigo-600" />
                        <h4 className="text-xs font-black text-slate-900 uppercase tracking-wide">
                          🚀 Konfiguracja wdrożenia szablonu
                        </h4>
                      </div>

                      {/* Year input & Class Promotion mode */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-left">
                        <div className="space-y-1">
                          <label
                            htmlFor="tpl-target-year-input"
                            className="text-[10px] font-bold text-slate-600 uppercase tracking-wider block"
                          >
                            Docelowy rok szkolny *
                          </label>
                          <input
                            id="tpl-target-year-input"
                            ref={targetYearInputRef}
                            type="text"
                            value={targetYear}
                            onChange={(e) => {
                              setTargetYear(e.target.value);
                              if (yearValidationError) setYearValidationError(null);
                            }}
                            placeholder="np. 2027/2028"
                            className={`w-full px-3 py-2 bg-white border rounded-xl text-xs font-bold text-slate-900 focus:border-indigo-500 outline-none ${
                              yearValidationError ? 'border-red-400 ring-1 ring-red-400' : 'border-slate-200'
                            }`}
                          />
                          {yearValidationError && (
                            <p className="text-[10px] font-semibold text-red-600 mt-1" role="alert">
                              {yearValidationError}
                            </p>
                          )}
                        </div>

                        <div className="space-y-1">
                          <label className="text-[10px] font-bold text-slate-600 uppercase tracking-wider block">
                            Tryb adaptacji klas
                          </label>
                          <select
                            value={applyMode}
                            onChange={(e) => setApplyMode(e.target.value as 'promote' | 'exact')}
                            className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-900 focus:border-indigo-500 outline-none"
                          >
                            <option value="promote">🎓 Promuj klasy o +1 rok wyżej (1A → 2A)</option>
                            <option value="exact">📋 Wczytaj strukturę klas 1:1 (bez zmian)</option>
                          </select>
                        </div>
                      </div>

                      {selectedTemplateContents?.classes && applyOptions.classes && applyMode === 'promote' && (
                        <div className="bg-white border border-indigo-200/80 rounded-xl p-3 space-y-2.5 text-left">
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                            <div className="space-y-1">
                              <label
                                htmlFor="tpl-max-grade-input"
                                className="text-[10px] font-bold text-slate-600 uppercase tracking-wider block"
                              >
                                Najwyższa klasa w szkole
                              </label>
                              <input
                                id="tpl-max-grade-input"
                                type="number"
                                min={1}
                                max={12}
                                value={applyMaxGrade}
                                onChange={(e) => {
                                  const val = parseInt(e.target.value, 10);
                                  if (Number.isFinite(val) && val >= 1 && val <= 12) {
                                    setApplyMaxGrade(val);
                                  }
                                }}
                                className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold text-slate-900 focus:border-indigo-500 outline-none"
                              />
                            </div>

                            {selectedTemplateContents?.assignments && applyOptions.assignments && (
                              <label className="flex items-center gap-2 cursor-pointer select-none text-xs font-semibold text-slate-700 pt-4 sm:pt-3">
                                <input
                                  type="checkbox"
                                  checked={copyPreviousAssignments}
                                  onChange={(e) => setCopyPreviousAssignments(e.target.checked)}
                                  className="rounded border-slate-300 text-indigo-600"
                                />
                                <span>Kopiuj przydziały z poprzedniego rocznika</span>
                              </label>
                            )}
                          </div>

                          {applyPromotionPreview && (
                            <div className="text-[11px] space-y-1 pt-1 border-t border-slate-100 text-slate-600">
                              <div className="flex flex-wrap gap-x-3 gap-y-1">
                                <span>
                                  Awansują: <strong>{applyPromotionPreview.promoted.length}</strong>
                                </span>
                                <span>
                                  Nowe klasy 1: <strong>{applyPromotionPreview.newFirstGrades.length}</strong>
                                </span>
                                {applyPromotionPreview.dropped.length > 0 && (
                                  <span className="text-rose-700">
                                    Odpadają ({applyPromotionPreview.dropped.length}):{' '}
                                    <strong>{applyPromotionPreview.dropped.map(c => c.name).join(', ')}</strong>
                                  </span>
                                )}
                              </div>
                              {applyPromotionPreview.skipped.length > 0 && (
                                <div className="text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5 font-semibold">
                                  Pominięte (nierozpoznany rocznik – pozostają bez zmian):{' '}
                                  {applyPromotionPreview.skipped.map(c => c.name).join(', ')}
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      )}

                      {/* Element Checkboxes */}
                      <div className="space-y-2 pt-1 text-left">
                        <label className="text-[10px] font-bold text-slate-600 uppercase tracking-wider block">
                          Elementy struktury do zastosowania:
                        </label>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                          {TEMPLATE_SECTION_KEYS.map((key) => {
                            const isAvailable = selectedTemplateContents ? selectedTemplateContents[key] : false;
                            return (
                              <label
                                key={key}
                                className={`flex items-center gap-2 select-none p-2 rounded-lg border transition ${
                                  isAvailable
                                    ? 'cursor-pointer bg-white border-slate-200'
                                    : 'cursor-not-allowed bg-slate-100 border-slate-200/70 opacity-50'
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  disabled={!isAvailable}
                                  checked={isAvailable && applyOptions[key]}
                                  onChange={(e) => handleToggleBrowseApplyOption(key, e.target.checked)}
                                  className="rounded border-slate-300 text-indigo-600 disabled:opacity-50"
                                />
                                <span className={`font-semibold ${isAvailable ? 'text-slate-800' : 'text-slate-400'}`}>
                                  {TEMPLATE_SECTION_LABELS[key]}
                                </span>
                              </label>
                            );
                          })}
                        </div>
                      </div>

                      <div className="pt-1 space-y-1.5">
                        <label
                          className={`flex items-center gap-2 select-none text-xs font-bold ${
                            willPromoteClasses
                              ? 'cursor-not-allowed text-slate-500'
                              : 'cursor-pointer text-slate-700'
                          }`}
                        >
                          <input
                            type="checkbox"
                            disabled={willPromoteClasses}
                            checked={willPromoteClasses ? true : clearLessons}
                            onChange={(e) => setClearLessons(e.target.checked)}
                            className="rounded border-slate-300 text-indigo-600 disabled:opacity-50"
                          />
                          <span>Wyczyść siatkę ułożonych lekcji (przygotuj czysty plan na nowy rok)</span>
                        </label>
                        {willPromoteClasses && (
                          <p className="text-[11px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
                            Opcja zachowania dotychczasowej siatki lekcji jest zablokowana podczas awansu klas — siatka lekcji i harmonogram sal na nowy rok zostaną utworzone od zera.
                          </p>
                        )}
                      </div>

                      {/* Execute Button */}
                      <button
                        type="button"
                        onClick={handlePrepareApply}
                        className="w-full py-3 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white text-xs font-black rounded-xl shadow-md transition flex items-center justify-center gap-2 cursor-pointer border-none"
                      >
                        <CheckCircle size={16} /> Zastosuj szablon i rozpocznij rok szkolny {targetYear}
                      </button>
                    </div>
                  </>
                ) : (
                  <div className="h-full flex flex-col items-center justify-center text-center p-8 text-slate-400 space-y-3">
                    <Bookmark size={36} className="text-slate-300 animate-pulse" />
                    <h4 className="text-sm font-black text-slate-700">Wybierz szablon z listy po lewej</h4>
                    <p className="text-xs text-slate-400 max-w-sm">
                      Wybierz wzorzec lub własny szablon, aby podglądnąć szczegóły i zaaplikować go na bieżący lub kolejny rok szkolny.
                    </p>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 2: SAVE CURRENT STRUCTURE AS TEMPLATE */}
          {activeTab === 'save' && (
            <div className="flex-1 overflow-y-auto p-6 md:p-8 space-y-6 max-w-4xl mx-auto w-full">
              <div className="border-b border-slate-200 pb-4">
                <span className="text-[10px] font-bold uppercase tracking-wider text-blue-700 bg-blue-100 px-2.5 py-1 rounded-full">
                  Zapis Szablonu
                </span>
                <h3 className="text-lg font-black text-slate-900 mt-2">
                  💾 Zapisz bieżącą strukturę szkoły jako Szablon
                </h3>
                <p className="text-xs text-slate-500 mt-1">
                  Wybierz kategorie oraz konkretne klasy, nauczycieli, sale, przedmioty i miejsca dyżurów. Niepowiązane odwołania zostaną oczyszczone przy zapisie.
                </p>
              </div>

              <form onSubmit={handleSaveCurrentAsTemplate} className="space-y-4">
                <div className="space-y-1">
                  <label
                    htmlFor="tpl-save-name"
                    className="text-[10px] font-bold text-slate-600 uppercase tracking-wider block"
                  >
                    Nazwa szablonu *
                  </label>
                  <input
                    id="tpl-save-name"
                    type="text"
                    required
                    value={saveName}
                    onChange={(e) => {
                      setSaveName(e.target.value);
                      if (saveNameError) setSaveNameError(null);
                    }}
                    placeholder="np. Szablon SP 15 – Struktura Bazowa"
                    className={`w-full px-4 py-2.5 bg-slate-50 border rounded-xl text-xs font-bold text-slate-900 focus:border-blue-500 outline-none ${
                      saveNameError ? 'border-red-400 ring-1 ring-red-400' : 'border-slate-200'
                    }`}
                  />
                  {saveNameError && (
                    <p className="text-[11px] font-semibold text-red-600" role="alert">
                      {saveNameError}
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="space-y-1">
                    <label
                      htmlFor="tpl-save-school-type"
                      className="text-[10px] font-bold text-slate-600 uppercase tracking-wider block"
                    >
                      Typ szkoły
                    </label>
                    <select
                      id="tpl-save-school-type"
                      value={saveSchoolType}
                      onChange={(e) => setSaveSchoolType(e.target.value as 'sp' | 'lo' | 'tech' | 'bs' | 'zsp' | 'custom')}
                      className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-900 focus:border-blue-500 outline-none"
                    >
                      <option value="sp">🏫 Szkoła Podstawowa</option>
                      <option value="lo">🎓 Liceum Ogólnokształcące</option>
                      <option value="tech">⚙️ Technikum</option>
                      <option value="bs">🔧 Szkoła Branżowa</option>
                      <option value="zsp">🧸 Zespół Szkolno-Przedszkolny</option>
                      <option value="custom">🏛️ Inna / Własna</option>
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label
                      htmlFor="tpl-save-desc"
                      className="text-[10px] font-bold text-slate-600 uppercase tracking-wider block"
                    >
                      Opis lub notatki (opcjonalnie)
                    </label>
                    <input
                      id="tpl-save-desc"
                      type="text"
                      value={saveDesc}
                      onChange={(e) => setSaveDesc(e.target.value)}
                      placeholder="np. Zawiera gabinety 1-3, pracownie i pensum"
                      className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:border-blue-500 outline-none"
                    />
                  </div>

                  <div className="space-y-1">
                    <label
                      htmlFor="tpl-save-tags"
                      className="text-[10px] font-bold text-slate-600 uppercase tracking-wider block"
                    >
                      Tagi własne (opcjonalnie)
                    </label>
                    <input
                      id="tpl-save-tags"
                      type="text"
                      value={saveTagsInput}
                      onChange={(e) => setSaveTagsInput(e.target.value)}
                      placeholder="np. wzorzec, nowy_rok"
                      className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:border-blue-500 outline-none"
                    />
                  </div>
                </div>

                {/* Live Dependency Alerts in Save */}
                {saveDependencyAnalysis.missingForAssignments.totalMissing > 0 && (
                  <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900">
                    <div className="flex items-start gap-2">
                      <Link2 size={15} className="text-amber-600 shrink-0 mt-0.5" />
                      <div>
                        <p className="font-bold">
                          Wybrane przydziały wymagają brakujących powiązanych elementów (
                          {saveDependencyAnalysis.missingForAssignments.totalMissing}):
                        </p>
                        <p className="text-[11px] text-amber-800">
                          {[
                            saveDependencyAnalysis.missingForAssignments.classLabels.length > 0
                              ? `Klasy: ${saveDependencyAnalysis.missingForAssignments.classLabels.join(', ')}`
                              : '',
                            saveDependencyAnalysis.missingForAssignments.teacherLabels.length > 0
                              ? `Nauczyciele: ${saveDependencyAnalysis.missingForAssignments.teacherLabels.join(', ')}`
                              : '',
                            saveDependencyAnalysis.missingForAssignments.subjectLabels.length > 0
                              ? `Przedmioty: ${saveDependencyAnalysis.missingForAssignments.subjectLabels.join(', ')}`
                              : '',
                            saveDependencyAnalysis.missingForAssignments.roomLabels.length > 0
                              ? `Sale: ${saveDependencyAnalysis.missingForAssignments.roomLabels.join(', ')}`
                              : '',
                            saveDependencyAnalysis.missingForAssignments.schoolGroupLabels.length > 0
                              ? `Grupy: ${saveDependencyAnalysis.missingForAssignments.schoolGroupLabels.join(', ')}`
                              : '',
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleResolveSaveMissingDependencies}
                      className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-[11px] font-bold cursor-pointer shrink-0"
                    >
                      Dołącz brakujące elementy
                    </button>
                  </div>
                )}

                {saveDependencyAnalysis.removalImpacts.length > 0 && (
                  <div className="bg-rose-50 border border-rose-200 rounded-xl p-3 text-[11px] text-rose-900 space-y-1">
                    <p className="font-black flex items-center gap-1.5">
                      <AlertTriangle size={14} className="text-rose-600 shrink-0" />
                      Skutki odznaczenia elementów ({saveDependencyAnalysis.removalImpacts.length}):
                    </p>
                    <p className="text-rose-700">
                      Odwołania do odznaczonych elementów zostaną automatycznie wyczyszczone podczas zapisu szablonu:
                    </p>
                    <ul className="list-disc pl-5 space-y-0.5 max-h-24 overflow-y-auto">
                      {saveDependencyAnalysis.removalImpacts.map((imp) => (
                        <li key={`${imp.category}-${imp.itemId}`}>
                          <strong>{imp.itemLabel}</strong> → dotyczy: {imp.effects.join(', ')}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Scope selection with per-item expandable checklists */}
                <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4.5 space-y-3">
                  <label className="text-[10px] font-bold text-slate-600 uppercase tracking-wider block">
                    Wybierz dane i konkretne elementy do uwzględnienia w szablonie:
                  </label>
                  {/* RODO warning when SPE students checkbox is checked */}
                  {saveOptions.specialStudents && (
                    <div
                      role="alert"
                      className="bg-amber-50 border border-amber-300 rounded-xl p-3 text-xs text-amber-900 flex items-start gap-2.5"
                    >
                      <ShieldAlert size={16} className="text-amber-600 shrink-0 mt-0.5" />
                      <div className="space-y-0.5">
                        <p className="font-black">
                          Ostrzeżenie RODO: Dołączasz dane osobowe uczniów ze wsparciem (SPE)
                        </p>
                        <p className="text-[11px] font-medium leading-relaxed">
                          Szablon będzie zawierał imiona, nazwiska oraz informacje o potrzebach wsparcia uczniów. Nie udostępniaj takiego szablonu jako wzorca publicznego ani nie eksportuj go bez podstawy prawnej.
                        </p>
                      </div>
                    </div>
                  )}

                  {/* Privacy & Teacher Anonymization Box */}
                  <div className="bg-white border border-slate-200 rounded-xl p-3 space-y-1.5">
                    <label
                      htmlFor="tpl-save-anonymize-teachers"
                      className="flex items-start gap-2.5 cursor-pointer select-none"
                    >
                      <input
                        id="tpl-save-anonymize-teachers"
                        type="checkbox"
                        checked={anonymizeTeachers}
                        onChange={(e) => setAnonymizeTeachers(e.target.checked)}
                        className="rounded border-slate-300 text-indigo-600 mt-0.5"
                      />
                      <div className="space-y-0.5">
                        <span className="font-bold text-slate-900 flex items-center gap-1.5">
                          <UserX size={13} className="text-indigo-600 shrink-0" />
                          Anonimizuj nauczycieli
                        </span>
                        <p className="text-[11px] text-slate-500 leading-snug">
                          Zastępuje imiona i nazwiska identyfikatorami RODO (Nauczyciel 1 / N1…), aktualizując wychowawstwa i wykluczenia dyżurów przy zachowaniu pensum oraz dostępności. Pola chwilowe (zastępstwa, nieaktywność i komentarz) są zawsze usuwane przy zapisie.
                        </p>
                      </div>
                    </label>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                    {TEMPLATE_SECTION_KEYS.map((key) => {
                      const idField = SECTION_TO_ID_FIELD[key];
                      const sectionItems = idField ? saveSelectableItemsBySection[key] || [] : [];
                      const impactCategory = SECTION_TO_IMPACT_CATEGORY[key];
                      const impactMap = impactCategory ? saveImpactsByCategory[impactCategory] : undefined;

                      return (
                        <div
                          key={key}
                          className={`bg-white p-2.5 rounded-xl border flex flex-col justify-between ${
                            key === 'specialStudents' && saveOptions.specialStudents
                              ? 'border-amber-300 bg-amber-50/30'
                              : 'border-slate-200'
                          }`}
                        >
                          <label className="flex items-center gap-2 cursor-pointer select-none">
                            <input
                              type="checkbox"
                              checked={saveOptions[key]}
                              onChange={(e) => handleToggleSaveSection(key, e.target.checked)}
                              className="rounded border-slate-300 text-blue-600"
                            />
                            <span className="font-semibold text-slate-800">
                              {TEMPLATE_SECTION_LABELS[key]}
                            </span>
                          </label>

                          {idField && sectionItems.length > 0 && (
                            <TemplateItemSelectionList
                              sectionTitle={TEMPLATE_SECTION_LABELS[key]}
                              items={sectionItems}
                              selectedIds={saveOptions[key] ? saveSelectedIds[idField] : []}
                              onChangeSelectedIds={(nextIds) =>
                                handleChangeSaveItemIds(key, idField, nextIds, sectionItems.length)
                              }
                              isExpanded={Boolean(expandedSaveSections[key])}
                              onToggleExpand={() =>
                                setExpandedSaveSections((prev) => ({
                                  ...prev,
                                  [key]: !prev[key],
                                }))
                              }
                              impactByItemId={impactMap}
                            />
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setActiveTab('browse')}
                    className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl transition cursor-pointer"
                  >
                    Anuluj
                  </button>
                  <button
                    type="submit"
                    className="px-6 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-black text-xs rounded-xl shadow-md transition flex items-center gap-2 cursor-pointer"
                  >
                    <CheckCircle size={15} /> Zapisz szablon w pamięci programu
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* TAB 3: TEMPLATE CONTENTS PREVIEW & SELECTIVE APPLY */}
          {activeTab === 'preview' && selectedTemplate && selectedTemplateContents && previewDependencyAnalysis && (
            <TemplatePreviewTab
              template={selectedTemplate}
              templateContents={selectedTemplateContents}
              applyOptions={applyOptions}
              selectedIds={previewSelectedIds}
              dependencyAnalysis={previewDependencyAnalysis}
              onChangeSelectedIds={handlePreviewChangeSelectedIds}
              onResolveMissingDependencies={handleResolvePreviewMissingDependencies}
              onBackToBrowse={() => setActiveTab('browse')}
              onPrepareApplyFromPreview={handlePrepareApply}
              targetYear={targetYear}
            />
          )}

        </div>

      </div>

      {/* Confirmation Dialog ("Co się stanie") in triggerConfirm style */}
      {pendingApplyConfirm && selectedTemplate && (
        <div
          className={`fixed inset-0 ${Z_INDEX_CLASSES.MODAL} bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4`}
          role="dialog"
          aria-modal="true"
          aria-labelledby="tpl-confirm-title"
        >
          <div className="bg-white border border-slate-200 rounded-3xl shadow-2xl max-w-lg w-full overflow-hidden p-5 space-y-4 text-left">
            <div className="flex items-start gap-3.5">
              <div
                className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${
                  pendingApplyConfirm.report.yearValidation.hasCollision ||
                  pendingApplyConfirm.report.dependencyWarnings.length > 0
                    ? 'bg-amber-100 text-amber-600'
                    : 'bg-emerald-100 text-emerald-600'
                }`}
              >
                <AlertTriangle size={18} />
              </div>
              <div className="space-y-1 flex-1">
                <h3 id="tpl-confirm-title" className="text-sm font-black text-slate-900 leading-tight">
                  Podsumowanie wdrożenia — Co się stanie?
                </h3>
                <p className="text-[11px] text-slate-500 font-semibold">
                  Szablon: „{selectedTemplate.name}” · Rok docelowy:{' '}
                  <strong className="text-slate-800">
                    {pendingApplyConfirm.report.yearValidation.normalizedYear}
                  </strong>
                </p>
              </div>
            </div>

            {/* Resulting counts */}
            <div className="grid grid-cols-4 gap-2 text-center bg-slate-50 border border-slate-200 rounded-2xl p-2.5">
              <div>
                <span className="text-[9px] font-bold uppercase text-slate-400 block">Klasy</span>
                <span className="text-sm font-black text-slate-800">
                  {pendingApplyConfirm.report.resultingCounts.classes}
                </span>
              </div>
              <div>
                <span className="text-[9px] font-bold uppercase text-slate-400 block">Nauczyciele</span>
                <span className="text-sm font-black text-slate-800">
                  {pendingApplyConfirm.report.resultingCounts.teachers}
                </span>
              </div>
              <div>
                <span className="text-[9px] font-bold uppercase text-slate-400 block">Sale</span>
                <span className="text-sm font-black text-slate-800">
                  {pendingApplyConfirm.report.resultingCounts.rooms}
                </span>
              </div>
              <div>
                <span className="text-[9px] font-bold uppercase text-slate-400 block">Przydziały</span>
                <span className="text-sm font-black text-slate-800">
                  {pendingApplyConfirm.report.resultingCounts.assignments}
                </span>
              </div>
            </div>

            {/* Year collision alert */}
            {pendingApplyConfirm.report.yearValidation.hasCollision && (
              <div className="bg-red-50 border border-red-200 rounded-xl p-3 text-xs text-red-800 space-y-1">
                <p className="font-black">
                  Wykryto kolizję roku szkolnego ({pendingApplyConfirm.report.yearValidation.normalizedYear})!
                </p>
                <p className="text-[11px] font-medium">
                  Dane dla klucza{' '}
                  <code className="font-mono bg-red-100 px-1 rounded">
                    {pendingApplyConfirm.report.yearValidation.yearKey}
                  </code>{' '}
                  istnieją już w:{' '}
                  {pendingApplyConfirm.report.yearValidation.collisionSources
                    .map((s) => (s === 'archive' ? 'archiwum lat szkolnych' : 'harmonogramie sal (schedData)'))
                    .join(' oraz ')}
                  . Czy chcesz nadpisać ten rok, wybrać inny rok, czy anulować?
                </p>
              </div>
            )}

            {/* Dependency warnings */}
            {pendingApplyConfirm.report.dependencyWarnings.length > 0 && (
              <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-[11px] text-amber-900 space-y-1">
                <p className="font-black uppercase text-[10px] tracking-wider text-amber-800">
                  Ostrzeżenia o zależnościach:
                </p>
                <ul className="list-disc pl-4 space-y-0.5 font-medium">
                  {pendingApplyConfirm.report.dependencyWarnings.map((warn, idx) => (
                    <li key={idx}>{warn}</li>
                  ))}
                </ul>
              </div>
            )}

            {/* Rejected / normalized references summary */}
            {pendingApplyConfirm.report.removedCounts.total > 0 && (
              <div className="bg-rose-50 border border-rose-200 rounded-xl p-3 text-[11px] text-rose-900 space-y-1">
                <p className="font-black">
                  Odrzucono lub wyczyszczono niespójne elementy:{' '}
                  <span>{pendingApplyConfirm.report.removedCounts.total}</span>
                </p>
                <ul className="list-disc pl-4 space-y-0.5 font-medium">
                  {pendingApplyConfirm.report.removedReasons.map((item, idx) => (
                    <li key={idx}>
                      {item.reason}: <strong>{item.count}</strong>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Actions in triggerConfirm style */}
            <div className="flex flex-wrap justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setPendingApplyConfirm(null)}
                className="px-3 py-1.5 border border-slate-300 text-slate-600 font-bold text-[10px] rounded-lg hover:bg-slate-50 transition cursor-pointer"
              >
                Anuluj
              </button>

              {pendingApplyConfirm.report.yearValidation.hasCollision ? (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setPendingApplyConfirm(null);
                      setTimeout(() => targetYearInputRef.current?.focus(), 0);
                    }}
                    className="px-3 py-1.5 border border-indigo-300 bg-indigo-50 text-indigo-700 font-bold text-[10px] rounded-lg hover:bg-indigo-100 transition cursor-pointer"
                  >
                    Wybierz inny rok
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmApply}
                    className="px-3 py-1.5 bg-red-600 hover:bg-red-700 text-white font-bold text-[10px] rounded-lg shadow-xs transition cursor-pointer"
                  >
                    Nadpisz istniejący rok
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={handleConfirmApply}
                  className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[10px] rounded-lg shadow-xs transition cursor-pointer"
                >
                  Potwierdź i zastosuj
                </button>
              )}
            </div>
          </div>
        </div>
      )}
      {/* Overwrite Template Warning Confirmation Dialog */}
      {pendingOverwriteTemplate && (
        <div
          className={`fixed inset-0 ${Z_INDEX_CLASSES.MODAL} bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4`}
          role="dialog"
          aria-modal="true"
          aria-labelledby="tpl-overwrite-title"
        >
          <div className="bg-white border border-slate-200 rounded-3xl shadow-2xl max-w-md w-full overflow-hidden p-5 space-y-4 text-left">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-full bg-amber-100 text-amber-600 flex items-center justify-center shrink-0">
                <AlertTriangle size={18} />
              </div>
              <div className="space-y-1 flex-1">
                <h3 id="tpl-overwrite-title" className="text-sm font-black text-slate-900">
                  Nadpisać szablon bieżącą strukturą?
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Zawartość szablonu <strong>„{pendingOverwriteTemplate.name}”</strong> zostanie trwale nadpisana danymi z bieżącego stanu szkoły ({currentAppState.yearLabel || 'Bieżący'}).
                </p>
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 bg-slate-50 border border-slate-200 rounded-xl p-2.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={overwriteKeepExistingScope}
                onChange={(e) => setOverwriteKeepExistingScope(e.target.checked)}
                className="rounded border-slate-300 text-indigo-600"
              />
              <span>Zachowaj dotychczasowy zakres sekcji tego szablonu</span>
            </label>

            <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 bg-slate-50 border border-slate-200 rounded-xl p-2.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={overwriteAnonymizeTeachers}
                onChange={(e) => setOverwriteAnonymizeTeachers(e.target.checked)}
                className="rounded border-slate-300 text-indigo-600"
              />
              <span>Anonimizuj nauczycieli przy nadpisaniu</span>
            </label>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingOverwriteTemplate(null)}
                className="px-3 py-1.5 border border-slate-300 text-slate-600 font-bold text-xs rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                Anuluj
              </button>
              <button
                type="button"
                onClick={handleConfirmOverwriteTemplate}
                className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs rounded-lg shadow-xs cursor-pointer"
              >
                Tak, nadpisz szablon
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Template Confirmation Dialog */}
      {pendingDeleteTemplate && (
        <div
          className={`fixed inset-0 ${Z_INDEX_CLASSES.MODAL} bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4`}
          role="dialog"
          aria-modal="true"
          aria-labelledby="tpl-delete-title"
        >
          <div className="bg-white border border-slate-200 rounded-3xl shadow-2xl max-w-md w-full overflow-hidden p-5 space-y-4 text-left">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-full bg-red-100 text-red-600 flex items-center justify-center shrink-0">
                <Trash2 size={18} />
              </div>
              <div className="space-y-1 flex-1">
                <h3 id="tpl-delete-title" className="text-sm font-black text-slate-900">
                  Usunąć szablon struktury?
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Czy na pewno chcesz trwale usunąć szablon <strong>„{pendingDeleteTemplate.name}”</strong>? Tej operacji nie można cofnąć.
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingDeleteTemplate(null)}
                className="px-3 py-1.5 border border-slate-300 text-slate-600 font-bold text-xs rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                Anuluj
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteTemplate}
                className="px-3 py-1.5 bg-red-600 hover:bg-red-700 text-white font-bold text-xs rounded-lg shadow-xs cursor-pointer"
              >
                Tak, usuń szablon
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SPE Personal Data RODO Export Guard Confirmation Dialog */}
      {pendingSpeExportTemplate && (
        <div
          className={`fixed inset-0 ${Z_INDEX_CLASSES.MODAL} bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4`}
          role="dialog"
          aria-modal="true"
          aria-labelledby="tpl-spe-export-title"
        >
          <div className="bg-white border border-amber-200 rounded-3xl shadow-2xl max-w-lg w-full overflow-hidden p-5 space-y-4 text-left">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-full bg-amber-100 text-amber-600 flex items-center justify-center shrink-0">
                <ShieldAlert size={18} />
              </div>
              <div className="space-y-1 flex-1">
                <h3 id="tpl-spe-export-title" className="text-sm font-black text-slate-900">
                  Szablon zawiera dane osobowe uczniów SPE (RODO)
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Szablon <strong>„{pendingSpeExportTemplate.name}”</strong> zawiera dane{' '}
                  <strong>{pendingSpeExportTemplate.structure.specialStudents?.length || 0}</strong> uczniów ze wsparciem (imię, nazwisko, typ wsparcia/orzeczenia). Eksport do pliku JSON oznacza wyprowadzenie tych danych poza aplikację.
                </p>
              </div>
            </div>

            <label className="flex items-start gap-2 text-xs font-semibold text-amber-900 bg-amber-50 border border-amber-200 rounded-xl p-3 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={confirmSpeExportRodo}
                onChange={(e) => setConfirmSpeExportRodo(e.target.checked)}
                className="rounded border-amber-400 text-amber-600 mt-0.5"
              />
              <span>
                Potwierdzam, że posiadam podstawę prawną (RODO) i wyrażam zgodę na wyeksportowanie danych osobowych uczniów SPE.
              </span>
            </label>

            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setPendingSpeExportTemplate(null);
                  setConfirmSpeExportRodo(false);
                }}
                className="px-3 py-1.5 border border-slate-300 text-slate-600 font-bold text-xs rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                Anuluj
              </button>
              <button
                type="button"
                onClick={() => {
                  const stripped = stripSpecialStudentsFromTemplate(pendingSpeExportTemplate);
                  setPendingSpeExportTemplate(null);
                  setConfirmSpeExportRodo(false);
                  setPendingPasswordExportTemplate(stripped);
                }}
                className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-lg shadow-xs cursor-pointer"
              >
                Eksportuj bezpiecznie bez uczniów SPE
              </button>
              <button
                type="button"
                disabled={!confirmSpeExportRodo}
                onClick={() => {
                  const target = pendingSpeExportTemplate;
                  setPendingSpeExportTemplate(null);
                  setConfirmSpeExportRodo(false);
                  setPendingPasswordExportTemplate(target);
                }}
                className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 disabled:opacity-40 disabled:cursor-not-allowed text-white font-bold text-xs rounded-lg shadow-xs cursor-pointer"
              >
                Eksportuj z uczniami SPE
              </button>
            </div>
          </div>
        </div>
      )}
    </div>

    {/* BackupPasswordModal: Plaintext Warning & Optional AES-GCM Password Encryption for Template Export */}
    <BackupPasswordModal
      isOpen={Boolean(pendingPasswordExportTemplate)}
      onClose={() => setPendingPasswordExportTemplate(null)}
      mode="export"
      onSubmit={handleExportEncryptedTemplate}
      onSkip={handleExportPlaintextTemplate}
    />

    {/* BackupPasswordModal: Password Prompt for Encrypted Template Import */}
    <BackupPasswordModal
      isOpen={Boolean(pendingEncryptedImport)}
      onClose={() => {
        setPendingEncryptedImport(null);
        setImportPasswordError('');
      }}
      mode="import"
      errorMsg={importPasswordError}
      onSubmit={handleDecryptAndImportTemplate}
    />
    </>
  );
}
