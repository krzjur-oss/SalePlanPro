import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, act } from '@testing-library/react';
import { getDemoAppState, getDemoSchedData } from '../utils';
import type { DualScreenMessage } from '../services/dualScreenService';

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
      sendMessage: vi.fn(),
      subscribe: (_cb: (m: DualScreenMessage<unknown>) => void) => () => {},
      isCompanionInstance: () => true,
      isCompanionWindowActive: () => false,
      sendFocusChange: vi.fn(),
      saveScreenForPoint: vi.fn(() => Promise.resolve()),
    },
    acquireCompanionInstanceLock: (cb: (ok: boolean) => void) => {
      cb(true);
      return () => {};
    },
  };
});

import DualScreen2PlanKlas from './DualScreen2PlanKlas';
import DualScreen2PlanSal from './DualScreen2PlanSal';
import Dyzury from './Dyzury';
import CompanionWindowView from './CompanionWindowView';

const RESOLUTIONS = [
  { name: '1366x768', width: 1366, height: 640 },
  { name: '1920x1080', width: 1920, height: 920 },
  { name: '2560x1440', width: 2560, height: 1280 },
];

function mockBoxSizes(
  container: HTMLElement | null,
  table: HTMLElement | null,
  cW: number,
  cH: number,
  tW: number,
  tH: number
) {
  if (container) {
    Object.defineProperty(container, 'clientWidth', { configurable: true, get: () => cW });
    Object.defineProperty(container, 'clientHeight', { configurable: true, get: () => cH });
  }
  if (table) {
    Object.defineProperty(table, 'offsetWidth', { configurable: true, get: () => tW });
    Object.defineProperty(table, 'offsetHeight', { configurable: true, get: () => tH });
  }
}

