import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, act } from '@testing-library/react';
import type { DualScreenMessage } from '../services/dualScreenService';

const sent: Array<DualScreenMessage<unknown>> = [];
let listeners: Array<(m: DualScreenMessage<unknown>) => void> = [];

vi.mock('../services/dualScreenService', () => ({
  dualScreenService: {
    sendMessage: (msg: DualScreenMessage<unknown>) => {
      sent.push(msg);
      if (msg.type === 'HANDSHAKE') {
        setTimeout(() => {
          const ack: DualScreenMessage<unknown> = {
            type: 'HANDSHAKE_ACK',
            timestamp: Date.now(),
            rev: 5,
            payload: {
              appState: { planLekcji: { classes: [], teachers: [], subjects: [], rooms: [], assignments: [], lessons: {}, hours: [] } },
              schedData: {},
              planVariants: [],
              currentTab: 'plan_klas',
            },
          };
          listeners.slice().forEach(l => l(ack));
        }, 5);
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

import CompanionWindowView from './CompanionWindowView';
import type { AppState } from '../types';

afterEach(() => {
  sent.length = 0;
  listeners = [];
});

describe('okno towarzyszące: handshake', () => {
  it('nie wchodzi w pętlę HANDSHAKE↔ACK i wysyła PING', async () => {
    const st = {
      planLekcji: { classes: [], teachers: [], subjects: [], rooms: [], assignments: [], lessons: {}, hours: [] }
    } as unknown as AppState;
    render(<CompanionWindowView initialAppState={st} initialSchedData={{}} />);
    await act(async () => {
      await new Promise(r => setTimeout(r, 3500));
    });
    expect(sent.filter(m => m.type === 'HANDSHAKE').length).toBeLessThanOrEqual(2);
    expect(sent.filter(m => m.type === 'PING').length).toBeGreaterThanOrEqual(1);
  }, 15000);

  it('ignoruje komunikaty STATE_SYNC z rev mniejszym niż ostatnio przyjęty, a przyjmuje HANDSHAKE_ACK', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const st = {
      school: { name: 'Początkowa', short: 'P' },
      planLekcji: { classes: [], teachers: [], subjects: [], rooms: [], assignments: [], lessons: {}, hours: [] }
    } as unknown as AppState;
    const { container } = render(<CompanionWindowView initialAppState={st} initialSchedData={{}} />);

    try {
      await act(async () => {
        await new Promise(r => setTimeout(r, 20));
      });

      // HANDSHAKE_ACK ustawił rev = 5; wysyłamy starszy STATE_SYNC z rev = 3 -> powinien zostać zignorowany
      await act(async () => {
        listeners.slice().forEach(l => l({
          type: 'STATE_SYNC',
          rev: 3,
          timestamp: Date.now() + 1000,
          payload: {
            appState: {
              planLekcji: { classes: [], teachers: [], subjects: [], rooms: [], assignments: [], lessons: {}, hours: [] },
              school: { name: 'Przestarzała', short: 'OLD' }
            }
          }
        }));
      });

      expect(warnSpy).toHaveBeenCalledWith(
        '[CompanionWindow] Odrzucono przestarzałą wiadomość (rev):',
        'STATE_SYNC',
        3,
        '<',
        5
      );
      const warnsAfterStale = warnSpy.mock.calls.length;

      // Po odebraniu rev = 6 powinien zostać przyjęty bez ostrzeżenia o odrzuceniu
      await act(async () => {
        listeners.slice().forEach(l => l({
          type: 'STATE_SYNC',
          rev: 6,
          timestamp: Date.now() + 2000,
          payload: {
            appState: {
              planLekcji: { classes: [], teachers: [], subjects: [], rooms: [], assignments: [], lessons: {}, hours: [] }
            }
          }
        }));
      });

      expect(warnSpy.mock.calls.length).toBe(warnsAfterStale);

      // Test weryfikuje też, że nie doszło do ponownego HANDSHAKE po odebraniu STATE_SYNC
      expect(sent.filter(m => m.type === 'HANDSHAKE').length).toBe(1);
      expect(container).toBeDefined();
    } finally {
      warnSpy.mockRestore();
    }
  });
});
