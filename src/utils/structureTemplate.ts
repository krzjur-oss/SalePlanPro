/**
 * SalePlan Pro – System Planowania Lekcji, Sal i Dyżurów Nauczycielskich
 * Moduł: Walidacja, Statystyki i Obsługa Wersji 2 Szablonów Struktury Szkoły
 */

import { z } from 'zod';
import {
  AppState,
  ArchiveEntry,
  Assignment,
  Building,
  Class,
  ClassRoom,
  Floor,
  GeneratorSettings,
  Homeroom,
  HomeroomState,
  Hour,
  MiejsceDyzuru,
  SchedData,
  SchoolGroup,
  SchoolStructureTemplate,
  SchoolStructureTemplateContents,
  SchoolStructureTemplateStats,
  SpecialStudent,
  Subject,
  SupportStaff,
  Teacher,
} from '../types';
import { colKey, flattenColumns, uid } from '../utils';
import {
  inferDefaultMaxGrade,
  promoteClasses,
  PromoteClassesResult,
  remapAssignmentsAfterPromotion,
  remapHomeroomsAfterPromotion,
} from './classPromotion';
import {
  AssignmentSchema,
  BuildingSchema,
  ClassSchema,
  FloorSchema,
  GeneratorSettingsSchema,
  HourSchema,
  MiejsceDyzuruSchema,
  PrzerwaSchema,
  RoomSchema,
  SpecialAssignmentSchema,
  SpecialStudentSchema,
  SubjectSchema,
  SupportStaffSchema,
  TeacherSchema,
  sanitizeProtoPollution,
} from './validationSchemas';
import { anonymizeTemplateStructure } from './anonymization';

export const MAX_TEMPLATE_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

export type TemplateSectionKey = keyof SchoolStructureTemplateContents;

export const TEMPLATE_SECTION_KEYS: readonly TemplateSectionKey[] = [
  'schoolInfo',
  'timeslots',
  'pensumConfig',
  'infrastructure',
  'subjects',
  'teachers',
  'supportStaff',
  'classes',
  'schoolGroups',
  'specialStudents',
  'homerooms',
  'assignments',
  'dutySpots',
  'dutyBreaksSettings',
  'generatorSettings',
] as const;

export interface TemplateValidationResult {
  isValid: boolean;
  data?: SchoolStructureTemplate;
  errors: string[];
  warnings: string[];
}

const TemplateSchoolSchema = z.object({
  name: z.string().optional(),
  short: z.string().optional(),
  phone: z.string().optional(),
  web: z.string().optional(),
  basePensumConfig: z.record(z.string(), z.number()).optional(),
  overtimeDefaultHandling: z.enum(['overtime', 'second_contract']).optional(),
}).passthrough();

const TemplateSchoolGroupSchema = z.object({
  id: z.string(),
  name: z.string(),
  color: z.string().optional(),
  classId: z.string().optional(),
  partitionId: z.string().optional(),
  studentIds: z.array(z.string()).optional(),
}).passthrough();

const TemplateHomeroomEntrySchema = z.object({
  className: z.string(),
  teacherAbbr: z.string().optional(),
  className2: z.string().optional(),
  teacherAbbr2: z.string().optional(),
}).passthrough();

const TemplateDutySpotSchema = MiejsceDyzuruSchema.extend({
  desc: z.string().optional(),
  floor: z.string().optional(),
  teachersNeeded: z.number().optional(),
  connectedRooms: z.array(z.string()).optional(),
  isTransitional: z.boolean().optional(),
}).passthrough();

const TemplateDutySettingsSchema = z.object({
  autoBalance: z.boolean().optional().default(true),
  maxPerTeacher: z.number().optional().default(2),
  excludeTeachers: z.array(z.string()).optional().default([]),
}).passthrough();

const TemplateContentsSchema = z.object({
  schoolInfo: z.boolean().optional(),
  timeslots: z.boolean().optional(),
  pensumConfig: z.boolean().optional(),
  infrastructure: z.boolean().optional(),
  subjects: z.boolean().optional(),
  teachers: z.boolean().optional(),
  supportStaff: z.boolean().optional(),
  classes: z.boolean().optional(),
  schoolGroups: z.boolean().optional(),
  specialStudents: z.boolean().optional(),
  homerooms: z.boolean().optional(),
  assignments: z.boolean().optional(),
  dutySpots: z.boolean().optional(),
  dutyBreaksSettings: z.boolean().optional(),
  generatorSettings: z.boolean().optional(),
}).passthrough();

export const TemplateStructureSchema = z.object({
  school: TemplateSchoolSchema.optional(),
  timeslots: z.array(HourSchema).optional(),
  hours: z.array(z.string()).optional(),
  buildings: z.array(BuildingSchema).optional(),
  floors: z.array(FloorSchema).optional(),
  subjects: z.array(SubjectSchema).optional(),
  teachers: z.array(TeacherSchema).optional(),
  supportStaff: z.array(SupportStaffSchema).optional(),
  classes: z.array(ClassSchema).optional(),
  schoolGroups: z.array(TemplateSchoolGroupSchema).optional(),
  rooms: z.array(RoomSchema).optional(),
  homerooms: z.record(z.string(), TemplateHomeroomEntrySchema).optional(),
  assignments: z.array(AssignmentSchema).optional(),
  specialStudents: z.array(SpecialStudentSchema).optional(),
  specialAssignments: z.array(SpecialAssignmentSchema).optional(),
  dutySpots: z.array(TemplateDutySpotSchema).optional(),
  dutyBreaks: z.array(PrzerwaSchema).optional(),
  dutySettings: TemplateDutySettingsSchema.optional(),
  generatorSettings: GeneratorSettingsSchema.optional(),
}).passthrough();

export const SchoolStructureTemplateSchema = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(1, 'Nazwa szablonu nie może być pusta.'),
  description: z.string().optional(),
  createdAt: z.string().optional(),
  sourceYear: z.string().optional(),
  isBuiltIn: z.boolean().optional(),
  schoolType: z.enum(['sp', 'lo', 'tech', 'bs', 'zsp', 'custom']).optional(),
  schemaVersion: z.union([z.literal(1), z.literal(2)]).optional(),
  contents: TemplateContentsSchema.optional(),
  tags: z.unknown().optional(),
  customTags: z.array(z.string()).optional(),
  stats: z.unknown().optional(),
  structure: TemplateStructureSchema,
}).passthrough();

/**
 * Liczy statystyki szablonu WYŁĄCZNIE na podstawie przekazanej struktury.
 */
export function computeTemplateStats(
  structure?: Partial<SchoolStructureTemplate['structure']> | null
): SchoolStructureTemplateStats {
  const s = structure ?? {};
  return {
    classesCount: Array.isArray(s.classes) ? s.classes.length : 0,
    teachersCount: Array.isArray(s.teachers) ? s.teachers.length : 0,
    roomsCount: Array.isArray(s.rooms) ? s.rooms.length : 0,
    subjectsCount: Array.isArray(s.subjects) ? s.subjects.length : 0,
    buildingsCount: Array.isArray(s.buildings) ? s.buildings.length : 0,
    dutySpotsCount: Array.isArray(s.dutySpots) ? s.dutySpots.length : 0,
  };
}

/**
 * Generuje tagi szablonu WYŁĄCZNIE na podstawie struktury i typu szkoły.
 */
export function computeTemplateTags(
  structure?: Partial<SchoolStructureTemplate['structure']> | null,
  schoolType?: SchoolStructureTemplate['schoolType']
): string[] {
  const stats = computeTemplateStats(structure);
  const typeTagMap: Record<NonNullable<SchoolStructureTemplate['schoolType']>, string> = {
    sp: 'SP',
    lo: 'LO',
    tech: 'TECH',
    bs: 'BS',
    zsp: 'ZSP',
    custom: 'Własna',
  };

  const tags: string[] = [];
  if (schoolType && typeTagMap[schoolType]) {
    tags.push(typeTagMap[schoolType]);
  }
  if (stats.classesCount > 0) tags.push(`${stats.classesCount} klas`);
  if (stats.teachersCount > 0) tags.push(`${stats.teachersCount} naucz.`);
  if (stats.roomsCount > 0) tags.push(`${stats.roomsCount} sal`);
  if (stats.subjectsCount > 0) tags.push(`${stats.subjectsCount} przedm.`);
  if (stats.dutySpotsCount > 0) tags.push(`${stats.dutySpotsCount} dyż.`);
  return tags;
}

/**
 * Wylicza flagi zawartości dla szablonów v1 (lub gdy brak `contents`) na podstawie niepustości pól `structure`.
 */
export function inferTemplateContentsFromStructure(
  structure?: Partial<SchoolStructureTemplate['structure']> | null
): Required<SchoolStructureTemplateContents> {
  const s = structure ?? {};
  const school = s.school;

  return {
    schoolInfo: Boolean(
      school &&
        (Boolean(school.name?.trim()) ||
          Boolean(school.short?.trim()) ||
          Boolean(school.phone?.trim()) ||
          Boolean(school.web?.trim()))
    ),
    timeslots: Boolean(
      (Array.isArray(s.timeslots) && s.timeslots.length > 0) ||
        (Array.isArray(s.hours) && s.hours.length > 0)
    ),
    pensumConfig: Boolean(
      school &&
        ((school.basePensumConfig && Object.keys(school.basePensumConfig).length > 0) ||
          school.overtimeDefaultHandling !== undefined)
    ),
    infrastructure: Boolean(
      (Array.isArray(s.buildings) && s.buildings.length > 0) ||
        (Array.isArray(s.floors) && s.floors.length > 0) ||
        (Array.isArray(s.rooms) && s.rooms.length > 0)
    ),
    subjects: Boolean(Array.isArray(s.subjects) && s.subjects.length > 0),
    teachers: Boolean(Array.isArray(s.teachers) && s.teachers.length > 0),
    supportStaff: Boolean(Array.isArray(s.supportStaff) && s.supportStaff.length > 0),
    classes: Boolean(Array.isArray(s.classes) && s.classes.length > 0),
    schoolGroups: Boolean(Array.isArray(s.schoolGroups) && s.schoolGroups.length > 0),
    specialStudents: Boolean(
      (Array.isArray(s.specialStudents) && s.specialStudents.length > 0) ||
        (Array.isArray(s.specialAssignments) && s.specialAssignments.length > 0)
    ),
    homerooms: Boolean(s.homerooms && typeof s.homerooms === 'object' && Object.keys(s.homerooms).length > 0),
    assignments: Boolean(Array.isArray(s.assignments) && s.assignments.length > 0),
    dutySpots: Boolean(Array.isArray(s.dutySpots) && s.dutySpots.length > 0),
    dutyBreaksSettings: Boolean(
      (Array.isArray(s.dutyBreaks) && s.dutyBreaks.length > 0) ||
        (s.dutySettings && typeof s.dutySettings === 'object' && Object.keys(s.dutySettings).length > 0)
    ),
    generatorSettings: Boolean(
      s.generatorSettings &&
        typeof s.generatorSettings === 'object' &&
        Object.keys(s.generatorSettings).length > 0
    ),
  };
}

/**
 * Zwraca kompletne flagi zawartości: dla v2 bierze `template.contents`, dla v1 wylicza z niepustości pól.
 */
