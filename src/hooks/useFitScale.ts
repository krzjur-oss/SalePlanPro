import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';

export interface FitSize { width: number; height: number }

/**
 * Wylicza skalę dopasowania `contentRef` do `containerRef` (bez przewijania) i zwraca
 * także NIESKALOWANE wymiary treści (potrzebne do ustawienia rozmiaru opakowania).
 * Reaguje na zmianę rozmiaru okna, kontenera i samej treści (ResizeObserver),
 * a więc również na przeniesienie okna na inny monitor (zmiana DPI / rozdzielczości).
 */
export function useFitScale(
  containerRef: RefObject<HTMLElement | null>,
  contentRef: RefObject<HTMLElement | null>,
  enabled: boolean,
  opts: { padding?: number; maxScale?: number; minScale?: number; fit?: 'both' | 'width' } = {}
) {
  const { padding = 16, maxScale = 1, minScale = 0.15, fit = 'both' } = opts;
  const [scale, setScale] = useState(1);
  const [rawScale, setRawScale] = useState(1);
  const [size, setSize] = useState<FitSize>({ width: 0, height: 0 });
  const rafRef = useRef<number | null>(null);

  const measure = () => {
    const c = containerRef.current;
    const t = contentRef.current;
    if (!c || !t) return;
    // offsetWidth/Height = rozmiar układu, NIEZALEŻNY od transform: scale()
    const tw = t.offsetWidth;
    const th = t.offsetHeight;
    if (tw < 10 || th < 10) return;
    setSize(prev => (prev.width === tw && prev.height === th ? prev : { width: tw, height: th }));
    if (!enabled) return;
    const cw = c.clientWidth - padding;
    const ch = c.clientHeight - padding;
    if (cw < 40 || (fit === 'both' && ch < 40)) return;
    const computedRaw = fit === 'width'
      ? Math.min(maxScale, cw / tw)
      : Math.min(maxScale, cw / tw, ch / th);
    const next = Math.max(minScale, computedRaw);
    setRawScale(prev => (Math.abs(prev - computedRaw) < 0.002 ? prev : computedRaw));
    setScale(prev => (Math.abs(prev - next) < 0.002 ? prev : next));
  };

  const schedule = () => {
    if (rafRef.current != null) cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(measure);
  };

  useLayoutEffect(() => { measure(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [enabled, fit]);

  useEffect(() => {
    const c = containerRef.current;
    const t = contentRef.current;
    if (!c || !t) return;
    const ro = new ResizeObserver(schedule);
    ro.observe(c);
    ro.observe(t);
    window.addEventListener('resize', schedule);
    // zmiana monitora / DPI bez zmiany rozmiaru okna
    const mq = window.matchMedia?.(`(resolution: ${window.devicePixelRatio}dppx)`);
    mq?.addEventListener?.('change', schedule);
    schedule();
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', schedule);
      mq?.removeEventListener?.('change', schedule);
      if (rafRef.current != null) cancelAnimationFrame(rafRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, fit]);

  return {
    scale: enabled ? scale : undefined,
    rawScale: enabled ? rawScale : undefined,
    size,
    remeasure: measure,
  };
}
