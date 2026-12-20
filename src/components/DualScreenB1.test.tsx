import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, fireEvent, act, waitFor } from '@testing-library/react';
import type { DualScreenMessage } from '../services/dualScreenService';
import type { AppState } from '../types';
import { DualScreenMessageSchema } from '../utils/validationSchemas';
import { runPlanGenerationAlgorithm, type PlanGeneratorOptions } from './PlanGenerator';

const sent: Array<DualScreenMessage<unknown>> = [];
let listeners: Array<(m: DualScreenMessage<unknown>) => void> = [];
const mockRequestConfirm = vi.fn<(...args: unknown[]) => Promise<boolean>>();

vi.mock('../services/confirmDialog', () => ({
  requestConfirm: (...args: unknown[]) => mockRequestConfirm(...args),
  requestAlert: vi.fn(() => Promise.resolve()),
}));

vi.mock('../services/dualScreenService', () => ({
  FORCE_DUAL_SCREEN_KEY: 'saleplan_force_dual_screen',
  dualScreenService: {
    sendMessage: (msg: DualScreenMessage<unknown>) => {
      sent.push(msg);
    },
    subscribe: (cb: (m: DualScreenMessage<unknown>) => void) => {
      listeners.push(cb);
      return () => {
        listeners = listeners.filter(l => l !== cb);
      };
    },
    isCompanionWindowActive: () => false,
    isCompanionInstance: () => true,
    sendFocusChange: vi.fn(),
  },
}));

import DualScreen2PlanKlas from './DualScreen2PlanKlas';
import PlanKlas from './PlanKlas';

function createTestState(overrides?: Partial<AppState['planLekcji']>): AppState {
  return {
    settings: {
      schoolName: 'SP Test',
      year: '2026/2027',
    },
    planLekcji: {
      meta: { schoolName: 'SP Test', year: '2026/2027' },
      hours: [
        { num: 1, start: '08:00', end: '08:45' },
        { num: 2, start: '08:55', end: '09:40' },
        { num: 3, start: '09:50', end: '10:35' },
        { num: 4, start: '10:50', end: '11:35' },
      ],
      classes: [
        { id: 'c1', name: '1A', color: '#2563eb' },
        { id: 'c2', name: '1B', color: '#16a34a' },
      ],
      groups: [],
      teachers: [
        { id: 't1', first: 'Jan', last: 'Kowalski', abbr: 'JK', color: '#2563eb', availability: [] },
        { id: 't2', first: 'Anna', last: 'Nowak', abbr: 'AN', color: '#dc2626', availability: [] },
      ],
      subjects: [
        { id: 's1', name: 'Matematyka', short: 'MAT', color: '#2563eb' },
        { id: 's2', name: 'Język polski', short: 'POL', color: '#16a34a' },
      ],
      rooms: [
        { id: 'r1', name: '101', capacity: 30, type: 'ogólna' },
        { id: 'r2', name: '102', capacity: 30, type: 'ogólna' },
      ],
      assignments: [
        { id: 'a1', classId: 'c1', subjectId: 's1', teacherId: 't1', roomId: 'r1', hoursPerWeek: 2, groupId: null },
        { id: 'a2', classId: 'c1', subjectId: 's2', teacherId: 't2', roomId: 'r2', hoursPerWeek: 2, groupId: null },
        { id: 'a3', classId: 'c2', subjectId: 's1', teacherId: 't1', roomId: 'r1', hoursPerWeek: 1, groupId: null },
      ],
      lessons: {},
      specialStudents: [],
      specialAssignments: [],
      specialLessons: {},
      substitutions: [],
      ...(overrides || {}),
    },
  } as unknown as AppState;
}

