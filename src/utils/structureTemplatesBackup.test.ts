/**
 * SalePlan Pro – Testy RODO, anonimizacji i pełnej kopii zapasowej dla szablonów struktury
 */
import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { getDemoAppState } from '../utils';
import { SchoolStructureTemplate } from '../types';
import { anonymizeBackupPayload, anonymizeTemplateStructure } from './anonymization';
import {
  buildFullSelectedItemIds,
  buildTemplateStructureFromSelection,
  hasTemplatePersonalSpecialStudents,
  stripSpecialStudentsFromTemplate,
} from './structureTemplate';
import { validateImportJson } from './validationSchemas';
import {
  createDefaultFileMergeConfig,
  executeMultiFileMerge,
  inspectFilePayload,
} from './mergeEngine';
import ExportModal from '../components/ExportModal';
import ImportModal from '../components/ImportModal';

const buildSampleTemplate = (overrides: Partial<SchoolStructureTemplate> = {}): SchoolStructureTemplate => ({
  id: 'tpl_backup_1',
  name: 'Szablon Szkoły 1',
  createdAt: '2026-11-20T00:00:00.000Z',
  schemaVersion: 2,
  structure: {
    school: { name: 'Prywatne Liceum nr 7', short: 'PLO7', phone: '123456789', web: 'https://plo7.edu.pl' },
    teachers: [
      {
        id: 't1',
        first: 'Anna',
        last: 'Kowalska',
        abbr: 'AKOW',
        maxHours: 18,
        availability: ['0-1'],
        substitutions: ['t2|0|2'],
        inactive: true,
        inactiveComment: 'Urlop',
      },
    ],
    homerooms: { f0_s0_101: { className: '1A', teacherAbbr: 'AKOW' } },
    dutySettings: { autoBalance: true, maxPerTeacher: 2, excludeTeachers: ['AKOW'] },
    specialStudents: [
      { id: 'spe1', firstName: 'Jan', lastName: 'Nowak', classId: 'c1', type: 'rewa', note: 'Orzeczenie 123' },
    ],
  },
  ...overrides,
});

