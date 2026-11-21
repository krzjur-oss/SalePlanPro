/**
 * SalePlan Pro – Testy jednostkowe wspólnego mechanizmu awansu klas (classPromotion)
 */
import { describe, it, expect } from 'vitest';
import {
  inferDefaultMaxGrade,
  parseClassName,
  promoteClasses,
  remapAssignmentsAfterPromotion,
  remapHomeroomsAfterPromotion,
} from './classPromotion';
import { Assignment, Class, HomeroomState } from '../types';

const makeClass = (id: string, name: string): Class => ({
  id,
  name,
  abbr: name,
  color: '#2563eb',
  groupIds: [],
});

describe('classPromotion — wspólny awans klas, maxGrade, homerooms i assignments', () => {
  it('LO 1–4: maxGrade=4 z typu szkoły lub danych; 4A odpada, 1A–3A awansują, powstaje nowa 1A', () => {
    const loClasses: Class[] = [
      makeClass('c1', '1A (mat-fiz)'),
      makeClass('c2', '2A (mat-fiz)'),
      makeClass('c3', '3A (mat-fiz)'),
      makeClass('c4', '4A (mat-fiz)'),
    ];

    expect(inferDefaultMaxGrade(loClasses, 'lo')).toBe(4);
    expect(inferDefaultMaxGrade(loClasses)).toBe(4);
    expect(inferDefaultMaxGrade([], 'tech')).toBe(5);
    expect(inferDefaultMaxGrade([], 'bs')).toBe(3);
    expect(inferDefaultMaxGrade([], 'sp')).toBe(8);

    const res = promoteClasses(loClasses, {
      maxGrade: inferDefaultMaxGrade(loClasses, 'lo'),
      mode: 'promote',
      idFactory: () => 'c_new_1a',
    });

    expect(res.maxGrade).toBe(4);
    expect(res.dropped.map((c) => c.name)).toEqual(['4A (mat-fiz)']);
    expect(res.newFirstGrades.map((n) => n.created.name)).toEqual(['1A (mat-fiz)']);
    expect(res.classes.map((c) => c.name)).toEqual([
      '1A (mat-fiz)',
      '2A (mat-fiz)',
      '3A (mat-fiz)',
      '4A (mat-fiz)',
    ]);
    expect(res.renamedMap).toEqual({
      '1A (mat-fiz)': '2A (mat-fiz)',
      '2A (mat-fiz)': '3A (mat-fiz)',
      '3A (mat-fiz)': '4A (mat-fiz)',
    });
    expect(res.skipped).toEqual([]);
  });

  it('SP 1–8: 8A odpada, klasy 1–7 awansują, powstają nowe 1A i 1B (także dla małych liter jak „5a”)', () => {
    const spClasses: Class[] = [
      makeClass('sp_1a', '1A'),
      makeClass('sp_1b', '1B'),
      makeClass('sp_5a', '5a'),
      makeClass('sp_7a', '7A'),
      makeClass('sp_8a', '8A'),
    ];

    let seq = 0;
    const res = promoteClasses(spClasses, {
      maxGrade: inferDefaultMaxGrade(spClasses, 'sp'),
      mode: 'promote',
      idFactory: () => `new_id_${++seq}`,
    });

    expect(res.maxGrade).toBe(8);
    expect(res.dropped.map((c) => c.name)).toEqual(['8A']);
    expect(res.newFirstGrades.map((n) => n.created.name)).toEqual(['1A', '1B']);
    expect(res.classes.map((c) => c.name)).toEqual(['1A', '1B', '2A', '2B', '6a', '8A']);
  });

  it('obsługuje cyfry rzymskie (I–VIII) i nie myli zwykłych słów (np. „Integracyjna”) z rzymskim „I”', () => {
    const romanClasses: Class[] = [
      makeClass('r1', 'Ia'),
      makeClass('r2', 'IIb'),
      makeClass('r3', 'IV A'),
      makeClass('r4', 'Klasa IIIc (hum)'),
      makeClass('r5', 'VIIIa'),
      makeClass('r6', 'Integracyjna'),
    ];

    let seq = 0;
    const res = promoteClasses(romanClasses, {
      maxGrade: 8,
      mode: 'promote',
      idFactory: () => `rom_new_${++seq}`,
    });

    expect(res.dropped.map((c) => c.name)).toEqual(['VIIIa']);
    expect(res.skipped.map((c) => c.name)).toEqual(['Integracyjna']);
    expect(res.newFirstGrades.map((n) => n.created.name)).toEqual(['Ia']);
    expect(res.classes.map((c) => c.name)).toEqual([
      'Ia',
      'IIa',
      'IIIb',
      'V A',
      'Klasa IVc (hum)',
      'Integracyjna',
    ]);
  });

  it('obsługuje wzorzec „Klasa 5A” oraz „Klasa 1A” (zachowuje prefiks także dla nowej klasy 1)', () => {
    const classes: Class[] = [
      makeClass('k1', 'Klasa 1A'),
      makeClass('k5', 'Klasa 5A'),
      makeClass('k8', 'Klasa 8A'),
    ];

    let seq = 0;
    const res = promoteClasses(classes, {
      maxGrade: 8,
      mode: 'promote',
      idFactory: () => `kl_new_${++seq}`,
    });

    expect(res.dropped.map((c) => c.name)).toEqual(['Klasa 8A']);
    expect(res.newFirstGrades.map((n) => n.created.name)).toEqual(['Klasa 1A']);
    expect(res.classes.map((c) => c.name)).toEqual(['Klasa 1A', 'Klasa 2A', 'Klasa 6A']);
  });

  it('klasy niestandardowe trafiają do `skipped` („pominięte”) i zachowują nazwę, a klasy spoza maxGrade odpadają', () => {
    const classes: Class[] = [
      makeClass('c1', '1A'),
      makeClass('c5', '5A'), // poza zakresem dla LO maxGrade=4
      makeClass('cz', 'Zerówka'),
      makeClass('c0', '0A'),
      makeClass('co', 'Oddział specjalny'),
    ];

    expect(parseClassName('Zerówka')).toBeNull();
    expect(parseClassName('0A')).toBeNull();
    expect(parseClassName('Oddział specjalny')).toBeNull();

    const res = promoteClasses(classes, {
      maxGrade: 4,
      mode: 'promote',
      idFactory: () => 'new_1a',
    });

    expect(res.dropped.map((c) => c.name)).toEqual(['5A']);
    expect(res.skipped.map((c) => c.name)).toEqual(['Zerówka', '0A', 'Oddział specjalny']);
    expect(res.classes.map((c) => c.name)).toEqual(['1A', '2A', 'Zerówka', '0A', 'Oddział specjalny']);
  });

  it('tryb exact zwraca klasy 1:1 bez zmian i bez pominięć/odrzuceń', () => {
    const classes: Class[] = [makeClass('c1', '1A'), makeClass('c4', '4A'), makeClass('cz', 'Zerówka')];
    const res = promoteClasses(classes, { maxGrade: 4, mode: 'exact' });

    expect(res.classes.map((c) => c.name)).toEqual(['1A', '4A', 'Zerówka']);
    expect(res.promoted).toEqual([]);
    expect(res.dropped).toEqual([]);
    expect(res.skipped).toEqual([]);
    expect(res.newFirstGrades).toEqual([]);
  });

  it('przemapowuje homerooms (className / className2 -> nowa nazwa) i zwalnia gabinet po klasie, która odpadła', () => {
    const classes: Class[] = [
      makeClass('c1', '1A'),
      makeClass('c2', '2A'),
      makeClass('c3', '3A'),
      makeClass('c4', '4A'),
    ];
    const promotionResult = promoteClasses(classes, { maxGrade: 4, mode: 'promote', idFactory: () => 'new_1a' });

    const homerooms: HomeroomState = {
      'f0_s0_101': { className: '1A', teacherAbbr: 'ANOW' },
      'f0_s0_103': { className: '3A', teacherAbbr: 'BKOW', className2: '4A', teacherAbbr2: 'CKACZ' },
      'f0_s0_104': { className: '4A', teacherAbbr: 'CKACZ' },
    };

    const remapped = remapHomeroomsAfterPromotion(homerooms, promotionResult);
    expect(remapped['f0_s0_101']).toEqual({ className: '2A', teacherAbbr: 'ANOW' });
    expect(remapped['f0_s0_103']).toEqual({ className: '4A', teacherAbbr: 'BKOW' });
    expect(remapped['f0_s0_104']).toBeUndefined();
  });

  it('przemapowuje assignments: zachowuje dla awansowanych, usuwa dla odpadłych i kopiuje ramowe dla nowych klas 1 (z opcją wyłączenia)', () => {
    const classes: Class[] = [
      makeClass('c1', '1A'),
      makeClass('c2', '2A'),
      makeClass('c4', '4A'),
    ];
    const promotionResult = promoteClasses(classes, { maxGrade: 4, mode: 'promote', idFactory: () => 'c_new_1a' });

    const assignments: Assignment[] = [
      { id: 'a1', classId: 'c1', teacherId: 't1', subjectId: 's_mat', roomId: 'r1', hoursPerWeek: 4, groupId: 'g1' },
      { id: 'a2', classId: 'c2', teacherId: 't2', subjectId: 's_jp', roomId: 'r2', hoursPerWeek: 5, groupId: null },
      { id: 'a4', classId: 'c4', teacherId: 't1', subjectId: 's_mat', roomId: 'r1', hoursPerWeek: 4, groupId: null },
    ];

    const activeClassIds = new Set(promotionResult.classes.map((c) => c.id));
    const activeTeacherIds = new Set(['t1', 't2']);
    const activeSubjectIds = new Set(['s_mat', 's_jp']);

    let asgSeq = 0;
    const withCopy = remapAssignmentsAfterPromotion({
      assignments,
      promotionResult,
      activeClassIds,
      activeTeacherIds,
      activeSubjectIds,
      copyFirstGradeAssignments: true,
      idFactory: () => `asg_copy_${++asgSeq}`,
    });

    // Zachowane: c1 (teraz 2A) i c2 (teraz 3A), usunięte: c4 (4A), skopiowane dla c_new_1a (nowa 1A)
    expect(withCopy).toHaveLength(3);
    expect(withCopy.find((a) => a.classId === 'c4')).toBeUndefined();
    expect(withCopy.find((a) => a.classId === 'c1')?.subjectId).toBe('s_mat');
    expect(withCopy.find((a) => a.classId === 'c2')?.subjectId).toBe('s_jp');
    const copiedForNew1A = withCopy.find((a) => a.classId === 'c_new_1a');
    expect(copiedForNew1A).toBeDefined();
    expect(copiedForNew1A?.subjectId).toBe('s_mat');
    expect(copiedForNew1A?.hoursPerWeek).toBe(4);
    expect(copiedForNew1A?.groupId).toBeNull();

    // Gdy odznaczone „Kopiuj przydziały z poprzedniego rocznika”
    const withoutCopy = remapAssignmentsAfterPromotion({
      assignments,
      promotionResult,
      activeClassIds,
      activeTeacherIds,
      activeSubjectIds,
      copyFirstGradeAssignments: false,
    });

    expect(withoutCopy).toHaveLength(2);
    expect(withoutCopy.find((a) => a.classId === 'c_new_1a')).toBeUndefined();
    expect(withoutCopy.map((a) => a.classId).sort()).toEqual(['c1', 'c2']);
  });
});