export function resolveTemplateContents(
  template?: Pick<SchoolStructureTemplate, 'schemaVersion' | 'contents' | 'structure'> | null
): Required<SchoolStructureTemplateContents> {
  if (!template) {
    return inferTemplateContentsFromStructure(null);
  }
  if (template.schemaVersion === 2 && template.contents) {
    const inferred = inferTemplateContentsFromStructure(template.structure);
    return {
      schoolInfo: template.contents.schoolInfo ?? inferred.schoolInfo,
      timeslots: template.contents.timeslots ?? inferred.timeslots,
      pensumConfig: template.contents.pensumConfig ?? inferred.pensumConfig,
      infrastructure: template.contents.infrastructure ?? inferred.infrastructure,
      subjects: template.contents.subjects ?? inferred.subjects,
      teachers: template.contents.teachers ?? inferred.teachers,
      supportStaff: template.contents.supportStaff ?? inferred.supportStaff,
      classes: template.contents.classes ?? inferred.classes,
      schoolGroups: template.contents.schoolGroups ?? inferred.schoolGroups,
      specialStudents: template.contents.specialStudents ?? inferred.specialStudents,
      homerooms: template.contents.homerooms ?? inferred.homerooms,
      assignments: template.contents.assignments ?? inferred.assignments,
      dutySpots: template.contents.dutySpots ?? inferred.dutySpots,
      dutyBreaksSettings: template.contents.dutyBreaksSettings ?? inferred.dutyBreaksSettings,
      generatorSettings: template.contents.generatorSettings ?? inferred.generatorSettings,
    };
  }
  return inferTemplateContentsFromStructure(template.structure);
}

/**
 * Waliduje surowy szablon (tekst JSON lub obiekt z IndexedDB), chroni przed prototype pollution,
 * egzekwuje limit rozmiaru 5 MB oraz ZAWSZE przelicza `stats` i `tags` ze `structure`.
 */
const SPOOFED_METRIC_TAG_REGEX = /^\d+\s+(klas|naucz\.|sal|przedm\.|dyż\.)$/i;

export function sanitizeCustomTags(rawTags?: string[] | null): string[] {
  if (!Array.isArray(rawTags)) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const tag of rawTags) {
    const clean = typeof tag === 'string' ? tag.trim() : '';
    if (!clean || SPOOFED_METRIC_TAG_REGEX.test(clean)) continue;
    const norm = clean.toLowerCase();
    if (seen.has(norm)) continue;
    seen.add(norm);
    result.push(clean);
  }
  return result;
}

export function validateTemplate(rawInput: unknown): TemplateValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  let rawObj: unknown;

  if (typeof rawInput === 'string') {
    const byteLength = new TextEncoder().encode(rawInput).length;
    if (byteLength > MAX_TEMPLATE_FILE_SIZE_BYTES) {
      return {
        isValid: false,
        errors: ['Plik szablonu przekracza maksymalny dopuszczalny rozmiar 5 MB.'],
        warnings: [],
      };
    }
    try {
      rawObj = JSON.parse(rawInput);
    } catch (parseErr: unknown) {
      const msg = parseErr instanceof Error ? parseErr.message : 'SyntaxError';
      return {
        isValid: false,
        errors: [`Błąd składni JSON szablonu (${msg}).`],
        warnings: [],
      };
    }
  } else {
    rawObj = rawInput;
  }

  if (!rawObj || typeof rawObj !== 'object' || Array.isArray(rawObj)) {
    return {
      isValid: false,
      errors: ['Szablon musi być poprawnym obiektem JSON.'],
      warnings: [],
    };
  }

  const sanitized = sanitizeProtoPollution(rawObj) as Record<string, unknown>;
  const parseResult = SchoolStructureTemplateSchema.safeParse(sanitized);

  if (!parseResult.success) {
    parseResult.error.issues.forEach((issue) => {
      const path = issue.path.join('.');
      errors.push(`Nieprawidłowy szablon [${path || 'korzeń'}]: ${issue.message}`);
    });
    return {
      isValid: false,
      errors,
      warnings,
    };
  }

  const parsed = parseResult.data;
  const structure = parsed.structure as SchoolStructureTemplate['structure'];

  const contents: Required<SchoolStructureTemplateContents> =
    parsed.schemaVersion === 2 && parsed.contents
      ? resolveTemplateContents({
          schemaVersion: 2,
          contents: parsed.contents as SchoolStructureTemplateContents,
          structure,
        })
      : inferTemplateContentsFromStructure(structure);

  const stats = computeTemplateStats(structure);
  const computedTags = computeTemplateTags(structure, parsed.schoolType);
  const customTags = sanitizeCustomTags(parsed.customTags);
  const tags = customTags.length > 0 ? Array.from(new Set([...computedTags, ...customTags])) : computedTags;

  const normalizedTemplate: SchoolStructureTemplate = {
    id: parsed.id && parsed.id.trim().length > 0 ? parsed.id : `tpl_${Date.now()}`,
    name: parsed.name,
    ...(parsed.description !== undefined ? { description: parsed.description } : {}),
    createdAt: parsed.createdAt || new Date().toISOString(),
    ...(parsed.sourceYear !== undefined ? { sourceYear: parsed.sourceYear } : {}),
    isBuiltIn: Boolean(parsed.isBuiltIn),
    ...(parsed.schoolType !== undefined ? { schoolType: parsed.schoolType } : {}),
    schemaVersion: 2,
    contents,
    tags,
    ...(customTags.length > 0 ? { customTags } : {}),
    stats,
    structure,
  };

  return {
    isValid: true,
    data: normalizedTemplate,
    errors,
    warnings,
  };
}

// -------------------------------------------------------------
// WALIDACJA ROKU DOCELOWEGO, NORMALIZACJA REFERENCJI I BUILDER
// -------------------------------------------------------------

export const TARGET_YEAR_REGEX = /^(\d{4})\/(\d{4})$/;

export interface TargetYearValidationResult {
  isValid: boolean;
  error?: string;
  normalizedYear: string;
  yearKey: string;
  hasCollision: boolean;
  collisionSources: Array<'archive' | 'schedData'>;
}

/**
 * Waliduje rok docelowy regexem `/^\d{4}\/\d{4}$/` (drugi rok = pierwszy + 1)
 * oraz wykrywa kolizję `yearKey` z archiwum lat lub `schedData`.
 */
export function validateTargetYear(
  targetYear: string,
  context?: {
    archive?: ArchiveEntry[];
    schedData?: SchedData;
  }
): TargetYearValidationResult {
  const normalizedYear = (targetYear || '').trim();
  const yearKey = 'y_' + normalizedYear.replace(/[\/\s-]/g, '_');

  const collisionSources: Array<'archive' | 'schedData'> = [];
  if (context?.archive?.some((entry) => entry.yearKey === yearKey)) {
    collisionSources.push('archive');
  }
  if (
    context?.schedData &&
    Object.prototype.hasOwnProperty.call(context.schedData, yearKey) &&
    context.schedData[yearKey] != null
  ) {
    collisionSources.push('schedData');
  }
  const hasCollision = collisionSources.length > 0;

  const match = normalizedYear.match(TARGET_YEAR_REGEX);
  if (!match) {
    return {
      isValid: false,
      error: 'Rok docelowy musi mieć format RRRR/RRRR (np. 2027/2028).',
      normalizedYear,
      yearKey,
      hasCollision,
      collisionSources,
    };
  }

  const y1 = parseInt(match[1], 10);
  const y2 = parseInt(match[2], 10);
  if (y2 !== y1 + 1) {
    return {
      isValid: false,
      error: 'Drugi rok w zakresie musi być równy pierwszemu + 1 (np. 2027/2028).',
      normalizedYear,
      yearKey,
      hasCollision,
      collisionSources,
    };
  }

  return {
    isValid: true,
    normalizedYear,
    yearKey,
    hasCollision,
    collisionSources,
  };
}

export interface TemplateApplyRemovalCounts {
  assignments: number;
  schoolGroups: number;
  specialStudents: number;
  homerooms: number;
  preferredRooms: number;
  total: number;
}

export interface TemplateApplyRemovalReason {
  category: 'assignments' | 'schoolGroups' | 'specialStudents' | 'homerooms' | 'preferredRooms';
  reason: string;
  count: number;
}

export interface TemplateApplyReport {
  resultingCounts: {
    classes: number;
    teachers: number;
    rooms: number;
    subjects: number;
    assignments: number;
    schoolGroups: number;
    specialStudents: number;
    homerooms: number;
  };
  removedCounts: TemplateApplyRemovalCounts;
  removedReasons: TemplateApplyRemovalReason[];
  dependencyWarnings: string[];
  promotionSummary: {
    promotedCount: number;
    newFirstGradesCount: number;
    droppedClasses: string[];
    skippedClasses: string[];
  } | null;
  yearValidation: TargetYearValidationResult;
  effectiveClearLessons: boolean;
}

export interface BuildAppStateOptions {
  targetYear: string;
  applyMode: 'promote' | 'exact';
  maxGrade?: number;
  applyOptions: Partial<SchoolStructureTemplateContents>;
  copyPreviousAssignments?: boolean;
  clearLessons?: boolean;
  /**
   * Gdy true, odznaczone sekcje (lub brakujące w szablonie) są resetowane do pustych/domyślnych wartości
   * zamiast dziedziczenia z bieżącego `currentAppState` (używane przy tworzeniu nowego roku szkolnego).
   */
  resetUnselectedSections?: boolean;
  currentSchedData?: SchedData;
  archive?: ArchiveEntry[];
  idFactory?: (prefix: string) => string;
}

export interface BuildAppStateResult {
  newAppState: AppState;
  nextSchedData?: SchedData;
  report: TemplateApplyReport;
}

/**
 * Normalizuje referencje w zbudowanym stanie `AppState`:
 * - usuwa osierocone `schoolGroups` i `specialStudents` dla nieistniejących klas,
 * - usuwa `assignments` z nieistniejącym `classId`, `teacherId`, `subjectId`, `roomId`, `groupId` lub `linkedClassIds`,
 * - czyści `homerooms` i `preferredRooms` wskazujące nieistniejące sale lub klasy,
 * - zwraca zaktualizowany stan oraz dokładne liczniki i powody odrzuceń.
 */
