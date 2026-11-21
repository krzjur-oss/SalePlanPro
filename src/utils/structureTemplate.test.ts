/**
 * SalePlan Pro – Testy jednostkowe walidacji i statystyk szablonów struktury v2
 */
import { describe, it, expect } from 'vitest';
import {
  analyzeTemplateSelectionDependencies,
  buildAppStateFromTemplate,
  buildFullSelectedItemIds,
  buildNewSchoolYearAppState,
  buildTemplateStructureFromSelection,
  computeTemplateStats,
  computeTemplateTags,
  filterTemplateForPreviewApply,
  generateUniqueTemplateName,
  inferTemplateContentsFromStructure,
  isDuplicateTemplateName,
  MAX_TEMPLATE_FILE_SIZE_BYTES,
  normalizeAppStateReferences,
  resolveMissingAssignmentDependencies,
  resolveTemplateContents,
  validateTargetYear,
  validateTemplate,
} from './structureTemplate';
import { getDemoAppState } from '../utils';
import { SchoolStructureTemplate } from '../types';

describe('structureTemplate (v2 schema, stats, contents & validation)', () => {
  it('computeTemplateStats zwraca dokładne liczniki ze structure oraz 0 dla pominiętych kluczy', () => {
    const stats = computeTemplateStats({
      classes: [
        { id: 'c1', name: '1A', color: '#2563eb', groupIds: [] },
        { id: 'c2', name: '1B', color: '#16a34a', groupIds: [] },
      ],
      teachers: [
        { id: 't1', first: 'Anna', last: 'Nowak', abbr: 'ANOW' },
      ],
      subjects: [
        { id: 's1', name: 'Matematyka', short: 'MAT', color: '#16a34a' },
        { id: 's2', name: 'Język polski', short: 'JP', color: '#dc2626' },
        { id: 's3', name: 'Fizyka', short: 'FIZ', color: '#7c3aed' },
      ],
      // rooms, buildings, dutySpots pominięte celowo
    });

    expect(stats).toEqual({
      classesCount: 2,
      teachersCount: 1,
      roomsCount: 0,
      subjectsCount: 3,
      buildingsCount: 0,
      dutySpotsCount: 0,
    });
  });

  it('validateTemplate zawsze przelicza stats i tags ze structure (ignoruje fałszywe wartości z pliku)', () => {
    const rawJson = JSON.stringify({
      name: 'Szablon z błędnymi metadanymi',
      schoolType: 'sp',
      tags: ['FAŁSZYWY_TAG', '999 klas'],
      stats: {
        classesCount: 99,
        teachersCount: 88,
        roomsCount: 77,
        subjectsCount: 66,
        buildingsCount: 5,
        dutySpotsCount: 12,
      },
      structure: {
        subjects: [
          { id: 's1', name: 'Matematyka', short: 'MAT' },
        ],
        teachers: [
          { id: 't1', first: 'Jan', last: 'Kowalski', abbr: 'JKOW' },
          { id: 't2', first: 'Ewa', last: 'Nowak', abbr: 'ENOW' },
        ],
      },
    });

    const result = validateTemplate(rawJson);
    expect(result.isValid).toBe(true);
    expect(result.data).toBeDefined();
    expect(result.data!.schemaVersion).toBe(2);
    expect(result.data!.stats).toEqual({
      classesCount: 0,
      teachersCount: 2,
      roomsCount: 0,
      subjectsCount: 1,
      buildingsCount: 0,
      dutySpotsCount: 0,
    });
    expect(result.data!.tags).toEqual(['SP', '2 naucz.', '1 przedm.']);
    expect(result.data!.tags).not.toContain('999 klas');
    expect(result.data!.contents?.teachers).toBe(true);
    expect(result.data!.contents?.subjects).toBe(true);
    expect(result.data!.contents?.classes).toBe(false);
  });

  it('validateTemplate akceptuje plik bez stats i bez contents (szablon v1) oraz wylicza contents z niepustości', () => {
    const v1Json = JSON.stringify({
      name: 'Stary szablon v1 bez stats',
      structure: {
        school: { name: 'SP 1', short: 'SP1' },
        teachers: [{ id: 't1', first: 'Adam', last: 'Lis', abbr: 'ALIS' }],
        classes: [], // pusta tablica w v1 ma dawać contents.classes === false
      },
    });

    const result = validateTemplate(v1Json);
    expect(result.isValid).toBe(true);
    expect(result.data!.schemaVersion).toBe(2);
    expect(result.data!.contents?.schoolInfo).toBe(true);
    expect(result.data!.contents?.teachers).toBe(true);
    expect(result.data!.contents?.classes).toBe(false);
    expect(result.data!.stats?.teachersCount).toBe(1);
    expect(result.data!.stats?.classesCount).toBe(0);
  });

  it('validateTemplate odrzuca pliki większe niż 5 MB oraz usuwa klucze prototype pollution', () => {
    const oversized = 'x'.repeat(MAX_TEMPLATE_FILE_SIZE_BYTES + 10);
    const sizeRes = validateTemplate(oversized);
    expect(sizeRes.isValid).toBe(false);
    expect(sizeRes.errors[0]).toContain('5 MB');

    const pollutedRaw = '{"name":"Bezpieczny","__proto__":{"polluted":true},"structure":{"subjects":[]}}';
    const protoRes = validateTemplate(pollutedRaw);
    expect(protoRes.isValid).toBe(true);
    expect((Object.prototype as Record<string, unknown>).polluted).toBeUndefined();
  });

  it('resolveTemplateContents dla v2 respektuje template.contents, a dla v1 wylicza z niepustości pól', () => {
    const v1Inferred = inferTemplateContentsFromStructure({
      school: { name: 'LO 2', short: 'LO2', basePensumConfig: { przedmiotowy: 18 } },
      timeslots: [{ num: 1, start: '08:00', end: '08:45' }],
      classes: [],
      homerooms: {},
    });
    expect(v1Inferred.schoolInfo).toBe(true);
    expect(v1Inferred.pensumConfig).toBe(true);
    expect(v1Inferred.timeslots).toBe(true);
    expect(v1Inferred.classes).toBe(false);
    expect(v1Inferred.homerooms).toBe(false);

    const v2Resolved = resolveTemplateContents({
      schemaVersion: 2,
      contents: {
        schoolInfo: false,
        timeslots: false,
        pensumConfig: false,
        infrastructure: false,
        subjects: true,
        teachers: false,
        supportStaff: false,
        classes: false,
        schoolGroups: false,
        specialStudents: false,
        homerooms: false,
        assignments: false,
        dutySpots: false,
        generatorSettings: false,
      },
      structure: {
        subjects: [],
      },
    });
    expect(v2Resolved.subjects).toBe(true);
    expect(v2Resolved.classes).toBe(false);
  });

  it('computeTemplateTags nie zwraca pustych metryk i nie polega na appState', () => {
    const tags = computeTemplateTags({ rooms: [{ id: 'r1', name: '101' }] }, 'lo');
    expect(tags).toEqual(['LO', '1 sal']);
  });
});

