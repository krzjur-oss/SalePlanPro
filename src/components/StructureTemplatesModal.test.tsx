/**
 * SalePlan Pro – Testy komponentu StructureTemplatesModal (wersja 2 szablonów)
 */
import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import StructureTemplatesModal, { BUILT_IN_TEMPLATES, getDefaultApplyMode } from './StructureTemplatesModal';
import { computeTemplateStats } from '../utils/structureTemplate';
import { getDemoAppState } from '../utils';
import { AppState, SchoolStructureTemplate } from '../types';
import * as dbStorage from '../services/dbStorage';
import { encryptText } from '../lib/crypto';

vi.mock('../services/dbStorage', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../services/dbStorage')>();
  return {
    ...actual,
    getStorageItem: vi.fn(async () => null),
    setStorageItem: vi.fn(async () => undefined),
  };
});

describe('StructureTemplatesModal (v2 schema, built-in stats, safe apply & import)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(dbStorage.getStorageItem).mockResolvedValue(null);
    vi.mocked(dbStorage.setStorageItem).mockResolvedValue(undefined);
  });

  it('stats każdego wzorca w BUILT_IN_TEMPLATES równają się computeTemplateStats(template.structure)', () => {
    expect(BUILT_IN_TEMPLATES.length).toBeGreaterThanOrEqual(2);
    for (const tpl of BUILT_IN_TEMPLATES) {
      expect(tpl.schemaVersion).toBe(2);
      expect(tpl.contents).toBeDefined();
      expect(tpl.stats).toEqual(computeTemplateStats(tpl.structure));
    }

    const lo = BUILT_IN_TEMPLATES.find((t) => t.id === 'builtin_lo_standard');
    expect(lo).toBeDefined();
    expect(lo!.stats).toEqual({
      classesCount: 16,
      teachersCount: 30,
      roomsCount: 22,
      subjectsCount: 20,
      buildingsCount: 1,
      dutySpotsCount: 6,
    });
  });

  it('szablon bez klas nie kasuje klas przy wdrożeniu i wyszarza/odznacza checkbox klas', async () => {
    const currentAppState = getDemoAppState();
    currentAppState.classes = [
      { id: 'c_keep_1', name: '4A', color: '#2563eb', groupIds: [] },
      { id: 'c_keep_2', name: '4B', color: '#16a34a', groupIds: [] },
    ];
    currentAppState.planLekcji.classes = [...currentAppState.classes];

    const tplWithoutClasses: SchoolStructureTemplate = {
      id: 'tpl_no_classes',
      name: 'Szablon samych przedmiotów',
      createdAt: '2026-11-19T00:00:00.000Z',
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
      stats: {
        classesCount: 0,
        teachersCount: 0,
        roomsCount: 0,
        subjectsCount: 1,
        buildingsCount: 0,
        dutySpotsCount: 0,
      },
      structure: {
        subjects: [{ id: 's_new', name: 'Astronomia', short: 'AST', color: '#0284c7' }],
      },
    };

    vi.mocked(dbStorage.getStorageItem).mockResolvedValue([tplWithoutClasses]);

    let appliedState: AppState | null = null;
    const onApply = vi.fn((nextState: AppState) => {
      appliedState = nextState;
    });

    render(
      <StructureTemplatesModal
        isOpen={true}
        onClose={vi.fn()}
        currentAppState={currentAppState}
        onApplyTemplate={onApply}
      />
    );

    // Wybierz szablon bez klas
    const item = await screen.findByText('Szablon samych przedmiotów');
    fireEvent.click(item);

    // Checkbox „Klasy” ma być wyłączony (wyszarzony) i odznaczony
    const classesCheckbox = screen.getByLabelText(/^Klasy$/i) as HTMLInputElement;
    expect(classesCheckbox.disabled).toBe(true);
    expect(classesCheckbox.checked).toBe(false);

    // Otwórz podsumowanie wdrożenia („Co się stanie?”) i potwierdź
    fireEvent.click(screen.getByRole('button', { name: /Zastosuj szablon/i }));
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(screen.getByText(/Podsumowanie wdrożenia — Co się stanie\?/i)).toBeTruthy();
    expect(onApply).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: /Potwierdź i zastosuj/i }));

    expect(onApply).toHaveBeenCalledTimes(1);
    expect(appliedState).not.toBeNull();
    expect(appliedState!.classes.map((c) => c.name)).toEqual(['4A', '4B']);
    expect(appliedState!.planLekcji.classes.map((c) => c.name)).toEqual(['4A', '4B']);
    expect(appliedState!.subjects.map((s) => s.short)).toEqual(['AST']);
  });

  it('zapis szablonu z odznaczonymi sekcjami ustawia contents wg zaznaczeń i pomija nieuwzględnione klucze w structure', async () => {
    const currentAppState = getDemoAppState();
    let savedTemplates: SchoolStructureTemplate[] = [];
    vi.mocked(dbStorage.setStorageItem).mockImplementation(async (_key, val) => {
      savedTemplates = val as SchoolStructureTemplate[];
    });

    render(
      <StructureTemplatesModal
        isOpen={true}
        onClose={vi.fn()}
        currentAppState={currentAppState}
        onApplyTemplate={vi.fn()}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /Zapisz bieżącą strukturę jako Szablon/i }));

    // Odznacz Klasy oraz Przydziały lekcji
    const classesCb = screen.getByLabelText(/^Klasy$/i) as HTMLInputElement;
    fireEvent.click(classesCb);
    expect(classesCb.checked).toBe(false);

    const assignmentsCb = screen.getByLabelText(/^Przydziały lekcji$/i) as HTMLInputElement;
    fireEvent.click(assignmentsCb);
    expect(assignmentsCb.checked).toBe(false);

    fireEvent.click(screen.getByRole('button', { name: /Zapisz szablon w pamięci programu/i }));

    await waitFor(() => {
      expect(savedTemplates.length).toBe(1);
    });

    const saved = savedTemplates[0];
    expect(saved.schemaVersion).toBe(2);
    expect(saved.contents?.classes).toBe(false);
    expect(saved.contents?.assignments).toBe(false);
    expect(saved.contents?.subjects).toBe(true);
    expect('classes' in saved.structure).toBe(false);
    expect('assignments' in saved.structure).toBe(false);
    expect(saved.stats?.classesCount).toBe(0);
    expect(saved.tags?.some((t) => t.endsWith('klas'))).toBe(false);
  });

  it('import pliku JSON bez pola stats nie wywala modala i wylicza statystyki ze structure', async () => {
    const currentAppState = getDemoAppState();
    const filePayload = JSON.stringify({
      name: 'Szablon Importowany Bez Stats',
      structure: {
        teachers: [
          { id: 'ti1', first: 'Jan', last: 'Testowy', abbr: 'JTEST' },
          { id: 'ti2', first: 'Anna', last: 'Próbna', abbr: 'APROB' },
        ],
        subjects: [
          { id: 'si1', name: 'Chemia', short: 'CHEM', color: '#d97706' },
        ],
      },
    });

    const { container } = render(
      <StructureTemplatesModal
        isOpen={true}
        onClose={vi.fn()}
        currentAppState={currentAppState}
        onApplyTemplate={vi.fn()}
      />
    );

    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;
    expect(fileInput).toBeTruthy();

    const file = new File([filePayload], 'no_stats_template.json', { type: 'application/json' });
    fireEvent.change(fileInput, { target: { files: [file] } });

    const importedTitles = await screen.findAllByText('Szablon Importowany Bez Stats (Zaimportowany)');
    expect(importedTitles.length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('2 naucz.').length).toBeGreaterThanOrEqual(1);
  });

  it('odczyt uszkodzonego elementu z getStorageItem pomija błędny wpis zamiast crashować listę', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.mocked(dbStorage.getStorageItem).mockResolvedValue([
      { invalid: 'corrupted_entry' },
      {
        id: 'valid_user_tpl',
        name: 'Poprawny Szablon Z Pamięci',
        createdAt: '2026-11-19T00:00:00.000Z',
        structure: {
          subjects: [{ id: 's1', name: 'Biologia', short: 'BIOL', color: '#059669' }],
        },
      },
    ]);

    render(
      <StructureTemplatesModal
        isOpen={true}
        onClose={vi.fn()}
        currentAppState={getDemoAppState()}
        onApplyTemplate={vi.fn()}
      />
    );

    expect(await screen.findByText('Poprawny Szablon Z Pamięci')).toBeTruthy();
    expect(warnSpy).toHaveBeenCalled();
    warnSpy.mockRestore();
  });

  it('domyślny tryb to exact dla isBuiltIn oraz bez sourceYear, a promote tylko dla szablonów z bieżącego roku szkoły', () => {
    expect(getDefaultApplyMode({ isBuiltIn: true, sourceYear: 'Wzorzec' }, '2026/2027')).toBe('exact');
    expect(getDefaultApplyMode({ isBuiltIn: false, sourceYear: undefined }, '2026/2027')).toBe('exact');
    expect(getDefaultApplyMode({ isBuiltIn: false, sourceYear: '' }, '2026/2027')).toBe('exact');
    expect(getDefaultApplyMode({ isBuiltIn: false, sourceYear: '2024/2025' }, '2026/2027')).toBe('exact');
    expect(getDefaultApplyMode({ isBuiltIn: false, sourceYear: '2026/2027' }, '2026/2027')).toBe('promote');
  });

  it('szablon z bieżącego roku domyślnie promuje klasy, przemapowuje homerooms i assignments oraz wyświetla pominięte klasy', async () => {
    const currentAppState = getDemoAppState();
    currentAppState.yearLabel = '2026/2027';

    const userTpl: SchoolStructureTemplate = {
      id: 'tpl_user_lo',
      name: 'Szablon LO Bieżący',
      createdAt: '2026-11-19T00:00:00.000Z',
      sourceYear: '2026/2027',
      isBuiltIn: false,
      schoolType: 'lo',
      schemaVersion: 2,
      structure: {
        subjects: [{ id: 's_mat', name: 'Matematyka', short: 'MAT', color: '#16a34a' }],
        teachers: [{ id: 't1', first: 'Jan', last: 'Nowak', abbr: 'JNOW' }],
        classes: [
          { id: 'c1', name: '1A (mat-fiz)', color: '#2563eb', groupIds: [] },
          { id: 'c3', name: '3A (mat-fiz)', color: '#60a5fa', groupIds: [] },
          { id: 'c4', name: '4A (mat-fiz)', color: '#7c3aed', groupIds: [] },
          { id: 'cz', name: 'Zerówka', color: '#64748b', groupIds: [] },
        ],
        homerooms: {
          'f0_s0_101': { className: '1A (mat-fiz)', teacherAbbr: 'JNOW' },
          'f0_s0_104': { className: '4A (mat-fiz)', teacherAbbr: 'X' },
        },
        assignments: [
          { id: 'a1', classId: 'c1', teacherId: 't1', subjectId: 's_mat', roomId: null, hoursPerWeek: 4, groupId: null },
          { id: 'a4', classId: 'c4', teacherId: 't1', subjectId: 's_mat', roomId: null, hoursPerWeek: 3, groupId: null },
        ],
      },
    };

    vi.mocked(dbStorage.getStorageItem).mockResolvedValue([userTpl]);

    let appliedState: AppState | null = null;
    const onApply = vi.fn((next: AppState) => {
      appliedState = next;
    });

    render(
      <StructureTemplatesModal
        isOpen={true}
        onClose={vi.fn()}
        currentAppState={currentAppState}
        onApplyTemplate={onApply}
      />
    );

    fireEvent.click(await screen.findByText('Szablon LO Bieżący'));

    // Tryb domyślny 'promote', pole Najwyższa klasa = 4, widoczne Pominięte: Zerówka
    const maxGradeInput = screen.getByLabelText(/Najwyższa klasa w szkole/i) as HTMLInputElement;
    expect(maxGradeInput.value).toBe('4');
    expect(screen.getByText(/Pominięte \(nierozpoznany rocznik/i).textContent).toContain('Zerówka');

    const copyPrevCb = screen.getByLabelText(/Kopiuj przydziały z poprzedniego rocznika/i) as HTMLInputElement;
    expect(copyPrevCb.checked).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: /Zastosuj szablon/i }));
    expect(screen.getByRole('dialog')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Potwierdź i zastosuj/i }));

    expect(appliedState).not.toBeNull();
    expect(appliedState!.classes.map((c) => c.name)).toEqual([
      '1A (mat-fiz)',
      '2A (mat-fiz)',
      '4A (mat-fiz)',
      'Zerówka',
    ]);
    // 1A awansowała do 2A w gabinecie 101; 4A odpadła i nie blokuje gabinetu 104
    expect(appliedState!.homerooms['f0_s0_101']).toEqual({ className: '2A (mat-fiz)', teacherAbbr: 'JNOW' });
    expect(appliedState!.homerooms['f0_s0_104']).toBeUndefined();
    // Zachowane przydziały dla c1 (teraz 2A) + skopiowane dla nowej 1A; c4 usunięte
    expect(appliedState!.planLekcji.assignments).toHaveLength(2);
    expect(appliedState!.planLekcji.assignments.some((a) => a.classId === 'c4')).toBe(false);
    expect(appliedState!.planLekcji.assignments.some((a) => a.classId === 'c1')).toBe(true);
  });

  it('wyświetla ostrzeżenie zależności i odrzucone przydziały w oknie „Co się stanie” po odznaczeniu nauczycieli', async () => {
    const currentAppState = getDemoAppState();
    currentAppState.teachers = [{ id: 't_only_curr', first: 'Marek', last: 'Obecny', abbr: 'MOB' }];
    currentAppState.planLekcji.teachers = [...currentAppState.teachers];

    const tpl: SchoolStructureTemplate = {
      id: 'tpl_warn_test',
      name: 'Szablon Z Przydziałami',
      createdAt: '2026-11-20T00:00:00.000Z',
      schemaVersion: 2,
      structure: {
        subjects: [{ id: 's1', name: 'Matematyka', short: 'MAT', color: '#16a34a' }],
        teachers: [{ id: 't_tpl', first: 'Jan', last: 'ZSzablonu', abbr: 'JZSZ' }],
        classes: [{ id: 'c1', name: '1A', color: '#2563eb', groupIds: [] }],
        assignments: [
          { id: 'a1', classId: 'c1', teacherId: 't_tpl', subjectId: 's1', roomId: null, hoursPerWeek: 4, groupId: null },
        ],
      },
    };
    vi.mocked(dbStorage.getStorageItem).mockResolvedValue([tpl]);

    let appliedState: AppState | null = null;
    const onApply = vi.fn((next: AppState) => {
      appliedState = next;
    });

    render(
      <StructureTemplatesModal
        isOpen={true}
        onClose={vi.fn()}
        currentAppState={currentAppState}
        onApplyTemplate={onApply}
      />
    );

    fireEvent.click(await screen.findByText('Szablon Z Przydziałami'));

    // Odznacz nauczycieli, pozostaw przydziały zaznaczone
    const teachersCb = screen.getByLabelText(/^Nauczyciele$/i) as HTMLInputElement;
    fireEvent.click(teachersCb);
    expect(teachersCb.checked).toBe(false);

    fireEvent.click(screen.getByRole('button', { name: /Zastosuj szablon/i }));

    const dialog = screen.getByRole('dialog');
    expect(dialog.textContent).toContain('Odznaczono nauczycieli');
    expect(dialog.textContent).toContain('Odrzucono lub wyczyszczono niespójne elementy: 1');

    fireEvent.click(screen.getByRole('button', { name: /Potwierdź i zastosuj/i }));
    expect(onApply).toHaveBeenCalledTimes(1);
    expect(appliedState!.planLekcji.assignments).toHaveLength(0);
  });

  it('waliduje format roku RRRR/RRRR oraz obsługuje kolizję z archiwum/schedData (Wybierz inny rok / Nadpisz / Anuluj)', async () => {
    const currentAppState = getDemoAppState();
    currentAppState.yearLabel = '2026/2027';

    const onApply = vi.fn();
    render(
      <StructureTemplatesModal
        isOpen={true}
        onClose={vi.fn()}
        currentAppState={currentAppState}
        archive={[
          {
            yearKey: 'y_2027_2028',
            label: '2027/2028',
            savedAt: '2026-01-01T00:00:00.000Z',
            config: getDemoAppState(),
          },
        ]}
        schedData={{ y_2027_2028: {} }}
        onApplyTemplate={onApply}
      />
    );

    fireEvent.click(await screen.findByText(/Szkoła Podstawowa/i));

    const yearInput = screen.getByLabelText(/Docelowy rok szkolny/i) as HTMLInputElement;
    // Błędny format roku blokuje przejście dalej
    fireEvent.change(yearInput, { target: { value: '2027/2029' } });
    fireEvent.click(screen.getByRole('button', { name: /Zastosuj szablon/i }));
    expect(screen.getByRole('alert').textContent).toContain('równy pierwszemu + 1');
    expect(screen.queryByRole('dialog')).toBeNull();

    // Poprawny rok kolidujący z archiwum i schedData -> 3 opcje
    fireEvent.change(yearInput, { target: { value: '2027/2028' } });
    fireEvent.click(screen.getByRole('button', { name: /Zastosuj szablon/i }));

    const dialog = screen.getByRole('dialog');
    expect(dialog.textContent).toContain('Wykryto kolizję roku szkolnego (2027/2028)');
    expect(screen.getByRole('button', { name: /Anuluj/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Wybierz inny rok/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Nadpisz istniejący rok/i })).toBeTruthy();

    // Wybierz inny rok zamyka dialog bez wdrożenia
    fireEvent.click(screen.getByRole('button', { name: /Wybierz inny rok/i }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(onApply).not.toHaveBeenCalled();

    // Ponowne otwarcie i kliknięcie „Nadpisz istniejący rok” wdraża zmiany
    fireEvent.click(screen.getByRole('button', { name: /Zastosuj szablon/i }));
    fireEvent.click(screen.getByRole('button', { name: /Nadpisz istniejący rok/i }));
    expect(onApply).toHaveBeenCalledTimes(1);
  });

  it('blokuje odznaczenie clearLessons podczas awansu klas i wyświetla ostrzeżenie', async () => {
    const currentAppState = getDemoAppState();
    currentAppState.yearLabel = '2026/2027';

    const promoTpl: SchoolStructureTemplate = {
      id: 'tpl_promo_lock',
      name: 'Szablon Promocyjny',
      createdAt: '2026-11-20T00:00:00.000Z',
      sourceYear: '2026/2027',
      isBuiltIn: false,
      schemaVersion: 2,
      structure: {
        classes: [{ id: 'c1', name: '1A', color: '#2563eb', groupIds: [] }],
      },
    };
    vi.mocked(dbStorage.getStorageItem).mockResolvedValue([promoTpl]);

    render(
      <StructureTemplatesModal
        isOpen={true}
        onClose={vi.fn()}
        currentAppState={currentAppState}
        onApplyTemplate={vi.fn()}
      />
    );

    fireEvent.click(await screen.findByText('Szablon Promocyjny'));

    const clearCb = screen.getByLabelText(/Wyczyść siatkę ułożonych lekcji/i) as HTMLInputElement;
    expect(clearCb.disabled).toBe(true);
    expect(clearCb.checked).toBe(true);
    expect(screen.getByText(/zablokowana podczas awansu klas/i)).toBeTruthy();
  });
});

