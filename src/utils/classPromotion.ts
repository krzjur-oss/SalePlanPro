/**
 * SalePlan Pro – System Planowania Lekcji, Sal i Dyżurów Nauczycielskich
 * Moduł: Wspólna logika awansu klas na kolejny rok szkolny (classPromotion)
 * Opis: Parsowanie nazw klas (cyfry arabskie, rzymskie I–VIII, prefiks "Klasa ", profile),
 *       wyznaczanie maxGrade wg typu szkoły / danych, awans klas oraz przemapowanie
 *       gabinety domowych (homerooms) i ramowych przydziałów (assignments).
 */

import { Assignment, Class, Homeroom, HomeroomState } from '../types';
import { uid } from '../utils';

export type SchoolTypeKey = 'sp' | 'lo' | 'tech' | 'bs' | 'zsp' | 'custom';
export type PromotionMode = 'promote' | 'exact';

export const SCHOOL_TYPE_MAX_GRADE: Record<'sp' | 'lo' | 'tech' | 'bs', number> = {
  sp: 8,
  lo: 4,
  tech: 5,
  bs: 3,
};

export interface ParsedClassName {
  prefix: string;
  grade: number;
  suffix: string;
  format: 'arabic' | 'roman';
}

export interface PromoteClassesOptions {
  maxGrade?: number;
  mode?: PromotionMode;
  schoolType?: SchoolTypeKey;
  idFactory?: () => string;
}

export interface PromoteClassesResult {
  classes: Class[];
  promoted: Array<{ from: Class; to: Class }>;
  newFirstGrades: Array<{ sourceFirstGrade: Class; created: Class }>;
  dropped: Class[];
  skipped: Class[];
  renamedMap: Record<string, string>;
  newFirstGradeIdMap: Record<string, string>;
  maxGrade: number;
}

const ROMAN_VALUES: Record<string, number> = {
  I: 1,
  II: 2,
  III: 3,
  IV: 4,
  V: 5,
  VI: 6,
  VII: 7,
  VIII: 8,
};

const ROMAN_NUMERALS: Record<number, string> = {
  1: 'I',
  2: 'II',
  3: 'III',
  4: 'IV',
  5: 'V',
  6: 'VI',
  7: 'VII',
  8: 'VIII',
  9: 'IX',
  10: 'X',
  11: 'XI',
  12: 'XII',
};

/**
 * Konwertuje numer klasy na postać arabską lub rzymską.
 */
export function formatGradeNumber(grade: number, format: 'arabic' | 'roman'): string {
  if (format === 'roman' && ROMAN_NUMERALS[grade]) {
    return ROMAN_NUMERALS[grade];
  }
  return String(grade);
}

/**
 * Rozpoznaje rocznik w nazwie klasy:
 * - liczby arabskie: "1A", "5a", "1A (mat-fiz)", "Klasa 5A"
 * - liczby rzymskie I–VIII: "Ia", "IIb", "IV A", "VIIIc", "Klasa IIIa (hum)"
 * Zwraca null dla klas niestandardowych / bez rozpoznawalnego rocznika (np. "Zerówka", "0A", "Oddział specjalny", "Integracyjna").
 */
