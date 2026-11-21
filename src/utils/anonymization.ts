/**
 * SalePlan Pro – System Planowania Lekcji, Sal i Dyżurów Nauczycielskich
 * Moduł: Anonimizacja Danych Szkolnych (Anonymization Utility)
 * Opis: Zastępowanie nazwisk nauczycieli i nazw uczniów fikcyjnymi danymi na potrzeby bezpiecznej demonstracji i testów.
 */
import {
  AppState,
  SchedData,
  Teacher,
  SchedCell,
  ArchiveEntry,
  SnapshotEntry,
  SchoolStructureTemplate,
} from '../types';
import type { ImportPayload } from './mergeEngine';

export interface AnonymizationSummary {
  teachersAnonymized: number;
  studentsAnonymized: number;
  cellsUpdated: number;
  schoolMasked: boolean;
}

/**
 * Anonimizes a teacher array cleanly without mutating the source objects,
 * assigning deterministic synthetic identifiers (Nauczyciel 1 / N1, ...) and returning the abbreviation map.
 */
export function anonymizeTeachersCollection(
  teachers: Teacher[],
  options?: { stripTransient?: boolean }
): { teachers: Teacher[]; teacherAbbrMap: Map<string, string>; teachersAnonymized: number } {
  const teacherAbbrMap = new Map<string, string>();
  let teachersAnonymized = 0;

  const anonymized: Teacher[] = (teachers || []).map((t, idx) => {
    const newAbbr = `N${idx + 1}`;
    const oldAbbr = String(t.abbr || '').toUpperCase().trim();
    if (oldAbbr) {
      teacherAbbrMap.set(oldAbbr, newAbbr);
    }
    if (t.id) {
      teacherAbbrMap.set(t.id, newAbbr);
    }
    teachersAnonymized++;

    if (options?.stripTransient) {
      const { substitutions: _sub, inactive: _inact, inactiveComment: _inactCmt, ...rest } = t;
      return {
        ...rest,
        first: '',
        last: `Nauczyciel ${idx + 1}`,
        abbr: newAbbr,
      };
    }

    return {
      ...t,
      first: '',
      last: `Nauczyciel ${idx + 1}`,
      abbr: newAbbr,
      inactiveComment: t.inactiveComment ? '[Zanonimizowano - RODO]' : undefined,
    };
  });

  return { teachers: anonymized, teacherAbbrMap, teachersAnonymized };
}

/**
 * Anonymizes a SchoolStructureTemplate structure (teachers, homerooms, dutySettings.excludeTeachers,
 * and optionally school metadata + SPE students when exporting full RODO backups).
 */
export function anonymizeTemplateStructure(
  structure: SchoolStructureTemplate['structure'],
  options?: { teachersOnly?: boolean }
): {
  structure: SchoolStructureTemplate['structure'];
  teacherAbbrMap: Map<string, string>;
  teachersAnonymized: number;
  studentsAnonymized: number;
} {
  const next: SchoolStructureTemplate['structure'] = JSON.parse(JSON.stringify(structure || {}));
  let teacherAbbrMap = new Map<string, string>();
  let teachersAnonymized = 0;
  let studentsAnonymized = 0;

  if (Array.isArray(next.teachers)) {
    const res = anonymizeTeachersCollection(next.teachers, { stripTransient: true });
    next.teachers = res.teachers;
    teacherAbbrMap = res.teacherAbbrMap;
    teachersAnonymized = res.teachersAnonymized;
  }

  if (next.homerooms && teacherAbbrMap.size > 0) {
    Object.keys(next.homerooms).forEach((colKey) => {
      const hr = next.homerooms?.[colKey];
      if (!hr) return;
      if (hr.teacherAbbr && teacherAbbrMap.has(hr.teacherAbbr.toUpperCase().trim())) {
        hr.teacherAbbr = teacherAbbrMap.get(hr.teacherAbbr.toUpperCase().trim())!;
      }
      if (hr.teacherAbbr2 && teacherAbbrMap.has(hr.teacherAbbr2.toUpperCase().trim())) {
        hr.teacherAbbr2 = teacherAbbrMap.get(hr.teacherAbbr2.toUpperCase().trim())!;
      }
    });
  }

  if (next.dutySettings && Array.isArray(next.dutySettings.excludeTeachers) && teacherAbbrMap.size > 0) {
    next.dutySettings.excludeTeachers = next.dutySettings.excludeTeachers.map((abbr) => {
      const norm = String(abbr || '').toUpperCase().trim();
      return teacherAbbrMap.get(norm) || abbr;
    });
  }

  if (!options?.teachersOnly) {
    if (next.school) {
      next.school = {
        ...next.school,
        ...(next.school.name !== undefined ? { name: 'Szkoła Podstawowa (Zanonimizowana - RODO)' } : {}),
        ...(next.school.short !== undefined ? { short: 'SP-RODO' } : {}),
        ...(next.school.phone !== undefined ? { phone: '000 000 000' } : {}),
        ...(next.school.web !== undefined ? { web: 'https://szkola.gov.pl' } : {}),
      };
    }

    if (Array.isArray(next.specialStudents)) {
      next.specialStudents = next.specialStudents.map((stud, idx) => {
        studentsAnonymized++;
        return {
          ...stud,
          firstName: 'Uczeń',
          lastName: `SPE ${idx + 1}`,
          note: stud.note ? '[Zanonimizowano - orzeczenie RODO]' : undefined,
        };
      });
    }
  }

  return {
    structure: next,
    teacherAbbrMap,
    teachersAnonymized,
    studentsAnonymized,
  };
}

