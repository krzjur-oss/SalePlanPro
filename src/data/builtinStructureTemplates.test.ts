import { describe, expect, it } from 'vitest';
import { BUILT_IN_TEMPLATES } from './builtinStructureTemplates';
import {
  computeTemplateStats,
  computeTemplateTags,
  validateTemplate,
} from '../utils/structureTemplate';

describe('BUILT_IN_TEMPLATES consistency', () => {
  it('zawiera co najmniej jeden wbudowany szablon o unikalnym id i poprawnej walidacji v2', () => {
    expect(BUILT_IN_TEMPLATES.length).toBeGreaterThanOrEqual(2);
    const ids = new Set<string>();

    for (const tpl of BUILT_IN_TEMPLATES) {
      expect(tpl.id).toBeTruthy();
      expect(ids.has(tpl.id)).toBe(false);
      ids.add(tpl.id);

      expect(tpl.isBuiltIn).toBe(true);
      expect(tpl.schemaVersion).toBe(2);

      const validation = validateTemplate(tpl);
      expect(validation.isValid).toBe(true);
      expect(validation.errors).toEqual([]);
    }
  });

  it('statystyki (stats) i tagi każdego wzorca zgadzają się z rzeczywistą liczbą elementów w structure', () => {
    for (const tpl of BUILT_IN_TEMPLATES) {
      const s = tpl.structure;
      const computed = computeTemplateStats(s);

      expect(tpl.stats).toEqual(computed);
      expect(tpl.stats?.classesCount).toBe((s.classes || []).length);
      expect(tpl.stats?.teachersCount).toBe((s.teachers || []).length);
      expect(tpl.stats?.roomsCount).toBe((s.rooms || []).length);
      expect(tpl.stats?.subjectsCount).toBe((s.subjects || []).length);
      expect(tpl.stats?.buildingsCount).toBe((s.buildings || []).length);
      expect(tpl.stats?.dutySpotsCount).toBe((s.dutySpots || []).length);
      expect(tpl.tags).toEqual(computeTemplateTags(s, tpl.schoolType));
    }
  });

  it('wszystkie identyfikatory oraz skróty (id, abbr, short, name) wewnątrz wzorca są unikalne', () => {
    for (const tpl of BUILT_IN_TEMPLATES) {
      const s = tpl.structure;

      const expectUnique = (values: string[], label: string) => {
        const seen = new Set<string>();
        for (const val of values) {
          expect(val.trim().length, `${tpl.id}: pusty ${label}`).toBeGreaterThan(0);
          expect(seen.has(val), `${tpl.id}: zduplikowany ${label} "${val}"`).toBe(false);
          seen.add(val);
        }
      };

      expectUnique((s.classes || []).map((c) => c.id), 'class.id');
      expectUnique((s.classes || []).map((c) => c.name.trim().toLowerCase()), 'class.name');

      expectUnique((s.teachers || []).map((t) => t.id), 'teacher.id');
      expectUnique((s.teachers || []).map((t) => t.abbr.trim().toUpperCase()), 'teacher.abbr');

      expectUnique((s.subjects || []).map((sub) => sub.id), 'subject.id');
      expectUnique((s.subjects || []).map((sub) => sub.short.trim().toUpperCase()), 'subject.short');

      expectUnique((s.rooms || []).map((r) => r.id), 'room.id');
      expectUnique((s.rooms || []).map((r) => r.name.trim().toLowerCase()), 'room.name');

      expectUnique((s.buildings || []).map((b) => b.id), 'building.id');
      expectUnique((s.dutySpots || []).map((sp) => sp.id), 'dutySpot.id');
    }
  });

  it('sale na piętrach, gabinety domowe, preferowane sale, przydziały i dyżury nie odwołują się do nieistniejących sal ani encji', () => {
    for (const tpl of BUILT_IN_TEMPLATES) {
      const s = tpl.structure;
      const rooms = s.rooms || [];
      const floors = s.floors || [];
      const buildings = s.buildings || [];
      const teachers = s.teachers || [];
      const classes = s.classes || [];
      const subjects = s.subjects || [];
      const groups = s.schoolGroups || [];

      const roomIds = new Set(rooms.map((r) => r.id));
      const roomNames = new Set(rooms.map((r) => r.name));
      const roomById = new Map(rooms.map((r) => [r.id, r]));
      const floorRoomIds = new Set<string>();
      const allRoomRefKeys = new Set<string>();

      for (const r of rooms) {
        allRoomRefKeys.add(r.id);
        allRoomRefKeys.add(r.name);
      }

      floors.forEach((fl) => {
        expect(fl.buildingIdx).toBeGreaterThanOrEqual(0);
        expect(fl.buildingIdx).toBeLessThan(buildings.length);

        fl.segments.forEach((seg) => {
          seg.rooms.forEach((segRoom) => {
            expect(
              roomIds.has(segRoom.id),
              `${tpl.id}: sala piętra ${segRoom.id} nie istnieje w structure.rooms`
            ).toBe(true);
            const fullRoom = roomById.get(segRoom.id);
            expect(fullRoom?.name).toBe(segRoom.num);
            expect(floorRoomIds.has(segRoom.id)).toBe(false);
            floorRoomIds.add(segRoom.id);
            allRoomRefKeys.add(`${fl.id}|${seg.id}|${segRoom.num}`);
          });
        });
      });

      // Każda sala z structure.rooms powinna występować w strukturze pięter
      for (const r of rooms) {
        expect(
          floorRoomIds.has(r.id),
          `${tpl.id}: sala ${r.id} (${r.name}) nie jest przypisana do żadnego piętra`
        ).toBe(true);
        expect(roomNames.has(r.name)).toBe(true);
      }

      const classIds = new Set(classes.map((c) => c.id));
      const classNamesNorm = new Set(classes.map((c) => c.name.trim().toLowerCase()));
      const teacherIds = new Set(teachers.map((t) => t.id));
      const teacherAbbrsNorm = new Set(teachers.map((t) => t.abbr.trim().toUpperCase()));
      const subjectIds = new Set(subjects.map((sub) => sub.id));
      const groupIds = new Set(groups.map((g) => g.id));

      for (const t of teachers) {
        for (const pref of t.preferredRooms || []) {
          expect(allRoomRefKeys.has(pref)).toBe(true);
        }
      }

      for (const [roomKey, hr] of Object.entries(s.homerooms || {})) {
        expect(allRoomRefKeys.has(roomKey)).toBe(true);
        expect(classNamesNorm.has(hr.className.trim().toLowerCase())).toBe(true);
        if (hr.teacherAbbr) {
          expect(teacherAbbrsNorm.has(hr.teacherAbbr.trim().toUpperCase())).toBe(true);
        }
      }

      for (const spot of s.dutySpots || []) {
        for (const connected of spot.connectedRooms || []) {
          expect(allRoomRefKeys.has(connected)).toBe(true);
        }
      }

      for (const asg of s.assignments || []) {
        expect(classIds.has(asg.classId)).toBe(true);
        expect(subjectIds.has(asg.subjectId)).toBe(true);
        if (asg.teacherId) expect(teacherIds.has(asg.teacherId)).toBe(true);
        if (asg.supportTeacherId) expect(teacherIds.has(asg.supportTeacherId)).toBe(true);
        if (asg.roomId) expect(roomIds.has(asg.roomId)).toBe(true);
        if (asg.groupId) expect(groupIds.has(asg.groupId)).toBe(true);
      }

      // Wzorce wbudowane nie mogą zawierać danych osobowych uczniów SPE
      expect(s.specialStudents || []).toEqual([]);
      expect(s.specialAssignments || []).toEqual([]);
    }
  });
});
