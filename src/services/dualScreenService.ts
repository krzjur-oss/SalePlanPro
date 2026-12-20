/**
 * SalePlan Pro – System Planowania Lekcji, Sal i Dyżurów Nauczycielskich
 * Moduł: Usługa Zarządzania Trybem Dwóch Ekranów (Dual-Screen Service)
 * Opis: Wykrywanie konfiguracji wielomonitorowej (Window Management API / screen.isExtended)
 * oraz dwukierunkowa synchronizacja okien roboczych przez BroadcastChannel.
 */

import { DualScreenMessageSchema } from '../utils/validationSchemas';
import {
  DEV_DIFF_WARN_BYTES,
  DUAL_SCREEN_SCHEMA_VERSION,
  estimateMessageBytes,
} from '../utils/dualScreenDiff';

export { DUAL_SCREEN_SCHEMA_VERSION };

export interface ScreenInteractionPayload {
  dayIdx?: number;
  hourIdx?: number;
  classId?: string;
  className?: string;
  subjectId?: string;
  subjectName?: string;
  subjectShort?: string;
  teacherAbbr?: string;
  currentRoomName?: string;
  isDragging?: boolean;
}

interface ExtendedScreen extends Screen {
  isExtended?: boolean;
}

interface ScreenDetailed {
  isPrimary?: boolean;
  label?: string;
  availLeft?: number;
  availTop?: number;
  availWidth?: number;
  availHeight?: number;
  left?: number;
  top?: number;
  width?: number;
  height?: number;
}

interface ScreenDetails {
  screens: ScreenDetailed[];
  currentScreen?: ScreenDetailed;
  addEventListener?: (type: string, listener: EventListenerOrEventListenerObject) => void;
  removeEventListener?: (type: string, listener: EventListenerOrEventListenerObject) => void;
}

interface WindowManagementWindow extends Window {
  getScreenDetails?: () => Promise<ScreenDetails>;
}

export type DualScreenCommandAction =
  | {
      action: 'PLACE_LESSON';
      classId: string;
      dayIdx: number;
      hourIdx: number;
      assignmentId: string;
      allowOverwrite?: boolean;
      allowConflict?: boolean;
    }
  | {
      action: 'REMOVE_LESSON';
      cellKey: string;
    }
  | {
      action: 'ASSIGN_ROOM';
      classId?: string;
      dayIdx: number;
      hourIdx: number;
      roomId: string;
      roomName?: string;
    };

export type DualScreenCommandPayload = DualScreenCommandAction & {
  commandId: string;
};

export interface DualScreenCommandResultPayload {
  commandId: string;
  ok: boolean;
  error?: string;
  rev?: number;
}

export type FocusChangeKind = 'class' | 'teacher' | 'room' | 'lesson';

export interface FocusChangePayload {
  kind: FocusChangeKind;
  id: string;
}

export type DualScreenPresetId = 'ukladanie' | 'plan_sal' | 'dyzury' | 'prezentacja' | 'swobodny';

export interface DualScreenPreset {
  id: DualScreenPresetId;
  label: string;
  description: string;
  masterTab: string | null;
  companionTab: string | null;
  followMaster: boolean;
}

export const DUAL_SCREEN_PRESETS: DualScreenPreset[] = [
  {
    id: 'ukladanie',
    label: 'Układanie planu',
    description: 'Plan Klas | Matryca Sal',
    masterTab: 'plan_klas',
    companionTab: 'rooms_matrix',
    followMaster: false,
  },
  {
    id: 'plan_sal',
    label: 'Plan sal',
    description: 'Plan Sal | Plan Klas',
    masterTab: 'plan_sal',
    companionTab: 'plan_klas',
    followMaster: false,
  },
  {
    id: 'dyzury',
    label: 'Dyżury',
    description: 'Dyżury | Plan Klas',
    masterTab: 'dyzury',
    companionTab: 'plan_klas',
    followMaster: false,
  },
  {
    id: 'prezentacja',
    label: 'Prezentacja',
    description: 'Widok roboczy | Płachta (podgląd)',
    masterTab: 'plan_klas',
    companionTab: 'plachta',
    followMaster: false,
  },
  {
    id: 'swobodny',
    label: 'Swobodny',
    description: 'Niezależne zakładki w obu oknach',
    masterTab: null,
    companionTab: null,
    followMaster: false,
  },
];

