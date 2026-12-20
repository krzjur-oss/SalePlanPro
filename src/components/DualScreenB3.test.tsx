import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, fireEvent, act } from '@testing-library/react';
import type { DualScreenMessage } from '../services/dualScreenService';
import type { AppState, PlanLekcjiState } from '../types';
import { evaluatePoolSlotAvailability } from '../utils/dualScreenCommands';
import { DualScreenMessageSchema } from '../utils/validationSchemas';

const sent: Array<DualScreenMessage<unknown>> = [];
let listeners: Array<(m: DualScreenMessage<unknown>) => void> = [];
let mockAcquireLockImpl: ((onResult: (acquired: boolean) => void) => () => void) | null = null;
const sendFocusChangeMock = vi.fn();

vi.mock('../services/dbStorage', () => ({
  STORAGE_KEYS: {
    APP_STATE: 'appState',
    SCHED_DATA: 'schedData',
    PLAN_VARIANTS: 'planVariants',
  },
  getStorageItemSync: () => null,
}));

vi.mock('../services/confirmDialog', () => ({
  requestConfirm: vi.fn(() => Promise.resolve(false)),
  requestAlert: vi.fn(() => Promise.resolve()),
}));

vi.mock('../services/dualScreenService', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../services/dualScreenService')>();
  return {
    ...actual,
    dualScreenService: {
      sendMessage: (msg: DualScreenMessage<unknown>) => {
        sent.push(msg);
      },
      subscribe: (cb: (m: DualScreenMessage<unknown>) => void) => {
        listeners.push(cb);
        return () => {
          listeners = listeners.filter((l) => l !== cb);
        };
      },
      isCompanionInstance: () => true,
      isCompanionWindowActive: () => false,
      sendFocusChange: (...args: [string, string]) => {
        sendFocusChangeMock(...args);
      },
    },
    acquireCompanionInstanceLock: (onResult: (acquired: boolean) => void) => {
      if (mockAcquireLockImpl) {
        return mockAcquireLockImpl(onResult);
      }
      return actual.acquireCompanionInstanceLock(onResult);
    },
  };
});

import { DUAL_SCREEN_PRESETS, acquireCompanionInstanceLock } from '../services/dualScreenService';
import DualScreen2PlanKlas from './DualScreen2PlanKlas';
import CompanionWindowView from './CompanionWindowView';

function makePlanState(overrides?: Partial<PlanLekcjiState>): PlanLekcjiState {
  return {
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
      { id: 't3', first: 'Piotr', last: 'Zieliński', abbr: 'PZ', color: '#7c3aed', availability: ['0-1'] },
    ],
    subjects: [
      { id: 's1', name: 'Matematyka', short: 'MAT', color: '#2563eb' },
      { id: 's2', name: 'Język polski', short: 'POL', color: '#16a34a' },
      { id: 's3', name: 'Historia', short: 'HIS', color: '#f59e0b' },
    ],
    rooms: [
      { id: 'r1', name: '101', capacity: 30, type: 'ogólna' },
      { id: 'r2', name: '102', capacity: 30, type: 'ogólna' },
    ],
    assignments: [
      { id: 'a1', classId: 'c1', subjectId: 's1', teacherId: 't1', roomId: 'r1', hoursPerWeek: 2, groupId: null },
      { id: 'a2', classId: 'c1', subjectId: 's2', teacherId: 't2', roomId: 'r2', hoursPerWeek: 2, groupId: null },
      { id: 'a3', classId: 'c2', subjectId: 's1', teacherId: 't1', roomId: 'r2', hoursPerWeek: 1, groupId: null },
      { id: 'a4', classId: 'c2', subjectId: 's2', teacherId: 't2', roomId: 'r1', hoursPerWeek: 1, groupId: null },
      { id: 'a5', classId: 'c1', subjectId: 's3', teacherId: 't3', roomId: 'r2', hoursPerWeek: 1, groupId: null },
    ],
    lessons: {},
    specialStudents: [],
    specialAssignments: [],
    specialLessons: {},
    substitutions: [],
    ...(overrides || {}),
  } as unknown as PlanLekcjiState;
}

function makeAppState(planOverrides?: Partial<PlanLekcjiState>): AppState {
  return {
    settings: { schoolName: 'SP Test', year: '2026/2027' },
    planLekcji: makePlanState(planOverrides),
    dyzury: { harmonogram: {} },
  } as unknown as AppState;
}