/**
 * Anonymizes an AppState structure by replacing teacher personal names and SPE student details
 * with synthetic GDPR/RODO-compliant identifiers while preserving timetable integrity and collisions.
 */
export function anonymizeAppState(
  state: AppState
): { state: AppState; teacherAbbrMap: Map<string, string>; summary: AnonymizationSummary } {
  // Deep clone to not mutate original state
  const next: AppState = JSON.parse(JSON.stringify(state));

  // 1. Anonymize School metadata
  next.school = {
    name: 'Szkoła Podstawowa (Zanonimizowana - RODO)',
    short: 'SP-RODO',
    phone: '000 000 000',
    web: 'https://szkola.gov.pl',
  };

  // 2. Anonymize Teachers (replace first & last names and assign clean abbreviations like N1, N2...)
  const teacherRes = anonymizeTeachersCollection(next.teachers || []);
  const teacherAbbrMap = teacherRes.teacherAbbrMap;
  const teachersAnonymized = teacherRes.teachersAnonymized;
  const anonymizedTeachers = teacherRes.teachers;

  next.teachers = anonymizedTeachers;
  if (next.planLekcji) {
    next.planLekcji.teachers = anonymizedTeachers;
  }

  // 3. Anonymize Special Education Students (SPE)
  let studentsAnonymized = 0;
  if (next.planLekcji?.specialStudents) {
    next.planLekcji.specialStudents = next.planLekcji.specialStudents.map((stud, idx) => {
      studentsAnonymized++;
      return {
        ...stud,
        firstName: 'Uczeń',
        lastName: `SPE ${idx + 1}`,
        note: stud.note ? '[Zanonimizowano - orzeczenie RODO]' : undefined,
      };
    });
  }

  // 4. Update Homerooms teacher abbreviations
  if (next.homerooms) {
    Object.keys(next.homerooms).forEach(colKey => {
      const hr = next.homerooms[colKey];
      if (hr) {
        if (hr.teacherAbbr && teacherAbbrMap.has(hr.teacherAbbr.toUpperCase().trim())) {
          hr.teacherAbbr = teacherAbbrMap.get(hr.teacherAbbr.toUpperCase().trim())!;
        }
        if (hr.teacherAbbr2 && teacherAbbrMap.has(hr.teacherAbbr2.toUpperCase().trim())) {
          hr.teacherAbbr2 = teacherAbbrMap.get(hr.teacherAbbr2.toUpperCase().trim())!;
        }
      }
    });
  }

  // 5. Update Duties (Dyżury) teacher abbreviations
  if (next.dyzury?.harmonogram) {
    Object.keys(next.dyzury.harmonogram).forEach(slotKey => {
      const duty = next.dyzury.harmonogram[slotKey];
      if (duty?.teacherAbbr) {
        const oldAbbr = duty.teacherAbbr.toUpperCase().trim();
        if (teacherAbbrMap.has(oldAbbr)) {
          duty.teacherAbbr = teacherAbbrMap.get(oldAbbr)!;
        }
        if (duty.note) {
          duty.note = '';
        }
      }
    });
  }

  return {
    state: next,
    teacherAbbrMap,
    summary: {
      teachersAnonymized,
      studentsAnonymized,
      cellsUpdated: 0,
      schoolMasked: true
    }
  };
}

/**
 * Anonymizes SchedData room allocations using the generated teacher abbreviation map.
 */