export function normalizeAppStateReferences(appState: AppState): {
  appState: AppState;
  removedCounts: TemplateApplyRemovalCounts;
  removedReasons: TemplateApplyRemovalReason[];
} {
  const next: AppState = JSON.parse(JSON.stringify(appState));

  const validClassIds = new Set(next.classes.map((c) => c.id));
  const validClassNamesNorm = new Set<string>();
  next.classes.forEach((c) => {
    if (c.name?.trim()) validClassNamesNorm.add(c.name.trim().toLowerCase());
    if (c.abbr?.trim()) validClassNamesNorm.add(c.abbr.trim().toLowerCase());
  });

  const validTeacherIds = new Set(next.teachers.map((t) => t.id));
  const validSubjectIds = new Set(next.subjects.map((s) => s.id));

  const validRoomIds = new Set<string>();
  const validRoomKeysAndIds = new Set<string>();

  (next.planLekcji.rooms || []).forEach((rm) => {
    if (rm.id) {
      validRoomIds.add(rm.id);
      validRoomKeysAndIds.add(rm.id);
    }
    if (rm.name) {
      validRoomKeysAndIds.add(rm.name);
    }
  });

  const safeFloors = (next.floors || []).map((floor) => ({
    ...floor,
    segments: Array.isArray(floor?.segments)
      ? floor.segments.map((seg) => ({
          ...seg,
          rooms: Array.isArray(seg?.rooms) ? seg.rooms : [],
        }))
      : [],
  }));

  flattenColumns(safeFloors).forEach((col) => {
    const ck = colKey(col);
    validRoomKeysAndIds.add(ck);
    if (col.room.id) {
      validRoomIds.add(col.room.id);
      validRoomKeysAndIds.add(col.room.id);
    }
    if (col.room.num) {
      validRoomKeysAndIds.add(col.room.num);
    }
  });

  const reasonMap = new Map<string, TemplateApplyRemovalReason>();
  const recordRemoval = (
    category: TemplateApplyRemovalReason['category'],
    reason: string,
    count: number = 1
  ) => {
    const key = `${category}|${reason}`;
    const existing = reasonMap.get(key);
    if (existing) {
      existing.count += count;
    } else {
      reasonMap.set(key, { category, reason, count });
    }
  };

  // 1. Normalizacja schoolGroups (nieistniejące klasy)
  const rawGroups = next.planLekcji.schoolGroups || [];
  const validGroups = rawGroups.filter((g) => {
    if (g.classId && !validClassIds.has(g.classId)) {
      return false;
    }
    return true;
  });
  const removedSchoolGroups = rawGroups.length - validGroups.length;
  if (removedSchoolGroups > 0) {
    recordRemoval('schoolGroups', 'Grupy międzyklasowe dla nieistniejących klas', removedSchoolGroups);
  }
  next.planLekcji.schoolGroups = validGroups;
  const validGroupIds = new Set(validGroups.map((g) => g.id));

  // Wyczyść ewentualne nieistniejące groupIds w klasach
  next.classes = next.classes.map((cl) => ({
    ...cl,
    groupIds: Array.isArray(cl.groupIds) ? cl.groupIds.filter((gid) => validGroupIds.has(gid)) : [],
  }));
  next.planLekcji.classes = next.classes;

  // 2. Normalizacja specialStudents (nieistniejące klasy) i osieroconych specialAssignments
  const rawSpecialStudents = next.planLekcji.specialStudents || [];
  const validSpecialStudents = rawSpecialStudents.filter((st) => {
    if (st.classId && !validClassIds.has(st.classId)) {
      return false;
    }
    return true;
  });
  const removedSpecialStudents = rawSpecialStudents.length - validSpecialStudents.length;
  if (removedSpecialStudents > 0) {
    recordRemoval('specialStudents', 'Uczniowie SPE przypisani do nieistniejących klas', removedSpecialStudents);
  }
  next.planLekcji.specialStudents = validSpecialStudents;
  const validStudentIds = new Set(validSpecialStudents.map((s) => s.id));
  next.planLekcji.specialAssignments = (next.planLekcji.specialAssignments || []).filter((sa) => {
    if (!validStudentIds.has(sa.studentId)) return false;
    if (sa.teacherId && !validTeacherIds.has(sa.teacherId)) return false;
    if (!validSubjectIds.has(sa.subjectId)) return false;
    if (sa.roomId && !validRoomIds.has(sa.roomId)) return false;
    return true;
  });

  // 3. Normalizacja assignments (classId, teacherId, subjectId, roomId, groupId, linkedClassIds)
  const rawAssignments = next.planLekcji.assignments || [];
  const validAssignments: Assignment[] = [];

  for (const asg of rawAssignments) {
    if (!asg.classId || !validClassIds.has(asg.classId)) {
      recordRemoval('assignments', 'Przydziały z nieistniejącą klasą (classId)');
      continue;
    }
    if (asg.teacherId !== null && asg.teacherId !== undefined && !validTeacherIds.has(asg.teacherId)) {
      recordRemoval('assignments', 'Przydziały z nieistniejącym nauczycielem (teacherId)');
      continue;
    }
    if (!asg.subjectId || !validSubjectIds.has(asg.subjectId)) {
      recordRemoval('assignments', 'Przydziały z nieistniejącym przedmiotem (subjectId)');
      continue;
    }
    if (asg.roomId !== null && asg.roomId !== undefined && asg.roomId !== '' && !validRoomIds.has(asg.roomId)) {
      recordRemoval('assignments', 'Przydziały z nieistniejącą salą (roomId)');
      continue;
    }
    if (asg.groupId !== null && asg.groupId !== undefined && asg.groupId !== '' && !validGroupIds.has(asg.groupId)) {
      recordRemoval('assignments', 'Przydziały z nieistniejącą grupą (groupId)');
      continue;
    }
    if (Array.isArray(asg.linkedClassIds) && asg.linkedClassIds.some((cid) => !validClassIds.has(cid))) {
      recordRemoval('assignments', 'Przydziały łączone z nieistniejącymi klasami (linkedClassIds)');
      continue;
    }

    const cleanedAsg: Assignment = {
      ...asg,
      ...(asg.supportTeacherId && !validTeacherIds.has(asg.supportTeacherId)
        ? { supportTeacherId: null }
        : {}),
    };
    validAssignments.push(cleanedAsg);
  }
  const removedAssignments = rawAssignments.length - validAssignments.length;
  next.planLekcji.assignments = validAssignments;

  // 4. Normalizacja homerooms (wskazujące nieistniejące sale lub klasy)
  const rawHomerooms = next.homerooms || {};
  const cleanedHomerooms: HomeroomState = {};
  let removedHomerooms = 0;

  for (const [roomKey, hr] of Object.entries(rawHomerooms)) {
    if (!hr || typeof hr !== 'object') {
      removedHomerooms += 1;
      recordRemoval('homerooms', 'Gabinety domowe z nieprawidłowym wpisem');
      continue;
    }
    if (!validRoomKeysAndIds.has(roomKey)) {
      removedHomerooms += 1;
      recordRemoval('homerooms', 'Gabinety domowe dla nieistniejących sal');
      continue;
    }

    const c1 = (hr.className || '').trim().toLowerCase();
    const c2 = (hr.className2 || '').trim().toLowerCase();
    const c1Invalid = c1.length > 0 && !validClassNamesNorm.has(c1);
    const c2Invalid = c2.length > 0 && !validClassNamesNorm.has(c2);

    if (c1Invalid) {
      removedHomerooms += 1;
      recordRemoval('homerooms', 'Gabinety domowe dla nieistniejących klas');
      if (c2.length > 0 && !c2Invalid) {
        cleanedHomerooms[roomKey] = {
          className: hr.className2!,
          ...(hr.teacherAbbr2 ? { teacherAbbr: hr.teacherAbbr2 } : {}),
        };
      }
      continue;
    }

    const nextHr: Homeroom = {
      className: hr.className,
      ...(hr.teacherAbbr !== undefined ? { teacherAbbr: hr.teacherAbbr } : {}),
    };
    if (c2.length > 0) {
      if (c2Invalid) {
        removedHomerooms += 1;
        recordRemoval('homerooms', 'Gabinety domowe dla nieistniejących klas');
      } else {
        nextHr.className2 = hr.className2;
        if (hr.teacherAbbr2 !== undefined) {
          nextHr.teacherAbbr2 = hr.teacherAbbr2;
        }
      }
    }
    cleanedHomerooms[roomKey] = nextHr;
  }
  next.homerooms = cleanedHomerooms;

  // 5. Normalizacja preferredRooms u nauczycieli (nieistniejące sale)
  let removedPreferredRooms = 0;
  next.teachers = next.teachers.map((teacher) => {
    if (!Array.isArray(teacher.preferredRooms) || teacher.preferredRooms.length === 0) {
      return teacher;
    }
    const filteredPrefs = teacher.preferredRooms.filter((rk) => validRoomKeysAndIds.has(rk));
    const removedCount = teacher.preferredRooms.length - filteredPrefs.length;
    if (removedCount > 0) {
      removedPreferredRooms += removedCount;
      recordRemoval('preferredRooms', 'Preferowane sale nauczycieli wskazujące nieistniejące sale', removedCount);
      return { ...teacher, preferredRooms: filteredPrefs };
    }
    return teacher;
  });
  next.planLekcji.teachers = next.teachers;

  // 6. Normalizacja generatorSettings.teacherConfigs (role nieistniejących nauczycieli)
  if (next.generatorSettings?.teacherConfigs) {
    const cleanedConfigs: NonNullable<GeneratorSettings['teacherConfigs']> = {};
    for (const [k, cfg] of Object.entries(next.generatorSettings.teacherConfigs)) {
      const tid = cfg?.teacherId || k;
      if (validTeacherIds.has(tid)) {
        cleanedConfigs[k] = cfg;
      }
    }
    next.generatorSettings = {
      ...next.generatorSettings,
      teacherConfigs: cleanedConfigs,
    };
  }

  const removedCounts: TemplateApplyRemovalCounts = {
    assignments: removedAssignments,
    schoolGroups: removedSchoolGroups,
    specialStudents: removedSpecialStudents,
    homerooms: removedHomerooms,
    preferredRooms: removedPreferredRooms,
    total:
      removedAssignments +
      removedSchoolGroups +
      removedSpecialStudents +
      removedHomerooms +
      removedPreferredRooms,
  };

  return {
    appState: next,
    removedCounts,
    removedReasons: Array.from(reasonMap.values()),
  };
}

/**
 * Czysta funkcja budująca nowy stan aplikacji na podstawie szablonu struktury, bieżącego stanu i opcji.
 * Uruchamia normalizację referencji, generuje raport („Co się stanie”), waliduje rok docelowy
 * i kolizje z archiwum/schedData, obsługuje clearLessons + schedData oraz zachowuje generatorSettings i meta.
 */
const DEFAULT_TIMESLOTS: Hour[] = [
  { num: 1, start: '08:00', end: '08:45' },
  { num: 2, start: '08:55', end: '09:40' },
  { num: 3, start: '09:50', end: '10:35' },
  { num: 4, start: '10:55', end: '11:40' },
  { num: 5, start: '11:50', end: '12:35' },
];