export interface ApplyPresetPayload {
  presetId: DualScreenPresetId;
  companionTab?: string | null;
  followMaster?: boolean;
}

export interface DualScreenMessage<T = any> {
  type: 
    | 'HANDSHAKE'
    | 'HANDSHAKE_ACK'
    | 'STATE_SYNC'
    | 'TAB_CHANGE'
    | 'PLAN_KLAS_HIGHLIGHT'
    | 'ASSIGN_ROOM_CLICK'
    | 'COMPANION_CLOSED'
    | 'CREATE_VARIANT'
    | 'SWITCH_VARIANT'
    | 'UPDATE_LESSONS'
    | 'UPDATE_SCHED_DATA'
    | 'UPDATE_DUTIES'
    | 'SELECT_LESSON_POOL'
    | 'REQUEST_TAB'
    | 'REQUEST_SYNC'
    | 'COMMAND'
    | 'COMMAND_RESULT'
    | 'FOCUS_CHANGE'
    | 'APPLY_PRESET'
    | 'PING'
    | 'PONG';
  payload?: T;
  timestamp: number;
  version?: number;
  rev?: number;
  baseRev?: number;
  schemaVersion?: number;
}

export const DUAL_SCREEN_CHANNEL_NAME = 'saleplan_dual_screen_sync_v1';
export const FORCE_DUAL_SCREEN_KEY = 'saleplan_force_dual_screen';
export const COMPANION_SCREEN_LABEL_KEY = 'saleplan_companion_screen_label';
export const COMPANION_SCREEN_PREF_KEY = 'saleplan_companion_screen_v2';
export const COMPANION_PERM_HINT_SESSION_KEY = 'saleplan_dual_screen_perm_hint_shown';
export const COMPANION_LOCK_NAME = 'saleplan_companion_window_lock';
export const COMPANION_WINDOW_NAME = 'SalePlan_CompanionWindow';

export interface SavedScreenTarget {
  label?: string;
  left: number;
  top: number;
  width: number;
  height: number;
  isPrimary: boolean;
}

interface ScreenBounds {
  left: number;
  top: number;
  width: number;
  height: number;
  isPrimary: boolean;
  label?: string;
}

const POSITION_TOLERANCE_PX = 24;

function getScreenBounds(screen: ScreenDetailed): ScreenBounds {
  const left = screen.availLeft ?? screen.left ?? 0;
  const top = screen.availTop ?? screen.top ?? 0;
  const width = screen.availWidth ?? screen.width ?? 1440;
  const height = screen.availHeight ?? screen.height ?? 900;
  return {
    left,
    top,
    width,
    height,
    isPrimary: Boolean(screen.isPrimary),
    label: screen.label,
  };
}

function getScreenGeometryKey(screen: ScreenDetailed): SavedScreenTarget {
  return {
    label: screen.label,
    left: screen.left ?? screen.availLeft ?? 0,
    top: screen.top ?? screen.availTop ?? 0,
    width: screen.width ?? screen.availWidth ?? 0,
    height: screen.height ?? screen.availHeight ?? 0,
    isPrimary: Boolean(screen.isPrimary),
  };
}