describe('buildAppStateFromTemplate, normalizeAppStateReferences & validateTargetYear', () => {
  const buildTemplateFixture = (): SchoolStructureTemplate => ({
    id: 'tpl_test',
    name: 'Szablon Testowy LO',
    createdAt: '2026-11-20T00:00:00.000Z',
    sourceYear: '2026/2027',
    schoolType: 'lo',
    schemaVersion: 2,
    structure: {
      subjects: [
        { id: 's_mat', name: 'Matematyka', short: 'MAT', color: '#16a34a' },
      ],
      teachers: [
        {
          id: 't_tpl_1',
          first: 'Jan',
          last: 'Nowak',
          abbr: 'JNOW',
          preferredRooms: ['f0_s0_101', 'f0_s0_MISSING'],
        },
        {
          id: 't_tpl_2',
          first: 'Ewa',
          last: 'Kowalska',
          abbr: 'EKOW',
        },
      ],
      floors: [
        {
          id: 'f0',
          name: 'Parter',
          color: '#3b82f6',
          buildingIdx: 0,
          segments: [
            {
              id: 's0',
              name: 'Segment A',
              rooms: [
                { id: 'r_101', num: '101' },
                { id: 'r_102', num: '102' },
              ],
            },
          ],
        },
      ],
      rooms: [{ id: 'r_101', name: '101' }, { id: 'r_102', name: '102' }],
      buildings: [{ id: 'b0', name: 'Budynek A', address: '' }],
      classes: [
        { id: 'c_1a', name: '1A', color: '#2563eb', groupIds: ['g_1a'] },
        { id: 'c_4a', name: '4A', color: '#7c3aed', groupIds: ['g_4a'] },
      ],
      schoolGroups: [
        { id: 'g_1a', name: 'gr1', classId: 'c_1a' },
        { id: 'g_4a', name: 'gr1', classId: 'c_4a' },
      ],
      specialStudents: [
        { id: 'sp_1', firstName: 'Uczeń', lastName: 'Jeden', classId: 'c_1a', type: 'ni' },
        { id: 'sp_4', firstName: 'Uczeń', lastName: 'Cztery', classId: 'c_4a', type: 'ni' },
      ],
      homerooms: {
        'f0_s0_101': { className: '1A', teacherAbbr: 'JNOW' },
        'f0_s0_999': { className: '1A', teacherAbbr: 'JNOW' },
        'f0_s0_102': { className: 'NieistniejącaKlasa', teacherAbbr: 'XX' },
      },
      assignments: [
        {
          id: 'asg_tpl_1',
          classId: 'c_1a',
          teacherId: 't_tpl_1',
          supportTeacherId: 't_tpl_2',
          subjectId: 's_mat',
          roomId: 'r_101',
          hoursPerWeek: 4,
          groupId: 'g_1a',
        },
        {
          id: 'asg_tpl_4a',
          classId: 'c_4a',
          teacherId: 't_tpl_1',
          subjectId: 's_mat',
          roomId: 'r_101',
          hoursPerWeek: 3,
          groupId: 'g_4a',
        },
      ],
      generatorSettings: {
        maxGapsPerTeacher: 2,
        obeyAvailability: true,
        avoidExtremes: true,
        noStudentGaps: true,
        allowDoubleBlocks: true,
        includeSpecialNI: false,
        limitComputerLabs: true,
        customComputerLabsCount: 2,
        genPriorityHomerooms: true,
        genPriorityTeachers: false,
        genExcludeWF: false,
        genAutoPlaceWF: true,
        genClearExisting: true,
      },
    },
  });

  it('odrzuca przydziały po odznaczeniu nauczycieli oraz zwraca powody i ostrzeżenie zależności', () => {
    const current = getDemoAppState();
    current.teachers = [{ id: 't_current_only', first: 'Bieżący', last: 'Nauczyciel', abbr: 'BN' }];
    current.planLekcji.teachers = [...current.teachers];

    const tpl = buildTemplateFixture();
    const res = buildAppStateFromTemplate(tpl, current, {
      targetYear: '2027/2028',
      applyMode: 'exact',
      applyOptions: {
        infrastructure: true,
        subjects: true,
        teachers: false, // odznaczono nauczycieli!
        classes: true,
        schoolGroups: true,
        specialStudents: true,
        assignments: true, // zaznaczono przydziały!
        homerooms: true,
        generatorSettings: false,
      },
      clearLessons: true,
    });

    // Oba przydziały z szablonu wskazują t_tpl_1, którego nie ma wśród aktywnych nauczycieli
    expect(res.newAppState.planLekcji.assignments).toHaveLength(0);
    expect(res.report.removedCounts.assignments).toBe(2);
    expect(
      res.report.removedReasons.some(
        (r) => r.category === 'assignments' && r.reason.includes('teacherId') && r.count === 2
      )
    ).toBe(true);
    expect(res.report.dependencyWarnings.some((w) => w.includes('Odznaczono nauczycieli'))).toBe(true);
  });

  it('usuwa osierocone grupy i uczniów SPE dla klasy odpadającej po awansie oraz czyści preferredRooms/homerooms', () => {
    const current = getDemoAppState();
    current.revision = 42;
    current.tabId = 'tab_abc';
    current._revision = 9;
    current._tabId = 'legacy_tab';
    current.generatorSettings = {
      maxGapsPerTeacher: 5,
      obeyAvailability: false,
      avoidExtremes: false,
      noStudentGaps: false,
      allowDoubleBlocks: false,
      includeSpecialNI: false,
      limitComputerLabs: false,
      customComputerLabsCount: 1,
      genPriorityHomerooms: false,
      genPriorityTeachers: false,
      genExcludeWF: false,
      genAutoPlaceWF: false,
      genClearExisting: false,
    };

    const tpl = buildTemplateFixture();
    const res = buildAppStateFromTemplate(tpl, current, {
      targetYear: '2027/2028',
      applyMode: 'promote',
      maxGrade: 4,
      applyOptions: {
        infrastructure: true,
        subjects: true,
        teachers: true,
        classes: true,
        schoolGroups: true,
        specialStudents: true,
        assignments: true,
        homerooms: true,
        generatorSettings: true,
      },
      copyPreviousAssignments: true,
      clearLessons: false, // celowo false przy awansie — musi zostać zablokowane!
    });

    // 4A odpadła -> g_4a (osierocona grupa) oraz sp_4 (osierocony uczeń SPE) muszą zniknąć
    expect(res.newAppState.classes.map((c) => c.name)).toEqual(['1A', '2A']);
    expect(res.newAppState.planLekcji.schoolGroups.map((g) => g.id)).toEqual(['g_1a']);
    expect(res.report.removedCounts.schoolGroups).toBe(1);
    expect(res.newAppState.planLekcji.specialStudents.map((s) => s.id)).toEqual(['sp_1']);
    expect(res.report.removedCounts.specialStudents).toBe(1);

    // asg_tpl_4a odpadło przez brak c_4a (i/lub g_4a), natomiast asg_tpl_1 (dla nowej 2A) + kopia dla nowej 1A pozostały
    expect(res.newAppState.planLekcji.assignments).toHaveLength(2);
    expect(res.report.removedCounts.assignments).toBe(1);

    // preferredRooms: 'f0_s0_MISSING' usunięte
    const t1 = res.newAppState.teachers.find((t) => t.id === 't_tpl_1');
    expect(t1?.preferredRooms).toEqual(['f0_s0_101']);
    expect(res.report.removedCounts.preferredRooms).toBe(1);

    // homerooms: 'f0_s0_999' usunięte (nieistniejąca sala) i 'f0_s0_102' usunięte (nieistniejąca klasa), a 'f0_s0_101' przemapowane na '2A'
    expect(res.newAppState.homerooms).toEqual({ 'f0_s0_101': { className: '2A', teacherAbbr: 'JNOW' } });
    expect(res.report.removedCounts.homerooms).toBe(2);

    // Awans blokuje clearLessons=false
    expect(res.report.effectiveClearLessons).toBe(true);
    expect(res.report.dependencyWarnings.some((w) => w.includes('zablokowane'))).toBe(true);

    // generatorSettings z szablonu + zachowane meta (revision/tabId)
    expect(res.newAppState.generatorSettings?.maxGapsPerTeacher).toBe(2);
    expect(res.newAppState.revision).toBe(42);
    expect(res.newAppState.tabId).toBe('tab_abc');
    expect(res.newAppState._revision).toBe(9);
    expect(res.newAppState._tabId).toBe('legacy_tab');
  });

  it('normalizuje również roomId, linkedClassIds i nieistniejący supportTeacherId w przydziałach', () => {
    const state = getDemoAppState();
    state.classes = [{ id: 'c1', name: '1A', color: '#2563eb', groupIds: [] }];
    state.planLekcji.classes = [...state.classes];
    state.teachers = [{ id: 't1', first: 'Jan', last: 'Nowak', abbr: 'JNOW' }];
    state.planLekcji.teachers = [...state.teachers];
    state.subjects = [{ id: 's1', name: 'Matematyka', short: 'MAT', color: '#16a34a' }];
    state.planLekcji.rooms = [{ id: 'r1', name: '101' }];
    state.planLekcji.schoolGroups = [{ id: 'g1', name: 'gr1', classId: 'c1' }];
    state.planLekcji.assignments = [
      { id: 'a_bad_room', classId: 'c1', teacherId: 't1', subjectId: 's1', roomId: 'r_missing', hoursPerWeek: 2, groupId: null },
      { id: 'a_bad_link', classId: 'c1', teacherId: 't1', subjectId: 's1', roomId: 'r1', hoursPerWeek: 2, groupId: null, linkedClassIds: ['c_missing'] },
      { id: 'a_bad_group', classId: 'c1', teacherId: 't1', subjectId: 's1', roomId: 'r1', hoursPerWeek: 2, groupId: 'g_missing' },
      { id: 'a_ok_bad_sup', classId: 'c1', teacherId: 't1', supportTeacherId: 't_missing', subjectId: 's1', roomId: 'r1', hoursPerWeek: 2, groupId: 'g1' },
    ];

    const normalized = normalizeAppStateReferences(state);
    expect(normalized.removedCounts.assignments).toBe(3);
    expect(normalized.appState.planLekcji.assignments).toHaveLength(1);
    expect(normalized.appState.planLekcji.assignments[0].id).toBe('a_ok_bad_sup');
    expect(normalized.appState.planLekcji.assignments[0].supportTeacherId).toBeNull();
  });

  it('waliduje rok docelowy regexem RRRR/RRRR (drugi rok = pierwszy+1) i wykrywa kolizje z archive oraz schedData', () => {
    expect(validateTargetYear('2027-2028').isValid).toBe(false);
    expect(validateTargetYear('2027/2029').isValid).toBe(false);
    expect(validateTargetYear('abc').isValid).toBe(false);

    const archiveEntry = {
      yearKey: 'y_2027_2028',
      label: '2027/2028',
      savedAt: '2026-01-01T00:00:00.000Z',
      config: getDemoAppState(),
    };
    const schedData = {
      y_2027_2028: { mon_0: {} },
    };

    const collisionRes = validateTargetYear(' 2027/2028 ', {
      archive: [archiveEntry],
      schedData,
    });
    expect(collisionRes.isValid).toBe(true);
    expect(collisionRes.normalizedYear).toBe('2027/2028');
    expect(collisionRes.yearKey).toBe('y_2027_2028');
    expect(collisionRes.hasCollision).toBe(true);
    expect(collisionRes.collisionSources).toEqual(['archive', 'schedData']);
  });

  it('kopiuje schedData tylko gdy clearLessons=false (tryb exact) oraz zachowuje bieżące generatorSettings gdy sekcja nie jest w szablonie', () => {
    const current = getDemoAppState();
    current.yearKey = 'y_2026_2027';
    current.yearLabel = '2026/2027';
    current.generatorSettings = {
      maxGapsPerTeacher: 4,
      obeyAvailability: true,
      avoidExtremes: false,
      noStudentGaps: true,
      allowDoubleBlocks: false,
      includeSpecialNI: false,
      limitComputerLabs: false,
      customComputerLabsCount: 1,
      genPriorityHomerooms: false,
      genPriorityTeachers: true,
      genExcludeWF: false,
      genAutoPlaceWF: false,
      genClearExisting: true,
    };
    current.planLekcji.lessons = { mon_1_c1: { classId: 'c1', assignmentId: 'a1' } } as unknown as typeof current.planLekcji.lessons;

    const currentSchedData = {
      y_2026_2027: { '1': { mon: { '0_0_101': { text: '1A MAT' } } } },
    } as unknown as Record<string, Record<string, unknown>>;

    const tpl = buildTemplateFixture();

    // 1) exact + clearLessons=false -> kopiuje lessons i schedData, oraz przy odznaczonym generatorSettings zachowuje bieżące
    const keepRes = buildAppStateFromTemplate(tpl, current, {
      targetYear: '2027/2028',
      applyMode: 'exact',
      applyOptions: {
        subjects: true,
        generatorSettings: false,
      },
      clearLessons: false,
      currentSchedData: currentSchedData as unknown as Parameters<typeof buildAppStateFromTemplate>[2]['currentSchedData'],
    });

    expect(keepRes.report.effectiveClearLessons).toBe(false);
    expect(keepRes.newAppState.generatorSettings?.maxGapsPerTeacher).toBe(4);
    expect(Object.keys(keepRes.newAppState.planLekcji.lessons)).toHaveLength(1);
    expect(keepRes.nextSchedData?.['y_2027_2028']).toEqual(currentSchedData['y_2026_2027']);

    // 2) exact + clearLessons=true -> usuwa schedData dla nowego roku i czyści lessons
    const clearRes = buildAppStateFromTemplate(tpl, current, {
      targetYear: '2027/2028',
      applyMode: 'exact',
      applyOptions: { subjects: true },
      clearLessons: true,
      currentSchedData: {
        ...currentSchedData,
        y_2027_2028: { stale: true },
      } as unknown as Parameters<typeof buildAppStateFromTemplate>[2]['currentSchedData'],
    });
    expect(clearRes.report.effectiveClearLessons).toBe(true);
    expect(Object.keys(clearRes.newAppState.planLekcji.lessons)).toHaveLength(0);
    expect(clearRes.nextSchedData?.['y_2027_2028']).toBeUndefined();
  });

  it('rozdziela dutySpots od dutyBreaksSettings przy wdrożeniu szablonu', () => {
    const current = getDemoAppState();
    current.dyzury.miejsca = [{ id: 'm_cur', name: 'Obecne Miejsce' }];
    current.dyzury.przerwy = [{ num: 1, start: '08:45', end: '08:55', name: 'Obecna Przerwa' }];
    current.dyzury.settings = { autoBalance: false, maxPerTeacher: 5, excludeTeachers: ['OB'] };

    const tpl: SchoolStructureTemplate = {
      id: 'tpl_duty_split',
      name: 'Szablon Dyżurów',
      createdAt: '2026-11-20T00:00:00.000Z',
      schemaVersion: 2,
      structure: {
        dutySpots: [{ id: 'm_tpl', name: 'Nowe Miejsce' }],
        dutyBreaks: [{ num: 1, start: '09:00', end: '09:10', name: 'Nowa Przerwa' }],
        dutySettings: { autoBalance: true, maxPerTeacher: 2, excludeTeachers: [] },
      },
    };

    const res = buildAppStateFromTemplate(tpl, current, {
      targetYear: '2027/2028',
      applyMode: 'exact',
      applyOptions: { dutySpots: true, dutyBreaksSettings: false },
      clearLessons: true,
    });

    expect(res.newAppState.dyzury.miejsca.map((m) => m.name)).toEqual(['Nowe Miejsce']);
    expect(res.newAppState.dyzury.przerwy[0].name).toBe('Obecna Przerwa');
    expect(res.newAppState.dyzury.settings.maxPerTeacher).toBe(5);
  });
});