export function buildAppStateFromTemplate(
  template: SchoolStructureTemplate,
  currentAppState: AppState,
  options: BuildAppStateOptions
): BuildAppStateResult {
  const tStruct = template.structure || {};
  const tContents = resolveTemplateContents(template);
  const shouldApply = (key: TemplateSectionKey): boolean =>
    Boolean(tContents[key] && options.applyOptions[key]);
  const resetUnselected = Boolean(options.resetUnselectedSections);

  const genId = options.idFactory ?? ((prefix: string) => `${prefix}_${uid()}`);
  const yearValidation = validateTargetYear(options.targetYear, {
    archive: options.archive,
    schedData: options.currentSchedData,
  });
  const targetYearLabel = yearValidation.normalizedYear;
  const newYearKey = yearValidation.yearKey;

  // 1. Dane szkoły & Pensum & Dzwonki
  const applySchoolInfo = shouldApply('schoolInfo') && Boolean(tStruct.school);
  const applyPensum = shouldApply('pensumConfig');

  const finalSchool: AppState['school'] = {
    name:
      applySchoolInfo && tStruct.school?.name !== undefined
        ? tStruct.school.name
        : currentAppState.school.name,
    short:
      applySchoolInfo && tStruct.school?.short !== undefined
        ? tStruct.school.short
        : currentAppState.school.short,
    phone: applySchoolInfo
      ? tStruct.school && 'phone' in tStruct.school
        ? tStruct.school.phone
        : undefined
      : resetUnselected
        ? undefined
        : currentAppState.school.phone,
    web: applySchoolInfo
      ? tStruct.school && 'web' in tStruct.school
        ? tStruct.school.web
        : undefined
      : resetUnselected
        ? undefined
        : currentAppState.school.web,
    basePensumConfig: applyPensum
      ? tStruct.school?.basePensumConfig
        ? JSON.parse(JSON.stringify(tStruct.school.basePensumConfig))
        : undefined
      : resetUnselected
        ? undefined
        : currentAppState.school.basePensumConfig
          ? JSON.parse(JSON.stringify(currentAppState.school.basePensumConfig))
          : undefined,
    overtimeDefaultHandling: applyPensum
      ? tStruct.school?.overtimeDefaultHandling
      : resetUnselected
        ? undefined
        : currentAppState.school.overtimeDefaultHandling,
  };

  const applyTimeslots = shouldApply('timeslots') && Array.isArray(tStruct.timeslots);
  const finalTimeslots: Hour[] = applyTimeslots
    ? JSON.parse(JSON.stringify(tStruct.timeslots))
    : resetUnselected
      ? JSON.parse(JSON.stringify(DEFAULT_TIMESLOTS))
      : JSON.parse(JSON.stringify(currentAppState.timeslots));

  const finalHours: string[] =
    shouldApply('timeslots') && Array.isArray(tStruct.hours)
      ? [...tStruct.hours]
      : applyTimeslots && Array.isArray(tStruct.timeslots)
        ? tStruct.timeslots.map((ts) => String(ts.num))
        : resetUnselected
          ? DEFAULT_TIMESLOTS.map((ts) => String(ts.num))
          : [...currentAppState.hours];

  // 2. Infrastruktura
  const applyInfra = shouldApply('infrastructure');
  const finalBuildings: Building[] =
    applyInfra && Array.isArray(tStruct.buildings)
      ? JSON.parse(JSON.stringify(tStruct.buildings))
      : resetUnselected
        ? []
        : JSON.parse(JSON.stringify(currentAppState.buildings));

  const finalFloors: Floor[] =
    applyInfra && Array.isArray(tStruct.floors)
      ? JSON.parse(JSON.stringify(tStruct.floors))
      : resetUnselected
        ? []
        : JSON.parse(JSON.stringify(currentAppState.floors));

  const finalRooms: ClassRoom[] =
    applyInfra && Array.isArray(tStruct.rooms)
      ? JSON.parse(JSON.stringify(tStruct.rooms))
      : resetUnselected
        ? []
        : JSON.parse(JSON.stringify(currentAppState.planLekcji.rooms));

  // 3. Przedmioty, Nauczyciele, Obsługa
  const finalSubjects: Subject[] =
    shouldApply('subjects') && Array.isArray(tStruct.subjects)
      ? JSON.parse(JSON.stringify(tStruct.subjects))
      : resetUnselected
        ? []
        : JSON.parse(JSON.stringify(currentAppState.subjects));

  const finalTeachers: Teacher[] =
    shouldApply('teachers') && Array.isArray(tStruct.teachers)
      ? JSON.parse(JSON.stringify(tStruct.teachers))
      : resetUnselected
        ? []
        : JSON.parse(JSON.stringify(currentAppState.teachers));

  const finalSupportStaff =
    shouldApply('supportStaff') && Array.isArray(tStruct.supportStaff)
      ? JSON.parse(JSON.stringify(tStruct.supportStaff))
      : resetUnselected
        ? []
        : JSON.parse(JSON.stringify(currentAppState.supportStaff || []));

  // 4. Klasy (awans lub 1:1)
  let finalClasses: Class[] = [];
  let promotionResult: PromoteClassesResult | null = null;
  const willApplyClasses = shouldApply('classes') && Array.isArray(tStruct.classes);
  const willPromoteClasses = willApplyClasses && options.applyMode === 'promote';
  const effectiveMaxGrade =
    options.maxGrade ?? inferDefaultMaxGrade(tStruct.classes || [], template.schoolType);

  if (willApplyClasses && Array.isArray(tStruct.classes)) {
    promotionResult = promoteClasses(tStruct.classes, {
      maxGrade: effectiveMaxGrade,
      mode: options.applyMode,
      schoolType: template.schoolType,
      idFactory: () => genId('cl'),
    });
    finalClasses = promotionResult.classes;
  } else if (resetUnselected) {
    finalClasses = [];
  } else {
    finalClasses = JSON.parse(JSON.stringify(currentAppState.classes));
  }

  // 5. Grupy szkolne & Uczniowie SPE
  const finalGroups =
    shouldApply('schoolGroups') && Array.isArray(tStruct.schoolGroups)
      ? JSON.parse(JSON.stringify(tStruct.schoolGroups))
      : resetUnselected
        ? []
        : JSON.parse(JSON.stringify(currentAppState.planLekcji.schoolGroups || []));

  const applySpecial = shouldApply('specialStudents') && Array.isArray(tStruct.specialStudents);
  const finalSpecialStudents = applySpecial
    ? JSON.parse(JSON.stringify(tStruct.specialStudents))
    : resetUnselected
      ? []
      : JSON.parse(JSON.stringify(currentAppState.planLekcji.specialStudents || []));
  const finalSpecialAssignments = applySpecial
    ? Array.isArray(tStruct.specialAssignments)
      ? JSON.parse(JSON.stringify(tStruct.specialAssignments))
      : []
    : resetUnselected
      ? []
      : JSON.parse(JSON.stringify(currentAppState.planLekcji.specialAssignments || []));

  // 6. Gabinety domowe & Przydziały
  const finalHomerooms: HomeroomState =
    shouldApply('homerooms') && tStruct.homerooms
      ? willPromoteClasses && promotionResult
        ? remapHomeroomsAfterPromotion(tStruct.homerooms, promotionResult)
        : JSON.parse(JSON.stringify(tStruct.homerooms))
      : resetUnselected
        ? {}
        : JSON.parse(JSON.stringify(currentAppState.homerooms || {}));

  const activeClassIds = new Set(finalClasses.map((c) => c.id));
  const activeTeacherIds = new Set(finalTeachers.map((t) => t.id));
  const activeSubjectIds = new Set(finalSubjects.map((s) => s.id));

  let finalAssignments: Assignment[] = [];
  if (shouldApply('assignments') && Array.isArray(tStruct.assignments)) {
    const effectivePromotion =
      promotionResult ?? promoteClasses(finalClasses, { maxGrade: effectiveMaxGrade, mode: 'exact' });
    finalAssignments = remapAssignmentsAfterPromotion({
      assignments: tStruct.assignments,
      promotionResult: effectivePromotion,
      activeClassIds,
      activeTeacherIds,
      activeSubjectIds,
      copyFirstGradeAssignments: willPromoteClasses ? options.copyPreviousAssignments ?? true : false,
      skipReferenceFiltering: true,
      idFactory: () => genId('asg'),
    });
  } else if (resetUnselected) {
    finalAssignments = [];
  } else {
    finalAssignments = JSON.parse(JSON.stringify(currentAppState.planLekcji.assignments || []));
  }

  // 7. Dyżury (rozdzielone: miejsca vs przerwy i ustawienia)
  let finalDyzury = JSON.parse(JSON.stringify(currentAppState.dyzury));
  const applyDutySpots = shouldApply('dutySpots');
  const applyDutyBreaksSettings = shouldApply('dutyBreaksSettings');
  if (applyDutySpots || applyDutyBreaksSettings || resetUnselected) {
    finalDyzury = {
      miejsca:
        applyDutySpots && Array.isArray(tStruct.dutySpots)
          ? JSON.parse(JSON.stringify(tStruct.dutySpots))
          : resetUnselected
            ? []
            : finalDyzury.miejsca,
      przerwy:
        applyDutyBreaksSettings && Array.isArray(tStruct.dutyBreaks)
          ? JSON.parse(JSON.stringify(tStruct.dutyBreaks))
          : resetUnselected
            ? []
            : finalDyzury.przerwy,
      settings:
        applyDutyBreaksSettings && tStruct.dutySettings
          ? JSON.parse(JSON.stringify(tStruct.dutySettings))
          : resetUnselected
            ? { autoBalance: true, maxPerTeacher: 5, excludeTeachers: [] }
            : finalDyzury.settings,
      harmonogram: {},
    };
  }

  // 8. Ustawienia generatora i role (z szablonu lub zachowaj bieżące)
  const finalGeneratorSettings =
    shouldApply('generatorSettings') && tStruct.generatorSettings
      ? JSON.parse(JSON.stringify(tStruct.generatorSettings))
      : currentAppState.generatorSettings
        ? JSON.parse(JSON.stringify(currentAppState.generatorSettings))
        : undefined;

  // 9. Siatka lekcji & schedData (przy awansie klas clearLessons=false jest zablokowane)
  const requestedClear = options.clearLessons ?? true;
  const effectiveClearLessons = willPromoteClasses ? true : requestedClear;

  let nextSchedData: SchedData | undefined = undefined;
  if (options.currentSchedData) {
    const clonedSched: SchedData = JSON.parse(JSON.stringify(options.currentSchedData));
    if (effectiveClearLessons) {
      delete clonedSched[newYearKey];
    } else if (options.currentSchedData[currentAppState.yearKey]) {
      clonedSched[newYearKey] = JSON.parse(
        JSON.stringify(options.currentSchedData[currentAppState.yearKey])
      );
    }
    nextSchedData = clonedSched;
  }

  const candidateState: AppState = {
    yearKey: newYearKey,
    yearLabel: targetYearLabel,
    hours: finalHours,
    timeslots: finalTimeslots,
    school: finalSchool,
    buildings: finalBuildings,
    floors: finalFloors,
    classes: finalClasses,
    teachers: finalTeachers,
    supportStaff: finalSupportStaff,
    subjects: finalSubjects,
    homerooms: finalHomerooms,
    planLekcji: {
      meta: {
        schoolName: finalSchool.name,
        year: targetYearLabel,
        modifiedAt: new Date().toISOString(),
      },
      hours: finalTimeslots,
      classes: finalClasses,
      teachers: finalTeachers,
      rooms: finalRooms,
      subjects: finalSubjects,
      schoolGroups: finalGroups,
      assignments: finalAssignments,
      lessons: effectiveClearLessons
        ? {}
        : JSON.parse(JSON.stringify(currentAppState.planLekcji.lessons || {})),
      specialStudents: finalSpecialStudents,
      specialAssignments: finalSpecialAssignments,
      specialLessons: effectiveClearLessons
        ? {}
        : JSON.parse(JSON.stringify(currentAppState.planLekcji.specialLessons || {})),
      specialAbsences: effectiveClearLessons
        ? {}
        : JSON.parse(JSON.stringify(currentAppState.planLekcji.specialAbsences || {})),
    },
    dyzury: finalDyzury,
    ...(finalGeneratorSettings ? { generatorSettings: finalGeneratorSettings } : {}),
    ...(typeof currentAppState.revision === 'number' ? { revision: currentAppState.revision } : {}),
    ...(typeof currentAppState.tabId === 'string' ? { tabId: currentAppState.tabId } : {}),
    ...(typeof currentAppState._revision === 'number' ? { _revision: currentAppState._revision } : {}),
    ...(typeof currentAppState._tabId === 'string' ? { _tabId: currentAppState._tabId } : {}),
  };

  // Normalizacja referencji na zbudowanym stanie
  const normalized = normalizeAppStateReferences(candidateState);

  // Ostrzeżenia o zależnościach
  const dependencyWarnings: string[] = [];
  if (shouldApply('assignments')) {
    if (!shouldApply('teachers')) {
      dependencyWarnings.push(
        'Odznaczono nauczycieli (lub brak ich w szablonie), ale zaznaczono przydziały — przydziały wskazujące nieistniejących nauczycieli zostaną odrzucone.'
      );
    }
    if (!shouldApply('subjects')) {
      dependencyWarnings.push(
        'Odznaczono przedmioty (lub brak ich w szablonie), ale zaznaczono przydziały — przydziały bez pasujących przedmiotów zostaną odrzucone.'
      );
    }
    if (!shouldApply('classes')) {
      dependencyWarnings.push(
        'Odznaczono klasy (lub brak ich w szablonie), ale zaznaczono przydziały — przydziały bez pasujących klas zostaną odrzucone.'
      );
    }
    if (!shouldApply('infrastructure')) {
      dependencyWarnings.push(
        'Odznaczono infrastrukturę i sale, ale zaznaczono przydziały — przydziały przypisane do nieistniejących sal zostaną odrzucone.'
      );
    }
  }
  if (shouldApply('homerooms') && (!shouldApply('infrastructure') || !shouldApply('classes'))) {
    dependencyWarnings.push(
      'Zaznaczono gabinety domowe bez pełnej infrastruktury sal lub klas — niepasujące wpisy zostaną wyczyszczone.'
    );
  }
  if ((shouldApply('schoolGroups') || shouldApply('specialStudents')) && !shouldApply('classes')) {
    dependencyWarnings.push(
      'Zaznaczono grupy lub uczniów SPE bez klas z szablonu — osierocone wpisy dla nieistniejących klas zostaną usunięte.'
    );
  }
  if (willPromoteClasses && !requestedClear) {
    dependencyWarnings.push(
      'Przy włączonym awansie klas zachowanie starej siatki lekcji zostało zablokowane — siatka lekcji i harmonogram sal dla nowego roku zostaną wyczyszczone.'
    );
  }

  const report: TemplateApplyReport = {
    resultingCounts: {
      classes: normalized.appState.classes.length,
      teachers: normalized.appState.teachers.length,
      rooms: normalized.appState.planLekcji.rooms.length,
      subjects: normalized.appState.subjects.length,
      assignments: normalized.appState.planLekcji.assignments.length,
      schoolGroups: normalized.appState.planLekcji.schoolGroups.length,
      specialStudents: normalized.appState.planLekcji.specialStudents.length,
      homerooms: Object.keys(normalized.appState.homerooms || {}).length,
    },
    removedCounts: normalized.removedCounts,
    removedReasons: normalized.removedReasons,
    dependencyWarnings,
    promotionSummary: promotionResult
      ? {
          promotedCount: promotionResult.promoted.length,
          newFirstGradesCount: promotionResult.newFirstGrades.length,
          droppedClasses: promotionResult.dropped.map((c) => c.name),
          skippedClasses: promotionResult.skipped.map((c) => c.name),
        }
      : null,
    yearValidation,
    effectiveClearLessons,
  };

  return {
    newAppState: normalized.appState,
    nextSchedData,
    report,
  };
}

