/**
 * SalePlan Pro – System Planowania Lekcji, Sal i Dyżurów Nauczycielskich
 * Moduł: Narzędzia różnicowe (key-level diff) i pomiaru rozmiaru komunikatów trybu dwóch ekranów
 */

export const DUAL_SCREEN_SCHEMA_VERSION = 1;
export const MAX_DUAL_SCREEN_MESSAGE_BYTES = 5 * 1024 * 1024; // 5 MB (pełny stan szkoły)
export const MAX_DUAL_SCREEN_CONTROL_BYTES = 64 * 1024; // 64 KB (komendy, kliknięcia, selekcje)
export const DEV_DIFF_WARN_BYTES = 5 * 1024; // 5 KB cel dla typowej edycji

export interface RecordKeyDiff<T = unknown> {
  set: Record<string, T>;
  deleted: string[];
}

function valuesEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== typeof b || a === null || b === null) return false;
  if (typeof a !== 'object') return false;
  try {
    return JSON.stringify(a) === JSON.stringify(b);
  } catch {
    return false;
  }
}

/**
 * Oblicza różnicę na poziomie kluczy między dwoma słownikami.
 * Zwraca `null`, gdy oba obiekty są identyczne.
 */
export function diffRecordKeys<T>(
  prev: Record<string, T> | undefined | null,
  next: Record<string, T> | undefined | null
): RecordKeyDiff<T> | null {
  const prevMap = prev || {};
  const nextMap = next || {};
  const set: Record<string, T> = {};
  const deleted: string[] = [];
  let hasChanges = false;

  for (const key of Object.keys(nextMap)) {
    if (!Object.prototype.hasOwnProperty.call(prevMap, key) || !valuesEqual(prevMap[key], nextMap[key])) {
      set[key] = nextMap[key];
      hasChanges = true;
    }
  }

  for (const key of Object.keys(prevMap)) {
    if (!Object.prototype.hasOwnProperty.call(nextMap, key)) {
      deleted.push(key);
      hasChanges = true;
    }
  }

  return hasChanges ? { set, deleted } : null;
}

/**
 * Nakłada różnicę kluczową na bieżący słownik, zwracając nową płytką kopię.
 */
export function applyRecordDiff<T>(
  current: Record<string, T> | undefined | null,
  diff: { set?: Record<string, T>; deleted?: string[] }
): Record<string, T> {
  const result: Record<string, T> = { ...(current || {}) };
  if (diff.deleted) {
    for (const key of diff.deleted) {
      delete result[key];
    }
  }
  if (diff.set) {
    for (const [key, value] of Object.entries(diff.set)) {
      result[key] = value;
    }
  }
  return result;
}

/**
 * Szacuje rozmiar komunikatu w bajtach (UTF-8).
 */
export function estimateMessageBytes(value: unknown): number {
  let serialized = '';
  try {
    serialized = JSON.stringify(value) ?? '';
  } catch {
    return Number.POSITIVE_INFINITY;
  }
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(serialized).length;
  }
  return serialized.length * 2;
}

/**
 * Porównuje, czy dwa obiekty `AppState` różnią się poza wybranymi polami (`lessons`, `dyzury`).
 */
export function hasOtherAppStateChanges(
  prev: { planLekcji?: Record<string, unknown>; dyzury?: unknown } & Record<string, unknown>,
  next: { planLekcji?: Record<string, unknown>; dyzury?: unknown } & Record<string, unknown>
): boolean {
  const prevKeys = Object.keys(prev);
  const nextKeys = Object.keys(next);
  if (prevKeys.length !== nextKeys.length) return true;

  for (const key of nextKeys) {
    if (key === 'dyzury') continue;
    if (key === 'planLekcji') {
      const prevPl = prev.planLekcji || {};
      const nextPl = next.planLekcji || {};
      const prevPlKeys = Object.keys(prevPl);
      const nextPlKeys = Object.keys(nextPl);
      if (prevPlKeys.length !== nextPlKeys.length) return true;
      for (const plKey of nextPlKeys) {
        if (plKey === 'lessons') continue;
        if (prevPl[plKey] !== nextPl[plKey] && !valuesEqual(prevPl[plKey], nextPl[plKey])) {
          return true;
        }
      }
      continue;
    }
    if (prev[key] !== next[key] && !valuesEqual(prev[key], next[key])) {
      return true;
    }
  }

  return false;
}
