import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  DualScreenManager,
  FORCE_DUAL_SCREEN_KEY,
  COMPANION_SCREEN_LABEL_KEY,
} from './dualScreenService';

function setMockScreen(props: Record<string, unknown>) {
  Object.defineProperty(window, 'screen', {
    configurable: true,
    value: props,
  });
}

describe('dualScreenService (ETAP A3)', () => {
  const originalScreen = window.screen;
  const originalOpen = window.open;
  const originalGetScreenDetails = (window as { getScreenDetails?: unknown }).getScreenDetails;

  let manager: DualScreenManager | null = null;

  beforeEach(() => {
    localStorage.clear();
    setMockScreen({
      width: 1920,
      height: 1080,
      availWidth: 1920,
      availHeight: 1040,
    });
    delete (window as { getScreenDetails?: unknown }).getScreenDetails;
    window.open = originalOpen;
  });

  afterEach(() => {
    manager?.destroy();
    manager = null;
    Object.defineProperty(window, 'screen', {
      configurable: true,
      value: originalScreen,
    });
    window.open = originalOpen;
    if (originalGetScreenDetails === undefined) {
      delete (window as { getScreenDetails?: unknown }).getScreenDetails;
    } else {
      (window as { getScreenDetails?: unknown }).getScreenDetails = originalGetScreenDetails;
    }
    vi.restoreAllMocks();
  });

  it('(a) pojedynczy ekran 2560x1440 bez isExtended zwraca false', () => {
    setMockScreen({
      width: 2560,
      height: 1440,
      availWidth: 2560,
      availHeight: 1400,
    });

    manager = new DualScreenManager();
    expect(manager.updateMultiScreenStatus()).toBe(false);
  });

  it('(a2) rezerwa ultrawide (>= 3000 px i proporcje >= 3:1) bez isExtended zwraca true, a przy isExtended=false zwraca false', () => {
    setMockScreen({
      width: 3840,
      height: 1080,
      availWidth: 3840,
      availHeight: 1040,
    });

    manager = new DualScreenManager();
    expect(manager.updateMultiScreenStatus()).toBe(true);

    setMockScreen({
      isExtended: false,
      width: 5120,
      height: 1440,
      availWidth: 5120,
      availHeight: 1400,
    });
    expect(manager.updateMultiScreenStatus()).toBe(false);
  });

  it('(b) isExtended = true zwraca true', () => {
    setMockScreen({
      isExtended: true,
      width: 1920,
      height: 1080,
      availWidth: 1920,
      availHeight: 1040,
    });

    manager = new DualScreenManager();
    expect(manager.updateMultiScreenStatus()).toBe(true);
  });

  it('(c) tryb wymuszony (localStorage) zwraca true nawet przy jednym ekranie', () => {
    setMockScreen({
      isExtended: false,
      width: 1280,
      height: 720,
      availWidth: 1280,
      availHeight: 680,
    });
    localStorage.setItem(FORCE_DUAL_SCREEN_KEY, 'true');

    manager = new DualScreenManager();
    expect(manager.updateMultiScreenStatus()).toBe(true);
  });

  it('(d) openCompanionWindow wywołuje window.open synchronicznie przed await getScreenDetails() i zapamiętuje etykietę monitora', async () => {
    const callOrder: string[] = [];
    const mockWin = {
      closed: false,
      focus: vi.fn(),
      moveTo: vi.fn(() => callOrder.push('moveTo')),
      resizeTo: vi.fn(() => callOrder.push('resizeTo')),
      close: vi.fn(),
    } as unknown as Window;

    window.open = vi.fn(() => {
      callOrder.push('window.open');
      return mockWin;
    });

    const addEventListener = vi.fn();
    const removeEventListener = vi.fn();
    (window as { getScreenDetails?: unknown }).getScreenDetails = vi.fn(async () => {
      callOrder.push('getScreenDetails:start');
      await Promise.resolve();
      callOrder.push('getScreenDetails:resolved');
      return {
        screens: [
          { isPrimary: true, label: 'Monitor Główny', availLeft: 0, availTop: 0, availWidth: 1920, availHeight: 1080 },
          { isPrimary: false, label: 'DELL U2720Q', availLeft: 1920, availTop: 0, availWidth: 2560, availHeight: 1400 },
        ],
        addEventListener,
        removeEventListener,
      };
    });

    manager = new DualScreenManager();
    const openPromise = manager.openCompanionWindow('plan_sal');

    // Zanim Promise się rozstrzygnie, window.open musi już zostać wywołane
    expect(callOrder[0]).toBe('window.open');

    const result = await openPromise;
    expect(result).toBe(mockWin);
    expect(callOrder).toEqual([
      'window.open',
      'getScreenDetails:start',
      'getScreenDetails:resolved',
      'moveTo',
      'resizeTo',
    ]);
    expect(mockWin.moveTo).toHaveBeenCalledWith(1920, 0);
    expect(mockWin.resizeTo).toHaveBeenCalledWith(2560, 1400);
    expect(localStorage.getItem(COMPANION_SCREEN_LABEL_KEY)).toBe('DELL U2720Q');
    expect(addEventListener).toHaveBeenCalledWith('screenschange', expect.any(Function));
  });

  it('używa zapamiętanej etykiety monitora z localStorage, jeśli nadal istnieje', async () => {
    localStorage.setItem(COMPANION_SCREEN_LABEL_KEY, 'Monitor Trzeci');

    const mockWin = {
      closed: false,
      focus: vi.fn(),
      moveTo: vi.fn(),
      resizeTo: vi.fn(),
      close: vi.fn(),
    } as unknown as Window;

    window.open = vi.fn(() => mockWin);

    (window as { getScreenDetails?: unknown }).getScreenDetails = vi.fn(async () => ({
      screens: [
        { isPrimary: true, label: 'Monitor Główny', availLeft: 0, availTop: 0, availWidth: 1920, availHeight: 1080 },
        { isPrimary: false, label: 'Monitor Drugi', availLeft: 1920, availTop: 0, availWidth: 1920, availHeight: 1080 },
        { isPrimary: false, label: 'Monitor Trzeci', availLeft: 3840, availTop: 0, availWidth: 1280, availHeight: 1024 },
      ],
    }));

    manager = new DualScreenManager();
    await manager.openCompanionWindow('dyzury');

    expect(mockWin.moveTo).toHaveBeenCalledWith(3840, 0);
    expect(mockWin.resizeTo).toHaveBeenCalledWith(1280, 1024);
    expect(localStorage.getItem(COMPANION_SCREEN_LABEL_KEY)).toBe('Monitor Trzeci');
  });

  it('reaguje na zdarzenie screenschange i aktualizuje stan wielomonitorowy', async () => {
    const screensChangeRef: { current: (() => void) | null } = { current: null };
    setMockScreen({
      isExtended: false,
      width: 1920,
      height: 1080,
      availWidth: 1920,
      availHeight: 1040,
    });

    (window as { getScreenDetails?: unknown }).getScreenDetails = vi.fn(async () => ({
      screens: [
        { isPrimary: true, label: 'Laptop', availLeft: 0, availTop: 0, availWidth: 1920, availHeight: 1080 },
      ],
      addEventListener: (type: string, cb: () => void) => {
        if (type === 'screenschange') screensChangeRef.current = cb;
      },
      removeEventListener: vi.fn(),
    }));

    manager = new DualScreenManager();
    expect(manager.getIsMultiScreenAvailable()).toBe(false);

    await manager.requestScreenPermission();
    expect(screensChangeRef.current).not.toBeNull();

    setMockScreen({
      isExtended: true,
      width: 1920,
      height: 1080,
      availWidth: 1920,
      availHeight: 1040,
    });
    screensChangeRef.current?.();
    expect(manager.getIsMultiScreenAvailable()).toBe(true);
  });
});
