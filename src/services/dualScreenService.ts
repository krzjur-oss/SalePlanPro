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
export const COMPANION_LOCK_NAME = 'saleplan_companion_window_lock';
export const COMPANION_WINDOW_NAME = 'SalePlan_CompanionWindow';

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
  public async requestScreenPermission(): Promise<boolean> {
    if (typeof window === 'undefined') return false;

    // 1. Próba użycia nowoczesnego API getScreenDetails()
    const win = window as WindowManagementWindow;
    if (typeof win.getScreenDetails === 'function') {
      try {
        const details = await win.getScreenDetails();
        if (details) {
          this.attachScreenDetails(details);
          if (details.screens && details.screens.length > 1) {
            this.isMultiScreenDetected = true;
            return true;
          }
        }
      } catch (err) {
        console.warn('Window management permission prompt dismissed or rejected:', err);
      }
    }

    // 2. Próba zapytania o uprawnienia Window Management
    if (navigator.permissions && typeof navigator.permissions.query === 'function') {
      try {
        const status = await navigator.permissions.query({ name: 'window-management' as PermissionName });
        if (status.state === 'granted') {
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
      this.companionWindowRef.focus();
      this.sendMessage({
        type: 'TAB_CHANGE',
        payload: { tab },
        timestamp: Date.now()
      });
      return this.companionWindowRef;
    }

    // 1. Najpierw synchronicznie window.open (przed jakimkolwiek await), aby uniknąć blokady pop-upów
    // Stała nazwa okna gwarantuje przywołanie istniejącej instancji zamiast otwierania duplikatu.
    const companionUrl = `${window.location.origin}${window.location.pathname}?mode=companion&tab=${encodeURIComponent(tab)}`;
    const windowFeatures = 'left=100,top=100,width=1440,height=900,menubar=no,toolbar=no,location=no,status=no,resizable=yes,scrollbars=yes';
    const win = window.open(companionUrl, COMPANION_WINDOW_NAME, windowFeatures);
    if (!win) {
      return null;
    }
    this.companionWindowRef = win;
    win.focus();

    // 2. Następnie getScreenDetails() i przeniesienie okna na zapamiętany lub drugi monitor
    const wmWindow = window as WindowManagementWindow;
    if (typeof wmWindow.getScreenDetails === 'function') {
      try {
        const screenDetails = await wmWindow.getScreenDetails();
        if (screenDetails && Array.isArray(screenDetails.screens)) {
          this.attachScreenDetails(screenDetails);

          let savedLabel: string | null = null;
          try {
            savedLabel = localStorage.getItem(COMPANION_SCREEN_LABEL_KEY);
          } catch {
            savedLabel = null;
          }

          const savedScreen = savedLabel
            ? screenDetails.screens.find(s => s.label === savedLabel)
            : undefined;
          const targetScreen = savedScreen || (
            screenDetails.screens.length > 1
              ? (screenDetails.screens.find(s => !s.isPrimary) || screenDetails.screens[1])
              : undefined
          );

          if (targetScreen) {
            const targetLeft = targetScreen.availLeft ?? targetScreen.left ?? 1920;
            const targetTop = targetScreen.availTop ?? targetScreen.top ?? 0;
            const targetWidth = targetScreen.availWidth ?? targetScreen.width ?? 1440;
            const targetHeight = targetScreen.availHeight ?? targetScreen.height ?? 900;
            try {
              win.moveTo(targetLeft, targetTop);
              win.resizeTo(targetWidth, targetHeight);
            } catch {
              // Przeglądarka może ograniczyć przesuwanie/zmianę rozmiaru okna
            }
            if (targetScreen.label) {
              try {
                localStorage.setItem(COMPANION_SCREEN_LABEL_KEY, targetScreen.label);
              } catch {
                // ignore storage errors
              }
            }
            win.focus();
          }
        }
      } catch {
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
