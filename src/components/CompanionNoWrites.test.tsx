import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, fireEvent, act } from '@testing-library/react';
import type { DualScreenMessage } from '../services/dualScreenService';
import type { AppState, PlanVariant, SchedData } from '../types';

const setStorageItemMock = vi.fn((..._args: unknown[]) => Promise.resolve());
const persistMock = vi.fn((..._args: unknown[]) => Promise.resolve({ status: 'ok' as const }));
const sent: Array<DualScreenMessage<unknown>> = [];
let listeners: Array<(m: DualScreenMessage<unknown>) => void> = [];

vi.mock('../services/dbStorage', () => ({
  STORAGE_KEYS: {
    APP_STATE: 'appState',
    SCHED_DATA: 'schedData',
    PLAN_VARIANTS: 'planVariants',
  },
  getStorageItemSync: () => null,
  setStorageItem: (...args: unknown[]) => setStorageItemMock(...args),
}));

vi.mock('../services/persistence', () => ({
  persistAppStateAndSchedWithConflictCheck: (...args: unknown[]) => persistMock(...args),
}));

vi.mock('../services/dualScreenService', () => ({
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
  default: ({ onUpdateLessons }: { onUpdateLessons: (l: AppState['planLekcji']['lessons']) => void }) => (
    <button
      data-testid="edit-lesson-btn"
      onClick={() => onUpdateLessons({ 'c1|0|0': { assignmentId: 'a1', locked: false } })}
    >
      Edytuj lekcję
    </button>
  ),
}));

vi.mock('./DualScreen2PlanSal', () => ({
  default: ({ onChangeSchedData }: { onChangeSchedData: (s: SchedData) => void }) => (
    <button
      data-testid="edit-sched-btn"
      onClick={() => onChangeSchedData({ '2026/2027': {} } as SchedData)}
    >
      Edytuj plan sal
    </button>
  ),
}));

vi.mock('./DualScreen2Kreator', () => ({
  default: ({ onVariantCreated }: { onVariantCreated?: (v: PlanVariant) => void }) => (
    <button
      data-testid="create-variant-btn"
      onClick={() => onVariantCreated?.({ id: 'v2', name: 'Wariant 2' } as PlanVariant)}
    >
      Utwórz wariant
    </button>
  ),
}));

vi.mock('./Dyzury', () => ({
  default: ({ onChangeAppState }: { onChangeAppState: (fn: (prev: AppState) => AppState) => void }) => (
    <button
      data-testid="edit-duties-btn"
      onClick={() => onChangeAppState(prev => ({ ...prev, dyzury: { ...prev.dyzury, harmonogram: {} } } as AppState))}
    >
      Edytuj dyżury
    </button>
  ),
}));

vi.mock('./UstawieniaGeneratorow', () => ({
  default: ({ onChangeAppState }: { onChangeAppState: (fn: (prev: AppState) => AppState) => void }) => (
    <button
      data-testid="edit-settings-btn"
      onClick={() => onChangeAppState(prev => ({ ...prev }))}
    >
      Edytuj ustawienia
    </button>
  ),
}));

import CompanionWindowView from './CompanionWindowView';

const makeState = (): AppState => ({
  planLekcji: {
    classes: [{ id: 'c1', name: '1A' }],
    teachers: [],
    subjects: [],
    rooms: [],
    assignments: [],
    lessons: {},
    hours: [{ num: 1, start: '08:00', end: '08:45' }],
  },
  dyzury: {
    harmonogram: {},
  },
} as unknown as AppState);

describe('okno towarzyszące: brak bezpośrednich zapisów do bazy (ETAP A2)', () => {
  beforeEach(() => {
    setStorageItemMock.mockClear();
    persistMock.mockClear();
    sent.length = 0;
    listeners = [];
  });

  it('edycja lekcji, planu sal, dyżurów, ustawień i wariantów wysyła intencje i nie wywołuje setStorageItem ani persistAppStateAndSchedWithConflictCheck', async () => {
    const { getByTestId } = render(
      <CompanionWindowView initialAppState={makeState()} initialSchedData={{}} />
    );

    // Symulacja nawiązania połączenia z Oknem 1 (tryb edycyjny odblokowany)
    await act(async () => {
      listeners.slice().forEach(l => l({
        type: 'HANDSHAKE_ACK',
        rev: 1,
        timestamp: Date.now(),
        payload: {
          appState: makeState(),
          schedData: {},
          planVariants: [],
          currentTab: 'plan_klas',
        },
      }));
    });

    // 1. Edycja lekcji (domyślna zakładka plan_klas)
    fireEvent.click(getByTestId('edit-lesson-btn'));
    expect(sent.some(m => m.type === 'UPDATE_LESSONS')).toBe(true);

    // 2. Edycja planu sal (przez przełączenie zakładki komunikatem TAB_CHANGE)
    await act(async () => {
      listeners.slice().forEach(l => l({
        type: 'TAB_CHANGE',
        timestamp: Date.now(),
        payload: { tab: 'plan_sal' },
      }));
    });
    fireEvent.click(getByTestId('edit-sched-btn'));
    expect(sent.some(m => m.type === 'UPDATE_SCHED_DATA')).toBe(true);

    // 3. Edycja dyżurów
    await act(async () => {
      listeners.slice().forEach(l => l({
        type: 'TAB_CHANGE',
        timestamp: Date.now() + 1,
        payload: { tab: 'dyzury' },
      }));
    });
    fireEvent.click(getByTestId('edit-duties-btn'));
    expect(sent.some(m => m.type === 'UPDATE_DUTIES')).toBe(true);

    // 4. Edycja ustawień
    await act(async () => {
      listeners.slice().forEach(l => l({
        type: 'TAB_CHANGE',
        timestamp: Date.now() + 2,
        payload: { tab: 'ustawienia_generatorow' },
      }));
    });
    fireEvent.click(getByTestId('edit-settings-btn'));

    // 5. Utworzenie wariantu + odebranie CREATE_VARIANT z Okna 1
    await act(async () => {
      listeners.slice().forEach(l => l({
        type: 'TAB_CHANGE',
        timestamp: Date.now() + 3,
        payload: { tab: 'kreator' },
      }));
    });
    fireEvent.click(getByTestId('create-variant-btn'));
    await act(async () => {
      listeners.slice().forEach(l => l({
        type: 'CREATE_VARIANT',
        timestamp: Date.now() + 4,
        payload: { variant: { id: 'v3', name: 'Wariant 3' } },
      }));
    });

    expect(setStorageItemMock).not.toHaveBeenCalled();
    expect(persistMock).not.toHaveBeenCalled();
  });
});
