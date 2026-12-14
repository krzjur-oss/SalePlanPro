import { describe, it, expect, vi } from 'vitest';
import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import fs from 'node:fs';
import path from 'node:path';
import TermsModal from './TermsModal';
import OProgramie from './OProgramie';
import { TERMS_VERSION, LEGAL_LICENSE_NAME, LEGAL_CONTACT_EMAIL } from '../constants/legal';

describe('TermsModal & Spójność Dokumentów Prawnych (P2 + P3)', () => {
  it('P2: pole oświadczenia jest domyślnie niezaznaczone, a przycisk akceptacji jest zablokowany', () => {
    const onAccept = vi.fn();
    render(<TermsModal isOpen={true} onAccept={onAccept} />);

    const checkbox = screen.getByRole('checkbox') as HTMLInputElement;
    expect(checkbox.checked).toBe(false);

    const acceptBtn = screen.getByRole('button', { name: /Akceptuję i przechodzę do programu/i }) as HTMLButtonElement;
    expect(acceptBtn.disabled).toBe(true);
    expect(acceptBtn.getAttribute('aria-disabled')).toBe('true');
    expect(screen.getByText(/Zaznacz oświadczenie, aby kontynuować/i)).toBeDefined();

    // W trybie akceptacji nie ma przycisku krzyżyka omijającego zgodę
    expect(screen.queryByRole('button', { name: 'Zamknij' })).toBeNull();
  });

  it('P2: zaznaczenie pola odblokowuje przycisk, kliknięcie wywołuje onAccept dokładnie raz, a odznaczenie ponownie blokuje', () => {
    const onAccept = vi.fn();
    render(<TermsModal isOpen={true} onAccept={onAccept} />);

    const checkbox = screen.getByRole('checkbox') as HTMLInputElement;
    const acceptBtn = screen.getByRole('button', { name: /Akceptuję i przechodzę do programu/i }) as HTMLButtonElement;

    // Próba kliknięcia przed zaznaczeniem nie wywołuje onAccept
    fireEvent.click(acceptBtn);
    expect(onAccept).not.toHaveBeenCalled();

    // Zaznaczenie pola uaktywnia przycisk
    fireEvent.click(checkbox);
    expect(checkbox.checked).toBe(true);
    expect(acceptBtn.disabled).toBe(false);
    expect(acceptBtn.getAttribute('aria-disabled')).toBe('false');

    fireEvent.click(acceptBtn);
    expect(onAccept).toHaveBeenCalledTimes(1);

    // Ponowne odznaczenie blokuje przycisk i nie pozwala na wywołanie onAccept nawet po zdjęciu atrybutu disabled w DOM
    fireEvent.click(checkbox);
    expect(checkbox.checked).toBe(false);
    expect(acceptBtn.disabled).toBe(true);

    acceptBtn.disabled = false;
    fireEvent.click(acceptBtn);
    expect(onAccept).toHaveBeenCalledTimes(1);
  });

  it('P2: tryb podglądu (isReviewMode) wyświetla przycisk zamknięcia bez formularza akceptacji', () => {
    const onAccept = vi.fn();
    const onClose = vi.fn();
    render(<TermsModal isOpen={true} isReviewMode={true} onAccept={onAccept} onClose={onClose} />);

    expect(screen.queryByRole('checkbox')).toBeNull();
    const closeBtns = screen.getAllByRole('button', { name: 'Zamknij' });
    expect(closeBtns.length).toBeGreaterThanOrEqual(1);
    fireEvent.click(closeBtns[closeBtns.length - 1]);
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onAccept).not.toHaveBeenCalled();
  });

  it('P3: nagłówek wyrenderowanego regulaminu i widoku O programie zawiera TERMS_VERSION oraz ujednoliconą nazwę licencji', () => {
    render(<TermsModal isOpen={true} onAccept={vi.fn()} />);

    expect(screen.getByText(new RegExp(`Wersja dokumentu:\\s*${TERMS_VERSION}`))).toBeDefined();
    expect(screen.getAllByText(new RegExp(LEGAL_LICENSE_NAME.replace(/[()]/g, '\\$&'))).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/Pliki aplikacji są pobierane z serwera hostingowego \(GitHub Pages\)/i)).toBeDefined();

    render(<OProgramie />);
    expect(screen.getAllByText(new RegExp(TERMS_VERSION)).length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('v3.17.1')).toBeDefined();
  });

  it('P3: dokumenty prawne i interfejs używają wyłącznie e-maila kjureczek@proton.me i nie zawierają WLDE ani starych nazw licencji', () => {
    const rootDir = path.resolve(__dirname, '../..');
    const filesToCheck = [
      'REGULAMIN',
      'LICENSE',
      'README.md',
      'src/components/TermsModal.tsx',
      'src/components/OProgramie.tsx',
      'src/components/Changelog.tsx'
    ];

    for (const relPath of filesToCheck) {
      const content = fs.readFileSync(path.join(rootDir, relPath), 'utf-8');
      expect(content, `${relPath} nie może zawierać KrzJur@gmail.com`).not.toContain('KrzJur@gmail.com');
      expect(content, `${relPath} nie może zawierać WLDE`).not.toContain('WLDE');
      expect(content, `${relPath} nie może zawierać Wolna Licencja Domowo-Edukacyjna`).not.toContain('Wolna Licencja Domowo-Edukacyjna');
      expect(content, `${relPath} nie może zawierać Darmowa Licencja Edukacyjna`).not.toContain('Darmowa Licencja Edukacyjna');
    }

    const emailBearingFiles = ['REGULAMIN', 'LICENSE', 'README.md', 'src/components/TermsModal.tsx', 'src/components/OProgramie.tsx'];
    for (const relPath of emailBearingFiles) {
      const content = fs.readFileSync(path.join(rootDir, relPath), 'utf-8');
      if (relPath === 'src/components/TermsModal.tsx' || relPath === 'src/components/OProgramie.tsx') {
        expect(content).toContain('LEGAL_CONTACT_EMAIL');
      } else {
        expect(content).toContain(LEGAL_CONTACT_EMAIL);
      }
    }

    const licenseContent = fs.readFileSync(path.join(rootDir, 'LICENSE'), 'utf-8');
    expect(licenseContent).not.toContain('jakiejkejkolwiek');
    expect(licenseContent).toContain('jakiejkolwiek');
    expect(licenseContent).toContain('mgr Krzysztof Jureczek');
  });
});
