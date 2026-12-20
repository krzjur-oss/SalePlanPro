import React from 'react';
import { describe, it, expect, beforeEach } from 'vitest';
import { render, fireEvent } from '@testing-library/react';
import Dyzury, { COMPANION_DYZURY_FIT_KEY } from './Dyzury';
import { getDemoAppState, getDemoSchedData } from '../utils';

function makeAppState() {
  const state = getDemoAppState();
  state.dyzury.miejsca = [
    { id: 'm1', name: 'Korytarz A', floor: 'Parter', desc: '', teachersNeeded: 1, connectedRooms: [] },
    { id: 'm2', name: 'Korytarz B', floor: '1 piętro', desc: '', teachersNeeded: 1, connectedRooms: [] },
  ];
  state.dyzury.przerwy = [
    { num: 1, name: 'Przerwa 1', start: '08:45', end: '08:55' },
  ];
  return state;
}

describe('Dyzury — wariant companion i dopasowanie do ekranu (ETAP A2)', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('w trybie companion renderuje pasek dopasowania i domyślnie ukrywa panel bilansu', () => {
    const { getByTestId, getByRole } = render(
      <Dyzury
        appState={makeAppState()}
        onChangeAppState={() => {}}
        schedData={getDemoSchedData()}
        variant="companion"
      />
    );

    expect(getByTestId('dyzury-companion-toolbar')).toBeDefined();
    const fitBtn = getByRole('button', { name: /Dopasuj do ekranu/i });
    expect(fitBtn.getAttribute('aria-pressed')).toBe('true');

    // Panel bilansu domyślnie ukryty -> przycisk ma etykietę „Pokaż bilans”
    expect(getByRole('button', { name: /Pokaż bilans/i })).toBeDefined();

    // Przełączenie zapisuje ustawienie w localStorage
    fireEvent.click(fitBtn);
    expect(fitBtn.getAttribute('aria-pressed')).toBe('false');
    expect(localStorage.getItem(COMPANION_DYZURY_FIT_KEY)).toBe('false');
  });

  it('w trybie main zachowuje dotychczasowe zachowanie (panel bilansu widoczny, brak paska companion)', () => {
    const { queryByTestId, getByRole } = render(
      <Dyzury
        appState={makeAppState()}
        onChangeAppState={() => {}}
        schedData={getDemoSchedData()}
        variant="main"
      />
    );

    expect(queryByTestId('dyzury-companion-toolbar')).toBeNull();
    expect(getByRole('button', { name: /Zwiń bilans/i })).toBeDefined();
  });
});