export function anonymizeSchedData(
  schedData: SchedData,
  teacherAbbrMap: Map<string, string>
): { schedData: SchedData; cellsUpdated: number } {
  const nextSched: SchedData = JSON.parse(JSON.stringify(schedData || {}));
  let cellsUpdated = 0;

  const anonymizeCell = (cell: SchedCell) => {
    if (!cell) return;
    if (cell.teacherAbbr) {
      const oldAbbr = cell.teacherAbbr.toUpperCase().trim();
      if (teacherAbbrMap.has(oldAbbr)) {
        cell.teacherAbbr = teacherAbbrMap.get(oldAbbr);
        cellsUpdated++;
      }
    }
    if (cell.supportTeacherAbbr) {
      const oldAbbr = cell.supportTeacherAbbr.toUpperCase().trim();
      if (teacherAbbrMap.has(oldAbbr)) {
        cell.supportTeacherAbbr = teacherAbbrMap.get(oldAbbr);
        cellsUpdated++;
      }
    }
    if (cell.note) {
      // Clear notes that might contain sensitive remarks or names
      cell.note = '';
    }
  };

  Object.values(nextSched).forEach(yearObj => {
    if (!yearObj || typeof yearObj !== 'object') return;
    Object.values(yearObj).forEach(dayObj => {
      if (!dayObj || typeof dayObj !== 'object') return;
      Object.values(dayObj).forEach(hourObj => {
        if (!hourObj || typeof hourObj !== 'object') return;
        Object.values(hourObj).forEach(colEntry => {
          if (Array.isArray(colEntry)) {
            colEntry.forEach(anonymizeCell);
          } else if (colEntry) {
            anonymizeCell(colEntry);
          }
        });
      });
    });
  });

  return { schedData: nextSched, cellsUpdated };
}

/**
 * Anonymizes an entire backup payload (including AppState, SchedData, Archives, Snapshots, StructureTemplates).
 */
export function anonymizeBackupPayload(rawPayload: ImportPayload): { payload: ImportPayload; summary: AnonymizationSummary } {
  const payloadClone: ImportPayload = JSON.parse(JSON.stringify(rawPayload));
  let totalTeachers = 0;
  let totalStudents = 0;
  let totalCells = 0;

  let globalTeacherAbbrMap = new Map<string, string>();

  // 1. Anonymize main appState
  if (payloadClone.appState) {
    const res = anonymizeAppState(payloadClone.appState);
    payloadClone.appState = res.state;
    globalTeacherAbbrMap = res.teacherAbbrMap;
    totalTeachers += res.summary.teachersAnonymized;
    totalStudents += res.summary.studentsAnonymized;
  }

  // 2. Anonymize schedData
  if (payloadClone.schedData) {
    const schedRes = anonymizeSchedData(payloadClone.schedData, globalTeacherAbbrMap);
    payloadClone.schedData = schedRes.schedData;
    totalCells += schedRes.cellsUpdated;
  }

  // 3. Anonimizacja archiwów, jeśli występują
  if (Array.isArray(payloadClone.archive)) {
    payloadClone.archive = payloadClone.archive.map((arch: ArchiveEntry) => {
      if (arch.config) {
        const archRes = anonymizeAppState(arch.config);
        return { ...arch, config: archRes.state };
      }
      return arch;
    });
  }

  // 4. Anonimizacja migawek, jeśli występują
  if (Array.isArray(payloadClone.snapshots)) {
    payloadClone.snapshots = payloadClone.snapshots.map((snap: SnapshotEntry) => {
      let snapApp = snap.appState;
      let snapSched = snap.schedData;
      if (snapApp) {
        const res = anonymizeAppState(snapApp);
        snapApp = res.state;
        if (snapSched) {
          snapSched = anonymizeSchedData(snapSched, res.teacherAbbrMap).schedData;
        }
      }
      return {
        ...snap,
        name: `Migawka [RODO] - ${snap.name || ''}`.slice(0, 50),
        appState: snapApp,
        schedData: snapSched,
        comment: snap.comment ? '[Zanonimizowano - RODO]' : undefined,
      };
    });
  }

  // 5. Anonimizacja szablonów struktury szkoły, jeśli występują
  if (Array.isArray(payloadClone.structureTemplates)) {
    payloadClone.structureTemplates = payloadClone.structureTemplates.map((tpl: SchoolStructureTemplate) => {
      if (!tpl || typeof tpl !== 'object') return tpl;
      const tplRes = anonymizeTemplateStructure(tpl.structure || {});
      return {
        ...tpl,
        structure: tplRes.structure,
      };
    });
  }

  // 6. Mark as anonymized
  payloadClone._anonymized = {
    timestamp: new Date().toISOString(),
    standard: 'RODO / GDPR Art. 32',
  };

  return {
    payload: payloadClone,
    summary: {
      teachersAnonymized: totalTeachers,
      studentsAnonymized: totalStudents,
      cellsUpdated: totalCells,
      schoolMasked: true
    }
  };
}
