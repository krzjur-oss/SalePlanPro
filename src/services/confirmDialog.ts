/**
 * SalePlan Pro – Wspólny serwis okien potwierdzenia i komunikatów (zamiast natywnych confirm/alert)
 */

export type ConfirmDialogTone = 'danger' | 'warning' | 'info';

export interface ConfirmDialogOptions {
  title?: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: ConfirmDialogTone;
}

export interface AlertDialogOptions {
  title?: string;
  message: string;
  confirmLabel?: string;
  tone?: ConfirmDialogTone;
}

export interface ActiveDialogRequest {
  id: number;
  kind: 'confirm' | 'alert';
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel: string;
  tone: ConfirmDialogTone;
}

interface InternalDialogItem {
  request: ActiveDialogRequest;
  resolve: (accepted: boolean) => void;
}

let nextDialogId = 1;
const dialogQueue: InternalDialogItem[] = [];
const listeners = new Set<() => void>();
let currentSnapshot: ActiveDialogRequest | null = null;

function notifyListeners(): void {
  currentSnapshot = dialogQueue.length > 0 ? dialogQueue[0].request : null;
  listeners.forEach((listener) => listener());
}

export function subscribeConfirmDialog(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getConfirmDialogSnapshot(): ActiveDialogRequest | null {
  return currentSnapshot;
}

export function requestConfirm(options: string | ConfirmDialogOptions): Promise<boolean> {
  const opts: ConfirmDialogOptions =
    typeof options === 'string' ? { message: options } : options;

  const request: ActiveDialogRequest = {
    id: nextDialogId++,
    kind: 'confirm',
    title: opts.title ?? 'Potwierdź operację',
    message: opts.message,
    confirmLabel: opts.confirmLabel ?? 'Potwierdź',
    cancelLabel: opts.cancelLabel ?? 'Anuluj',
    tone: opts.tone ?? 'warning',
  };

  return new Promise<boolean>((resolve) => {
    dialogQueue.push({ request, resolve });
    notifyListeners();
  });
}

export function requestAlert(options: string | AlertDialogOptions): Promise<void> {
  const opts: AlertDialogOptions =
    typeof options === 'string' ? { message: options } : options;

  const request: ActiveDialogRequest = {
    id: nextDialogId++,
    kind: 'alert',
    title: opts.title ?? 'Informacja',
    message: opts.message,
    confirmLabel: opts.confirmLabel ?? 'OK',
    cancelLabel: 'Zamknij',
    tone: opts.tone ?? 'info',
  };

  return new Promise<void>((resolve) => {
    dialogQueue.push({
      request,
      resolve: () => resolve(),
    });
    notifyListeners();
  });
}

export function resolveCurrentDialog(accepted: boolean): void {
  const current = dialogQueue.shift();
  notifyListeners();
  if (current) {
    current.resolve(accepted);
  }
}

export function resetConfirmDialogQueue(): void {
  while (dialogQueue.length > 0) {
    const item = dialogQueue.shift();
    item?.resolve(false);
  }
  notifyListeners();
}