describe('ETAP B3 — presety układów, wspólny fokus, kolorowanie konfliktów i ochrona instancji', () => {
  const originalLocks = Object.getOwnPropertyDescriptor(navigator, 'locks');

  beforeEach(() => {
    localStorage.clear();
    sent.length = 0;
    listeners = [];
    mockAcquireLockImpl = null;
    sendFocusChangeMock.mockClear();
  });

  afterEach(() => {
    if (originalLocks) {
      Object.defineProperty(navigator, 'locks', originalLocks);
    } else {
      Reflect.deleteProperty(navigator as unknown as Record<string, unknown>, 'locks');
    }
  });

  it('evaluatePoolSlotAvailability zwraca poprawne statusy free, class_busy, teacher_busy, room_busy i unavailable', () => {
    const plan = makePlanState({
      lessons: {
        // Klasa 1A zajęta przez inny przedmiot (a2) -> class_busy
        'c1|0|0': { assignmentId: 'a2', locked: false },
        // Klasa 1B ma nauczyciela t1 w innej sali (r2) -> teacher_busy dla a1
        'c2|0|1': { assignmentId: 'a3', locked: false },
        // Klasa 1B ma innego nauczyciela (t2) w sali r1 -> room_busy dla a1
        'c2|0|2': { assignmentId: 'a4', locked: false },
      },
    });

    expect(evaluatePoolSlotAvailability(plan, 'a1', 'c1', 0, 0)).toBe('class_busy');
    expect(evaluatePoolSlotAvailability(plan, 'a1', 'c1', 0, 1)).toBe('teacher_busy');
    expect(evaluatePoolSlotAvailability(plan, 'a1', 'c1', 0, 2)).toBe('room_busy');
    expect(evaluatePoolSlotAvailability(plan, 'a1', 'c1', 0, 3)).toBe('free');

    // Nauczyciel t3 jest dostępny wyłącznie w '0-1' (poniedziałek, 1. lekcja -> hourIdx 0)
    expect(evaluatePoolSlotAvailability(plan, 'a5', 'c1', 0, 3)).toBe('unavailable');
    expect(evaluatePoolSlotAvailability(plan, 'a5', 'c1', 1, 0)).toBe('unavailable');
  });

  it('DualScreenMessageSchema akceptuje poprawne FOCUS_CHANGE i APPLY_PRESET oraz odrzuca niepoprawne wartości', () => {
    expect(
      DualScreenMessageSchema.safeParse({
        type: 'FOCUS_CHANGE',
        payload: { kind: 'class', id: 'c1' },
        timestamp: Date.now(),
      }).success
    ).toBe(true);

    expect(
      DualScreenMessageSchema.safeParse({
        type: 'FOCUS_CHANGE',
        payload: { kind: 'invalid_kind', id: 'c1' },
        timestamp: Date.now(),
      }).success
    ).toBe(false);

    expect(
      DualScreenMessageSchema.safeParse({
        type: 'APPLY_PRESET',
        payload: { presetId: 'ukladanie', companionTab: 'rooms_matrix', followMaster: false },
        timestamp: Date.now(),
      }).success
    ).toBe(true);

    expect(
      DualScreenMessageSchema.safeParse({
        type: 'APPLY_PRESET',
        payload: { presetId: 'nieznany_preset' },
        timestamp: Date.now(),
      }).success
    ).toBe(false);
  });

  it('DUAL_SCREEN_PRESETS zawiera dokładnie wszystkie 5 wymaganych presetów układów', () => {
    const ids = DUAL_SCREEN_PRESETS.map((p) => p.id);
    expect(ids).toEqual(['ukladanie', 'plan_sal', 'dyzury', 'prezentacja', 'swobodny']);
  });

  it('acquireCompanionInstanceLock obsługuje brak Web Locks API, przyznanie blokady i wykrycie duplikatu', async () => {
    const cbFallback = vi.fn();
    Object.defineProperty(navigator, 'locks', { value: undefined, configurable: true });
    const releaseFallback = acquireCompanionInstanceLock(cbFallback);
    expect(cbFallback).toHaveBeenCalledWith(true);
    releaseFallback();

    const cbGranted = vi.fn();
    const requestGranted = vi.fn(
      (_name: string, _opts: LockOptions, handler: (lock: Lock | null) => Promise<void>) =>
        handler({ name: 'test', mode: 'exclusive' } as Lock)
    );
    Object.defineProperty(navigator, 'locks', {
      value: { request: requestGranted },
      configurable: true,
    });
    const releaseGranted = acquireCompanionInstanceLock(cbGranted);
    await Promise.resolve();
    expect(cbGranted).toHaveBeenCalledWith(true);
    releaseGranted();

    const cbDuplicate = vi.fn();
    const requestDuplicate = vi.fn(
      (_name: string, _opts: LockOptions, handler: (lock: Lock | null) => Promise<void>) =>
        handler(null)
    );
    Object.defineProperty(navigator, 'locks', {
      value: { request: requestDuplicate },
      configurable: true,
    });
    const releaseDuplicate = acquireCompanionInstanceLock(cbDuplicate);
    await Promise.resolve();
    expect(cbDuplicate).toHaveBeenCalledWith(false);
    releaseDuplicate();
  });

  it('DualScreen2PlanKlas koloruje sloty przed kliknięciem, pokazuje legendę, podkreśla focusedTarget i wysyła FOCUS_CHANGE po kliknięciu klasy', async () => {
    const state = makeAppState({
      lessons: {
        'c1|0|0': { assignmentId: 'a2', locked: false },
        'c2|0|1': { assignmentId: 'a3', locked: false },
        'c2|0|2': { assignmentId: 'a4', locked: false },
      },
    });

    const { container, getByTestId, getByText } = render(
      <DualScreen2PlanKlas
        appState={state}
        schedData={{}}
        onUpdateLessons={vi.fn()}
        focusedTarget={{ kind: 'class', id: 'c1' }}
      />
    );

    const focusedRow = container.querySelector('[data-focus-class-id="c1"]');
    expect(focusedRow?.className).toContain('ring-indigo-500');

    // Kliknięcie nazwy klasy wysyła FOCUS_CHANGE
    fireEvent.click(getByText('1B'));
    expect(sendFocusChangeMock).toHaveBeenCalledWith('class', 'c2');

    // Wybór lekcji z puli pokazuje legendę oraz statusy dostępności na komórkach klasy 1A
    await act(async () => {
      listeners.slice().forEach((l) =>
        l({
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
        })
      );
    });

    expect(getByTestId('pool-conflict-legend')).toBeDefined();
    expect(container.querySelector('[data-focus-lesson-key="c1|0|0"]')?.getAttribute('data-slot-status')).toBe('class_busy');
    expect(container.querySelector('[data-focus-lesson-key="c1|0|1"]')?.getAttribute('data-slot-status')).toBe('teacher_busy');
    expect(container.querySelector('[data-focus-lesson-key="c1|0|2"]')?.getAttribute('data-slot-status')).toBe('room_busy');
    expect(container.querySelector('[data-focus-lesson-key="c1|0|3"]')?.getAttribute('data-slot-status')).toBe('free');
  });

  it('CompanionWindowView włącza tryb tylko do odczytu bez połączenia, ostrzega o duplikacie i reaguje na APPLY_PRESET', async () => {
    mockAcquireLockImpl = (onResult) => {
      onResult(false);
      return () => {};
    };

    const { getByTestId, queryByTestId, container } = render(
      <CompanionWindowView initialAppState={makeAppState()} initialSchedData={{}} />
    );

    // Brak blokady -> baner ostrzegawczy o drugiej instancji Ekranu 2
    expect(getByTestId('companion-duplicate-banner')).toBeDefined();

    // Przed HANDSHAKE_ACK okno jest w trybie tylko do odczytu
    expect(getByTestId('companion-readonly-banner')).toBeDefined();
    const mainEl = container.querySelector('main');
    expect(mainEl?.getAttribute('data-readonly')).toBe('true');

    // Po nawiązaniu połączenia tryb edycyjny zostaje odblokowany
    await act(async () => {
      listeners.slice().forEach((l) =>
        l({
          type: 'HANDSHAKE_ACK',
          rev: 1,
          timestamp: Date.now(),
          payload: {
            appState: makeAppState(),
            schedData: {},
            planVariants: [],
            currentTab: 'plan_klas',
          },
        })
      );
    });

    expect(queryByTestId('companion-readonly-banner')).toBeNull();
    expect(mainEl?.getAttribute('data-readonly')).toBe('false');

    // APPLY_PRESET ustawia followMaster oraz docelową zakładkę na Ekranie 2
    await act(async () => {
      listeners.slice().forEach((l) =>
        l({
          type: 'APPLY_PRESET',
          rev: 2,
          timestamp: Date.now() + 10,
          payload: {
            presetId: 'plan_sal',
            companionTab: 'rooms_matrix',
            followMaster: false,
          },
        })
      );
    });

    expect(localStorage.getItem('saleplan_companion_follow_master')).toBe('false');
  });
});