// -------------------------------------------------------------
// DOBÓR ELEMENTÓW, ANALIZA ZALEŻNOŚCI, CZYSZCZENIE PRZY ZAPISIE I NAZWY
// -------------------------------------------------------------

export interface TemplateSelectedItemIds {
  classIds: string[];
  teacherIds: string[];
  roomIds: string[];
  subjectIds: string[];
  dutySpotIds: string[];
  supportStaffIds: string[];
  schoolGroupIds: string[];
  specialStudentIds: string[];
  homeroomKeys: string[];
  assignmentIds: string[];
}

export interface TemplateRemovalImpactItem {
  category: 'classes' | 'teachers' | 'rooms' | 'subjects' | 'schoolGroups';
  itemId: string;
  itemLabel: string;
  effects: string[];
}

export interface TemplateDependencyAnalysis {
  missingForAssignments: {
    classIds: string[];
    classLabels: string[];
    teacherIds: string[];
    teacherLabels: string[];
    subjectIds: string[];
    subjectLabels: string[];
    roomIds: string[];
    roomLabels: string[];
    schoolGroupIds: string[];
    schoolGroupLabels: string[];
    totalMissing: number;
  };
  removalImpacts: TemplateRemovalImpactItem[];
}

/**
 * Konwertuje bieżący `AppState` na surową strukturę szablonu (do zapisu, analizy i selekcji elementów).
 */
export function appStateToTemplateStructure(appState: AppState): SchoolStructureTemplate['structure'] {
  const schoolData: NonNullable<SchoolStructureTemplate['structure']['school']> = {
    name: appState.school?.name ?? '',
    short: appState.school?.short ?? '',
    ...(appState.school?.phone !== undefined ? { phone: appState.school.phone } : {}),
    ...(appState.school?.web !== undefined ? { web: appState.school.web } : {}),
    ...(appState.school?.basePensumConfig !== undefined
      ? { basePensumConfig: JSON.parse(JSON.stringify(appState.school.basePensumConfig)) }
      : {}),
    ...(appState.school?.overtimeDefaultHandling !== undefined
      ? { overtimeDefaultHandling: appState.school.overtimeDefaultHandling }
      : {}),
  };

  return {
    school: schoolData,
    timeslots: JSON.parse(JSON.stringify(appState.timeslots || [])),
    hours: [...(appState.hours || [])],
    buildings: JSON.parse(JSON.stringify(appState.buildings || [])),
    floors: JSON.parse(JSON.stringify(appState.floors || [])),
    rooms: JSON.parse(JSON.stringify(appState.planLekcji?.rooms || [])),
    subjects: JSON.parse(JSON.stringify(appState.subjects || [])),
    teachers: JSON.parse(JSON.stringify(appState.teachers || [])),
    supportStaff: JSON.parse(JSON.stringify(appState.supportStaff || [])),
    classes: JSON.parse(JSON.stringify(appState.classes || [])),
    schoolGroups: JSON.parse(JSON.stringify(appState.planLekcji?.schoolGroups || [])),
    specialStudents: JSON.parse(JSON.stringify(appState.planLekcji?.specialStudents || [])),
    specialAssignments: JSON.parse(JSON.stringify(appState.planLekcji?.specialAssignments || [])),
    homerooms: JSON.parse(JSON.stringify(appState.homerooms || {})),
    assignments: JSON.parse(JSON.stringify(appState.planLekcji?.assignments || [])),
    dutySpots: JSON.parse(JSON.stringify(appState.dyzury?.miejsca || [])),
    dutyBreaks: JSON.parse(JSON.stringify(appState.dyzury?.przerwy || [])),
    dutySettings: JSON.parse(JSON.stringify(appState.dyzury?.settings || {})),
    ...(appState.generatorSettings
      ? { generatorSettings: JSON.parse(JSON.stringify(appState.generatorSettings)) }
      : {}),
  };
}

/**
 * Zwraca kompletny zestaw zaznaczonych ID elementów na podstawie danej struktury.
 */
export function buildFullSelectedItemIds(
  structure?: Partial<SchoolStructureTemplate['structure']> | null
): TemplateSelectedItemIds {
  const s = structure ?? {};
  return {
    classIds: (s.classes || []).map((c) => c.id),
    teacherIds: (s.teachers || []).map((t) => t.id),
    roomIds: (s.rooms || []).map((r) => r.id),
    subjectIds: (s.subjects || []).map((sub) => sub.id),
    dutySpotIds: (s.dutySpots || []).map((spot) => spot.id),
    supportStaffIds: (s.supportStaff || []).map((st) => st.id),
    schoolGroupIds: (s.schoolGroups || []).map((g) => g.id),
    specialStudentIds: (s.specialStudents || []).map((st) => st.id),
    homeroomKeys: Object.keys(s.homerooms || {}),
    assignmentIds: (s.assignments || []).map((a) => a.id),
  };
}

function resolveIncludedRoomLookup(
  floors: Floor[],
  keptRooms: ClassRoom[]
): {
  keptRoomIds: Set<string>;
  keptRoomKeysAndIds: Set<string>;
  keptRoomNames: Set<string>;
} {
  const keptRoomIds = new Set<string>();
  const keptRoomKeysAndIds = new Set<string>();
  const keptRoomNames = new Set<string>();

  keptRooms.forEach((rm) => {
    if (rm.id) {
      keptRoomIds.add(rm.id);
      keptRoomKeysAndIds.add(rm.id);
    }
    if (rm.name?.trim()) {
      keptRoomNames.add(rm.name.trim());
      keptRoomKeysAndIds.add(rm.name.trim());
    }
  });

  const safeFloors = (floors || []).map((floor) => ({
    ...floor,
    segments: Array.isArray(floor?.segments)
      ? floor.segments.map((seg) => ({
          ...seg,
          rooms: Array.isArray(seg?.rooms) ? seg.rooms : [],
        }))
      : [],
  }));

  flattenColumns(safeFloors).forEach((col) => {
    const matchesById = col.room.id && keptRoomIds.has(col.room.id);
    const matchesByNum = col.room.num && keptRoomNames.has(col.room.num.trim());
    if (matchesById || matchesByNum) {
      const ck = colKey(col);
      keptRoomKeysAndIds.add(ck);
      if (col.room.id) {
        keptRoomIds.add(col.room.id);
        keptRoomKeysAndIds.add(col.room.id);
      }
      if (col.room.num) {
        keptRoomKeysAndIds.add(col.room.num);
      }
    }
  });

  return { keptRoomIds, keptRoomKeysAndIds, keptRoomNames };
}

/**
 * Analizuje zależności między wybranymi elementami i kategoriami:
 * 1) wykrywa brakujące klasy, nauczycieli, przedmioty, sale i grupy wymagane przez wybrane przydziały,
 * 2) oblicza skutki wykluczenia elementów, do których odwołują się inne zaznaczone dane.
 */
