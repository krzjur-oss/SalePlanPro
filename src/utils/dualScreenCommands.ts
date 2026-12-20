/**
 * SalePlan Pro – Walidacja i wykonywanie intencji (COMMAND) z Ekranu 2 po stronie Ekranu 1.
 */

import type { AppState } from '../types';
import type { DualScreenCommandPayload } from '../services/dualScreenService';
import { detectConflicts } from './conflictEngine';

export interface CommandExecutionOutcome {
  ok: boolean;
  error?: string;
  nextAppState?: AppState;
  notice?: string;
}

export function executeDualScreenCommand(
  currentState: AppState,
  command: DualScreenCommandPayload
): CommandExecutionOutcome {
  const pl = currentState.planLekcji;

  if (command.action === 'PLACE_LESSON') {
    const asg = pl.assignments.find((a) => a.id === command.assignmentId);
    if (!asg) {
      return { ok: false, error: 'Nie znaleziono wskazanego przydziału lekcji.' };
    }

    const targetClass = pl.classes.find((c) => c.id === command.classId);
    if (!targetClass) {
      return { ok: false, error: 'Nie znaleziono wskazanej klasy.' };
    }

    const cellKey = `${command.classId}|${command.dayIdx}|${command.hourIdx}`;
    const existing = pl.lessons?.[cellKey];
    if (existing && existing.assignmentId !== command.assignmentId && !command.allowOverwrite) {
      return {
        ok: false,
        error: `Slot ${targetClass.name} (dzień ${command.dayIdx + 1}, lekcja ${command.hourIdx + 1}) jest już zajęty przez inną lekcję.`,
      };
    }

    const nextLessons = {
      ...(pl.lessons || {}),
      [cellKey]: {
        assignmentId: command.assignmentId,
        locked: false,
      },
    };

    if (!command.allowConflict) {
      const conflicts = detectConflicts({
        ...pl,
        lessons: nextLessons,
      }).filter((c) => c.lessonKeys.includes(cellKey));
      if (conflicts.length > 0) {
        return {
          ok: false,
          error: conflicts[0].message,
        };
      }
    }

    return {
      ok: true,
      nextAppState: {
        ...currentState,
        planLekcji: {
          ...pl,
          lessons: nextLessons,
        },
      },
    };
  }

  if (command.action === 'REMOVE_LESSON') {
    if (!pl.lessons || !Object.prototype.hasOwnProperty.call(pl.lessons, command.cellKey)) {
      return { ok: true };
    }
    const nextLessons = { ...pl.lessons };
    delete nextLessons[command.cellKey];
    return {
      ok: true,
      nextAppState: {
        ...currentState,
        planLekcji: {
          ...pl,
          lessons: nextLessons,
        },
      },
    };
  }

  if (command.action === 'ASSIGN_ROOM') {
    const room = (pl.rooms || []).find((r) => r.id === command.roomId);
    if (!room) {
      return { ok: false, error: 'Nie znaleziono wskazanej sali.' };
    }
    const targetClassId = command.classId || pl.classes[0]?.id;
    if (!targetClassId) {
      return { ok: false, error: 'Brak aktywnej klasy dla przypisania sali.' };
    }
    const matchEntry = Object.entries(pl.lessons || {}).find(([k]) => {
      const parts = k.split('|');
      return (
        parts[0] === targetClassId &&
        parseInt(parts[1], 10) === command.dayIdx &&
        parseInt(parts[2], 10) === command.hourIdx
      );
    });
    if (!matchEntry) {
      return { ok: false, error: 'Wskazany slot nie zawiera lekcji do przypisania sali.' };
    }
    const asgId = matchEntry[1].assignmentId;
    const updatedAssignments = pl.assignments.map((a) =>
      a.id === asgId ? { ...a, roomId: command.roomId } : a
    );
    return {
      ok: true,
      nextAppState: {
        ...currentState,
        planLekcji: {
          ...pl,
          assignments: updatedAssignments,
        },
      },
      notice: `Przypisano salę ${command.roomName || room.name} do lekcji (Klasa: ${targetClassId}, Godz: ${command.hourIdx + 1})`,
    };
  }

  return { ok: false, error: 'Nieznana komenda z Ekranu 2.' };
}

export type SlotAvailabilityStatus =
  | 'free'
  | 'teacher_busy'
  | 'class_busy'
  | 'room_busy'
  | 'unavailable';

/**
 * Ocenia dostępność slotu przed kliknięciem na podstawie silnika detectConflicts.
 */
export function evaluatePoolSlotAvailability(
  planLekcji: AppState['planLekcji'],
  assignmentId: string,
  classId: string,
  dayIdx: number,
  hourIdx: number
): SlotAvailabilityStatus {
  const cellKey = `${classId}|${dayIdx}|${hourIdx}`;
  const existing = planLekcji.lessons?.[cellKey];
  if (existing && existing.assignmentId !== assignmentId) {
    return 'class_busy';
  }

  const candidateLessons = {
    ...(planLekcji.lessons || {}),
    [cellKey]: {
      assignmentId,
      locked: false,
    },
  };

  const conflicts = detectConflicts({
    ...planLekcji,
    lessons: candidateLessons,
  }).filter((c) => c.lessonKeys.includes(cellKey));

  if (conflicts.length === 0) return 'free';
  if (conflicts.some((c) => c.type === 'class')) return 'class_busy';
  if (conflicts.some((c) => c.type === 'teacher')) return 'teacher_busy';
  if (conflicts.some((c) => c.type === 'room')) return 'room_busy';
  return 'unavailable';
}
