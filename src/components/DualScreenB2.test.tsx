import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, act, fireEvent } from '@testing-library/react';
import type { DualScreenMessage } from '../services/dualScreenService';
import type { AppState, Lesson } from '../types';
import {
  applyRecordDiff,
  DEV_DIFF_WARN_BYTES,
  diffRecordKeys,
  estimateMessageBytes,
  hasOtherAppStateChanges,
} from '../utils/dualScreenDiff';
import { executeDualScreenCommand } from '../utils/dualScreenCommands';
import { DualScreenMessageSchema } from '../utils/validationSchemas';

const sent: Array<DualScreenMessage<unknown>> = [];
let listeners: Array<(m: DualScreenMessage<unknown>) => void> = [];

vi.mock('../services/dbStorage', () => ({
  STORAGE_KEYS: {
    APP_STATE: 'appState',
    SCHED_DATA: 'schedData',
    PLAN_VARIANTS: 'planVariants',
  },
  getStorageItemSync: () => null,
}));

vi.mock('../services/dualScreenService', () => ({
  DUAL_SCREEN_SCHEMA_VERSION: 1,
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
    isCompanionInstance: () => true,
    sendFocusChange: vi.fn(),
  },
  acquireCompanionInstanceLock: (onResult: (acquired: boolean) => void) => {
    onResult(true);
    return () => {};
  },
}));

vi.mock('./DualScreen2PlanKlas', () => ({
  default: ({
    appState,
    onCommand,
  }: {
    appState: AppState;
    onCommand?: (cmd: {
      action: 'PLACE_LESSON';
      classId: string;
      dayIdx: number;
      hourIdx: number;
      assignmentId: string;
    }) => void;
  }) => (
    <div>
      <span data-testid="lessons-count">{Object.keys(appState.planLekcji.lessons || {}).length}</span>
      <button
        data-testid="send-cmd-btn"
        onClick={() =>
          onCommand?.({
            action: 'PLACE_LESSON',
            classId: 'c1',
            dayIdx: 0,
            hourIdx: 0,
            assignmentId: 'a1',
          })
        }
      >
        Wyślij komendę
      </button>
    </div>
  ),
}));

import CompanionWindowView from './CompanionWindowView';

function makeAppState(lessons: Record<string, Lesson> = {}): AppState {
  return {
    planLekcji: {
      meta: { schoolName: 'SP Test', year: '2026/2027' },
      hours: [
        { num: 1, start: '08:00', end: '08:45' },
        { num: 2, start: '08:55', end: '09:40' },
      ],
      classes: [
        { id: 'c1', name: '1A', color: '#2563eb' },
        { id: 'c2', name: '1B', color: '#16a34a' },
      ],
      groups: [],
      teachers: [
        { id: 't1', first: 'Jan', last: 'Kowalski', abbr: 'JK', color: '#2563eb', availability: [] },
      ],
      subjects: [
        { id: 's1', name: 'Matematyka', short: 'MAT', color: '#2563eb' },
      ],
      rooms: [
        { id: 'r1', name: '101', capacity: 30, type: 'ogólna' },
        { id: 'r2', name: '102', capacity: 30, type: 'ogólna' },
      ],
      assignments: [
        { id: 'a1', classId: 'c1', subjectId: 's1', teacherId: 't1', roomId: 'r1', hoursPerWeek: 2, groupId: null },
        { id: 'a2', classId: 'c2', subjectId: 's1', teacherId: 't1', roomId: 'r1', hoursPerWeek: 2, groupId: null },
      ],
      lessons,
      specialStudents: [],
      specialAssignments: [],
      specialLessons: {},
      substitutions: [],
    },
  } as unknown as AppState;
}