export function analyzeTemplateSelectionDependencies(
  source: Partial<SchoolStructureTemplate['structure']> | null | undefined,
  contents: Partial<SchoolStructureTemplateContents>,
  selectedIds?: Partial<TemplateSelectedItemIds>
): TemplateDependencyAnalysis {
  const s = source ?? {};
  const full = buildFullSelectedItemIds(s);
  const sel: TemplateSelectedItemIds = {
    classIds: selectedIds?.classIds ?? full.classIds,
    teacherIds: selectedIds?.teacherIds ?? full.teacherIds,
    roomIds: selectedIds?.roomIds ?? full.roomIds,
    subjectIds: selectedIds?.subjectIds ?? full.subjectIds,
    dutySpotIds: selectedIds?.dutySpotIds ?? full.dutySpotIds,
    supportStaffIds: selectedIds?.supportStaffIds ?? full.supportStaffIds,
    schoolGroupIds: selectedIds?.schoolGroupIds ?? full.schoolGroupIds,
    specialStudentIds: selectedIds?.specialStudentIds ?? full.specialStudentIds,
    homeroomKeys: selectedIds?.homeroomKeys ?? full.homeroomKeys,
    assignmentIds: selectedIds?.assignmentIds ?? full.assignmentIds,
  };

  const allClasses = s.classes || [];
  const allTeachers = s.teachers || [];
  const allRooms = s.rooms || [];
  const allSubjects = s.subjects || [];
  const allGroups = s.schoolGroups || [];
  const allStudents = s.specialStudents || [];
  const allAssignments = s.assignments || [];
  const allHomerooms = s.homerooms || {};
  const allFloors = s.floors || [];

  const activeClassIds = contents.classes ? new Set(sel.classIds) : new Set<string>();
  const activeTeacherIds = contents.teachers ? new Set(sel.teacherIds) : new Set<string>();
  const activeRoomIds = contents.infrastructure ? new Set(sel.roomIds) : new Set<string>();
  const activeSubjectIds = contents.subjects ? new Set(sel.subjectIds) : new Set<string>();
  const activeGroupIds = contents.schoolGroups ? new Set(sel.schoolGroupIds) : new Set<string>();
  const activeStudentIds = contents.specialStudents ? new Set(sel.specialStudentIds) : new Set<string>();
  const activeHomeroomKeys = contents.homerooms ? new Set(sel.homeroomKeys) : new Set<string>();
  const activeAssignmentIds = contents.assignments ? new Set(sel.assignmentIds) : new Set<string>();

  const activeAssignments = allAssignments.filter((a) => activeAssignmentIds.has(a.id));

  const classById = new Map(allClasses.map((c) => [c.id, c]));
  const teacherById = new Map(allTeachers.map((t) => [t.id, t]));
  const roomById = new Map(allRooms.map((r) => [r.id, r]));
  const subjectById = new Map(allSubjects.map((sub) => [sub.id, sub]));
  const groupById = new Map(allGroups.map((g) => [g.id, g]));

  // 1. Brakujące zależności wymagane przez zaznaczone przydziały
  const missingClassSet = new Set<string>();
  const missingTeacherSet = new Set<string>();
  const missingSubjectSet = new Set<string>();
  const missingRoomSet = new Set<string>();
  const missingGroupSet = new Set<string>();

  for (const asg of activeAssignments) {
    if (asg.classId && classById.has(asg.classId) && !activeClassIds.has(asg.classId)) {
      missingClassSet.add(asg.classId);
    }
    if (Array.isArray(asg.linkedClassIds)) {
      asg.linkedClassIds.forEach((cid) => {
        if (classById.has(cid) && !activeClassIds.has(cid)) {
          missingClassSet.add(cid);
        }
      });
    }
    if (asg.teacherId && teacherById.has(asg.teacherId) && !activeTeacherIds.has(asg.teacherId)) {
      missingTeacherSet.add(asg.teacherId);
    }
    if (
      asg.supportTeacherId &&
      teacherById.has(asg.supportTeacherId) &&
      !activeTeacherIds.has(asg.supportTeacherId)
    ) {
      missingTeacherSet.add(asg.supportTeacherId);
    }
    if (asg.subjectId && subjectById.has(asg.subjectId) && !activeSubjectIds.has(asg.subjectId)) {
      missingSubjectSet.add(asg.subjectId);
    }
    if (asg.roomId && roomById.has(asg.roomId) && !activeRoomIds.has(asg.roomId)) {
      missingRoomSet.add(asg.roomId);
    }
    if (asg.groupId && groupById.has(asg.groupId) && !activeGroupIds.has(asg.groupId)) {
      missingGroupSet.add(asg.groupId);
    }
    if (Array.isArray(asg.linkedGroupIds)) {
      asg.linkedGroupIds.forEach((gid) => {
        if (groupById.has(gid) && !activeGroupIds.has(gid)) {
          missingGroupSet.add(gid);
        }
      });
    }
  }

  const missingClassIds = Array.from(missingClassSet);
  const missingTeacherIds = Array.from(missingTeacherSet);
  const missingSubjectIds = Array.from(missingSubjectSet);
  const missingRoomIds = Array.from(missingRoomSet);
  const missingSchoolGroupIds = Array.from(missingGroupSet);

  // 2. Skutki usunięcia/odznaczenia elementów, do których odwołują się inne aktywne elementy
  const removalImpacts: TemplateRemovalImpactItem[] = [];
  const activeGroups = allGroups.filter((g) => activeGroupIds.has(g.id));
  const activeStudents = allStudents.filter((st) => activeStudentIds.has(st.id));
  const activeHomeroomEntries = Object.entries(allHomerooms).filter(([k]) => activeHomeroomKeys.has(k));
  const activeTeachers = allTeachers.filter((t) => activeTeacherIds.has(t.id));

  // Wykluczone klasy
  for (const cl of allClasses) {
    if (activeClassIds.has(cl.id)) continue;
    const effects: string[] = [];
    const clNameNorm = (cl.name || '').trim().toLowerCase();
    const clAbbrNorm = (cl.abbr || '').trim().toLowerCase();

    const affectedAsgCount = activeAssignments.filter(
      (a) => a.classId === cl.id || (a.linkedClassIds || []).includes(cl.id)
    ).length;
    if (affectedAsgCount > 0) {
      effects.push(`${affectedAsgCount} przydział(y) lekcji`);
    }
    const affectedGroupsCount = activeGroups.filter((g) => g.classId === cl.id).length;
    if (affectedGroupsCount > 0) {
      effects.push(`${affectedGroupsCount} grup(y) szkolne`);
    }
    const affectedStudentsCount = activeStudents.filter((st) => st.classId === cl.id).length;
    if (affectedStudentsCount > 0) {
      effects.push(`${affectedStudentsCount} uczni(ów) SPE`);
    }
    const affectedHomeroomsCount = activeHomeroomEntries.filter(([, hr]) => {
      const h1 = (hr.className || '').trim().toLowerCase();
      const h2 = (hr.className2 || '').trim().toLowerCase();
      return (
        (h1 && (h1 === clNameNorm || (clAbbrNorm && h1 === clAbbrNorm))) ||
        (h2 && (h2 === clNameNorm || (clAbbrNorm && h2 === clAbbrNorm)))
      );
    }).length;
    if (affectedHomeroomsCount > 0) {
      effects.push(`${affectedHomeroomsCount} gabinet(y) domowe`);
    }
    if (effects.length > 0) {
      removalImpacts.push({
        category: 'classes',
        itemId: cl.id,
        itemLabel: `Klasa ${cl.name}`,
        effects,
      });
    }
  }

  // Wykluczeni nauczyciele
  for (const t of allTeachers) {
    if (activeTeacherIds.has(t.id)) continue;
    const effects: string[] = [];
    const affectedAsgCount = activeAssignments.filter(
      (a) => a.teacherId === t.id || a.supportTeacherId === t.id
    ).length;
    if (affectedAsgCount > 0) {
      effects.push(`${affectedAsgCount} przydział(y) lekcji`);
    }
    const abbrNorm = (t.abbr || '').trim().toLowerCase();
    if (abbrNorm) {
      const affectedHomeroomsCount = activeHomeroomEntries.filter(
        ([, hr]) =>
          (hr.teacherAbbr || '').trim().toLowerCase() === abbrNorm ||
          (hr.teacherAbbr2 || '').trim().toLowerCase() === abbrNorm
      ).length;
      if (affectedHomeroomsCount > 0) {
        effects.push(`${affectedHomeroomsCount} wpis(y) wychowawstw`);
      }
    }
    if (contents.generatorSettings && s.generatorSettings?.teacherConfigs?.[t.id]) {
      effects.push('konfiguracja roli w generatorze');
    }
    if (effects.length > 0) {
      removalImpacts.push({
        category: 'teachers',
        itemId: t.id,
        itemLabel: `${t.first} ${t.last} (${t.abbr})`,
        effects,
      });
    }
  }

  // Wykluczone przedmioty
  for (const sub of allSubjects) {
    if (activeSubjectIds.has(sub.id)) continue;
    const affectedAsgCount = activeAssignments.filter((a) => a.subjectId === sub.id).length;
    if (affectedAsgCount > 0) {
      removalImpacts.push({
        category: 'subjects',
        itemId: sub.id,
        itemLabel: `Przedmiot ${sub.name} (${sub.short})`,
        effects: [`${affectedAsgCount} przydział(y) lekcji`],
      });
    }
  }

  // Wykluczone sale
  for (const rm of allRooms) {
    if (activeRoomIds.has(rm.id)) continue;
    const effects: string[] = [];
    const affectedAsgCount = activeAssignments.filter((a) => a.roomId === rm.id).length;
    if (affectedAsgCount > 0) {
      effects.push(`${affectedAsgCount} przydział(y) (odpięcie przypisanej sali)`);
    }
    const singleLookup = resolveIncludedRoomLookup(allFloors, [rm]);
    const affectedPrefCount = activeTeachers.filter((t) =>
      (t.preferredRooms || []).some((rk) => singleLookup.keptRoomKeysAndIds.has(rk))
    ).length;
    if (affectedPrefCount > 0) {
      effects.push(`${affectedPrefCount} preferencji sal nauczycieli`);
    }
    const affectedHomeroomCount = activeHomeroomEntries.filter(([rk]) =>
      singleLookup.keptRoomKeysAndIds.has(rk)
    ).length;
    if (affectedHomeroomCount > 0) {
      effects.push(`${affectedHomeroomCount} gabinet(y) domowe`);
    }
    if (effects.length > 0) {
      removalImpacts.push({
        category: 'rooms',
        itemId: rm.id,
        itemLabel: `Sala ${rm.name}`,
        effects,
      });
    }
  }

  // Wykluczone grupy szkolne
  for (const grp of allGroups) {
    if (activeGroupIds.has(grp.id)) continue;
    const affectedAsgCount = activeAssignments.filter(
      (a) => a.groupId === grp.id || (a.linkedGroupIds || []).includes(grp.id)
    ).length;
    if (affectedAsgCount > 0) {
      const clsName = grp.classId ? classById.get(grp.classId)?.name : undefined;
      removalImpacts.push({
        category: 'schoolGroups',
        itemId: grp.id,
        itemLabel: clsName ? `Grupa ${grp.name} (${clsName})` : `Grupa ${grp.name}`,
        effects: [`${affectedAsgCount} przydział(y) lekcji`],
      });
    }
  }

  return {
    missingForAssignments: {
      classIds: missingClassIds,
      classLabels: missingClassIds.map((id) => classById.get(id)?.name || id),
      teacherIds: missingTeacherIds,
      teacherLabels: missingTeacherIds.map((id) => {
        const t = teacherById.get(id);
        return t ? `${t.first} ${t.last} (${t.abbr})` : id;
      }),
      subjectIds: missingSubjectIds,
      subjectLabels: missingSubjectIds.map((id) => subjectById.get(id)?.short || id),
      roomIds: missingRoomIds,
      roomLabels: missingRoomIds.map((id) => roomById.get(id)?.name || id),
      schoolGroupIds: missingSchoolGroupIds,
      schoolGroupLabels: missingSchoolGroupIds.map((id) => groupById.get(id)?.name || id),
      totalMissing:
        missingClassIds.length +
        missingTeacherIds.length +
        missingSubjectIds.length +
        missingRoomIds.length +
        missingSchoolGroupIds.length,
    },
    removalImpacts,
  };
}

/**
 * Automatycznie dołącza do zaznaczeń brakujące klasy, nauczycieli, przedmioty, sale i grupy
 * wymagane przez zaznaczone przydziały.
 */
export function resolveMissingAssignmentDependencies(
  source: Partial<SchoolStructureTemplate['structure']> | null | undefined,
  contents: SchoolStructureTemplateContents,
  selectedIds: TemplateSelectedItemIds
): {
  contents: SchoolStructureTemplateContents;
  selectedIds: TemplateSelectedItemIds;
} {
  const analysis = analyzeTemplateSelectionDependencies(source, contents, selectedIds);
  const m = analysis.missingForAssignments;

  const nextContents: SchoolStructureTemplateContents = { ...contents };
  const mergeIds = (prev: string[], add: string[]): string[] =>
    Array.from(new Set([...prev, ...add]));

  const nextSelected: TemplateSelectedItemIds = {
    ...selectedIds,
    classIds: m.classIds.length > 0 ? mergeIds(contents.classes ? selectedIds.classIds : [], m.classIds) : selectedIds.classIds,
    teacherIds:
      m.teacherIds.length > 0
        ? mergeIds(contents.teachers ? selectedIds.teacherIds : [], m.teacherIds)
        : selectedIds.teacherIds,
    subjectIds:
      m.subjectIds.length > 0
        ? mergeIds(contents.subjects ? selectedIds.subjectIds : [], m.subjectIds)
        : selectedIds.subjectIds,
    roomIds:
      m.roomIds.length > 0
        ? mergeIds(contents.infrastructure ? selectedIds.roomIds : [], m.roomIds)
        : selectedIds.roomIds,
    schoolGroupIds:
      m.schoolGroupIds.length > 0
        ? mergeIds(contents.schoolGroups ? selectedIds.schoolGroupIds : [], m.schoolGroupIds)
        : selectedIds.schoolGroupIds,
  };

  if (m.classIds.length > 0) nextContents.classes = true;
  if (m.teacherIds.length > 0) nextContents.teachers = true;
  if (m.subjectIds.length > 0) nextContents.subjects = true;
  if (m.roomIds.length > 0) nextContents.infrastructure = true;
  if (m.schoolGroupIds.length > 0) nextContents.schoolGroups = true;

  return { contents: nextContents, selectedIds: nextSelected };
}

/**
 * Buduje oczyszczoną strukturę szablonu na podstawie wybranych kategorii oraz wybranych ID elementów.
 * Czyści odwołania do niewybranych elementów w:
 * - `assignments` (classId, teacherId, subjectId, roomId, groupId, supportTeacherId),
 * - `linkedClassIds` oraz `linkedGroupIds`,
 * - `schoolGroups` (wg `classId`),
 * - `homerooms` (wg sal i klas),
 * - `preferredRooms` (u nauczycieli),
 * - `generatorSettings.teacherConfigs`.
 */
export interface BuildTemplateStructureOptions {
  anonymizeTeachers?: boolean;
}

