/**
 * SalePlan Pro – Testy wspólnego modalu potwierdzenia i komunikatów (ConfirmDialogModal + confirmDialog)
 */
import React from 'react';
import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import ConfirmDialogModal from './ConfirmDialogModal';
import {
  requestAlert,
  requestConfirm,
  resetConfirmDialogQueue,
} from '../services/confirmDialog';

describe('ConfirmDialogModal i serwis confirmDialog', () => {
  beforeEach(() => {
    resetConfirmDialogQueue();
  });

  it('obsługuje potwierdzenie i odrzucenie (confirm -> true/false) bez natywnych okien', async () => {
    render(<ConfirmDialogModal />);
    expect(screen.queryByTestId('app-confirm-dialog')).toBeNull();

    let pAccept!: Promise<boolean>;
    act(() => {
      pAccept = requestConfirm({
        title: 'Usuń element',
        message: 'Czy na pewno usunąć?',
        confirmLabel: 'Tak, usuń',
        cancelLabel: 'Nie',
        tone: 'danger',
      });
    });

    const dialog = await screen.findByTestId('app-confirm-dialog');
    expect(dialog.textContent).toContain('Usuń element');
    expect(dialog.textContent).toContain('Czy na pewno usunąć?');

    fireEvent.click(screen.getByRole('button', { name: 'Tak, usuń' }));
    expect(await pAccept).toBe(true);
    expect(screen.queryByTestId('app-confirm-dialog')).toBeNull();

    let pCancel!: Promise<boolean>;
    act(() => {
      pCancel = requestConfirm('Czy anulować?');
    });
    await screen.findByTestId('app-confirm-dialog');
    fireEvent.click(screen.getByRole('button', { name: 'Anuluj' }));
    expect(await pCancel).toBe(false);
  });

  it('obsługuje requestAlert (tylko przycisk OK) oraz klawisz Escape', async () => {
    render(<ConfirmDialogModal />);

    let pAlert!: Promise<void>;
    act(() => {
      pAlert = requestAlert({
        title: 'Uwaga',
        message: 'Skrót jest zajęty.',
        tone: 'warning',
      });
    });

    await screen.findByTestId('app-confirm-dialog');
    expect(screen.queryByRole('button', { name: 'Anuluj' })).toBeNull();

    fireEvent.keyDown(window, { key: 'Escape' });
    await pAlert;
    expect(screen.queryByTestId('app-confirm-dialog')).toBeNull();

    let pEscapeConfirm!: Promise<boolean>;
    act(() => {
      pEscapeConfirm = requestConfirm('Potwierdź akcję');
    });
    await screen.findByTestId('app-confirm-dialog');
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(await pEscapeConfirm).toBe(false);
  });

  it('kolejkuje wiele żądań i wyświetla je sekwencyjnie', async () => {
    render(<ConfirmDialogModal />);

    let first!: Promise<boolean>;
    let second!: Promise<void>;
    act(() => {
      first = requestConfirm('Pierwsze pytanie');
      second = requestAlert('Drugi komunikat');
    });

    expect((await screen.findByTestId('app-confirm-dialog')).textContent).toContain('Pierwsze pytanie');
    fireEvent.click(screen.getByRole('button', { name: 'Potwierdź' }));
    expect(await first).toBe(true);

    await waitFor(() => {
      expect(screen.getByTestId('app-confirm-dialog').textContent).toContain('Drugi komunikat');
    });
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    await second;
    expect(screen.queryByTestId('app-confirm-dialog')).toBeNull();
  });
});