describe('structureTemplates RODO, anonymization & full backup integration', () => {
  it('buildTemplateStructureFromSelection zawsze usuwa pola chwilowe nauczycieli (substitutions, inactive, inactiveComment)', () => {
    const src = buildSampleTemplate().structure;
    const full = buildFullSelectedItemIds(src);
    const built = buildTemplateStructureFromSelection(
      src,
      { teachers: true, homerooms: true, dutyBreaksSettings: true },
      full,
      { anonymizeTeachers: false }
    );

    expect(built.teachers).toHaveLength(1);
    expect(built.teachers![0].first).toBe('Anna');
    expect(built.teachers![0].maxHours).toBe(18);
    expect(built.teachers![0].availability).toEqual(['0-1']);
    expect(built.teachers![0].substitutions).toBeUndefined();
    expect(built.teachers![0].inactive).toBeUndefined();
    expect(built.teachers![0].inactiveComment).toBeUndefined();
  });

  it('hasTemplatePersonalSpecialStudents wykrywa dane SPE, a stripSpecialStudentsFromTemplate bezpiecznie je usuwa', () => {
    const tplWithSpe = buildSampleTemplate();
    expect(hasTemplatePersonalSpecialStudents(tplWithSpe)).toBe(true);

    const stripped = stripSpecialStudentsFromTemplate(tplWithSpe);
    expect(hasTemplatePersonalSpecialStudents(stripped)).toBe(false);
    expect(stripped.structure.specialStudents).toBeUndefined();
    expect(stripped.contents?.specialStudents).toBe(false);
    // Oryginał nietknięty
    expect(tplWithSpe.structure.specialStudents).toHaveLength(1);
  });

  it('anonymizeTemplateStructure i anonymizeBackupPayload anonimizują structureTemplates w pełnej kopii', () => {
    const tpl = buildSampleTemplate();
    const teachersOnly = anonymizeTemplateStructure(tpl.structure, { teachersOnly: true });
    expect(teachersOnly.structure.teachers?.[0].abbr).toBe('N1');
    expect(teachersOnly.structure.school?.name).toBe('Prywatne Liceum nr 7');

    const { payload } = anonymizeBackupPayload({
      version: '3.12.0',
      timestamp: '2026-11-20T00:00:00.000Z',
      appState: getDemoAppState(),
      structureTemplates: [tpl],
    });

    const anonTpl = payload.structureTemplates![0];
    expect(anonTpl.structure.school?.name).toContain('Zanonimizowana - RODO');
    expect(anonTpl.structure.teachers?.[0].abbr).toBe('N1');
    expect(anonTpl.structure.teachers?.[0].last).toBe('Nauczyciel 1');
    expect(anonTpl.structure.specialStudents?.[0].firstName).toBe('Uczeń');
    expect(anonTpl.structure.specialStudents?.[0].lastName).toBe('SPE 1');
    expect(anonTpl.structure.homerooms?.f0_s0_101?.teacherAbbr).toBe('N1');
    expect(anonTpl.structure.dutySettings?.excludeTeachers).toEqual(['N1']);
  });

  it('validateImportJson, inspectFilePayload i executeMultiFileMerge obsługują structureTemplates (merge i replace)', async () => {
    const existing = buildSampleTemplate({ id: 'tpl_existing', name: 'Istniejący' });
    const incoming1 = buildSampleTemplate({ id: 'tpl_new_1', name: 'Nowy Z Kopii' });

    const payloadJson = JSON.stringify({
      version: '3.12.0',
      timestamp: '2026-11-20T00:00:00.000Z',
      structureTemplates: [incoming1, { invalid: true }],
    });

    const validated = validateImportJson(payloadJson);
    expect(validated.isValid).toBe(true);
    expect(validated.data?.structureTemplates).toHaveLength(2);

    const payload = validated.data!;
    const stats = inspectFilePayload(payload, 'kopia.json');
    expect(stats.structureTemplatesCount).toBe(2);

    const cfgMerge = createDefaultFileMergeConfig('f1', 'kopia.json', payload, true);
    expect(cfgMerge.importStructureTemplates).toBe(true);
    expect(cfgMerge.structureTemplatesStrategy).toBe('merge');

    const mergeResult = await executeMultiFileMerge(
      getDemoAppState(),
      {},
      [],
      [],
      [],
      [cfgMerge],
      [existing]
    );
    expect(mergeResult.mergedStructureTemplates.map((t) => t.id)).toEqual(['tpl_existing', 'tpl_new_1']);

    const cfgReplace = { ...cfgMerge, structureTemplatesStrategy: 'replace' as const };
    const replaceResult = await executeMultiFileMerge(
      getDemoAppState(),
      {},
      [],
      [],
      [],
      [cfgReplace],
      [existing]
    );
    expect(replaceResult.mergedStructureTemplates.map((t) => t.id)).toEqual(['tpl_new_1']);
  });

  it('ExportModal udostępnia checkbox Szablony Struktury Szkoły z licznikiem i przekazuje includeStructureTemplates', () => {
    const onExport = vi.fn();
    const tpl = buildSampleTemplate();
    render(
      React.createElement(ExportModal, {
        isOpen: true,
        onClose: vi.fn(),
        onExport,
        appState: getDemoAppState(),
        schedData: {},
        archive: [],
        snapshots: [],
        historyLogs: [],
        structureTemplates: [tpl],
      })
    );

    expect(screen.getByText(/1 szablonów/i)).toBeTruthy();
    const tplCb = screen.getByLabelText(/Szablony Struktury Szkoły/i) as HTMLInputElement;
    expect(tplCb.checked).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: /Pobierz Plik JSON/i }));
    expect(onExport).toHaveBeenCalledWith(
      expect.objectContaining({
        includeStructureTemplates: true,
      })
    );
  });

  it('ImportModal wyświetla sekcję Szablony struktury i pozwala wczytać je z kopii zapasowej', async () => {
    const incomingTpl = buildSampleTemplate({ id: 'tpl_imp_modal_1', name: 'Importowany Z Kopii' });
    const rawBackup = JSON.stringify({
      version: '3.12.0',
      timestamp: '2026-11-20T00:00:00.000Z',
      appState: getDemoAppState(),
      structureTemplates: [incomingTpl],
    });
    const onExecuteMultiImport = vi.fn();

    render(
      React.createElement(ImportModal, {
        isOpen: true,
        onClose: vi.fn(),
        initialRawFiles: [{ name: 'kopia.json', content: rawBackup }],
        currentAppState: getDemoAppState(),
        currentSchedData: {},
        currentArchive: [],
        currentSnapshots: [],
        currentHistoryLogs: [],
        currentStructureTemplates: [],
        onExecuteMultiImport,
      })
    );

    const section5Header = await screen.findByText(/5\. Archiwum, Punkty Przywracania i Dziennik Zdarzeń/i);
    fireEvent.click(section5Header);
    expect(await screen.findByText(/Szablony struktury \(1\)/i)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Scal i Zastosuj w Programie/i }));

    await vi.waitFor(() => {
      expect(onExecuteMultiImport).toHaveBeenCalledTimes(1);
    });
    const arg = onExecuteMultiImport.mock.calls[0][0];
    expect(arg.mergedStructureTemplates.map((t: SchoolStructureTemplate) => t.id)).toEqual(['tpl_imp_modal_1']);
  });
});