export function buildTemplateStructureFromSelection(
  source: Partial<SchoolStructureTemplate['structure']> | null | undefined,
  contents: Partial<SchoolStructureTemplateContents>,
  selectedIds?: Partial<TemplateSelectedItemIds>,
  options?: BuildTemplateStructureOptions
): SchoolStructureTemplate['structure'] {
  const s = source ?? {};
  const full = buildFullSelectedItemIds(s);
  const sel: TemplateSelectedItemIds = {
    classIds: selectedIds?.classIds ?? full.classIds,
    teacherIds: selectedIds?.teacherIds ?? full.teacherIds,
    roomIds: selectedIds?.roomIds ?? full.roomIds,
    subjectIds: selectedIds?.subjectIds ?? full.subjectIds,
    dutySpotIds: selectedIds?.dutySpotIds ?? full.dutySpotIds,
    supportStaffIds: selectedIds?.supportStaffIds ?? full.supportStaffIds,
    schoolGroupIds: selectedIds?.schoolGroupIds ?? full.schoolGroupIds,
    specialStudentIds: selectedIds?.specialStudentIds ?? full.specialStudentIds,
    homeroomKeys: selectedIds?.homeroomKeys ?? full.homeroomKeys,
    assignmentIds: selectedIds?.assignmentIds ?? full.assignmentIds,
  };

  const structure: SchoolStructureTemplate['structure'] = {};

  // 1. Dane szkoły & pensum
  if (contents.schoolInfo || contents.pensumConfig) {
    const schoolData: NonNullable<SchoolStructureTemplate['structure']['school']> = {};
    if (contents.schoolInfo && s.school) {
      schoolData.name = s.school.name ?? '';
      schoolData.short = s.school.short ?? '';
      if (s.school.phone !== undefined) schoolData.phone = s.school.phone;
      if (s.school.web !== undefined) schoolData.web = s.school.web;
    }
    if (contents.pensumConfig && s.school) {
      if (s.school.basePensumConfig !== undefined) {
        schoolData.basePensumConfig = JSON.parse(JSON.stringify(s.school.basePensumConfig));
      }
      if (s.school.overtimeDefaultHandling !== undefined) {
        schoolData.overtimeDefaultHandling = s.school.overtimeDefaultHandling;
      }
    }
    if (Object.keys(schoolData).length > 0) {
      structure.school = schoolData;
    }
  }

  // 2. Dzwonki
  if (contents.timeslots) {
    structure.timeslots = JSON.parse(JSON.stringify(s.timeslots || []));
    structure.hours = [...(s.hours || (s.timeslots || []).map((t) => String(t.num)))];
  }

  // 3. Infrastruktura (budynki, piętra, wybrane sale)
  let keptRoomIds = new Set<string>();
  let keptRoomKeysAndIds = new Set<string>();
  if (contents.infrastructure) {
    const roomIdFilter = new Set(sel.roomIds);
    const filteredRooms: ClassRoom[] = JSON.parse(
      JSON.stringify((s.rooms || []).filter((rm) => roomIdFilter.has(rm.id)))
    );
    const lookup = resolveIncludedRoomLookup(s.floors || [], filteredRooms);
    keptRoomIds = lookup.keptRoomIds;
    keptRoomKeysAndIds = lookup.keptRoomKeysAndIds;

    const rawFloors: Floor[] = JSON.parse(JSON.stringify(s.floors || []));
    const filteredFloors: Floor[] = rawFloors.map((floor) => ({
      ...floor,
      segments: Array.isArray(floor.segments)
        ? floor.segments.map((seg) => ({
            ...seg,
            rooms: Array.isArray(seg.rooms)
              ? seg.rooms.filter(
                  (rm) =>
                    (rm.id && keptRoomIds.has(rm.id)) ||
                    (rm.num && lookup.keptRoomNames.has(rm.num.trim()))
                )
              : [],
          }))
        : [],
    }));

    structure.buildings = JSON.parse(JSON.stringify(s.buildings || []));
    structure.floors = filteredFloors;
    structure.rooms = filteredRooms;
  }

  // 4. Przedmioty
  const keptSubjectIds = new Set<string>();
  if (contents.subjects) {
    const subFilter = new Set(sel.subjectIds);
    const filteredSubjects: Subject[] = JSON.parse(
      JSON.stringify((s.subjects || []).filter((sub) => subFilter.has(sub.id)))
    );
    filteredSubjects.forEach((sub) => keptSubjectIds.add(sub.id));
    structure.subjects = filteredSubjects;
  }

  // 5. Nauczyciele (czyszczenie chwilowych pól: substitutions, inactive, inactiveComment oraz nieaktywnych preferredRooms)
  const keptTeacherIds = new Set<string>();
  const keptTeacherAbbrs = new Set<string>();
  if (contents.teachers) {
    const teacherFilter = new Set(sel.teacherIds);
    const filteredTeachers: Teacher[] = JSON.parse(
      JSON.stringify((s.teachers || []).filter((t) => teacherFilter.has(t.id)))
    ).map((teacher: Teacher) => {
      keptTeacherIds.add(teacher.id);
      if (teacher.abbr?.trim()) keptTeacherAbbrs.add(teacher.abbr.trim().toLowerCase());
      const {
        substitutions: _sub,
        inactive: _inactive,
        inactiveComment: _inactiveComment,
        ...cleanTeacher
      } = teacher;
      if (Array.isArray(cleanTeacher.preferredRooms)) {
        return {
          ...cleanTeacher,
          preferredRooms: cleanTeacher.preferredRooms.filter((rk) => keptRoomKeysAndIds.has(rk)),
        };
      }
      return cleanTeacher;
    });
    structure.teachers = filteredTeachers;
  }

  // 6. Personel niepedagogiczny
  if (contents.supportStaff) {
    const staffFilter = new Set(sel.supportStaffIds);
    const filteredStaff: SupportStaff[] = JSON.parse(
      JSON.stringify((s.supportStaff || []).filter((st) => staffFilter.has(st.id)))
    );
    structure.supportStaff = filteredStaff;
  }

  // 7. Klasy
  const keptClassIds = new Set<string>();
  const keptClassNamesNorm = new Set<string>();
  let filteredClasses: Class[] = [];
  if (contents.classes) {
    const classFilter = new Set(sel.classIds);
    filteredClasses = JSON.parse(
      JSON.stringify((s.classes || []).filter((cl) => classFilter.has(cl.id)))
    );
    filteredClasses.forEach((cl) => {
      keptClassIds.add(cl.id);
      if (cl.name?.trim()) keptClassNamesNorm.add(cl.name.trim().toLowerCase());
      if (cl.abbr?.trim()) keptClassNamesNorm.add(cl.abbr.trim().toLowerCase());
    });
    structure.classes = filteredClasses;
  }

  // 8. Grupy szkolne (czyszczenie wg wybranych klas `schoolGroups.classId`)
  const keptGroupIds = new Set<string>();
  if (contents.schoolGroups) {
    const groupFilter = new Set(sel.schoolGroupIds);
    const filteredGroups: SchoolGroup[] = JSON.parse(
      JSON.stringify(
        (s.schoolGroups || []).filter((g) => {
          if (!groupFilter.has(g.id)) return false;
          if (g.classId && !keptClassIds.has(g.classId)) return false;
          return true;
        })
      )
    );
    filteredGroups.forEach((g) => keptGroupIds.add(g.id));
    structure.schoolGroups = filteredGroups;
  }

  // Zaktualizuj groupIds w klasach (aby nie wskazywały wykluczonych grup)
  if (structure.classes) {
    structure.classes = structure.classes.map((cl) => ({
      ...cl,
      groupIds: Array.isArray(cl.groupIds) ? cl.groupIds.filter((gid) => keptGroupIds.has(gid)) : [],
    }));
  }

  // 9. Uczniowie SPE
  if (contents.specialStudents) {
    const studentFilter = new Set(sel.specialStudentIds);
    const filteredStudents: SpecialStudent[] = JSON.parse(
      JSON.stringify(
        (s.specialStudents || []).filter((st) => {
          if (!studentFilter.has(st.id)) return false;
          if (st.classId && !keptClassIds.has(st.classId)) return false;
          return true;
        })
      )
    );
    const keptStudentIds = new Set(filteredStudents.map((st) => st.id));
    structure.specialStudents = filteredStudents;
    if (Array.isArray(s.specialAssignments)) {
      structure.specialAssignments = JSON.parse(
        JSON.stringify(
          s.specialAssignments.filter((sa) => {
            if (!keptStudentIds.has(sa.studentId)) return false;
            if (!keptSubjectIds.has(sa.subjectId)) return false;
            if (sa.teacherId && !keptTeacherIds.has(sa.teacherId)) return false;
            return true;
          })
        )
      ).map((sa: NonNullable<SchoolStructureTemplate['structure']['specialAssignments']>[number]) => ({
        ...sa,
        ...(sa.roomId && !keptRoomIds.has(sa.roomId) ? { roomId: null } : {}),
        ...(sa.supportTeacherId && !keptTeacherIds.has(sa.supportTeacherId)
          ? { supportTeacherId: null }
          : {}),
      }));
    }
  }

  // 10. Gabinety domowe (czyszczenie odwołań do niewybranych sal i klas)
  if (contents.homerooms && s.homerooms) {
    const homeroomKeyFilter = new Set(sel.homeroomKeys);
    const cleanedHomerooms: HomeroomState = {};
    for (const [roomKey, hr] of Object.entries(s.homerooms)) {
      if (!homeroomKeyFilter.has(roomKey)) continue;
      if (!keptRoomKeysAndIds.has(roomKey)) continue;
      if (!hr || typeof hr !== 'object') continue;

      const c1 = (hr.className || '').trim().toLowerCase();
      const c2 = (hr.className2 || '').trim().toLowerCase();
      const c1Valid = c1.length > 0 && keptClassNamesNorm.has(c1);
      const c2Valid = c2.length > 0 && keptClassNamesNorm.has(c2);

      if (!c1Valid) {
        if (c2Valid) {
          cleanedHomerooms[roomKey] = {
            className: hr.className2!,
            ...(hr.teacherAbbr2 ? { teacherAbbr: hr.teacherAbbr2 } : {}),
          };
        }
        continue;
      }

      const nextHr: Homeroom = {
        className: hr.className,
        ...(hr.teacherAbbr !== undefined ? { teacherAbbr: hr.teacherAbbr } : {}),
      };
      if (c2Valid) {
        nextHr.className2 = hr.className2;
        if (hr.teacherAbbr2 !== undefined) {
          nextHr.teacherAbbr2 = hr.teacherAbbr2;
        }
      }
      cleanedHomerooms[roomKey] = nextHr;
    }
    structure.homerooms = cleanedHomerooms;
  }

  // 11. Przydziały lekcji (czyszczenie do wybranych klas, nauczycieli, przedmiotów, sal, grup i linkedClassIds)
  if (contents.assignments) {
    const assignmentFilter = new Set(sel.assignmentIds);
    const filteredAssignments: Assignment[] = [];

    for (const rawAsg of s.assignments || []) {
      if (!assignmentFilter.has(rawAsg.id)) continue;
      if (!rawAsg.classId || !keptClassIds.has(rawAsg.classId)) continue;
      if (!rawAsg.subjectId || !keptSubjectIds.has(rawAsg.subjectId)) continue;
      if (rawAsg.teacherId !== null && rawAsg.teacherId !== undefined && !keptTeacherIds.has(rawAsg.teacherId)) {
        continue;
      }
      if (rawAsg.groupId && !keptGroupIds.has(rawAsg.groupId)) continue;

      const nextAsg: Assignment = JSON.parse(JSON.stringify(rawAsg));
      if (nextAsg.supportTeacherId && !keptTeacherIds.has(nextAsg.supportTeacherId)) {
        nextAsg.supportTeacherId = null;
      }
      if (nextAsg.roomId && !keptRoomIds.has(nextAsg.roomId)) {
        nextAsg.roomId = null;
      }
      if (Array.isArray(nextAsg.linkedClassIds)) {
        const cleanedLinked = nextAsg.linkedClassIds.filter((cid) => keptClassIds.has(cid));
        if (cleanedLinked.length > 0) {
          nextAsg.linkedClassIds = cleanedLinked;
        } else {
          delete nextAsg.linkedClassIds;
        }
      }
      if (Array.isArray(nextAsg.linkedGroupIds)) {
        const cleanedLinkedGroups = nextAsg.linkedGroupIds.filter((gid) => keptGroupIds.has(gid));
        if (cleanedLinkedGroups.length > 0) {
          nextAsg.linkedGroupIds = cleanedLinkedGroups;
        } else {
          delete nextAsg.linkedGroupIds;
        }
      }
      filteredAssignments.push(nextAsg);
    }

    structure.assignments = filteredAssignments;
  }

  // 12. Miejsca dyżurów
  if (contents.dutySpots) {
    const spotFilter = new Set(sel.dutySpotIds);
    const filteredSpots: MiejsceDyzuru[] = JSON.parse(
      JSON.stringify((s.dutySpots || []).filter((sp) => spotFilter.has(sp.id)))
    );
    structure.dutySpots = filteredSpots;
  }

  // 13. Przerwy i ustawienia dyżurów
  if (contents.dutyBreaksSettings) {
    structure.dutyBreaks = JSON.parse(JSON.stringify(s.dutyBreaks || []));
    const clonedSettings = JSON.parse(JSON.stringify(s.dutySettings || {}));
    if (contents.teachers && Array.isArray(clonedSettings.excludeTeachers)) {
      clonedSettings.excludeTeachers = clonedSettings.excludeTeachers.filter((abbr: string) =>
        keptTeacherAbbrs.has(abbr.trim().toLowerCase())
      );
    }
    structure.dutySettings = clonedSettings;
  }

  // 14. Ustawienia generatora i role (teacherConfigs)
  if (contents.generatorSettings && s.generatorSettings) {
    const clonedGen: GeneratorSettings = JSON.parse(JSON.stringify(s.generatorSettings));
    if (contents.teachers && clonedGen.teacherConfigs) {
      const cleanedConfigs: NonNullable<GeneratorSettings['teacherConfigs']> = {};
      for (const [k, cfg] of Object.entries(clonedGen.teacherConfigs)) {
        const tid = cfg?.teacherId || k;
        if (keptTeacherIds.has(tid)) {
          cleanedConfigs[k] = cfg;
        }
      }
      clonedGen.teacherConfigs = cleanedConfigs;
    }
    if (contents.subjects) {
      if (Array.isArray(clonedGen.avoidExtremesSubjectIds)) {
        clonedGen.avoidExtremesSubjectIds = clonedGen.avoidExtremesSubjectIds.filter((id) =>
          keptSubjectIds.has(id)
        );
      }
      if (Array.isArray(clonedGen.optionalSubjectIds)) {
        clonedGen.optionalSubjectIds = clonedGen.optionalSubjectIds.filter((id) =>
          keptSubjectIds.has(id)
        );
      }
    }
    structure.generatorSettings = clonedGen;
  }

  if (options?.anonymizeTeachers) {
    return anonymizeTemplateStructure(structure, { teachersOnly: true }).structure;
  }

  return structure;
}