describe('ETAP A4 — testy układu useFitScale na 1366×768, 1920×1080 i 2560×1440', () => {
  let resizeCallbacks: Array<() => void> = [];
  const originalRO = globalThis.ResizeObserver;
  const originalRAF = globalThis.requestAnimationFrame;
  const originalCAF = globalThis.cancelAnimationFrame;

  beforeEach(() => {
    localStorage.clear();
    resizeCallbacks = [];
    globalThis.requestAnimationFrame = ((cb: FrameRequestCallback) => {
      cb(0);
      return 1;
    }) as typeof requestAnimationFrame;
    globalThis.cancelAnimationFrame = vi.fn();
    globalThis.ResizeObserver = class {
      constructor(cb: ResizeObserverCallback) {
        resizeCallbacks.push(() => cb([], this as unknown as ResizeObserver));
      }
      observe() {}
      unobserve() {}
      disconnect() {}
    } as unknown as typeof ResizeObserver;
  });

  afterEach(() => {
    globalThis.ResizeObserver = originalRO;
    globalThis.requestAnimationFrame = originalRAF;
    globalThis.cancelAnimationFrame = originalCAF;
  });

  const triggerResize = () => {
    act(() => {
      resizeCallbacks.forEach((cb) => cb());
    });
  };

  it('Plan klas mieści całą tabelę (2700×1000) wewnątrz kontenera bez obcięcia w każdej rozdzielczości', () => {
    const state = getDemoAppState();
    const { container, getByTestId } = render(
      <DualScreen2PlanKlas appState={state} schedData={getDemoSchedData()} onUpdateLessons={vi.fn()} />
    );

    const scaleBox = getByTestId('plan-klas-scale-box');
    const scrollContainer = scaleBox.parentElement;
    const table = container.querySelector('table');
    expect(scrollContainer).not.toBeNull();
    expect(table).not.toBeNull();

    for (const res of RESOLUTIONS) {
      mockBoxSizes(scrollContainer, table, res.width, res.height, 2700, 1000);
      triggerResize();
      const boxWidth = parseFloat(scaleBox.style.width || '0');
      const boxHeight = parseFloat(scaleBox.style.height || '0');
      expect(boxWidth, `${res.name} width`).toBeLessThanOrEqual(res.width - 16 + 0.5);
      expect(boxHeight, `${res.name} height`).toBeLessThanOrEqual(res.height - 16 + 0.5);
    }
  });

  it('Plan sal mieści całą tabelę (2800×1200) bez obcięcia, a colSpan=3 nie ma display:flex na td', () => {
    const state = getDemoAppState();
    const { container, getByTestId } = render(
      <DualScreen2PlanSal appState={state} schedData={getDemoSchedData()} onChangeSchedData={vi.fn()} />
    );

    const clearCell = container.querySelector('td[colspan="3"]');
    expect(clearCell).not.toBeNull();
    expect(clearCell!.className).not.toContain('flex');

    const scaleBox = getByTestId('plan-sal-scale-box');
    const scrollContainer = scaleBox.parentElement;
    const table = container.querySelector('table');

    for (const res of RESOLUTIONS) {
      mockBoxSizes(scrollContainer, table, res.width, res.height, 2800, 1200);
      triggerResize();
      const boxWidth = parseFloat(scaleBox.style.width || '0');
      const boxHeight = parseFloat(scaleBox.style.height || '0');
      expect(boxWidth, `${res.name} width`).toBeLessThanOrEqual(res.width - 16 + 0.5);
      expect(boxHeight, `${res.name} height`).toBeLessThanOrEqual(res.height - 16 + 0.5);
    }
  });

  it('Dyżury (variant="companion") skalują szerokość z minScale=0.55 i pokazują komunikat dla 14 miejsc na 1366×768', () => {
    const state = getDemoAppState();
    state.dyzury.miejsca = Array.from({ length: 14 }, (_, i) => ({
      id: `m${i}`,
      name: `Miejsce ${i + 1}`,
      floor: 'Parter',
      desc: '',
      teachersNeeded: 1,
      connectedRooms: [],
    }));
    state.dyzury.przerwy = [{ num: 1, name: 'Przerwa 1', start: '08:45', end: '08:55' }];

    const { getByTestId, queryByTestId } = render(
      <Dyzury appState={state} onChangeAppState={() => {}} schedData={getDemoSchedData()} variant="companion" />
    );

    const scaleBox = getByTestId('dyzury-scale-box');
    const scrollContainer = getByTestId('dyzury-roster-container');
    const table = scrollContainer.querySelector('table');

    // 14 * 160 + 200 = 2440 px
    // Na 1920x920: (1920 - 16) / 2440 ≈ 0.78 >= 0.55 -> mieści się w całości bez komunikatu
    mockBoxSizes(scrollContainer, table, 1920, 920, 2440, 800);
    triggerResize();
    expect(parseFloat(scaleBox.style.width || '0')).toBeLessThanOrEqual(1920 - 16 + 0.5);
    expect(queryByTestId('dyzury-too-narrow-hint')).toBeNull();

    // Na 1366x640: (1366 - 16) / 2440 ≈ 0.553 (dla nieco szerszej tabeli 2500 -> 0.54 < 0.55 -> komunikat)
    mockBoxSizes(scrollContainer, table, 1366, 640, 2500, 800);
    triggerResize();
    expect(getByTestId('dyzury-too-narrow-hint')).toBeDefined();
    expect(parseFloat(scaleBox.style.width || '0')).toBeCloseTo(2500 * 0.55, 0);
  });

  it('Matryca sal (CompanionWindowView rooms_matrix) używa useFitScale i mieści całą tabelę bez obcięcia', () => {
    const state = getDemoAppState();
    const { container, getByTestId, getByRole } = render(
      <CompanionWindowView initialAppState={state} initialSchedData={getDemoSchedData()} />
    );

    act(() => {
      getByRole('button', { name: /Matryca Sal/i }).click();
    });

    const scaleBox = getByTestId('rooms-matrix-scale-box');
    const scrollContainer = scaleBox.parentElement;
    const table = container.querySelector('table');

    for (const res of RESOLUTIONS) {
      mockBoxSizes(scrollContainer, table, res.width, res.height, 2600, 1400);
      triggerResize();
      const boxWidth = parseFloat(scaleBox.style.width || '0');
      const boxHeight = parseFloat(scaleBox.style.height || '0');
      expect(boxWidth, `${res.name} width`).toBeLessThanOrEqual(res.width - 16 + 0.5);
      expect(boxHeight, `${res.name} height`).toBeLessThanOrEqual(res.height - 16 + 0.5);
    }
  });
});
