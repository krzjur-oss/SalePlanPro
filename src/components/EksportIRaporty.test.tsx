import { describe, it, expect, vi } from 'vitest';
import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import EksportIRaporty from './EksportIRaporty';
import { getDemoAppState, getDemoSchedData } from '../utils';

vi.mock('../services/qrPlanService', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../services/qrPlanService')>();
  return {
    ...actual,
    generateClassesQrConfigs: vi.fn().mockResolvedValue([]),
    generateTeachersQrConfigs: vi.fn().mockResolvedValue([]),
    generateRoomsQrConfigs: vi.fn().mockResolvedValue([]),
  };
});

describe('EksportIRaporty — komunikaty QR (P1)', () => {
  it('wyświetla w zakładce Mobilne Kody QR informację o działaniu wyłącznie w tej samej przeglądarce/profilu', async () => {
    render(<EksportIRaporty appState={getDemoAppState()} schedData={getDemoSchedData()} />);

    expect(screen.queryByText(/bez konieczności logowania/i)).toBeNull();

    const qrTabBtn = screen.getByRole('button', { name: /Mobilne Kody QR/i });
    fireEvent.click(qrTabBtn);

    await waitFor(() => {
      expect(
        screen.getByText(/Kody działają na urządzeniach, w których zapisano ten plan \(ta sama przeglądarka\/profil\)\. Na innych urządzeniach pokażą komunikat o braku danych\./i)
      ).toBeDefined();
    });
  });
});