describe('ETAP B2 — protokół różnicowy, rewizje baseRev, COMMAND i ścisłe schematy Zod', () => {
  beforeEach(() => {
    localStorage.clear();
    sent.length = 0;
    listeners = [];
  });

  it('diffRecordKeys / applyRecordDiff obsługuje dodanie, zmianę i usunięcie kluczy oraz utrzymuje komunikat < 5 KB', () => {
    const prev: Record<string, Lesson> = {};
    for (let i = 0; i < 200; i++) {
      prev[`c${i % 10}|${i % 5}|${i % 4}`] = { assignmentId: 'a1', locked: false };
    }
    const next: Record<string, Lesson> = {
      ...prev,
      'c1|0|0': { assignmentId: 'a2', locked: true },
      'c1|0|1': { assignmentId: 'a1', locked: false },
    };
    delete next['c0|0|0'];

    expect(diffRecordKeys(prev, prev)).toBeNull();

    const diff = diffRecordKeys(prev, next);
    expect(diff).not.toBeNull();
    expect(diff!.set).toEqual({
      'c1|0|0': { assignmentId: 'a2', locked: true },
      'c1|0|1': { assignmentId: 'a1', locked: false },
    });
    expect(diff!.deleted).toEqual(['c0|0|0']);
    expect(applyRecordDiff(prev, diff!)).toEqual(next);

    const msg = {
      type: 'UPDATE_LESSONS',
      payload: { diff },
      baseRev: 10,
      rev: 11,
      timestamp: Date.now(),
    };
    expect(estimateMessageBytes(msg)).toBeLessThan(DEV_DIFF_WARN_BYTES);

    // hasOtherAppStateChanges ignoruje wyłącznie zmiany w lessons i dyzury
    const stateA = makeAppState(prev) as unknown as Record<string, unknown>;
    const stateB = makeAppState(next) as unknown as Record<string, unknown>;
    expect(hasOtherAppStateChanges(stateA, stateB)).toBe(false);
    const stateC = { ...stateA, school: { name: 'Inna' } };
    expect(hasOtherAppStateChanges(stateA, stateC)).toBe(true);
  });

  it('executeDualScreenCommand waliduje konflikty, nadpisania, usuwanie lekcji i przypisanie sali', () => {
    const base = makeAppState({
      'c2|0|0': { assignmentId: 'a2', locked: false },
    });

    // Kolizja nauczyciela i sali na c1|0|0 bez allowConflict -> odrzucone
    const conflictRes = executeDualScreenCommand(base, {
      commandId: 'cmd1',
      action: 'PLACE_LESSON',
      classId: 'c1',
      dayIdx: 0,
      hourIdx: 0,
      assignmentId: 'a1',
    });
    expect(conflictRes.ok).toBe(false);
    expect(conflictRes.error).toMatch(/Kowalski|JK|101/);

    // Brak kolizji na c1|0|1 -> zaakceptowane
    const okRes = executeDualScreenCommand(base, {
      commandId: 'cmd2',
      action: 'PLACE_LESSON',
      classId: 'c1',
      dayIdx: 0,
      hourIdx: 1,
      assignmentId: 'a1',
    });
    expect(okRes.ok).toBe(true);
    expect(okRes.nextAppState?.planLekcji.lessons['c1|0|1']).toEqual({
      assignmentId: 'a1',
      locked: false,
    });

    // Próba nadpisania zajętego slotu bez allowOverwrite -> odrzucona
    const overwriteDenied = executeDualScreenCommand(base, {
      commandId: 'cmd3',
      action: 'PLACE_LESSON',
      classId: 'c2',
      dayIdx: 0,
      hourIdx: 0,
      assignmentId: 'a1',
    });
    expect(overwriteDenied.ok).toBe(false);

    // Usunięcie lekcji
    const removeRes = executeDualScreenCommand(base, {
      commandId: 'cmd4',
      action: 'REMOVE_LESSON',
      cellKey: 'c2|0|0',
    });
    expect(removeRes.ok).toBe(true);
    expect(removeRes.nextAppState?.planLekcji.lessons['c2|0|0']).toBeUndefined();

    // Przypisanie sali (poprawne i błędne)
    const roomOk = executeDualScreenCommand(base, {
      commandId: 'cmd5',
      action: 'ASSIGN_ROOM',
      classId: 'c2',
      dayIdx: 0,
      hourIdx: 0,
      roomId: 'r2',
      roomName: '102',
    });
    expect(roomOk.ok).toBe(true);
    expect(roomOk.nextAppState?.planLekcji.assignments.find(a => a.id === 'a2')?.roomId).toBe('r2');

    const roomMissing = executeDualScreenCommand(base, {
      commandId: 'cmd6',
      action: 'ASSIGN_ROOM',
      classId: 'c2',
      dayIdx: 0,
      hourIdx: 0,
      roomId: 'r999',
    });
    expect(roomMissing.ok).toBe(false);
  });

  it('DualScreenMessageSchema waliduje konkretne payloady i limit rozmiaru', () => {
    expect(
      DualScreenMessageSchema.safeParse({
        type: 'UPDATE_LESSONS',
        payload: { diff: { set: { 'c1|0|0': { assignmentId: 'a1', locked: false } }, deleted: [] } },
        baseRev: 1,
        rev: 2,
        timestamp: Date.now(),
      }).success
    ).toBe(true);

    expect(
      DualScreenMessageSchema.safeParse({
        type: 'UPDATE_LESSONS',
        payload: {},
        timestamp: Date.now(),
      }).success
    ).toBe(false);

    expect(
      DualScreenMessageSchema.safeParse({
        type: 'COMMAND',
        payload: {
          commandId: 'c1',
          action: 'PLACE_LESSON',
          classId: 'c1',
          dayIdx: 0,
          hourIdx: 0,
          assignmentId: 'a1',
        },
        timestamp: Date.now(),
      }).success
    ).toBe(true);

    expect(
      DualScreenMessageSchema.safeParse({
        type: 'COMMAND',
        payload: { commandId: 'c1', action: 'DROP_DATABASE' },
        timestamp: Date.now(),
      }).success
    ).toBe(false);

    expect(
      DualScreenMessageSchema.safeParse({
        type: 'SELECT_LESSON_POOL',
        payload: { assignmentId: '', classId: 'c1' },
        timestamp: Date.now(),
      }).success
    ).toBe(false);

    // Przekroczenie limitu 64 KB dla komunikatu sterującego
    expect(
      DualScreenMessageSchema.safeParse({
        type: 'SELECT_LESSON_POOL',
        payload: { assignmentId: 'a1', classId: 'c1', subjectName: 'x'.repeat(70000) },
        timestamp: Date.now(),
      }).success
    ).toBe(false);
  });

  it('CompanionWindowView stosuje diff tylko przy zgodnym baseRev, wysyła REQUEST_SYNC przy rozjeździe i wyświetla błąd COMMAND_RESULT', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      const { getByTestId, queryByRole } = render(
        <CompanionWindowView initialAppState={makeAppState()} initialSchedData={{}} />
      );

      // HANDSHAKE_ACK ustawia localRev = 10
      await act(async () => {
        listeners.slice().forEach(l => l({
          type: 'HANDSHAKE_ACK',
          rev: 10,
          timestamp: Date.now(),
          payload: {
            appState: makeAppState(),
            schedData: {},
            planVariants: [],
            currentTab: 'plan_klas',
          },
        }));
      });
      expect(getByTestId('lessons-count').textContent).toBe('0');

      // Zgodny diff (baseRev: 10 -> rev: 11) zostaje zastosowany
      await act(async () => {
        listeners.slice().forEach(l => l({
          type: 'UPDATE_LESSONS',
          baseRev: 10,
          rev: 11,
          timestamp: Date.now() + 10,
          payload: {
            diff: {
              set: { 'c1|0|0': { assignmentId: 'a1', locked: false } },
              deleted: [],
            },
          },
        }));
      });
      expect(getByTestId('lessons-count').textContent).toBe('1');

      // Niezgodny baseRev (9 !== 11) -> nie stosuje diffu i wysyła REQUEST_SYNC
      await act(async () => {
        listeners.slice().forEach(l => l({
          type: 'UPDATE_LESSONS',
          baseRev: 9,
          rev: 12,
          timestamp: Date.now() + 20,
          payload: {
            diff: {
              set: { 'c1|0|1': { assignmentId: 'a1', locked: false } },
              deleted: [],
            },
          },
        }));
      });
      expect(getByTestId('lessons-count').textContent).toBe('1');
      expect(sent.some(m => m.type === 'REQUEST_SYNC')).toBe(true);

      // Wysłanie COMMAND przez DualScreen2PlanKlas
      fireEvent.click(getByTestId('send-cmd-btn'));
      expect(sent.some(m => m.type === 'COMMAND')).toBe(true);

      // Odrzucenie komendy przez Ekran 1 wyświetla alert błędu na Ekranie 2
      sent.length = 0;
      await act(async () => {
        listeners.slice().forEach(l => l({
          type: 'COMMAND_RESULT',
          timestamp: Date.now() + 30,
          payload: {
            commandId: 'cmd_1',
            ok: false,
            error: 'Konflikt nauczyciela JK na 1. lekcji',
          },
        }));
      });
      expect(queryByRole('alert')?.textContent).toContain('Konflikt nauczyciela JK');
      expect(sent.some(m => m.type === 'REQUEST_SYNC')).toBe(true);
    } finally {
      warnSpy.mockRestore();
    }
  });
});