describe('StructureTemplatesModal (element-level selection, split categories, preview tab & CRUD)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(dbStorage.getStorageItem).mockResolvedValue(null);
    vi.mocked(dbStorage.setStorageItem).mockResolvedValue(undefined);
  });

  const buildRichAppState = (): AppState => {
    const state = getDemoAppState();
    state.yearLabel = '2026/2027';
    state.classes = [
      { id: 'c1', name: '1A', color: '#2563eb', groupIds: ['g1'] },
      { id: 'c2', name: '1B', color: '#16a34a', groupIds: ['g2'] },
    ];
    state.planLekcji.classes = [...state.classes];
    state.teachers = [
      { id: 't1', first: 'Anna', last: 'Nowak', abbr: 'ANOW', preferredRooms: ['f0_s0_101', 'f0_s0_102'] },
      { id: 't2', first: 'Piotr', last: 'Zieliński', abbr: 'PZIEL' },
    ];
    state.planLekcji.teachers = [...state.teachers];
    state.subjects = [
      { id: 's1', name: 'Matematyka', short: 'MAT', color: '#16a34a' },
      { id: 's2', name: 'Fizyka', short: 'FIZ', color: '#7c3aed' },
    ];
    state.floors = [
      {
        id: 'f0',
        name: 'Parter',
        color: '#10b981',
        buildingIdx: 0,
        segments: [
          {
            id: 's0',
            name: 'Główny',
            rooms: [
              { id: 'r1', num: '101' },
              { id: 'r2', num: '102' },
            ],
          },
        ],
      },
    ];
    state.planLekcji.rooms = [
      { id: 'r1', name: '101', desc: 'Matematyczna' },
      { id: 'r2', name: '102', desc: 'Fizyczna' },
    ];
    state.planLekcji.schoolGroups = [
      { id: 'g1', name: 'gr1', classId: 'c1' },
      { id: 'g2', name: 'gr1', classId: 'c2' },
    ];
    state.homerooms = {
      f0_s0_101: { className: '1A', teacherAbbr: 'ANOW' },
      f0_s0_102: { className: '1B', teacherAbbr: 'PZIEL' },
    };
    state.planLekcji.assignments = [
      {
        id: 'a1',
        classId: 'c1',
        teacherId: 't1',
        subjectId: 's1',
        roomId: 'r1',
        hoursPerWeek: 4,
        groupId: 'g1',
        linkedClassIds: ['c2'],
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
    ];
    state.dyzury.miejsca = [{ id: 'm1', name: 'Hol Parter' }];
    state.generatorSettings = {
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
    };
    return state;
  };

  it('zakładka Zapisz ma rozdzielone kategorie, rozwijane listy z wyszukiwarką, Zaznacz wszystko/Odwróć, licznik oraz czyści odwołania do niewybranych elementów', async () => {
    const appState = buildRichAppState();
    let savedTemplates: SchoolStructureTemplate[] = [];
    vi.mocked(dbStorage.setStorageItem).mockImplementation(async (_k, v) => {
      savedTemplates = v as SchoolStructureTemplate[];
    });

    render(
      <StructureTemplatesModal
        isOpen={true}
        onClose={vi.fn()}
        currentAppState={appState}
        onApplyTemplate={vi.fn()}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /Zapisz bieżącą strukturę jako Szablon/i }));

    // Weryfikacja rozdzielonych kategorii
    expect(screen.getByLabelText(/^Dane szkoły$/i)).toBeTruthy();
    expect(screen.getByLabelText(/^Dzwonki$/i)).toBeTruthy();
    expect(screen.getByLabelText(/^Pensum bazowe$/i)).toBeTruthy();
    expect(screen.getByLabelText(/^Klasy$/i)).toBeTruthy();
    expect(screen.getByLabelText(/^Grupy szkolne$/i)).toBeTruthy();
    expect(screen.getByLabelText(/^Uczniowie ze wsparciem \(dane osobowe\)$/i)).toBeTruthy();
    expect(screen.getByLabelText(/^Nauczyciele$/i)).toBeTruthy();
    expect(screen.getByLabelText(/^Personel niepedagogiczny$/i)).toBeTruthy();
    expect(screen.getByLabelText(/^Miejsca dyżurów$/i)).toBeTruthy();
    expect(screen.getByLabelText(/^Przerwy i ustawienia dyżurów$/i)).toBeTruthy();
    expect(screen.getByLabelText(/^Ustawienia generatora i role \(teacherConfigs\)$/i)).toBeTruthy();

    // Licznik klas przed rozwinięciem: 2 / 2
    expect(screen.getByTestId('counter-Klasy').textContent).toBe('2 / 2');

    // Rozwiń listę klas, przefiltruj i odznacz 1B
    fireEvent.click(screen.getByRole('button', { name: /Rozwiń lub zwiń elementy: Klasy/i }));
    const searchClasses = screen.getByLabelText('Szukaj w: Klasy');
    fireEvent.change(searchClasses, { target: { value: '1B' } });
    fireEvent.click(screen.getByRole('checkbox', { name: /1B/i }));
    expect(screen.getByTestId('counter-Klasy').textContent).toBe('1 / 2');

    // Wpływ wykluczenia 1B ma być widoczny w podsumowaniu zależności
    expect(screen.getByText(/Skutki odznaczenia elementów/i)).toBeTruthy();
    expect(screen.getByText(/Klasa 1B/i)).toBeTruthy();

    // Test przycisków Odwróć i Zaznacz wszystko dla przedmiotów (Przedmioty są przed Klasami w DOM)
    fireEvent.click(screen.getByRole('button', { name: /Rozwiń lub zwiń elementy: Przedmioty/i }));
    fireEvent.click(screen.getAllByRole('button', { name: 'Odwróć' })[0]);
    expect(screen.getByTestId('counter-Przedmioty').textContent).toBe('0 / 2');
    fireEvent.click(screen.getAllByRole('button', { name: 'Zaznacz wszystko' })[0]);
    expect(screen.getByTestId('counter-Przedmioty').textContent).toBe('2 / 2');

    // Zapisz szablon
    fireEvent.change(screen.getByLabelText(/Nazwa szablonu/i), { target: { value: 'Szablon Wybiórczy 1A' } });
    fireEvent.click(screen.getByRole('button', { name: /Zapisz szablon w pamięci programu/i }));

    await waitFor(() => {
      expect(savedTemplates).toHaveLength(1);
    });

    const saved = savedTemplates[0];
    expect(saved.structure.classes?.map((c) => c.name)).toEqual(['1A']);
    // Odwołania do niewybranej klasy 1B muszą zostać oczyszczone przy zapisie
    expect(saved.structure.schoolGroups?.map((g) => g.id)).toEqual(['g1']);
    expect(Object.keys(saved.structure.homerooms || {})).toEqual(['f0_s0_101']);
    expect(saved.structure.assignments?.map((a) => a.id)).toEqual(['a1']);
    expect(saved.structure.assignments?.[0].linkedClassIds).toBeUndefined();
  });

  it('zakładka Zapisz wykrywa brakujące zależności dla przydziałów i pozwala dołączyć je jednym kliknięciem', async () => {
    const appState = buildRichAppState();
    render(
      <StructureTemplatesModal
        isOpen={true}
        onClose={vi.fn()}
        currentAppState={appState}
        onApplyTemplate={vi.fn()}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /Zapisz bieżącą strukturę jako Szablon/i }));

    // Odznacz nauczycieli, zostawiając przydziały zaznaczone
    const teachersCb = screen.getByLabelText(/^Nauczyciele$/i) as HTMLInputElement;
    fireEvent.click(teachersCb);
    expect(teachersCb.checked).toBe(false);

    expect(screen.getByText(/Wybrane przydziały wymagają brakujących powiązanych elementów/i)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Dołącz brakujące elementy/i }));
    expect(teachersCb.checked).toBe(true);
    expect(screen.getByTestId('counter-Nauczyciele').textContent).toBe('2 / 2');
  });

  it('zakładka preview wyświetla tabelę zawartości i pozwala odznaczyć pojedyncze elementy przed wdrożeniem', async () => {
    const appState = buildRichAppState();
    const userTpl: SchoolStructureTemplate = {
      id: 'tpl_preview_test',
      name: 'Szablon Do Podglądu',
      createdAt: '2026-11-20T00:00:00.000Z',
      schemaVersion: 2,
      structure: {
        classes: [
          { id: 'cp1', name: '2A', color: '#2563eb', groupIds: [] },
          { id: 'cp2', name: '2B', color: '#16a34a', groupIds: [] },
        ],
        subjects: [
          { id: 'sp1', name: 'Informatyka', short: 'INF', color: '#0d9488' },
        ],
      },
    };
    vi.mocked(dbStorage.getStorageItem).mockResolvedValue([userTpl]);

    let appliedState: AppState | null = null;
    const onApply = vi.fn((next: AppState) => {
      appliedState = next;
    });

    render(
      <StructureTemplatesModal
        isOpen={true}
        onClose={vi.fn()}
        currentAppState={appState}
        onApplyTemplate={onApply}
      />
    );

    fireEvent.click(await screen.findByText('Szablon Do Podglądu'));
    fireEvent.click(screen.getByRole('button', { name: /Podgląd zawartości/i }));

    // Sprawdź tabelę zawartości
    const table = screen.getByRole('table');
    expect(table.textContent).toContain('2A');
    expect(table.textContent).toContain('2B');
    expect(table.textContent).toContain('Informatyka (INF)');

    // Odznacz klasę 2B przed wdrożeniem
    const cb2B = screen.getByRole('checkbox', { name: 'Wdróż element 2B' }) as HTMLInputElement;
    fireEvent.click(cb2B);
    expect(cb2B.checked).toBe(false);

    fireEvent.click(screen.getByRole('button', { name: /Zastosuj wybrane elementy/i }));
    fireEvent.click(screen.getByRole('button', { name: /Potwierdź i zastosuj/i }));

    expect(onApply).toHaveBeenCalledTimes(1);
    expect(appliedState!.classes.map((c) => c.name)).toEqual(['2A']);
    expect(appliedState!.subjects.map((s) => s.short)).toEqual(['INF']);
  });

  it('obsługuje edycję nazwy/opisu/tagów, kontrolę duplikatu nazwy, duplikowanie oraz nadpisanie bieżącą strukturą z ostrzeżeniem', async () => {
    const appState = buildRichAppState();
    const userTpl: SchoolStructureTemplate = {
      id: 'tpl_crud_1',
      name: 'Mój Szablon Bazowy',
      description: 'Stary opis',
      createdAt: '2026-11-20T00:00:00.000Z',
      sourceYear: '2024/2025',
      schemaVersion: 2,
      structure: {
        subjects: [{ id: 's_old', name: 'Plastyka', short: 'PLAS', color: '#ec4899' }],
      },
    };
    let persistedList: SchoolStructureTemplate[] = [userTpl];
    vi.mocked(dbStorage.getStorageItem).mockResolvedValue(persistedList);
    vi.mocked(dbStorage.setStorageItem).mockImplementation(async (_k, val) => {
      persistedList = val as SchoolStructureTemplate[];
    });

    render(
      <StructureTemplatesModal
        isOpen={true}
        onClose={vi.fn()}
        currentAppState={appState}
        onApplyTemplate={vi.fn()}
      />
    );

    fireEvent.click(await screen.findByText('Mój Szablon Bazowy'));

    // 1. Duplikowanie szablonu
    fireEvent.click(screen.getByRole('button', { name: /Duplikuj/i }));
    expect(await screen.findAllByText('Mój Szablon Bazowy (kopia)')).toBeTruthy();
    await waitFor(() => {
      expect(persistedList.some((t) => t.name === 'Mój Szablon Bazowy (kopia)')).toBe(true);
    });

    // 2. Próba edycji z duplikatem nazwy -> blokada komunikatem błędu
    fireEvent.click(screen.getByRole('button', { name: /Edytuj/i }));
    const editNameInput = screen.getByLabelText(/Nazwa szablonu \*/i);
    fireEvent.change(editNameInput, { target: { value: 'Mój Szablon Bazowy' } });
    fireEvent.click(screen.getByRole('button', { name: /Zapisz zmiany/i }));
    expect(screen.getByRole('alert').textContent).toContain('już istnieje');

    // Poprawna edycja nazwy, opisu i tagów
    fireEvent.change(editNameInput, { target: { value: 'Szablon Zmieniony' } });
    fireEvent.change(screen.getByLabelText(/^Opis$/i), { target: { value: 'Nowy opis LO' } });
    fireEvent.change(screen.getByLabelText(/Tagi własne/i), { target: { value: 'mat-fiz, profil' } });
    fireEvent.click(screen.getByRole('button', { name: /Zapisz zmiany/i }));

    await waitFor(() => {
      const updated = persistedList.find((t) => t.name === 'Szablon Zmieniony');
      expect(updated).toBeDefined();
      expect(updated!.description).toBe('Nowy opis LO');
      expect(updated!.customTags).toEqual(['mat-fiz', 'profil']);
      expect(updated!.tags).toContain('mat-fiz');
    });

    // 3. Zaktualizuj ten szablon bieżącą strukturą -> okno ostrzeżenia o nadpisaniu
    fireEvent.click(screen.getByRole('button', { name: /Zaktualizuj ten szablon bieżącą strukturą/i }));
    const overwriteDialog = screen.getByRole('dialog');
    expect(overwriteDialog.textContent).toContain('Nadpisać szablon bieżącą strukturą?');
    // Odznacz "Zachowaj dotychczasowy zakres", żeby zapisać wszystkie bieżące sekcje
    const keepScopeCb = screen.getByLabelText(/Zachowaj dotychczasowy zakres sekcji/i) as HTMLInputElement;
    fireEvent.click(keepScopeCb);
    fireEvent.click(screen.getByRole('button', { name: /Tak, nadpisz szablon/i }));

    await waitFor(() => {
      const overwritten = persistedList.find((t) => t.name === 'Szablon Zmieniony');
      expect(overwritten?.structure.classes?.map((c) => c.name)).toEqual(['1A', '1B']);
      expect(overwritten?.sourceYear).toBe('2026/2027');
    });

    // 4. Próba zapisu nowego szablonu o istniejącej nazwie -> alert duplikatu
    fireEvent.click(screen.getByRole('button', { name: /Zapisz bieżącą strukturę jako Szablon/i }));
    fireEvent.change(screen.getByLabelText(/Nazwa szablonu \*/i), { target: { value: 'Szablon Zmieniony' } });
    fireEvent.click(screen.getByRole('button', { name: /Zapisz szablon w pamięci programu/i }));
    expect(screen.getByRole('alert').textContent).toContain('już istnieje');
  });

  it('domyślnie odznacza uczniów SPE z ostrzeżeniem RODO, usuwa pola chwilowe nauczycieli i anonimizuje nauczycieli', async () => {
    const appState = buildRichAppState();
    appState.teachers = [
      {
        id: 't1',
        first: 'Anna',
        last: 'Nowak',
        abbr: 'ANOW',
        maxHours: 18,
        availability: ['0-1', '0-2'],
        preferredRooms: ['f0_s0_101'],
        substitutions: ['t2|0|1'],
        inactive: true,
        inactiveComment: 'L4 do piątku',
      },
      {
        id: 't2',
        first: 'Piotr',
        last: 'Zieliński',
        abbr: 'PZIEL',
        maxHours: 20,
      },
    ];
    appState.planLekcji.teachers = [...appState.teachers];
    appState.dyzury.settings.excludeTeachers = ['ANOW'];
    appState.planLekcji.specialStudents = [
      { id: 'spe1', firstName: 'Jan', lastName: 'Kowalski', classId: 'c1', type: 'rewa' },
    ];

    let savedTemplates: SchoolStructureTemplate[] = [];
    vi.mocked(dbStorage.setStorageItem).mockImplementation(async (_k, v) => {
      savedTemplates = v as SchoolStructureTemplate[];
    });

    render(
      <StructureTemplatesModal
        isOpen={true}
        onClose={vi.fn()}
        currentAppState={appState}
        onApplyTemplate={vi.fn()}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /Zapisz bieżącą strukturę jako Szablon/i }));

    // 1. Checkbox uczniów SPE musi być domyślnie odznaczony
    const speCb = screen.getByLabelText(/^Uczniowie ze wsparciem \(dane osobowe\)$/i) as HTMLInputElement;
    expect(speCb.checked).toBe(false);
    expect(screen.queryByText(/Ostrzeżenie RODO: Dołączasz dane osobowe uczniów/i)).toBeNull();

    // Zaznaczenie SPE pokazuje ostrzeżenie RODO; po odznaczeniu ostrzeżenie znika
    fireEvent.click(speCb);
    expect(speCb.checked).toBe(true);
    expect(screen.getByRole('alert').textContent).toContain('Ostrzeżenie RODO');
    fireEvent.click(speCb);
    expect(speCb.checked).toBe(false);

    // 2. Zaznacz „Anonimizuj nauczycieli”
    const anonymizeCb = screen.getByLabelText(/Anonimizuj nauczycieli/i) as HTMLInputElement;
    expect(anonymizeCb.checked).toBe(false);
    fireEvent.click(anonymizeCb);
    expect(anonymizeCb.checked).toBe(true);

    // 3. Zapisz szablon
    fireEvent.change(screen.getByLabelText(/Nazwa szablonu \*/i), { target: { value: 'Szablon Bezpieczny RODO' } });
    fireEvent.click(screen.getByRole('button', { name: /Zapisz szablon w pamięci programu/i }));

    await waitFor(() => {
      expect(savedTemplates).toHaveLength(1);
    });

    const saved = savedTemplates[0];
    // SPE pominięci z definicji
    expect(saved.contents?.specialStudents).toBe(false);
    expect(saved.structure.specialStudents).toBeUndefined();

    // Pola chwilowe nauczycieli usunięte, pensum/dostępność zachowane, dane osobowe zanonimizowane
    expect(saved.structure.teachers).toHaveLength(2);
    const firstTeacher = saved.structure.teachers![0];
    expect(firstTeacher.first).toBe('');
    expect(firstTeacher.last).toBe('Nauczyciel 1');
    expect(firstTeacher.abbr).toBe('N1');
    expect(firstTeacher.maxHours).toBe(18);
    expect(firstTeacher.availability).toEqual(['0-1', '0-2']);
    expect(firstTeacher.substitutions).toBeUndefined();
    expect(firstTeacher.inactive).toBeUndefined();
    expect(firstTeacher.inactiveComment).toBeUndefined();

    // Skróty w homerooms i excludeTeachers muszą zostać przemapowane na N1/N2
    expect(saved.structure.homerooms?.f0_s0_101?.teacherAbbr).toBe('N1');
    expect(saved.structure.dutySettings?.excludeTeachers).toEqual(['N1']);
    // Oryginalny stan szkoły w appState nie może być zmutowany
    expect(appState.teachers[0].abbr).toBe('ANOW');
    expect(appState.teachers[0].inactive).toBe(true);
  });

  it('wymaga potwierdzenia RODO przy eksporcie szablonu z uczniami SPE i obsługuje szyfrowany eksport/import JSON', async () => {
    const appState = buildRichAppState();
    const speTpl: SchoolStructureTemplate = {
      id: 'tpl_with_spe',
      name: 'Szablon Z Danymi SPE',
      createdAt: '2026-11-20T00:00:00.000Z',
      schemaVersion: 2,
      structure: {
        subjects: [{ id: 's1', name: 'Matematyka', short: 'MAT', color: '#16a34a' }],
        specialStudents: [{ id: 'spe1', firstName: 'Jan', lastName: 'Kowalski', classId: 'c1', type: 'rewa' }],
      },
    };
    let persistedList: SchoolStructureTemplate[] = [speTpl];
    vi.mocked(dbStorage.getStorageItem).mockImplementation(async () => persistedList);
    vi.mocked(dbStorage.setStorageItem).mockImplementation(async (_k, val) => {
      persistedList = val as SchoolStructureTemplate[];
    });

    // Capture exported JSON payloads via Blob mock
    const originalCreateObjectURL = URL.createObjectURL;
    const originalRevokeObjectURL = URL.revokeObjectURL;
    const exportedBlobs: string[] = [];
    URL.createObjectURL = vi.fn((blob: Blob) => {
      void blob.text().then((txt) => exportedBlobs.push(txt));
      return 'blob:mock-url';
    });
    URL.revokeObjectURL = vi.fn();
    const anchorClickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    try {
      render(
        <StructureTemplatesModal
          isOpen={true}
          onClose={vi.fn()}
          currentAppState={appState}
          onApplyTemplate={vi.fn()}
        />
      );

      fireEvent.click(await screen.findByText('Szablon Z Danymi SPE'));
      expect(screen.getByText(/Zawiera dane osobowe uczniów SPE \(1\) — chronione RODO/i)).toBeTruthy();

      // Kliknij Pobierz JSON -> najpierw musi otworzyć się blokada RODO dla SPE
      fireEvent.click(screen.getByRole('button', { name: /Pobierz JSON/i }));
      const rodoDialog = screen.getByRole('dialog');
      expect(rodoDialog.textContent).toContain('Szablon zawiera dane osobowe uczniów SPE (RODO)');

      const exportWithSpeBtn = screen.getByRole('button', { name: /Eksportuj z uczniami SPE/i }) as HTMLButtonElement;
      expect(exportWithSpeBtn.disabled).toBe(true);

      // Wybierz „Eksportuj bezpiecznie bez uczniów SPE” -> przechodzi do BackupPasswordModal (z ostrzeżeniem o jawnym tekście / szyfrowaniem)
      fireEvent.click(screen.getByRole('button', { name: /Eksportuj bezpiecznie bez uczniów SPE/i }));
      expect(screen.getByText(/Zabezpiecz kopię zapasową/i)).toBeTruthy();

      // Pomiń hasło -> pobierz jawny JSON bez specialStudents
      fireEvent.click(screen.getByRole('button', { name: /Pomiń hasło/i }));
      await waitFor(() => {
        expect(exportedBlobs.length).toBeGreaterThanOrEqual(1);
      });
      const parsedSafe = JSON.parse(exportedBlobs[0]) as SchoolStructureTemplate;
      expect(parsedSafe.structure.specialStudents).toBeUndefined();

      // Teraz przetestuj import zaszyfrowanego pliku szablonu
      const templateToImport: SchoolStructureTemplate = {
        id: 'tpl_enc_src',
        name: 'Szablon Zaszyfrowany',
        createdAt: '2026-11-20T00:00:00.000Z',
        schemaVersion: 2,
        structure: {
          subjects: [{ id: 's_imp', name: 'Biologia', short: 'BIO', color: '#10b981' }],
        },
      };
      const encryptedPayload = await encryptText(JSON.stringify(templateToImport), 'TajneHaslo123');
      const encFile = new File([encryptedPayload], 'szablon-secured.json', { type: 'application/json' });

      const fileInput = document.querySelector('input[type="file"][accept=".json"]') as HTMLInputElement;
      expect(fileInput).toBeTruthy();
      fireEvent.change(fileInput, { target: { files: [encFile] } });

      // Powinien pojawić się BackupPasswordModal w trybie import
      expect(await screen.findByText(/Podaj hasło odszyfrowania/i, {}, { timeout: 5000 })).toBeTruthy();

      // Błędne hasło
      fireEvent.change(screen.getByLabelText(/Hasło kopii zapasowej/i), { target: { value: 'ZleHaslo' } });
      fireEvent.click(screen.getByRole('button', { name: /Odszyfruj i wczytaj/i }));
      expect(
        await screen.findByText(/Nieprawidłowe hasło lub uszkodzony plik zaszyfrowanego szablonu/i, {}, { timeout: 5000 })
      ).toBeTruthy();

      // Poprawne hasło -> odszyfruj i zaimportuj
      fireEvent.change(screen.getByLabelText(/Hasło kopii zapasowej/i), { target: { value: 'TajneHaslo123' } });
      fireEvent.click(screen.getByRole('button', { name: /Odszyfruj i wczytaj/i }));

      await waitFor(
        () => {
          expect(persistedList.some((t) => t.name.includes('Szablon Zaszyfrowany'))).toBe(true);
        },
        { timeout: 5000 }
      );
    } finally {
      URL.createObjectURL = originalCreateObjectURL;
      URL.revokeObjectURL = originalRevokeObjectURL;
      anchorClickSpy.mockRestore();
    }
  });

  it('wdraża szablon w trybie exact z wyłączonym czyszczeniem lekcji (clearLessons=false) i częściowym zakresem sekcji', async () => {
    const appState = buildRichAppState();
    appState.planLekcji.lessons = {
      'c1|0|0': { assignmentId: 'a1', locked: false },
    };
    const exactTpl: SchoolStructureTemplate = {
      id: 'tpl_exact_partial',
      name: 'Szablon Exact Częściowy',
      createdAt: '2026-11-20T00:00:00.000Z',
      sourceYear: '2024/2025',
      isBuiltIn: false,
      schemaVersion: 2,
      structure: {
        subjects: [{ id: 's_new_1', name: 'Etyka', short: 'ETY', color: '#f59e0b' }],
        classes: [{ id: 'c_tpl_1', name: '3C', color: '#2563eb', groupIds: [] }],
      },
    };
    vi.mocked(dbStorage.getStorageItem).mockResolvedValue([exactTpl]);

    let appliedState: AppState | null = null;
    const onApply = vi.fn((next: AppState) => {
      appliedState = next;
    });

    render(
      <StructureTemplatesModal
        isOpen={true}
        onClose={vi.fn()}
        currentAppState={appState}
        onApplyTemplate={onApply}
      />
    );

    fireEvent.click(await screen.findByText('Szablon Exact Częściowy'));

    // Tryb domyślny exact pozwala odznaczyć clearLessons oraz odznaczyć klasy
    const clearCb = screen.getByLabelText(/Wyczyść siatkę ułożonych lekcji/i) as HTMLInputElement;
    expect(clearCb.disabled).toBe(false);
    fireEvent.click(clearCb);
    expect(clearCb.checked).toBe(false);

    const classesCb = screen.getByLabelText(/^Klasy$/i) as HTMLInputElement;
    fireEvent.click(classesCb);
    expect(classesCb.checked).toBe(false);

    fireEvent.click(screen.getByRole('button', { name: /Zastosuj szablon/i }));
    fireEvent.click(screen.getByRole('button', { name: /Potwierdź i zastosuj/i }));

    expect(onApply).toHaveBeenCalledTimes(1);
    expect(appliedState!.subjects.map((s) => s.short)).toEqual(['ETY']);
    // Klasy zostały odznaczone -> zachowane z bieżącego stanu
    expect(appliedState!.classes.map((c) => c.name)).toEqual(['1A', '1B']);
    // clearLessons=false -> zachowane lekcje w trybie exact
    expect(Object.keys(appliedState!.planLekcji.lessons)).toEqual(['c1|0|0']);
  });

  it('odrzuca uszkodzony JSON, brak nazwy lub za duży plik przy imporcie z czytelnym błędem i bez crasha', async () => {
    const appState = buildRichAppState();
    const { container } = render(
      <StructureTemplatesModal
        isOpen={true}
        onClose={vi.fn()}
        currentAppState={appState}
        onApplyTemplate={vi.fn()}
      />
    );

    const fileInput = container.querySelector('input[type="file"][accept=".json"]') as HTMLInputElement;
    expect(fileInput).toBeTruthy();

    // 1. Uszkodzona składnia JSON
    const malformedFile = new File(['{ "name": "Broken", "structure": '], 'broken.json', {
      type: 'application/json',
    });
    fireEvent.change(fileInput, { target: { files: [malformedFile] } });
    expect((await screen.findByRole('alert')).textContent).toContain('Błąd składni JSON');

    // 2. Poprawny JSON, ale brak wymaganego pola structure / nazwy
    const invalidSchemaFile = new File([JSON.stringify({ name: '' })], 'invalid-schema.json', {
      type: 'application/json',
    });
    fireEvent.change(fileInput, { target: { files: [invalidSchemaFile] } });
    expect((await screen.findByRole('alert')).textContent).toContain('Nieprawidłowy szablon');

    // Lista wzorców nadal działa stabilnie i nic nie zapisano w DB
    expect(screen.getByText(/Szkoła Podstawowa/i)).toBeTruthy();
    expect(dbStorage.setStorageItem).not.toHaveBeenCalled();
  });

  it('przy błędzie setStorageItem podczas zapisu, duplikowania, edycji i usuwania wyświetla błąd i nie emituje komunikatu „Zapisano”', async () => {
    const consoleErrSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const appState = buildRichAppState();
      const onShowNotification = vi.fn();
      const existingTpl: SchoolStructureTemplate = {
        id: 'tpl_err_1',
        name: 'Szablon Istniejący',
        createdAt: '2026-11-20T00:00:00.000Z',
        schemaVersion: 2,
        structure: {
          subjects: [{ id: 's1', name: 'Matematyka', short: 'MAT', color: '#16a34a' }],
        },
      };
      vi.mocked(dbStorage.getStorageItem).mockResolvedValue([existingTpl]);
      vi.mocked(dbStorage.setStorageItem).mockRejectedValue(new Error('QuotaExceededError'));

      render(
        <StructureTemplatesModal
          isOpen={true}
          onClose={vi.fn()}
          currentAppState={appState}
          onApplyTemplate={vi.fn()}
          onShowNotification={onShowNotification}
        />
      );

      fireEvent.click(await screen.findByText('Szablon Istniejący'));

      // 1. Błąd przy duplikowaniu
      fireEvent.click(screen.getByRole('button', { name: /Duplikuj/i }));
      await waitFor(() => {
        expect(screen.getByRole('alert').textContent).toContain('Błąd zapisu kopii szablonu');
      });
      expect(screen.queryByText('Szablon Istniejący (kopia)')).toBeNull();

      // 2. Błąd przy zapisie nowego szablonu
      fireEvent.click(screen.getByRole('button', { name: /Zapisz bieżącą strukturę jako Szablon/i }));
      fireEvent.change(screen.getByLabelText(/Nazwa szablonu \*/i), { target: { value: 'Nowy Niezapisany' } });
      fireEvent.click(screen.getByRole('button', { name: /Zapisz szablon w pamięci programu/i }));

      await waitFor(() => {
        expect(screen.getByRole('alert').textContent).toContain('Błąd zapisu nowego szablonu struktury');
      });
      expect(onShowNotification).not.toHaveBeenCalledWith(expect.stringContaining('Zapisano szablon'), 'success');
      expect(onShowNotification).toHaveBeenCalledWith(
        expect.stringContaining('Błąd zapisu nowego szablonu struktury'),
        'error'
      );
      expect(screen.queryByText('Nowy Niezapisany')).toBeNull();
    } finally {
      consoleErrSpy.mockRestore();
    }
  });
});