describe('structureTemplate: element-level selection, dependency analysis, pruning & names', () => {
  const buildSource = (): SchoolStructureTemplate['structure'] => ({
    classes: [
      { id: 'c1', name: '1A', color: '#2563eb', groupIds: ['g1'] },
      { id: 'c2', name: '1B', color: '#16a34a', groupIds: ['g2'] },
    ],
    teachers: [
      { id: 't1', first: 'Anna', last: 'Nowak', abbr: 'ANOW', preferredRooms: ['f0_s0_101', 'f0_s0_102'] },
      { id: 't2', first: 'Jan', last: 'Kos', abbr: 'JKOS', preferredRooms: ['f0_s0_102'] },
    ],
    subjects: [
      { id: 's1', name: 'Matematyka', short: 'MAT', color: '#16a34a' },
      { id: 's2', name: 'Fizyka', short: 'FIZ', color: '#7c3aed' },
    ],
    floors: [
      {
        id: 'f0',
        name: 'Parter',
        color: '#10b981',
        buildingIdx: 0,
        segments: [
          {
            id: 's0',
            name: 'Seg A',
            rooms: [
              { id: 'r1', num: '101' },
              { id: 'r2', num: '102' },
            ],
          },
        ],
      },
    ],
    rooms: [
      { id: 'r1', name: '101' },
      { id: 'r2', name: '102' },
    ],
    schoolGroups: [
      { id: 'g1', name: 'gr1', classId: 'c1' },
      { id: 'g2', name: 'gr1', classId: 'c2' },
    ],
    homerooms: {
      f0_s0_101: { className: '1A', teacherAbbr: 'ANOW' },
      f0_s0_102: { className: '1B', teacherAbbr: 'JKOS' },
    },
    assignments: [
      {
        id: 'a1',
        classId: 'c1',
        teacherId: 't1',
        supportTeacherId: 't2',
        subjectId: 's1',
        roomId: 'r2',
        hoursPerWeek: 4,
        groupId: 'g1',
        linkedClassIds: ['c2'],
        linkedGroupIds: ['g2'],
      },
      {
        id: 'a2',
        classId: 'c2',
        teacherId: 't2',
        subjectId: 's2',
        roomId: 'r2',
        hoursPerWeek: 2,
        groupId: 'g2',
      },
    ],
    dutyBreaks: [{ num: 1, start: '08:45', end: '08:55', name: 'Przerwa 1' }],
    dutySettings: { autoBalance: true, maxPerTeacher: 2, excludeTeachers: ['ANOW', 'JKOS'] },
    generatorSettings: {
      maxGapsPerTeacher: 2,
      obeyAvailability: true,
      avoidExtremes: true,
      noStudentGaps: true,
      allowDoubleBlocks: true,
      includeSpecialNI: false,
      limitComputerLabs: false,
      customComputerLabsCount: 1,
      genPriorityHomerooms: true,
      genPriorityTeachers: false,
      genExcludeWF: false,
      genAutoPlaceWF: true,
      genClearExisting: true,
      teacherConfigs: {
        t1: { teacherId: 't1', role: 'director', maxGaps: 1, spreadObligation: true },
        t2: { teacherId: 't2', role: 'teacher', maxGaps: 2, spreadObligation: false },
      },
    },
  });

  it('buildTemplateStructureFromSelection czyści odwołania do niewybranych klas, sal i nauczycieli', () => {
    const src = buildSource();
    const full = buildFullSelectedItemIds(src);
    const pruned = buildTemplateStructureFromSelection(
      src,
      {
        classes: true,
        teachers: true,
        subjects: true,
        infrastructure: true,
        schoolGroups: true,
        homerooms: true,
        assignments: true,
        dutyBreaksSettings: true,
        generatorSettings: true,
      },
      {
        ...full,
        classIds: ['c1'], // wykluczono c2
        teacherIds: ['t1'], // wykluczono t2
        roomIds: ['r1'], // wykluczono r2
      }
    );

    expect(pruned.classes?.map((c) => c.id)).toEqual(['c1']);
    expect(pruned.schoolGroups?.map((g) => g.id)).toEqual(['g1']);
    expect(Object.keys(pruned.homerooms || {})).toEqual(['f0_s0_101']);
    expect(pruned.teachers?.[0].preferredRooms).toEqual(['f0_s0_101']);
    expect(pruned.dutySettings?.excludeTeachers).toEqual(['ANOW']);
    expect(Object.keys(pruned.generatorSettings?.teacherConfigs || {})).toEqual(['t1']);

    // a1 zachowane dla c1/t1/s1/g1, ale oczyszczone z nieistniejących linkedClassIds, linkedGroupIds, roomId (r2), supportTeacherId (t2); a2 usunięte
    expect(pruned.assignments).toHaveLength(1);
    const a1 = pruned.assignments![0];
    expect(a1.id).toBe('a1');
    expect(a1.linkedClassIds).toBeUndefined();
    expect(a1.linkedGroupIds).toBeUndefined();
    expect(a1.roomId).toBeNull();
    expect(a1.supportTeacherId).toBeNull();
  });

  it('analyzeTemplateSelectionDependencies wykrywa braki dla przydziałów oraz skutki odznaczenia i resolveMissingAssignmentDependencies je uzupełnia', () => {
    const src = buildSource();
    const full = buildFullSelectedItemIds(src);
    const contents = {
      ...inferTemplateContentsFromStructure(src),
      teachers: false, // brak nauczycieli mimo wybranych przydziałów
    };

    const analysis = analyzeTemplateSelectionDependencies(src, contents, {
      ...full,
      classIds: ['c1'], // brakuje c2 dla a2 oraz linkedClassIds
    });

    expect(analysis.missingForAssignments.teacherIds).toEqual(['t1', 't2']);
    expect(analysis.missingForAssignments.classIds).toEqual(['c2']);
    expect(analysis.removalImpacts.some((imp) => imp.category === 'classes' && imp.itemId === 'c2')).toBe(true);

    const resolved = resolveMissingAssignmentDependencies(src, contents, {
      ...full,
      classIds: ['c1'],
    });
    expect(resolved.contents.teachers).toBe(true);
    expect(resolved.selectedIds.teacherIds).toEqual(['t1', 't2']);
    expect(resolved.selectedIds.classIds).toEqual(['c1', 'c2']);
  });

  it('validateTemplate zachowuje customTags, nadal blokuje fałszywe tagi metryczne, a isDuplicateTemplateName wykrywa kolizje', () => {
    const raw = JSON.stringify({
      name: 'Szablon Z Custom Tagami',
      customTags: ['mat-fiz', '999 klas', 'Dwuzmianowy'],
      tags: ['999 klas', 'FAKE'],
      structure: {
        classes: [{ id: 'c1', name: '1A', color: '#2563eb', groupIds: [] }],
      },
    });

    const validated = validateTemplate(raw);
    expect(validated.isValid).toBe(true);
    expect(validated.data!.customTags).toEqual(['mat-fiz', 'Dwuzmianowy']);
    expect(validated.data!.tags).toEqual(['1 klas', 'mat-fiz', 'Dwuzmianowy']);
    expect(validated.data!.tags).not.toContain('999 klas');
    expect(validated.data!.tags).not.toContain('FAKE');

    const existing = [
      { id: '1', name: 'Szablon Alfa' },
      { id: '2', name: 'Szablon Alfa (kopia)' },
    ];
    expect(isDuplicateTemplateName('  szablon alfa ', existing)).toBe(true);
    expect(isDuplicateTemplateName('Szablon Alfa', existing, '1')).toBe(false);
    expect(generateUniqueTemplateName('Szablon Alfa', existing, 'kopia')).toBe('Szablon Alfa (kopia 2)');
  });

  it('filterTemplateForPreviewApply zawęża wybrane elementy przed buildAppStateFromTemplate', () => {
    const src = buildSource();
    const tpl: SchoolStructureTemplate = {
      id: 'tpl_filter',
      name: 'Test',
      createdAt: '2026-11-20T00:00:00.000Z',
      schemaVersion: 2,
      structure: src,
    };
    const filtered = filterTemplateForPreviewApply(
      tpl,
      { classes: true, teachers: true },
      { classIds: ['c1'], teacherIds: ['t1'] }
    );
    expect(filtered.structure.classes?.map((c) => c.id)).toEqual(['c1']);
    expect(filtered.structure.teachers?.map((t) => t.id)).toEqual(['t1']);
    expect(filtered.structure.assignments).toHaveLength(2);
  });

  it('buildNewSchoolYearAppState ujednolica kopiowanie roku z buildAppStateFromTemplate (awans, odznaczone sekcje, kolizja i meta)', () => {
    const current = getDemoAppState();
    current.yearKey = 'y_2026_2027';
    current.yearLabel = '2026/2027';
    current.revision = 15;
    current.tabId = 'tab_main';
    current.school = {
      name: 'SP 10',
      short: 'SP10',
      phone: '123456789',
      web: 'sp10.edu.pl',
      basePensumConfig: { przedmiotowy: 18 },
    };
    current.classes = [
      { id: 'c1', name: '1A', color: '#2563eb', groupIds: ['g1'] },
      { id: 'c8', name: '8A', color: '#7c3aed', groupIds: ['g8'] },
    ];
    current.planLekcji.classes = [...current.classes];
    current.teachers = [
      { id: 't1', first: 'Jan', last: 'Nowak', abbr: 'JNOW', preferredRooms: ['f0_s0_101'] },
    ];
    current.planLekcji.teachers = [...current.teachers];
    current.subjects = [{ id: 's1', name: 'Matematyka', short: 'MAT', color: '#16a34a' }];
    current.floors = [
      {
        id: 'f0',
        name: 'Parter',
        color: '#10b981',
        buildingIdx: 0,
        segments: [{ id: 's0', name: 'A', rooms: [{ id: 'r1', num: '101' }] }],
      },
    ];
    current.planLekcji.rooms = [{ id: 'r1', name: '101' }];
    current.planLekcji.schoolGroups = [
      { id: 'g1', name: 'gr1', classId: 'c1' },
      { id: 'g8', name: 'gr1', classId: 'c8' },
    ];
    current.homerooms = {
      f0_s0_101: { className: '1A', teacherAbbr: 'JNOW' },
    };
    current.planLekcji.assignments = [
      { id: 'a1', classId: 'c1', teacherId: 't1', subjectId: 's1', roomId: 'r1', hoursPerWeek: 4, groupId: 'g1' },
      { id: 'a8', classId: 'c8', teacherId: 't1', subjectId: 's1', roomId: 'r1', hoursPerWeek: 4, groupId: 'g8' },
    ];
    current.planLekcji.specialStudents = [
      { id: 'sp1', firstName: 'Ala', lastName: 'K', classId: 'c1', type: 'rewa' },
      { id: 'sp8', firstName: 'Ola', lastName: 'N', classId: 'c8', type: 'rewa' },
    ];
    current.dyzury.miejsca = [{ id: 'd1', name: 'Hol' }];
    current.generatorSettings = {
      maxGapsPerTeacher: 3,
      obeyAvailability: true,
      avoidExtremes: true,
      noStudentGaps: true,
      allowDoubleBlocks: true,
      includeSpecialNI: false,
      limitComputerLabs: false,
      customComputerLabsCount: 1,
      genPriorityHomerooms: true,
      genPriorityTeachers: false,
      genExcludeWF: false,
      genAutoPlaceWF: true,
      genClearExisting: true,
    };

    // 1) Kopiowanie z awansem i pełnymi sekcjami + detekcja kolizji z archiwum
    const promoted = buildNewSchoolYearAppState(current, {
      targetYear: '2027/2028',
      maxGrade: 8,
      copyData: {
        schoolInfo: true,
        infrastructure: true,
        subjects: true,
        teachers: true,
        classes: true,
        promoteClasses: true,
        assignments: true,
        copyFirstGradeAssignments: true,
        dutySpots: true,
      },
      archive: [
        {
          yearKey: 'y_2027_2028',
          label: '2027/2028',
          savedAt: '2026-01-01T00:00:00.000Z',
          config: current,
        },
      ],
    });

    expect(promoted.report.yearValidation.isValid).toBe(true);
    expect(promoted.report.yearValidation.hasCollision).toBe(true);
    expect(promoted.newAppState.classes.map((c) => c.name)).toEqual(['1A', '2A']);
    expect(promoted.newAppState.homerooms['f0_s0_101']).toEqual({ className: '2A', teacherAbbr: 'JNOW' });
    expect(promoted.newAppState.planLekcji.schoolGroups.map((g) => g.id)).toEqual(['g1']);
    expect(promoted.newAppState.planLekcji.specialStudents.map((s) => s.id)).toEqual(['sp1']);
    expect(promoted.newAppState.planLekcji.assignments).toHaveLength(2);
    expect(promoted.newAppState.planLekcji.lessons).toEqual({});
    expect(promoted.newAppState.revision).toBe(15);
    expect(promoted.newAppState.tabId).toBe('tab_main');
    expect(promoted.newAppState.generatorSettings?.maxGapsPerTeacher).toBe(3);

    // 2) Odznaczone sekcje (schoolInfo=false, teachers=false, infrastructure=false) resetują dane zamiast kopiować z bieżącego stanu
    const stripped = buildNewSchoolYearAppState(current, {
      targetYear: '2027/2028',
      maxGrade: 8,
      copyData: {
        schoolInfo: false,
        infrastructure: false,
        subjects: true,
        teachers: false,
        classes: true,
        promoteClasses: false,
        assignments: true,
        copyFirstGradeAssignments: false,
        dutySpots: false,
      },
    });

    expect(stripped.newAppState.school.name).toBe('SP 10');
    expect(stripped.newAppState.school.phone).toBeUndefined();
    expect(stripped.newAppState.timeslots).toHaveLength(5);
    expect(stripped.newAppState.teachers).toHaveLength(0);
    expect(stripped.newAppState.buildings).toHaveLength(0);
    expect(stripped.newAppState.dyzury.miejsca).toHaveLength(0);
    expect(stripped.newAppState.homerooms).toEqual({});
    expect(stripped.newAppState.planLekcji.assignments).toHaveLength(0);
    expect(stripped.report.removedCounts.assignments).toBe(2);
  });
});