function loadSavedScreenTarget(): SavedScreenTarget | null {
  try {
    const raw = localStorage.getItem(COMPANION_SCREEN_PREF_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedScreenTarget>;
    if (
      typeof parsed.left === 'number' &&
      typeof parsed.top === 'number' &&
      typeof parsed.width === 'number' &&
      typeof parsed.height === 'number'
    ) {
      return {
        label: typeof parsed.label === 'string' ? parsed.label : undefined,
        left: parsed.left,
        top: parsed.top,
        width: parsed.width,
        height: parsed.height,
        isPrimary: Boolean(parsed.isPrimary),
      };
    }
    return null;
  } catch {
    return null;
  }
}

function saveScreenTarget(screen: ScreenDetailed) {
  const payload = getScreenGeometryKey(screen);
  try {
    localStorage.setItem(COMPANION_SCREEN_PREF_KEY, JSON.stringify(payload));
    if (payload.label) {
      localStorage.setItem(COMPANION_SCREEN_LABEL_KEY, payload.label);
    }
  } catch {
    // ignore storage errors
  }
}

function isSameGeometry(screen: ScreenDetailed, saved: SavedScreenTarget): boolean {
  const geom = getScreenGeometryKey(screen);
  return (
    Math.abs(geom.left - saved.left) <= 2 &&
    Math.abs(geom.top - saved.top) <= 2 &&
    Math.abs(geom.width - saved.width) <= 2 &&
    Math.abs(geom.height - saved.height) <= 2
  );
}

/**
 * Wybiera docelowy monitor dla Ekranu 2.
 * Nigdy nie zwraca monitora głównego, gdy dostępnych jest więcej niż 1 monitor.
 */
export function selectTargetScreen(
  screens: ScreenDetailed[],
  saved: SavedScreenTarget | null,
  legacyLabel?: string | null
): ScreenDetailed | undefined {
  if (!Array.isArray(screens) || screens.length === 0) return undefined;
  if (screens.length === 1) return screens[0];

  const nonPrimary = screens.filter((s) => !s.isPrimary);
  const candidates = nonPrimary.length > 0 ? nonPrimary : screens.slice(1);

  if (saved) {
    const geomMatch = candidates.find((s) => isSameGeometry(s, saved));
    if (geomMatch) return geomMatch;
  }

  if (legacyLabel) {
    const labelMatch = candidates.find((s) => s.label === legacyLabel);
    if (labelMatch) return labelMatch;
  }

  const explicitNonPrimary = screens.find((s) => s.isPrimary === false);
  return explicitNonPrimary || candidates[0] || screens[1];
}

function isWindowOnBounds(win: Window, target: ScreenBounds, tolerance: number = POSITION_TOLERANCE_PX): boolean {
  const sx = win.screenX;
  const sy = win.screenY;
  const ow = win.outerWidth;
  const oh = win.outerHeight;
  if (
    typeof sx !== 'number' ||
    typeof sy !== 'number' ||
    typeof ow !== 'number' ||
    typeof oh !== 'number' ||
    (ow === 0 && oh === 0)
  ) {
    return true;
  }
  return (
    Math.abs(sx - target.left) <= tolerance &&
    Math.abs(sy - target.top) <= tolerance &&
    Math.abs(ow - target.width) <= tolerance &&
    Math.abs(oh - target.height) <= tolerance
  );
}

function isWindowCenterInsideScreen(win: Window, target: ScreenBounds): boolean {
  const sx = win.screenX;
  const sy = win.screenY;
  const ow = win.outerWidth;
  const oh = win.outerHeight;
  if (
    typeof sx !== 'number' ||
    typeof sy !== 'number' ||
    typeof ow !== 'number' ||
    typeof oh !== 'number' ||
    (ow === 0 && oh === 0)
  ) {
    return true;
  }
  const cx = sx + ow / 2;
  const cy = sy + oh / 2;
  return (
    cx >= target.left - POSITION_TOLERANCE_PX &&
    cx <= target.left + target.width + POSITION_TOLERANCE_PX &&
    cy >= target.top - POSITION_TOLERANCE_PX &&
    cy <= target.top + target.height + POSITION_TOLERANCE_PX
  );
}

function buildWindowFeatures(bounds?: ScreenBounds): string {
  const left = bounds ? Math.round(bounds.left) : 100;
  const top = bounds ? Math.round(bounds.top) : 100;
  const width = bounds ? Math.round(bounds.width) : 1440;
  const height = bounds ? Math.round(bounds.height) : 900;
  return `left=${left},top=${top},width=${width},height=${height},menubar=no,toolbar=no,location=no,status=no,resizable=yes,scrollbars=yes`;
}

/**
 * Próbuje zająć blokadę pojedynczej instancji Ekranu 2 za pomocą Web Locks API.
 * Gdy inna karta Ekranu 2 trzyma blokadę, zwraca `acquired: false`.
 */
export function acquireCompanionInstanceLock(
  onResult: (acquired: boolean) => void
): () => void {
  if (typeof navigator === 'undefined' || !('locks' in navigator) || !navigator.locks?.request) {
    onResult(true);
    return () => {};
  }

  let releaseFn: (() => void) | null = null;
  let releasedBeforeAcquire = false;

  void navigator.locks.request(COMPANION_LOCK_NAME, { ifAvailable: true }, async (lock) => {
    if (!lock) {
      onResult(false);
      return;
    }
    if (releasedBeforeAcquire) return;
    onResult(true);
    await new Promise<void>((resolve) => {
      releaseFn = resolve;
    });
  }).catch(() => {
    onResult(true);
  });

  return () => {
    releasedBeforeAcquire = true;
    releaseFn?.();
    releaseFn = null;
  };
}

const FALLBACK_CHECK_INTERVAL_MS = 15000;

export class DualScreenManager {
  private channel: BroadcastChannel | null = null;
  private companionWindowRef: Window | null = null;
  private listeners: ((msg: DualScreenMessage) => void)[] = [];
  private isMultiScreenDetected: boolean = false;
  private checkInterval: ReturnType<typeof setInterval> | null = null;
  private screenDetailsRef: ScreenDetails | null = null;
  private permissionDenied: boolean = false;
  private verifyTimers: Array<ReturnType<typeof setTimeout>> = [];
  private readonly handleScreenOrResizeChange = () => {
    this.updateMultiScreenStatus();
  };

  constructor() {
    if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
      try {
        this.channel = new BroadcastChannel(DUAL_SCREEN_CHANNEL_NAME);
        this.channel.onmessage = (event) => {
          this.handleIncomingMessage(event.data);
        };
      } catch (e) {
        console.warn('BroadcastChannel initialization warning:', e);
      }
    }
    this.updateMultiScreenStatus();
    this.setupListeners();
  }

  private attachScreenDetails(details: ScreenDetails) {
    if (this.screenDetailsRef && this.screenDetailsRef !== details) {
      try {
        this.screenDetailsRef.removeEventListener?.('screenschange', this.handleScreenOrResizeChange);
      } catch {
        // ignore detach errors
      }
    }
    this.screenDetailsRef = details;
    if (typeof details.addEventListener === 'function') {
      try {
        details.addEventListener('screenschange', this.handleScreenOrResizeChange);
      } catch {
        // ignore listener errors
      }
    }
  }

  private setupListeners() {
    if (typeof window === 'undefined') return;

    // Nasłuchiwanie zmian konfiguracji ekranów, jeśli API jest wspierane
    if (window.screen && 'addEventListener' in window.screen) {
      try {
        (window.screen as unknown as EventTarget).addEventListener('change', this.handleScreenOrResizeChange);
      } catch {
        // ignore
      }
    }

    // Reakcja na zmianę rozmiaru okna lub orientacji
    window.addEventListener('resize', this.handleScreenOrResizeChange);

    // Rezerwa o niższej częstotliwości (główne powiadomienia idą z screenschange / screen.change)
    this.checkInterval = setInterval(() => {
      this.updateMultiScreenStatus();
    }, FALLBACK_CHECK_INTERVAL_MS);
  }

  public updateMultiScreenStatus(): boolean {
    if (typeof window === 'undefined') return false;

    // 1. Detekcja sprzętowa za pomocą screen.isExtended (Chromium 100+) — ufamy jej bez heurystyki
    let detected = false;
    if (window.screen && 'isExtended' in window.screen) {
      detected = Boolean((window.screen as ExtendedScreen).isExtended);
    } else if (window.screen) {
      // 2. Ostatnia rezerwa dla przeglądarek bez isExtended:
      // wyłącznie łączone ekrany ultrawide (>= 3000 px i proporcje >= 3:1)
      const w = window.screen.width || window.screen.availWidth || 0;
      const h = window.screen.height || window.screen.availHeight || 0;
      if (w >= 3000 && h > 0 && w / h >= 3) {
        detected = true;
      }
    }

    // 3. Sprawdzenie trybu wymuszenia lub symulacji 2 ekranów w ustawieniach
    try {
      const forced = localStorage.getItem(FORCE_DUAL_SCREEN_KEY) === 'true';
      if (forced) {
        detected = true;
      }
    } catch {
      // ignore storage errors
    }

    this.isMultiScreenDetected = detected;
    return detected;
  }

  /**
   * Requests native Window Management API permission on Windows 11 / Edge / Chrome.
   * If accepted by user, screen.isExtended becomes true and exact screen positions are unlocked.
   */
  public hasCachedScreenDetails(): boolean {
    return Boolean(this.screenDetailsRef && Array.isArray(this.screenDetailsRef.screens) && this.screenDetailsRef.screens.length > 0);
  }

  public wasPermissionDenied(): boolean {
    return this.permissionDenied;
  }

  private clearVerifyTimers() {
    this.verifyTimers.forEach((t) => clearTimeout(t));
    this.verifyTimers = [];
  }

  private resolveTargetFromDetails(details: ScreenDetails): ScreenDetailed | undefined {
    const saved = loadSavedScreenTarget();
    let legacyLabel: string | null = null;
    try {
      legacyLabel = localStorage.getItem(COMPANION_SCREEN_LABEL_KEY);
    } catch {
      legacyLabel = null;
    }
    return selectTargetScreen(details.screens, saved, legacyLabel);
  }

  private moveWindowWithVerification(win: Window, targetScreen: ScreenDetailed) {
    this.clearVerifyTimers();
    const bounds = getScreenBounds(targetScreen);
    const applyMove = () => {
      if (win.closed) return;
      try {
        win.moveTo(bounds.left, bounds.top);
        win.resizeTo(bounds.width, bounds.height);
      } catch {
        // Przeglądarka może ograniczyć przesuwanie/zmianę rozmiaru okna
      }
    };

    applyMove();
    saveScreenTarget(targetScreen);

    const scheduleCheck = (delayMs: number, attempt: number) => {
      const timer = setTimeout(() => {
        if (win.closed) return;
        if (isWindowOnBounds(win, bounds, POSITION_TOLERANCE_PX)) return;
        if (attempt < 3) {
          applyMove();
        } else {
          console.warn('[dualScreenService] Okno Ekranu 2 nie osiągnęło dokładnej pozycji docelowego monitora po 3 próbach.');
        }
      }, delayMs);
      this.verifyTimers.push(timer);
    };

    scheduleCheck(300, 2);
    scheduleCheck(1000, 3);
  }

  /**
   * Zapisuje monitor, na którym aktualnie znajduje się środek okna towarzyszącego.
   */
  public async saveScreenForPoint(centerX: number, centerY: number): Promise<void> {
    if (typeof window === 'undefined') return;
    let details = this.screenDetailsRef;
    if (!details) {
      const wmWindow = window as WindowManagementWindow;
      if (typeof wmWindow.getScreenDetails === 'function') {
        try {
          details = await wmWindow.getScreenDetails();
          if (details) this.attachScreenDetails(details);
        } catch {
          return;
        }
      }
    }
    if (!details || !Array.isArray(details.screens) || details.screens.length === 0) return;
    const hit = details.screens.find((s) => {
      const b = getScreenBounds(s);
      return (
        centerX >= b.left &&
        centerX <= b.left + b.width &&
        centerY >= b.top &&
        centerY <= b.top + b.height
      );
    });
    if (hit) {
      saveScreenTarget(hit);
    }
  }

  public async requestScreenPermission(): Promise<boolean> {
    if (typeof window === 'undefined') return false;

    // 1. Próba użycia nowoczesnego API getScreenDetails()
    const win = window as WindowManagementWindow;
    if (typeof win.getScreenDetails === 'function') {
      try {
        const details = await win.getScreenDetails();
        if (details) {
          this.permissionDenied = false;
          this.attachScreenDetails(details);
          if (details.screens && details.screens.length > 1) {
            this.isMultiScreenDetected = true;
            return true;
          }
        }
      } catch (err) {
        this.permissionDenied = true;
        console.warn('Window management permission prompt dismissed or rejected:', err);
      }
    }

    // 2. Próba zapytania o uprawnienia Window Management
    if (navigator.permissions && typeof navigator.permissions.query === 'function') {
      try {
        const status = await navigator.permissions.query({ name: 'window-management' as PermissionName });
        if (status.state === 'denied') {
          this.permissionDenied = true;
        } else if (status.state === 'granted') {
          this.permissionDenied = false;
          this.updateMultiScreenStatus();
          return this.isMultiScreenDetected;
        }
      } catch {
        // ignore
      }
    }

    return this.updateMultiScreenStatus();
  }

  public getIsMultiScreenAvailable(): boolean {
    return this.isMultiScreenDetected;
  }

  public isForcedMode(): boolean {
    try {
      return localStorage.getItem(FORCE_DUAL_SCREEN_KEY) === 'true';
    } catch (e) {
      return false;
    }
  }

  public setForcedMode(enabled: boolean) {
    try {
      if (enabled) {
        localStorage.setItem(FORCE_DUAL_SCREEN_KEY, 'true');
      } else {
        localStorage.removeItem(FORCE_DUAL_SCREEN_KEY);
      }
      this.updateMultiScreenStatus();
    } catch (e) {}
  }

  public isCompanionInstance(): boolean {
    if (typeof window === 'undefined') return false;
    const params = new URLSearchParams(window.location.search);
    return params.get('mode') === 'companion';
  }

  public isCompanionWindowActive(): boolean {
    return !!this.companionWindowRef && !this.companionWindowRef.closed;
  }

  public async openCompanionWindow(tab: string = 'plan_klas'): Promise<Window | null> {
    if (typeof window === 'undefined') return null;

    if (this.companionWindowRef && !this.companionWindowRef.closed) {
      const existingWin = this.companionWindowRef;
      if (this.screenDetailsRef && Array.isArray(this.screenDetailsRef.screens)) {
        const targetScreen = this.resolveTargetFromDetails(this.screenDetailsRef);
        if (targetScreen) {
          const bounds = getScreenBounds(targetScreen);
          if (!isWindowCenterInsideScreen(existingWin, bounds)) {
            this.moveWindowWithVerification(existingWin, targetScreen);
          }
        }
      }
      existingWin.focus();
      this.sendMessage({
        type: 'TAB_CHANGE',
        payload: { tab },
        timestamp: Date.now()
      });
      return existingWin;
    }

    // 1. Gdy ScreenDetails jest już w pamięci, otwórz od razu na właściwym monitorze (synchronicznie)
    const cachedTarget =
      this.screenDetailsRef && Array.isArray(this.screenDetailsRef.screens)
        ? this.resolveTargetFromDetails(this.screenDetailsRef)
        : undefined;
    const companionUrl = `${window.location.origin}${window.location.pathname}?mode=companion&tab=${encodeURIComponent(tab)}`;
    const windowFeatures = buildWindowFeatures(cachedTarget ? getScreenBounds(cachedTarget) : undefined);

    const win = window.open(companionUrl, COMPANION_WINDOW_NAME, windowFeatures);
    if (!win) {
      return null;
    }
    this.companionWindowRef = win;
    win.focus();

    if (cachedTarget) {
      this.moveWindowWithVerification(win, cachedTarget);
      return win;
    }

    // 2. Gdy danych nie było w pamięci podręcznej — zapytaj o getScreenDetails() i przenieś okno (rezerwa także dla PWA)
    const wmWindow = window as WindowManagementWindow;
    if (typeof wmWindow.getScreenDetails === 'function') {
      try {
        const screenDetails = await wmWindow.getScreenDetails();
        if (screenDetails && Array.isArray(screenDetails.screens)) {
          this.permissionDenied = false;
          this.attachScreenDetails(screenDetails);
          const targetScreen = this.resolveTargetFromDetails(screenDetails);
          if (targetScreen) {
            this.moveWindowWithVerification(win, targetScreen);
            win.focus();
          }
        }
      } catch {
        this.permissionDenied = true;
        // Brak uprawnień lub API niedostępne – okno pozostaje otwarte ze standardowymi parametrami
      }
    }

    return win;
  }

  public closeCompanionWindow() {
    if (this.companionWindowRef && !this.companionWindowRef.closed) {
      this.sendMessage({
        type: 'COMPANION_CLOSED',
        timestamp: Date.now()
      });
      this.companionWindowRef.close();
      this.companionWindowRef = null;
    }
  }

  public sendFocusChange(kind: FocusChangeKind, id: string) {
    if (!id) return;
    this.sendMessage({
      type: 'FOCUS_CHANGE',
      payload: { kind, id },
      timestamp: Date.now(),
    });
  }

  public sendMessage(msg: DualScreenMessage) {
    if (this.channel) {
      try {
        if (import.meta.env?.DEV) {
          const bytes = estimateMessageBytes(msg);
          const isFullSync = msg.type === 'HANDSHAKE_ACK' || msg.type === 'STATE_SYNC';
          if (!isFullSync && bytes > DEV_DIFF_WARN_BYTES) {
            console.warn(`[dualScreen] ${msg.type} przekracza cel 5 KB: ${bytes} B`);
          } else if (msg.type !== 'PING' && msg.type !== 'PONG') {
            console.debug(`[dualScreen] → ${msg.type} (${bytes} B, rev=${msg.rev ?? '-'}, baseRev=${msg.baseRev ?? '-'})`);
          }
        }
        this.channel.postMessage(msg);
      } catch (e) {
        console.warn('Failed to send broadcast message:', e);
      }
    }
  }

  public subscribe(callback: (msg: DualScreenMessage) => void): () => void {
    this.listeners.push(callback);
    return () => {
      this.listeners = this.listeners.filter(l => l !== callback);
    };
  }

  private handleIncomingMessage(rawData: unknown) {
    const parsed = DualScreenMessageSchema.safeParse(rawData);
    if (!parsed.success) {
      console.warn('[dualScreenService] Odrzucono niepoprawny komunikat BroadcastChannel:', parsed.error.issues);
      return;
    }

    const msg = parsed.data as DualScreenMessage;
    this.listeners.forEach(cb => {
      try {
        cb(msg);
      } catch (e) {
        console.error('Error in dual screen message listener:', e);
      }
    });
  }

  public destroy() {
    this.clearVerifyTimers();
    if (this.checkInterval) {
      clearInterval(this.checkInterval);
      this.checkInterval = null;
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener('resize', this.handleScreenOrResizeChange);
      if (window.screen && 'removeEventListener' in window.screen) {
        try {
          (window.screen as unknown as EventTarget).removeEventListener('change', this.handleScreenOrResizeChange);
        } catch {
          // ignore
        }
      }
    }
    if (this.screenDetailsRef) {
      try {
        this.screenDetailsRef.removeEventListener?.('screenschange', this.handleScreenOrResizeChange);
      } catch {
        // ignore
      }
      this.screenDetailsRef = null;
    }
    if (this.channel) {
      this.channel.close();
      this.channel = null;
    }
  }
}

export const dualScreenService = new DualScreenManager();