export function parseClassName(name: string): ParsedClassName | null {
  if (typeof name !== 'string') return null;
  const trimmed = name.trim();
  if (!trimmed) return null;

  const prefixMatch = trimmed.match(/^(klasa\s+)/i);
  const prefix = prefixMatch ? prefixMatch[1] : '';
  const rest = trimmed.slice(prefix.length);
  if (!rest) return null;

  // 1. Wzorce z liczbą arabską (np. "5a", "1A (mat-fiz)", "Klasa 5A")
  const arabicMatch = rest.match(/^(\d+)(.*)$/);
  if (arabicMatch) {
    const grade = parseInt(arabicMatch[1], 10);
    if (!Number.isFinite(grade) || grade < 1) {
      return null;
    }
    return {
      prefix,
      grade,
      suffix: arabicMatch[2],
      format: 'arabic',
    };
  }

  // 2. Wzorce z rzymską liczbą I–VIII (np. "Ia", "IIb", "IV A", "VIIIc (biol-chem)")
  // Uwaga: wielkie znaki rzymskie I–VIII + granica (koniec, separator lub pojedyncza litera oddziału),
  // aby nie dopasować zwykłych słów zaczynających się od "I..." (np. "Integracyjna", "Inna").
  const romanMatch = rest.match(
    /^(VIII|VII|VI|IV|V|III|II|I)(?:$|([\s\-./(].*)|([a-zA-ZżółćęśąźńŻÓŁĆĘŚĄŹŃ](?![a-zA-ZżółćęśąźńŻÓŁĆĘŚĄŹŃ]).*))$/
  );
  if (romanMatch) {
    const romanToken = romanMatch[1];
    const grade = ROMAN_VALUES[romanToken];
    const suffix = romanMatch[2] ?? romanMatch[3] ?? '';
    if (grade >= 1 && grade <= 8) {
      return {
        prefix,
        grade,
        suffix,
        format: 'roman',
      };
    }
  }

  return null;
}

/**
 * Wyznacza domyślną najwyższą klasę w szkole:
 * - na podstawie jawnego typu szkoły (sp=8, lo=4, tech=5, bs=3),
 * - w przeciwnym razie jako najwyższy rozpoznany numer klasy w przekazanych danych.
 */
export function inferDefaultMaxGrade(classes: Class[], schoolType?: SchoolTypeKey): number {
  if (schoolType && (schoolType === 'sp' || schoolType === 'lo' || schoolType === 'tech' || schoolType === 'bs')) {
    return SCHOOL_TYPE_MAX_GRADE[schoolType];
  }

  let highest = 0;
  for (const cl of classes || []) {
    const parsed = parseClassName(cl.name);
    if (parsed && parsed.grade > highest) {
      highest = parsed.grade;
    }
  }

  return highest > 0 ? highest : 8;
}

/**
 * Wspólna funkcja awansu klas na kolejny rok szkolny.
 * Obsługuje tryb 'exact' (1:1 bez zmian) oraz 'promote' (+1 rok, nowe klasy 1, odrzucenie klas poza zakresem, raportowanie pominiętych).
 */
export function promoteClasses(
  classes: Class[],
  options: PromoteClassesOptions = {}
): PromoteClassesResult {
  const sourceClasses: Class[] = JSON.parse(JSON.stringify(classes || []));
  const mode: PromotionMode = options.mode ?? 'promote';
  const effectiveMaxGrade =
    typeof options.maxGrade === 'number' && Number.isFinite(options.maxGrade) && options.maxGrade >= 1
      ? Math.floor(options.maxGrade)
      : inferDefaultMaxGrade(sourceClasses, options.schoolType);
  const generateId = options.idFactory ?? (() => `cl_new_${uid()}`);

  if (mode === 'exact') {
    return {
      classes: sourceClasses,
      promoted: [],
      newFirstGrades: [],
      dropped: [],
      skipped: [],
      renamedMap: {},
      newFirstGradeIdMap: {},
      maxGrade: effectiveMaxGrade,
    };
  }

  const promotedClasses: Class[] = [];
  const skippedClasses: Class[] = [];
  const droppedClasses: Class[] = [];
  const promoted: Array<{ from: Class; to: Class }> = [];
  const renamedMap: Record<string, string> = {};

  for (const cl of sourceClasses) {
    const parsed = parseClassName(cl.name);
    if (!parsed) {
      // Klasy nierozpoznane zostają bez zmiany nazwy i są raportowane w `skipped`
      skippedClasses.push(cl);
      continue;
    }

    // Klasy poza zakresem [1..effectiveMaxGrade] odpadają
    if (parsed.grade < 1 || parsed.grade > effectiveMaxGrade) {
      droppedClasses.push(cl);
      continue;
    }

    const nextLevel = parsed.grade + 1;
    if (nextLevel <= effectiveMaxGrade) {
      const nextName = `${parsed.prefix}${formatGradeNumber(nextLevel, parsed.format)}${parsed.suffix}`;
      const promotedClass: Class = {
        ...cl,
        name: nextName,
        abbr: nextName,
        ...(typeof cl.year === 'number' ? { year: nextLevel } : {}),
      };
      promotedClasses.push(promotedClass);
      promoted.push({ from: cl, to: promotedClass });
      renamedMap[cl.name] = nextName;
    } else {
      // Najwyższy rocznik kończy szkołę i odpada
      droppedClasses.push(cl);
    }
  }

  // Tworzenie nowych klas pierwszych na podstawie dotychczasowych klas 1 (w zakresie <= effectiveMaxGrade)
  const newFirstGradeClasses: Class[] = [];
  const newFirstGrades: Array<{ sourceFirstGrade: Class; created: Class }> = [];
  const newFirstGradeIdMap: Record<string, string> = {};

  for (const cl of sourceClasses) {
    const parsed = parseClassName(cl.name);
    if (!parsed || parsed.grade !== 1 || effectiveMaxGrade < 1) {
      continue;
    }

    const firstGradeName = `${parsed.prefix}${formatGradeNumber(1, parsed.format)}${parsed.suffix}`;
    const alreadyExists =
      promotedClasses.some((nc) => nc.name === firstGradeName) ||
      newFirstGradeClasses.some((nc) => nc.name === firstGradeName) ||
      skippedClasses.some((nc) => nc.name === firstGradeName);

    if (!alreadyExists) {
      const created: Class = {
        id: generateId(),
        name: firstGradeName,
        color: cl.color,
        groupIds: [],
        ...(cl.group !== undefined ? { group: cl.group } : {}),
        ...(cl.year !== undefined ? { year: typeof cl.year === 'number' ? 1 : cl.year } : {}),
        ...(cl.students !== undefined ? { students: cl.students } : {}),
        abbr: firstGradeName,
        ...(cl.baseClass !== undefined ? { baseClass: cl.baseClass } : {}),
      };
      newFirstGradeClasses.push(created);
      newFirstGrades.push({ sourceFirstGrade: cl, created });
      newFirstGradeIdMap[cl.id] = created.id;
    }
  }

  return {
    classes: [...newFirstGradeClasses, ...promotedClasses, ...skippedClasses],
    promoted,
    newFirstGrades,
    dropped: droppedClasses,
    skipped: skippedClasses,
    renamedMap,
    newFirstGradeIdMap,
    maxGrade: effectiveMaxGrade,
  };
}

/**
 * Przemapowuje wpisy gabinetów domowych (`homerooms`) po awansie klas:
 * - aktualizuje `className` i `className2` do nowych nazw po awansie,
 * - usuwa powiązania z klasami, które ukończyły szkołę / odpadły (aby nie kolidowały z klasami awansowanymi na ich rocznik).
 */
export function remapHomeroomsAfterPromotion(
  homerooms: HomeroomState | undefined | null,
  promotionResult: PromoteClassesResult
): HomeroomState {
  const source: HomeroomState = homerooms ? JSON.parse(JSON.stringify(homerooms)) : {};
  const hasRenames = Object.keys(promotionResult.renamedMap).length > 0;
  const hasDrops = promotionResult.dropped.length > 0;

  if (!hasRenames && !hasDrops) {
    return source;
  }

  const renamedExact = promotionResult.renamedMap;
  const renamedNorm = new Map<string, string>();
  Object.entries(renamedExact).forEach(([oldName, newName]) => {
    renamedNorm.set(oldName.trim().toLowerCase(), newName);
  });

  const droppedNorm = new Set(
    promotionResult.dropped.map((cl) => cl.name.trim().toLowerCase())
  );

  const resolveSlotName = (
    rawName?: string
  ): { status: 'renamed' | 'dropped' | 'unchanged'; name: string } => {
    const val = rawName ?? '';
    const norm = val.trim().toLowerCase();
    if (!norm) {
      return { status: 'unchanged', name: val };
    }
    if (renamedExact[val]) {
      return { status: 'renamed', name: renamedExact[val] };
    }
    const normRenamed = renamedNorm.get(norm);
    if (normRenamed) {
      return { status: 'renamed', name: normRenamed };
    }
    if (droppedNorm.has(norm)) {
      return { status: 'dropped', name: val };
    }
    return { status: 'unchanged', name: val };
  };

  const remapped: HomeroomState = {};

  for (const [colKey, entry] of Object.entries(source)) {
    if (!entry || typeof entry !== 'object') continue;

    const slot1 = resolveSlotName(entry.className);
    const hasSlot2 = Boolean(entry.className2 && entry.className2.trim().length > 0);
    const slot2 = hasSlot2
      ? resolveSlotName(entry.className2)
      : { status: 'unchanged' as const, name: '' };

    if (slot1.status === 'dropped') {
      if (hasSlot2 && slot2.status !== 'dropped') {
        remapped[colKey] = {
          className: slot2.name,
          ...(entry.teacherAbbr2 ? { teacherAbbr: entry.teacherAbbr2 } : {}),
        };
      }
      // Jeśli pierwsza (i ewentualnie druga) klasa odpadła, zwalniamy gabinet
      continue;
    }

    const nextEntry: Homeroom = {
      className: slot1.name,
      ...(entry.teacherAbbr !== undefined ? { teacherAbbr: entry.teacherAbbr } : {}),
    };

    if (hasSlot2 && slot2.status !== 'dropped') {
      nextEntry.className2 = slot2.name;
      if (entry.teacherAbbr2 !== undefined) {
        nextEntry.teacherAbbr2 = entry.teacherAbbr2;
      }
    }

    remapped[colKey] = nextEntry;
  }

  return remapped;
}

export interface RemapAssignmentsOptions {
  assignments: Assignment[];
  promotionResult: PromoteClassesResult;
  activeClassIds: Set<string>;
  activeTeacherIds: Set<string>;
  activeSubjectIds: Set<string>;
  copyFirstGradeAssignments?: boolean;
  skipReferenceFiltering?: boolean;
  idFactory?: () => string;
}

/**
 * Aktualizuje przydziały (`assignments`) po awansie klas:
 * - zachowuje przydziały klas awansowanych (2+ / pominiętych) o ile nauczyciel i przedmiot są aktywne,
 * - usuwa przydziały klas, które odpadły (np. ukończyły szkołę),
 * - dla nowych klas pierwszych kopiuje przydziały z dotychczasowych pierwszych klas jako ramowe
 *   (gdy `copyFirstGradeAssignments !== false`).
 */
export function remapAssignmentsAfterPromotion({
  assignments,
  promotionResult,
  activeClassIds,
  activeTeacherIds,
  activeSubjectIds,
  copyFirstGradeAssignments = true,
  skipReferenceFiltering = false,
  idFactory,
}: RemapAssignmentsOptions): Assignment[] {
  const sourceAssignments: Assignment[] = JSON.parse(JSON.stringify(assignments || []));
  const generateId = idFactory ?? (() => `asg_ram_${uid()}`);

  const isTeacherValid = (teacherId: string | null | undefined): boolean =>
    teacherId === null || teacherId === undefined || activeTeacherIds.has(teacherId);

  const keptAssignments: Assignment[] = [];
  for (const asg of sourceAssignments) {
    if (!skipReferenceFiltering) {
      if (!activeClassIds.has(asg.classId)) continue;
      if (!isTeacherValid(asg.teacherId)) continue;
      if (!activeSubjectIds.has(asg.subjectId)) continue;
    }

    const cleaned: Assignment = {
      ...asg,
      ...(!skipReferenceFiltering && asg.supportTeacherId && !activeTeacherIds.has(asg.supportTeacherId)
        ? { supportTeacherId: null }
        : {}),
      ...(!skipReferenceFiltering && Array.isArray(asg.linkedClassIds)
        ? { linkedClassIds: asg.linkedClassIds.filter((cid) => activeClassIds.has(cid)) }
        : {}),
    };
    keptAssignments.push(cleaned);
  }

  if (!copyFirstGradeAssignments || promotionResult.newFirstGrades.length === 0) {
    return keptAssignments;
  }

  const copiedFirstGradeAssignments: Assignment[] = [];
  const firstGradeMap = promotionResult.newFirstGradeIdMap;

  for (const { sourceFirstGrade, created } of promotionResult.newFirstGrades) {
    if (!skipReferenceFiltering && !activeClassIds.has(created.id)) continue;

    const templateAssignments = sourceAssignments.filter((asg) => {
      if (asg.classId !== sourceFirstGrade.id) return false;
      if (skipReferenceFiltering) return true;
      return isTeacherValid(asg.teacherId) && activeSubjectIds.has(asg.subjectId);
    });

    for (const srcAsg of templateAssignments) {
      const remappedLinkedClassIds = Array.isArray(srcAsg.linkedClassIds)
        ? (skipReferenceFiltering
            ? srcAsg.linkedClassIds.map((cid) => firstGradeMap[cid] ?? cid)
            : srcAsg.linkedClassIds
                .map((cid) => firstGradeMap[cid] ?? cid)
                .filter((cid) => activeClassIds.has(cid)))
        : undefined;

      copiedFirstGradeAssignments.push({
        id: generateId(),
        classId: created.id,
        teacherId: srcAsg.teacherId ?? null,
        ...(srcAsg.supportTeacherId && activeTeacherIds.has(srcAsg.supportTeacherId)
          ? { supportTeacherId: srcAsg.supportTeacherId }
          : {}),
        subjectId: srcAsg.subjectId,
        roomId: srcAsg.roomId ?? null,
        hoursPerWeek: srcAsg.hoursPerWeek,
        groupId: null,
        ...(remappedLinkedClassIds && remappedLinkedClassIds.length > 0
          ? { linkedClassIds: remappedLinkedClassIds }
          : {}),
        ...(srcAsg.preferredBlockSize !== undefined
          ? { preferredBlockSize: srcAsg.preferredBlockSize }
          : {}),
      });
    }
  }

  return [...copiedFirstGradeAssignments, ...keptAssignments];
}
