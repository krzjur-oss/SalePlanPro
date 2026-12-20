import React, { useRef } from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, act } from '@testing-library/react';
import { useFitScale } from './useFitScale';

interface ProbeProps {
  enabled?: boolean;
  padding?: number;
  maxScale?: number;
  minScale?: number;
  fit?: 'both' | 'width';
  containerDims: { width: number; height: number };
  contentDims: { width: number; height: number };
}

function FitScaleProbe({
  enabled = true,
  padding = 16,
  maxScale = 1,
  minScale = 0.15,
  fit = 'both',
  containerDims,
  contentDims,
}: ProbeProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const { scale, rawScale, size } = useFitScale(containerRef, contentRef, enabled, {
    padding,
    maxScale,
    minScale,
    fit,
  });

  return (
    <div
      ref={(el) => {
        containerRef.current = el;
        if (el) {
          Object.defineProperty(el, 'clientWidth', { configurable: true, get: () => containerDims.width });
          Object.defineProperty(el, 'clientHeight', { configurable: true, get: () => containerDims.height });
        }
      }}
      data-testid="container"
    >
      <div
        ref={(el) => {
          contentRef.current = el;
          if (el) {
            Object.defineProperty(el, 'offsetWidth', { configurable: true, get: () => contentDims.width });
            Object.defineProperty(el, 'offsetHeight', { configurable: true, get: () => contentDims.height });
          }
        }}
        data-testid="content"
      />
      <span data-testid="scale">{scale === undefined ? 'undefined' : scale.toFixed(4)}</span>
      <span data-testid="raw-scale">{rawScale === undefined ? 'undefined' : rawScale.toFixed(4)}</span>
      <span data-testid="size">{`${size.width}x${size.height}`}</span>
    </div>
  );
}

describe('useFitScale', () => {
  let resizeCallbacks: Array<() => void> = [];
  const originalRO = globalThis.ResizeObserver;
  const originalRAF = globalThis.requestAnimationFrame;
  const originalCAF = globalThis.cancelAnimationFrame;

  beforeEach(() => {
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

  it('wylicza scale ≈ 0.5 dla kontenera 1000×600 i treści 2000×1000 z paddingiem oraz aktualizuje się po zmianie rozmiaru', () => {
    const containerDims = { width: 1000, height: 600 };
    const contentDims = { width: 2000, height: 1000 };

    const { getByTestId } = render(
      <FitScaleProbe
        containerDims={containerDims}
        contentDims={contentDims}
        padding={16}
        maxScale={1.25}
      />
    );

    // (1000 - 16) / 2000 = 0.492
    expect(Number(getByTestId('scale').textContent)).toBeCloseTo(0.492, 3);
    expect(getByTestId('size').textContent).toBe('2000x1000');

    // Zmiana rozmiaru kontenera (np. przeniesienie okna na monitor 1920×1080)
    containerDims.width = 1600;
    containerDims.height = 900;
    act(() => {
      resizeCallbacks.forEach(cb => cb());
    });

    // (1600 - 16) / 2000 = 0.792
    expect(Number(getByTestId('scale').textContent)).toBeCloseTo(0.792, 3);
  });

  it('w trybie fit="width" ignoruje wysokość kontenera i ogranicza wynik do minScale=0.55 zachowując rawScale', () => {
    const { getByTestId } = render(
      <FitScaleProbe
        fit="width"
        minScale={0.55}
        maxScale={1}
        padding={16}
        containerDims={{ width: 1300, height: 300 }}
        contentDims={{ width: 2500, height: 1800 }}
      />
    );

    // (1300 - 16) / 2500 = 0.5136 < 0.55 -> scale ograniczone do 0.55, rawScale = 0.5136
    expect(Number(getByTestId('raw-scale').textContent)).toBeCloseTo(0.5136, 3);
    expect(Number(getByTestId('scale').textContent)).toBeCloseTo(0.55, 3);
  });

  it('zwraca scale === undefined gdy enabled=false, ale nadal mierzy nieskalowany rozmiar treści', () => {
    const { getByTestId } = render(
      <FitScaleProbe
        enabled={false}
        containerDims={{ width: 1000, height: 600 }}
        contentDims={{ width: 1800, height: 900 }}
      />
    );

    expect(getByTestId('scale').textContent).toBe('undefined');
    expect(getByTestId('size').textContent).toBe('1800x900');
  });
});