const defaultGenOptions: PlanGeneratorOptions = {
  maxGapsPerTeacher: 2,
  obeyAvailability: true,
  avoidExtremes: false,
  avoidExtremesSubjectIds: [],
  noStudentGaps: true,
  allowDoubleBlocks: false,
  includeSpecialNI: false,
  limitComputerLabs: false,
  customComputerLabsCount: 0,
  minAvailableSubstitutionTeachersPerSlot: 0,
  forceOptionalToExtremes: false,
  optionalSubjectIds: [],
};

describe('ETAP B1 — jeden widok Ekranu 1, jeden generator i walidacja konfliktów na Ekranie 2', () => {
  beforeEach(() => {
    localStorage.clear();
    sent.length = 0;
    listeners = [];
    mockRequestConfirm.mockReset();
    mockRequestConfirm.mockResolvedValue(false);
  });

  it('runPlanGenerationAlgorithm daje identyczny wynik w trybie 1 ekranu i 2 ekranów', () => {
    const state = createTestState();

    localStorage.removeItem('saleplan_force_dual_screen');
    const singleScreenResult = runPlanGenerationAlgorithm(state, defaultGenOptions);

    localStorage.setItem('saleplan_force_dual_screen', 'true');
    const dualScreenResult = runPlanGenerationAlgorithm(state, defaultGenOptions);

    expect(dualScreenResult.placedRegular).toBe(singleScreenResult.placedRegular);
    expect(dualScreenResult.placedSpecial).toBe(singleScreenResult.placedSpecial);
    expect(dualScreenResult.updatedLessons).toEqual(singleScreenResult.updatedLessons);
    expect(dualScreenResult.updatedSpecialLessons).toEqual(singleScreenResult.updatedSpecialLessons);
    expect(dualScreenResult.conflicts).toEqual(singleScreenResult.conflicts);
  });

  it('DualScreen2PlanKlas nie nadpisuje istniejącej lekcji bez potwierdzenia użytkownika', async () => {
    const state = createTestState({
      lessons: {
        'c1|0|0': { assignmentId: 'a2', locked: false },
      },
    });
    const onUpdateLessons = vi.fn();

    const { container } = render(
      <DualScreen2PlanKlas appState={state} schedData={{}} onUpdateLessons={onUpdateLessons} />
    );

    await act(async () => {
      listeners.slice().forEach(l => l({
        type: 'SELECT_LESSON_POOL',
        timestamp: Date.now(),
        payload: {
          assignmentId: 'a1',
          classId: 'c1',
          className: '1A',
          subjectId: 's1',
          subjectName: 'Matematyka',
          subjectShort: 'MAT',
          subjectColor: '#2563eb',
          teacherAbbr: 'JK',
        },
      }));
    });

    const firstCell = container.querySelector('tbody tr:first-child td:nth-child(2)');
    expect(firstCell).not.toBeNull();

    // Odrzucenie nadpisania
    mockRequestConfirm.mockResolvedValueOnce(false);
    fireEvent.click(firstCell!);
    await waitFor(() => {
      expect(mockRequestConfirm).toHaveBeenCalledTimes(1);
    });
    expect(onUpdateLessons).not.toHaveBeenCalled();

    // Potwierdzenie nadpisania (brak innych kolizji)
    mockRequestConfirm.mockResolvedValueOnce(true);
    fireEvent.click(firstCell!);
    await waitFor(() => {
      expect(onUpdateLessons).toHaveBeenCalledTimes(1);
    });
    expect(onUpdateLessons).toHaveBeenCalledWith({
      'c1|0|0': { assignmentId: 'a1', locked: false },
    });
    // Brak podwójnego wysyłania UPDATE_LESSONS bezpośrednio z DualScreen2PlanKlas
    expect(sent.filter(m => m.type === 'UPDATE_LESSONS')).toHaveLength(0);
  });

  it('DualScreen2PlanKlas wykrywa kolizję nauczyciela/sali przez detectConflicts i blokuje zapis przy anulowaniu', async () => {
    const state = createTestState({
      lessons: {
        // Klasa 1B zajmuje nauczyciela t1 i salę r1 w poniedziałek na 1. lekcji
        'c2|0|0': { assignmentId: 'a3', locked: false },
      },
    });
    const onUpdateLessons = vi.fn();

    const { container, getByRole } = render(
      <DualScreen2PlanKlas appState={state} schedData={{}} onUpdateLessons={onUpdateLessons} />
    );

    const cell1A00 = container.querySelector('tbody tr:first-child td:nth-child(2)');
    expect(cell1A00).not.toBeNull();

    // Otwórz modal szybkiego dodawania dla pustej komórki 1A (poniedziałek, 1. lekcja)
    fireEvent.click(cell1A00!);
    const matBtn = getByRole('button', { name: /Matematyka/i });

    // Anuluj wstawienie konfliktowej lekcji
    mockRequestConfirm.mockResolvedValueOnce(false);
    fireEvent.click(matBtn);
    await waitFor(() => {
      expect(mockRequestConfirm).toHaveBeenCalledTimes(1);
    });
    const firstArg = mockRequestConfirm.mock.calls[0][0] as { title?: string; message?: string };
    expect(firstArg.title).toMatch(/kolizj/i);
    expect(firstArg.message).toMatch(/Kowalski|JK|101/);
    expect(onUpdateLessons).not.toHaveBeenCalled();

    // Potwierdzenie mimo konfliktu zapisuje lekcję (poprawnie używa asg.id)
    fireEvent.click(cell1A00!);
    mockRequestConfirm.mockResolvedValueOnce(true);
    fireEvent.click(getByRole('button', { name: /Matematyka/i }));
    await waitFor(() => {
      expect(onUpdateLessons).toHaveBeenCalledTimes(1);
    });
    expect(onUpdateLessons).toHaveBeenCalledWith({
      'c2|0|0': { assignmentId: 'a3', locked: false },
      'c1|0|0': { assignmentId: 'a1', locked: false },
    });
  });

  it('PlanKlas w trybie 2 ekranów pokazuje panel puli, przycisk PlanGenerator i wysyła SELECT_LESSON_POOL', () => {
    const state = createTestState();
    const { container, getByRole, getByText } = render(
      <PlanKlas
        appState={state}
        onChangeAppState={vi.fn()}
        onTransfer={vi.fn()}
        isCompanionActive={true}
      />
    );

    expect(container.querySelector('#plan-klas-dual-screen-pool-panel')).not.toBeNull();
    expect(getByRole('button', { name: /Generuj plan \(PlanGenerator\)/i })).toBeDefined();

    // Kliknięcie karty przydziału w skrytce wysyła SELECT_LESSON_POOL do Ekranu 2
    fireEvent.click(getByText('Matematyka'));
    const poolMsg = sent.find(m => m.type === 'SELECT_LESSON_POOL');
    expect(poolMsg).toBeDefined();
    expect((poolMsg?.payload as { assignmentId?: string })?.assignmentId).toBe('a1');
  });

  it('schemat DualScreenMessageSchema odrzuca martwe typy UPDATE_ASSIGNMENTS i CLEAR_ROOM_SCHEDULE', () => {
    expect(
      DualScreenMessageSchema.safeParse({ type: 'UPDATE_ASSIGNMENTS', timestamp: Date.now() }).success
    ).toBe(false);
    expect(
      DualScreenMessageSchema.safeParse({ type: 'CLEAR_ROOM_SCHEDULE', timestamp: Date.now() }).success
    ).toBe(false);
    expect(
      DualScreenMessageSchema.safeParse({
        type: 'SELECT_LESSON_POOL',
        payload: { assignmentId: 'a1', classId: 'c1' },
        timestamp: Date.now(),
      }).success
    ).toBe(true);
    expect(
      DualScreenMessageSchema.safeParse({
        type: 'PLAN_KLAS_HIGHLIGHT',
        payload: { dayIdx: 0, hourIdx: 0, classId: 'c1' },
        timestamp: Date.now(),
      }).success
    ).toBe(true);
  });
});