/**
 * Sprawdza czy szablon zawiera dane osobowe uczniów ze wsparciem (SPE).
 */
export function hasTemplatePersonalSpecialStudents(
  template?: Pick<SchoolStructureTemplate, 'structure' | 'contents'> | null
): boolean {
  if (!template) return false;
  const s = template.structure;
  if (!s) return false;
  return Boolean(
    (Array.isArray(s.specialStudents) && s.specialStudents.length > 0) ||
      (Array.isArray(s.specialAssignments) && s.specialAssignments.length > 0)
  );
}

/**
 * Zwraca kopię szablonu pozbawioną danych osobowych uczniów SPE (do bezpiecznego eksportu publicznego).
 */
export function stripSpecialStudentsFromTemplate(
  template: SchoolStructureTemplate
): SchoolStructureTemplate {
  const cloned: SchoolStructureTemplate = JSON.parse(JSON.stringify(template));
  if (cloned.structure) {
    delete cloned.structure.specialStudents;
    delete cloned.structure.specialAssignments;
  }
  const nextContents = resolveTemplateContents(cloned);
  nextContents.specialStudents = false;
  cloned.contents = nextContents;
  cloned.stats = computeTemplateStats(cloned.structure);
  const customTags = sanitizeCustomTags(cloned.customTags);
  const computedTags = computeTemplateTags(cloned.structure, cloned.schoolType);
  cloned.tags =
    customTags.length > 0 ? Array.from(new Set([...computedTags, ...customTags])) : computedTags;
  return cloned;
}

/**
 * Filtruje strukturę szablonu przed wdrożeniem (z zakładki „Podgląd”) wyłącznie po wybranych ID w ramach aktywnych sekcji,
 * pozostawiając normalizację i raportowanie niespójnych powiązań funkcji `buildAppStateFromTemplate`.
 */
export function filterTemplateForPreviewApply(
  template: SchoolStructureTemplate,
  applyOptions: Partial<SchoolStructureTemplateContents>,
  selectedIds?: Partial<TemplateSelectedItemIds>
): SchoolStructureTemplate {
  const s = template.structure || {};
  const full = buildFullSelectedItemIds(s);
  const sel: TemplateSelectedItemIds = {
    classIds: selectedIds?.classIds ?? full.classIds,
    teacherIds: selectedIds?.teacherIds ?? full.teacherIds,
    roomIds: selectedIds?.roomIds ?? full.roomIds,
    subjectIds: selectedIds?.subjectIds ?? full.subjectIds,
    dutySpotIds: selectedIds?.dutySpotIds ?? full.dutySpotIds,
    supportStaffIds: selectedIds?.supportStaffIds ?? full.supportStaffIds,
    schoolGroupIds: selectedIds?.schoolGroupIds ?? full.schoolGroupIds,
    specialStudentIds: selectedIds?.specialStudentIds ?? full.specialStudentIds,
    homeroomKeys: selectedIds?.homeroomKeys ?? full.homeroomKeys,
    assignmentIds: selectedIds?.assignmentIds ?? full.assignmentIds,
  };

  const nextStructure: SchoolStructureTemplate['structure'] = { ...s };

  if (applyOptions.classes && Array.isArray(s.classes)) {
    const set = new Set(sel.classIds);
    nextStructure.classes = s.classes.filter((c) => set.has(c.id));
  }
  if (applyOptions.teachers && Array.isArray(s.teachers)) {
    const set = new Set(sel.teacherIds);
    nextStructure.teachers = s.teachers.filter((t) => set.has(t.id));
  }
  if (applyOptions.infrastructure && Array.isArray(s.rooms)) {
    const set = new Set(sel.roomIds);
    const filteredRooms = s.rooms.filter((r) => set.has(r.id));
    const lookup = resolveIncludedRoomLookup(s.floors || [], filteredRooms);
    nextStructure.rooms = filteredRooms;
    if (Array.isArray(s.floors)) {
      nextStructure.floors = s.floors.map((floor) => ({
        ...floor,
        segments: Array.isArray(floor.segments)
          ? floor.segments.map((seg) => ({
              ...seg,
              rooms: Array.isArray(seg.rooms)
                ? seg.rooms.filter(
                    (rm) =>
                      (rm.id && lookup.keptRoomIds.has(rm.id)) ||
                      (rm.num && lookup.keptRoomNames.has(rm.num.trim()))
                  )
                : [],
            }))
          : [],
      }));
    }
  }
  if (applyOptions.subjects && Array.isArray(s.subjects)) {
    const set = new Set(sel.subjectIds);
    nextStructure.subjects = s.subjects.filter((sub) => set.has(sub.id));
  }
  if (applyOptions.dutySpots && Array.isArray(s.dutySpots)) {
    const set = new Set(sel.dutySpotIds);
    nextStructure.dutySpots = s.dutySpots.filter((sp) => set.has(sp.id));
  }
  if (applyOptions.supportStaff && Array.isArray(s.supportStaff)) {
    const set = new Set(sel.supportStaffIds);
    nextStructure.supportStaff = s.supportStaff.filter((st) => set.has(st.id));
  }
  if (applyOptions.schoolGroups && Array.isArray(s.schoolGroups)) {
    const set = new Set(sel.schoolGroupIds);
    nextStructure.schoolGroups = s.schoolGroups.filter((g) => set.has(g.id));
  }
  if (applyOptions.specialStudents && Array.isArray(s.specialStudents)) {
    const set = new Set(sel.specialStudentIds);
    nextStructure.specialStudents = s.specialStudents.filter((st) => set.has(st.id));
  }
  if (applyOptions.homerooms && s.homerooms) {
    const set = new Set(sel.homeroomKeys);
    const filteredHomerooms: HomeroomState = {};
    for (const [k, v] of Object.entries(s.homerooms)) {
      if (set.has(k)) {
        filteredHomerooms[k] = v;
      }
    }
    nextStructure.homerooms = filteredHomerooms;
  }
  if (applyOptions.assignments && Array.isArray(s.assignments)) {
    const set = new Set(sel.assignmentIds);
    nextStructure.assignments = s.assignments.filter((a) => set.has(a.id));
  }

  return {
    ...template,
    structure: nextStructure,
  };
}

/**
 * Sprawdza czy podana nazwa szablonu koliduje z istniejącym szablonem (bez uwzględniania wielkości liter i spacji).
 */
export function isDuplicateTemplateName(
  name: string,
  templates: Pick<SchoolStructureTemplate, 'id' | 'name'>[],
  excludeTemplateId?: string
): boolean {
  const norm = name.trim().toLowerCase();
  if (!norm) return false;
  return templates.some(
    (t) => t.id !== excludeTemplateId && t.name.trim().toLowerCase() === norm
  );
}

/**
 * Generuje unikalną nazwę szablonu (np. dla duplikatu lub importu), dodając sufiks (kopia), (kopia 2), ...
 */
export function generateUniqueTemplateName(
  baseName: string,
  templates: Pick<SchoolStructureTemplate, 'id' | 'name'>[],
  suffixWord: string = 'kopia',
  excludeTemplateId?: string
): string {
  const cleanBase = baseName.trim() || 'Szablon struktury';
  const candidate1 = `${cleanBase} (${suffixWord})`;
  if (!isDuplicateTemplateName(candidate1, templates, excludeTemplateId)) {
    return candidate1;
  }
  let counter = 2;
  while (counter < 1000) {
    const candidate = `${cleanBase} (${suffixWord} ${counter})`;
    if (!isDuplicateTemplateName(candidate, templates, excludeTemplateId)) {
      return candidate;
    }
    counter += 1;
  }
  return `${cleanBase} (${suffixWord} ${Date.now()})`;
}

export interface CopySchoolYearOptions {
  targetYear: string;
  maxGrade?: number;
  copyData: {
    schoolInfo: boolean;
    infrastructure: boolean;
    subjects: boolean;
    teachers: boolean;
    classes: boolean;
    promoteClasses: boolean;
    assignments: boolean;
    copyFirstGradeAssignments: boolean;
    dutySpots: boolean;
  };
  archive?: ArchiveEntry[];
  currentSchedData?: SchedData;
  idFactory?: (prefix: string) => string;
}

/**
 * Ujednolicona ścieżka kopiowania / tworzenia nowego roku szkolnego oparta wyłącznie na `buildAppStateFromTemplate`.
 */
export function buildNewSchoolYearAppState(
  currentAppState: AppState,
  options: CopySchoolYearOptions
): BuildAppStateResult {
  const structure = appStateToTemplateStructure(currentAppState);
  delete structure.specialAssignments;

  const contents = inferTemplateContentsFromStructure(structure);
  const template: SchoolStructureTemplate = {
    id: `copy_year_${Date.now()}`,
    name: `Kopia roku ${currentAppState.yearLabel}`,
    createdAt: new Date().toISOString(),
    sourceYear: currentAppState.yearLabel,
    isBuiltIn: false,
    schemaVersion: 2,
    contents,
    structure,
  };

  return buildAppStateFromTemplate(template, currentAppState, {
    targetYear: options.targetYear,
    applyMode: options.copyData.promoteClasses ? 'promote' : 'exact',
    maxGrade: options.maxGrade,
    copyPreviousAssignments: options.copyData.promoteClasses
      ? options.copyData.copyFirstGradeAssignments
      : false,
    clearLessons: true,
    resetUnselectedSections: true,
    archive: options.archive,
    currentSchedData: options.currentSchedData,
    idFactory: options.idFactory,
    applyOptions: {
      schoolInfo: options.copyData.schoolInfo,
      timeslots: options.copyData.schoolInfo,
      pensumConfig: options.copyData.schoolInfo,
      infrastructure: options.copyData.infrastructure,
      subjects: options.copyData.subjects,
      teachers: options.copyData.teachers,
      supportStaff: true,
      classes: options.copyData.classes,
      schoolGroups: options.copyData.classes,
      specialStudents: options.copyData.classes,
      homerooms: options.copyData.classes,
      assignments: options.copyData.assignments,
      dutySpots: options.copyData.dutySpots,
      dutyBreaksSettings: options.copyData.dutySpots,
      generatorSettings: true,
    },
  });
}


