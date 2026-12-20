import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, fireEvent, act } from '@testing-library/react';
import type { DualScreenMessage } from '../services/dualScreenService';
import type { AppState } from '../types';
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
  dualScreenService: {
    sendMessage: (msg: DualScreenMessage<unknown>) => {
      sent.push(msg);
      if (msg.type === 'REQUEST_TAB') {
        setTimeout(() => {
          listeners.slice().forEach(l => l({
            type: 'TAB_CHANGE',
            timestamp: Date.now(),
            rev: 10,
            payload: { tab: 'plan_klas' },
          }));
        }, 0);
      }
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
  default: () => <div data-testid="view-plan-klas">Widok Plan Klas</div>,
}));

vi.mock('./DualScreen2PlanSal', () => ({
  default: () => <div data-testid="view-plan-sal">Widok Plan Sal</div>,
}));

import CompanionWindowView, { FOLLOW_MASTER_KEY } from './CompanionWindowView';

const makeState = (): AppState => ({
  planLekcji: {
    classes: [],
    teachers: [],
    subjects: [],
    rooms: [],
    assignments: [],
    lessons: {},
    hours: [{ num: 1, start: '08:00', end: '08:45' }],
  },
} as unknown as AppState);

describe('okno towarzyszące: niezależna nawigacja i „Śledź Ekran 1” (ETAP A4)', () => {
  beforeEach(() => {
    localStorage.clear();
    sent.length = 0;
    listeners = [];
  });

  it('po kliknięciu zakładki „plan_sal” wyłącza śledzenie, STATE_SYNC i TAB_CHANGE nie cofają zakładki, a włączenie „Śledź Ekran 1” wysyła REQUEST_TAB i przełącza na zakładkę Okna 1', async () => {
    const { getByRole, getByTestId, queryByTestId } = render(
      <CompanionWindowView initialAppState={makeState()} initialSchedData={{}} />
    );

    const followBtn = getByRole('button', { name: /Śledź Ekran 1/i });
    expect(followBtn.getAttribute('aria-pressed')).toBe('true');
    expect(getByTestId('view-plan-klas')).toBeDefined();

    // Kliknięcie zakładki „Etap 2: Plan Sal” wyłącza followMaster
    fireEvent.click(getByRole('button', { name: /Etap 2: Plan Sal/i }));
    expect(getByTestId('view-plan-sal')).toBeDefined();
    expect(followBtn.getAttribute('aria-pressed')).toBe('false');
    expect(localStorage.getItem(FOLLOW_MASTER_KEY)).toBe('false');

    // STATE_SYNC z currentTab: 'plan_klas' nie zmienia zakładki
    await act(async () => {
      listeners.slice().forEach(l => l({
        type: 'STATE_SYNC',
        rev: 2,
        timestamp: Date.now() + 10,
        payload: {
          appState: makeState(),
          currentTab: 'plan_klas',
        },
      }));
    });
    expect(getByTestId('view-plan-sal')).toBeDefined();
    expect(queryByTestId('view-plan-klas')).toBeNull();

    // TAB_CHANGE przy wyłączonym śledzeniu także nie zmienia zakładki
    await act(async () => {
      listeners.slice().forEach(l => l({
        type: 'TAB_CHANGE',
        rev: 3,
        timestamp: Date.now() + 20,
        payload: { tab: 'plan_klas' },
      }));
    });
    expect(getByTestId('view-plan-sal')).toBeDefined();

    // Ponowne włączenie „Śledź Ekran 1” wysyła REQUEST_TAB i po odpowiedzi przełącza na plan_klas
    await act(async () => {
      fireEvent.click(followBtn);
      await new Promise(r => setTimeout(r, 20));
    });
    expect(followBtn.getAttribute('aria-pressed')).toBe('true');
    expect(localStorage.getItem(FOLLOW_MASTER_KEY)).toBe('true');
    expect(sent.some(m => m.type === 'REQUEST_TAB')).toBe(true);
    expect(getByTestId('view-plan-klas')).toBeDefined();
  });

  it('STATE_SYNC nigdy nie zmienia zakładki nawet przy włączonym śledzeniu; schemat Zod akceptuje REQUEST_TAB', async () => {
    const { getByTestId, queryByTestId } = render(
      <CompanionWindowView initialAppState={makeState()} initialSchedData={{}} />
    );

    await act(async () => {
      listeners.slice().forEach(l => l({
        type: 'STATE_SYNC',
        rev: 4,
        timestamp: Date.now() + 30,
        payload: {
          appState: makeState(),
          currentTab: 'plan_sal',
        },
      }));
    });

    expect(getByTestId('view-plan-klas')).toBeDefined();
    expect(queryByTestId('view-plan-sal')).toBeNull();

    const parsed = DualScreenMessageSchema.safeParse({
      type: 'REQUEST_TAB',
      timestamp: Date.now(),
    });
    expect(parsed.success).toBe(true);
  });
});
