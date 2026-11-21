/**
 * SalePlan Pro – System Planowania Lekcji, Sal i Dyżurów Nauczycielskich
 * Moduł: Definicje typów danych (TypeScript Types & Interfaces)
 * Opis: Centralny model domenowy struktur szkoły, planu lekcji, planu sal, dyżurów, uczniów SPE oraz wariantów.
 */

export interface School {
  name: string;
  short: string;
  phone?: string;
  web?: string;
  basePensumConfig?: Partial<Record<StandardPositionType, number>>; // Własne pensum bazowe per szkoła (np. wg uchwały organu prowadzącego)
  overtimeDefaultHandling?: 'overtime' | 'second_contract'; // Domyślne traktowanie nadwyżki > 1.0 etatu w szkole
}

export interface Hour {
  num: number;
  start: string;
  end: string;
}

export interface ClassRoom {
  id: string;
  name: string;
  desc?: string;
  type?: string;
  capacity?: number;
  isGrade1_3?: boolean;
  singleClassLimit?: boolean; // Gdy true dla sali sportowej/gimnastycznej, dozwolona jest tylko 1 klasa naraz (ścisły limit)
}

export interface Subject {
  id: string;
  name: string;
  short: string;
  color: string;
  defaultGroupPattern?: string;
}

export type StandardPositionType = 
  | 'przedmiotowy'   // 18h, 45 min (Karta Nauczyciela art. 42 ust. 3)
  | 'wspomagajacy'   // 20h, 45 min (pedagog specjalny / wspierający)
  | 'swietlica'      // 26h, 60 min (wychowawca świetlicy)
  | 'biblioteka'     // 30h, 60 min (nauczyciel bibliotekarz)
  | 'specjalista'    // 22h, 60 min (pedagog, psycholog, logopeda, terapeuta pedagogiczny)
  | 'doradca'        // 22h, 45 min (doradca zawodowy)
  | 'inny';          // stanowisko niestandardowe / organ prowadzący

export interface TeacherWorkloadPosition {
  id: string;
  type: StandardPositionType;
  title: string;          // np. "Matematyka", "Świetlica szkolna", "Psycholog"
  hours: number;          // liczba godzin w tygodniu przypisana do tego stanowiska
  basePensum: number;     // tygodniowe pensum bazowe (np. 18, 20, 26, 30, 22)
  unitMinutes: 45 | 60;   // 45 min (lekcyjne) lub 60 min (zegarowe)
  note?: string;
}

export interface TeacherWorkloadAnalysis {
  teacherId: string;
  positions: TeacherWorkloadPosition[];
  hours45min: number;         // suma godzin lekcyjnych 45 min
  hours60min: number;         // suma godzin zegarowych 60 min
  boardHours: number;         // godziny bezpośrednio przy tablicy (dydaktyka)
  totalAssignedHours: number; // łączna liczba godzin przydzielonych w planie / zadaniach
  nominalHours: number;       // deklarowane godziny ze stanowisk (np. 18, 26)
  totalFte: number;           // ułamek etatu, np. 1.00, 1.15, 0.75
  ftePercent: number;         // wymiar etatu w procentach (np. 100%, 115%)
  isCombinedPensum: boolean;  // czy nauczyciel łączy stanowiska o różnym pensum
  basePensum: number;         // bazowe pensum (lub pensum uśrednione jeśli łączone)
  averagedPensum: number;     // wyliczone pensum łączone: sum(h_i) / sum(h_i / P_i)
  overtimeHours: number;      // godziny ponadwymiarowe (nadgodziny w ramach etatu podstawowego)
  secondContractFte: number;  // wymiar drugiego etatu (ułamek ponad 1.0 etatu, np. 0.25)
  secondContractHours: number;// liczba godzin w ramach drugiego etatu
  overtimeHandling: 'overtime' | 'second_contract'; // sposób potraktowania nadwyżki ponad 1.0 etatu
  unfilledHours: number;      // godziny brakujące do pełnego etatu
  suggestedDutyLimit: number; // sugerowany limit dyżurów proporcjonalny do etatu i tablicy
  effectiveDutyLimit: number; // efektywny limit dyżurów (z uwzględnieniem ewentualnego nadpisania)
  dutyExempt: boolean;        // czy nauczyciel jest zwolniony z dyżurów
  hasNoAssignments: boolean;  // czy nauczyciel nie ma żadnych przydziałów ani godzin pozalekcyjnych
  timeEnvelope40h: {
    directTeachingMinutes: number;   // czas bezpośredni z uczniami (w minutach zegarowych)
    breakDutiesMinutes: number;      // szacowany czas dyżurów (np. 15 min * liczba dyżurów)
    statutoryAndPrepMinutes: number; // pozostały czas na przygotowanie, sprawdzanie prac, rady
    totalWeeklyMinutes: number;      // norma 2400 minut (40h)
  };
}

export interface Teacher {
  id: string;
  first: string;
  last: string;
  abbr: string;
  maxHours?: number;
  color?: string;
  overtimeHours?: number;
  availability?: string[]; // format: "dayIndex-hourNum" (np. "0-1")
  inactive?: boolean;
  inactiveComment?: string;
  substitutions?: string[]; // Format wpisów: "nieaktywnyNauczycielId|indeksDnia|nrLekcji" oznaczający przypisane zastępstwa
  preferredRooms?: string[]; // Lista preferowanych kluczy kolumn sal (np. ["f0_s0_104"])
  isAdministrative?: boolean;
  administrativeRole?: string;
  // Czynności i zadania realizowane poza tablicą (świetlica, pedagog, biblioteka, psycholog, logopeda, wspomagający)
  nonTeachingHours?: number; // Liczba godzin tygodniowo zadań poza tablicą
  nonTeachingRoles?: string[]; // Identyfikatory ról poza tablicą: 'swietlica' | 'biblioteka' | 'pedagog' | 'psycholog' | 'logopeda' | 'wspomagajacy' | 'terapeuta'
  nonTeachingDutyEligible?: boolean; // Czy nauczyciel bierze udział w dyżurach z tytułu godzin poza tablicą (domyślnie true)
  // Zaawansowane rozliczanie pensum i stanowisk (Karta Nauczyciela)
  workloadPositions?: TeacherWorkloadPosition[];
  customPensum?: number; // Ręczne nadpisanie pensum
  maxDutyCount?: number; // Ręczny limit liczby dyżurów tygodniowo
  dutyExempt?: boolean;  // Całkowite zwolnienie z dyżurów na korytarzach
  overtimeHandling?: 'overtime' | 'second_contract'; // 'overtime' = godziny ponadwymiarowe, 'second_contract' = drugi etat (odrębna umowa)
}

/**
 * Pracownik niepedagogiczny (obsługa, asystenci, woźni, personel wsparcia)
 * Może pełnić dyżury na korytarzach, stołówkach, w szatniach i wejściach do szkoły.
 */
export interface SupportStaff {
  id: string;
  first: string;
  last: string;
  abbr: string; // Unikalny identyfikator / skrót (np. W1, AS1, SZ1)
  role: string; // Stanowisko, np. 'Woźny / Ochrona', 'Pomoc nauczyciela', 'Asystent ucznia', 'Szatniarz', 'Pracownik obsługi'
  color?: string;
  weeklyHours?: number; // Tygodniowy wymiar czasu pracy w szkole (np. 40, 20)
  availability?: string[]; // Format: "dayIndex-hourNum" (np. "0-1") oznaczający obecność w szkole
  dutyEligible?: boolean; // Czy bierze udział w dyżurach korytarzowych / szkolnych (domyślnie true)
  notes?: string;
  inactive?: boolean;
  inactiveComment?: string;
}


export interface SchoolGroup {
  id: string;
  name: string;
  color?: string;
  classId?: string;
  partitionId?: string;
  studentIds?: string[];
}

export interface Assignment {
  id: string;
  classId: string;
  teacherId: string | null;
  supportTeacherId?: string | null;
  subjectId: string;
  roomId: string | null;
  hoursPerWeek: number;
  groupId: string | null;
  linkedGroupIds?: string[];
  linkedClassIds?: string[];
  preferredBlockSize?: number;
}

export interface Lesson {
  assignmentId: string;
  locked: boolean;
  supportTeacherId?: string | null;
}

export interface LessonsState {
  [key: string]: Lesson; // "classId|day|hour" lub "classId|day|hour|groupId"
}

export type StudentSupportType = 'ni' | 'wsp' | 'rewa' | 'korekta' | 'logopedia' | 'psycholog' | 'pedagog';

export interface SpecialStudent {
  id: string;
  firstName: string;
  lastName: string;
  classId: string | null;
  type: 'ni' | 'rewa' | 'wsp' | 'korekta' | 'logopedia' | 'psycholog' | 'pedagog' | string;
  supportTypes?: ('ni' | 'wsp' | 'rewa' | 'korekta' | 'logopedia' | 'psycholog' | 'pedagog' | string)[];
  supportHours?: {
    ni?: number;
    wsp?: number;
    rewa?: number;
    korekta?: number;
    logopedia?: number;
    psycholog?: number;
    pedagog?: number;
    [key: string]: number | undefined;
  };
  note?: string;
  supportTeacherIds?: string[]; // Wielu nauczycieli wspomagających na lekcji ogólnej
  homeTeachingInSchool?: boolean; // Czy nauczanie indywidualne jest realizowane w szkole (true) czy w domu (false/undefined)
}

export interface SpecialAssignment {
  id: string;
  studentId: string;
  teacherId: string | null;
  supportTeacherId?: string | null;
  roomId?: string | null;
  hoursPerWeek: number;
  withClass: boolean;
  subjectId: string;
  supportType?: 'ni' | 'wsp' | 'rewa' | 'korekta' | 'logopedia' | 'psycholog' | 'pedagog' | string;
  preferredBlockSize?: number;
  isGroup?: boolean;
  groupName?: string;
  linkedStudentIds?: string[];
}

export interface SpecialLesson {
  assignmentId: string;
  locked?: boolean;
}

export interface SpecialLessonsState {
  [key: string]: SpecialLesson; // "studentId|day|hour|assignmentId"
}

export interface SpecialAbsencesState {
  [key: string]: boolean; // "studentId|day|hour"
}

export interface Building {
  id: string;
  name: string;
  address?: string;
  multi?: boolean;
  singleClassLimit?: boolean; // Gdy true dla obiektów sportowych, wymusza pojedynczą klasę w danym oknie czasowym
  hasCustomStructure?: boolean;
  customFloors?: string[];
  customSegments?: string[];
}

export interface Room {
  id: string;
  num: string;
  sub?: string;
}

export interface Segment {
  id: string;
  name: string;
  rooms: Room[];
}

export interface Floor {
  id: string;
  name: string;
  color: string;
  buildingIdx: number;
  segments: Segment[];
}

export interface SchedCell {
  teacherAbbr?: string;
  supportTeacherAbbr?: string;
  classes: string[];
  className: string;
  subject: string;
  note?: string;
  locked?: boolean;
  isHomeroom?: boolean;
  _bridgeMeta?: {
    assignmentId?: string;
    classId?: string;
    teacherId?: string | null;
    subjectId?: string | null;
    roomId?: string | null;
    groupId?: string | null;
    linkedClassIds?: string[];
    linkedGroupIds?: string[];
    suggestedRoom?: string | null;
    className?: string;
    subject?: string;
    teacherAbbr?: string;
    supportTeacherAbbr?: string;
  };
}

export interface SchedDataYDH {
  [colKey: string]: SchedCell | SchedCell[];
}

export interface SchedDataYear {
  [dayIdx: number]: {
    [hourKey: string]: SchedDataYDH;
  };
}

export interface SchedData {
  [yearKey: string]: SchedDataYear;
}

export interface Homeroom {
  className: string;
  teacherAbbr?: string;
  className2?: string;
  teacherAbbr2?: string;
}

export interface HomeroomState {
  [colKey: string]: Homeroom;
}

export interface Class {
  id: string;
  name: string;
  color: string;
  groupIds: string[];
  group?: string;
  year?: number | null;
  students?: number | null;
  abbr?: string;
  baseClass?: string;
}

export type SPESlotMode = 'class_regular' | 'class_support' | 'individual' | 'group_special' | 'exempt';

export interface SPESlotAssignment {
  id: string; // np. "studentId|dzien|godzina"
  studentId: string;
  dayIdx: number;
  hourIdx: number;
  mode?: SPESlotMode; // 'class_regular' | 'class_support' | 'individual' | 'group_special' | 'exempt'
  type?: 'wsp' | 'rewa' | 'ni' | 'korekta' | 'logopedia' | 'psycholog' | 'pedagog' | string;
  withClass: boolean; // true = lekcja w oddziale, false = indywidualne 1:1, grupa łączona lub zwolnienie
  isGroup?: boolean;
  groupName?: string;
  linkedStudentIds?: string[];
  specialAssignmentId?: string | null;
  teacherId?: string | null; // Główny prowadzący lub terapeuta
  supportTeacherId?: string | null; // Nauczyciel wspomagający
  roomId?: string | null;
  subjectId?: string | null;
  exemptReason?: string; // np. "Zwolnienie z II języka", "Zwolnienie z WF", "Czas wolny"
  note?: string;
}

export interface SPEPlanState {
  slotAssignments: SPESlotAssignment[];
}

export interface PlanLekcjiState {
  meta: {
    schoolName: string;
    year: string;
    modifiedAt?: string;
  };
  hours: Hour[];
  classes: Class[];
  teachers: Teacher[];
  rooms: ClassRoom[];
  subjects: Subject[];
  schoolGroups: SchoolGroup[];
  assignments: Assignment[];
  lessons: LessonsState;
  specialStudents: SpecialStudent[];
  specialAssignments: SpecialAssignment[];
  specialLessons: SpecialLessonsState;
  specialAbsences: SpecialAbsencesState;
  spePlan?: SPEPlanState;
}

export interface MiejsceDyzuru {
  id: string;
  name: string;
  desc?: string;
  floor?: string;
  teachersNeeded?: number;
  connectedRooms?: string[];
  isTransitional?: boolean;
}

export interface Przerwa {
  num: number;
  start: string;
  end: string;
  name: string;
}

export interface DyzurEntry {
  teacherAbbr: string;
  locked: boolean;
  note?: string;
  isUnneeded?: boolean; // Dyżur oznaczony ręcznie jako niepotrzebny / zbędny
}

export interface DyzuryState {
  [key: string]: DyzurEntry; // "miejsceId|dzien|przerwa"
}

export interface PlanDyzuryState {
  miejsca: MiejsceDyzuru[];
  przerwy: Przerwa[];
  harmonogram: DyzuryState;
  settings: {
    autoBalance: boolean;
    maxPerTeacher: number;
    excludeTeachers: string[];
    maxMinutesPerTeacher?: number;
    maxConsecutiveDuties?: number;
    excludeAfterLastLesson?: boolean;
    skipDutyIfNoClassesOnCorridor?: boolean;
    firstGradeAdaptationDuty?: boolean;
    firstGradeAdaptationDurationMonths?: number; // np. 1 lub 2 miesiące
    firstGradeEscortDuration?: number; // np. 15 min na odprowadzenie
    firstGradeCustomClassIds?: string[];
    countAdaptationInFTE?: boolean; // czy wliczać czas dyżurów w sali/odprowadzania do limitu tygodniowego
    peSupervisionDuty?: boolean; // Nadzór szatni i sal sportowych przy lekcjach WF
    peSupervisionBreaks?: 'before_and_after' | 'after_only' | 'before_only'; // Przerwy objęte nadzorem przy WF
    peCustomSubjectIds?: string[]; // Przedmioty uznawane za WF / sportowe
    countPeSupervisionInFTE?: boolean; // Wliczanie nadzoru szatni do tygodniowego limitu dyżurów
  };
}

export interface AdaptationDutySlot {
  dayIdx: number;
  breakNum: number;
  type: 'classroom' | 'escort'; // 'classroom' = opieka w sali, 'escort' = odprowadzanie
  classId: string;
  className: string;
  roomNum?: string;
  teacherAbbr: string;
  teacherName?: string;
  durationMinutes: number;
  timeRange: string;
}

export interface GeneratorSettings {
  maxGapsPerTeacher: number;
  obeyAvailability: boolean;
  avoidExtremes: boolean;
  avoidExtremesSubjectIds?: string[];
  noStudentGaps: boolean;
  allowDoubleBlocks: boolean;
  includeSpecialNI: boolean;
  limitComputerLabs: boolean;
  customComputerLabsCount: number;
  minAvailableSubstitutionTeachersPerSlot?: number;

  genPriorityHomerooms: boolean;
  genPriorityTeachers: boolean;
  genExcludeWF: boolean;
  genAutoPlaceWF: boolean;
  genClearExisting: boolean;

  forceOptionalToExtremes?: boolean;
  optionalSubjectIds?: string[];
  preserveUnlockedManualLessons?: boolean;
  teacherConfigs?: Record<string, { teacherId: string; role: 'teacher' | 'deputy' | 'director'; maxGaps: number | null; spreadObligation: boolean }>;
}

export interface AppState {
  yearKey: string;
  yearLabel: string;
  hours: string[]; // Godziny w Planie Sal (klucze slotów czasowych)
  timeslots: Hour[]; // Godziny lekcyjne: początek, koniec, etykieta
  school: School;
  buildings: Building[];
  floors: Floor[];
  classes: Class[]; // Klasy w Planie Sal
  teachers: Teacher[]; // Nauczyciele w Planie Sal
  supportStaff?: SupportStaff[]; // Pracownicy niepedagogiczni (obsługa, asystenci, woźni dyżurujący)
  subjects: Subject[]; // Przedmioty w Planie Sal
  homerooms: HomeroomState;
  planLekcji: PlanLekcjiState;
  dyzury: PlanDyzuryState;
  generatorSettings?: GeneratorSettings;
  planSyncHash?: string;
  revision?: number;
  tabId?: string;
  _revision?: number;
  _tabId?: string;
}

export interface ArchiveEntry {
  yearKey: string;
  label: string;
  savedAt: string;
  config: AppState;
}

export interface SnapshotEntry {
  id: string;
  name: string;
  createdAt: string;
  isManual?: boolean;
  appState: AppState;
  schedData: SchedData;
  comment?: string;
  stats?: {
    assignedLessonsCount: number;
    classesCount: number;
    teachersCount: number;
  };
}

export interface AutosaveVersion {
  id: string;
  timestamp: string;
  appState?: AppState;
  schedData?: SchedData;
  revision?: number;
  key?: string;
  stats?: {
    lessonsCount?: number;
    teachersCount?: number;
    classesCount?: number;
    yearLabel?: string;
  };
}

export interface UndoEntry {
  label: string;
  yearKey: string;
  day: number;
  scope: 'day' | 'year';
  snapshot: any; // Migawka stanu schedData
}

export interface AppEventLog {
  id: string;
  timestamp: string;
  actionType: 'restore' | 'import' | 'reset' | 'snapshot_create' | 'snapshot_delete' | 'undo' | 'redo' | 'other';
  description: string;
  details?: string;
}

export interface AppErrorLog {
  id: string;
  timestamp: string;
  message: string;
  stack?: string;
  type: 'runtime' | 'promise' | 'manual' | 'sw';
  userAgent: string;
  url: string;
}

export interface SchoolStructureTemplateContents {
  schoolInfo: boolean;
  timeslots: boolean;
  pensumConfig: boolean;
  infrastructure: boolean;
  subjects: boolean;
  teachers: boolean;
  supportStaff: boolean;
  classes: boolean;
  schoolGroups: boolean;
  specialStudents: boolean;
  homerooms: boolean;
  assignments: boolean;
  dutySpots: boolean;
  dutyBreaksSettings?: boolean;
  generatorSettings: boolean;
}

export interface SchoolStructureTemplateStats {
  classesCount: number;
  teachersCount: number;
  roomsCount: number;
  subjectsCount: number;
  buildingsCount: number;
  dutySpotsCount: number;
}

export interface SchoolStructureTemplate {
  id: string;
  name: string;
  description?: string;
  createdAt: string;
  sourceYear?: string;
  isBuiltIn?: boolean;
  schoolType?: 'sp' | 'lo' | 'tech' | 'bs' | 'zsp' | 'custom';
  schemaVersion?: 1 | 2;
  contents?: SchoolStructureTemplateContents;
  tags?: string[];
  customTags?: string[];
  stats?: SchoolStructureTemplateStats;
  structure: {
    school?: Partial<School> & { name?: string; short?: string };
    timeslots?: Hour[];
    hours?: string[];
    buildings?: Building[];
    floors?: Floor[];
    subjects?: Subject[];
    teachers?: Teacher[];
    supportStaff?: SupportStaff[];
    classes?: Class[];
    schoolGroups?: SchoolGroup[];
    rooms?: ClassRoom[];
    homerooms?: HomeroomState;
    assignments?: Assignment[];
    specialStudents?: SpecialStudent[];
    specialAssignments?: SpecialAssignment[];
    dutySpots?: MiejsceDyzuru[];
    dutyBreaks?: Przerwa[];
    dutySettings?: PlanDyzuryState['settings'];
    generatorSettings?: GeneratorSettings;
  };
}

// -------------------------------------------------------------
// PLAN VARIANTS (WARIANTY PLANU LEKCJI / SEMESTRY / SCENARIUSZE)
// -------------------------------------------------------------
export type PlanVariantTag = 'semestr_1' | 'semestr_2' | 'roboczy' | 'awaryjny' | 'praktyki' | 'inna';

export interface PlanVariantData {
  lessons: LessonsState;
  schedData: SchedData;
  assignments?: Assignment[];
  specialLessons?: SpecialLessonsState;
  specialAbsences?: SpecialAbsencesState;
  spePlan?: SPEPlanState;
  dyzury?: DyzuryState;
}

export interface PlanVariantStats {
  totalLessons: number;
  classesCount: number;
  teachersCount: number;
  roomsUsedCount: number;
  windowsCount?: number;
}

export interface PlanVariant {
  id: string;
  name: string;
  tag: PlanVariantTag;
  description?: string;
  validFrom?: string; // YYYY-MM-DD
  validTo?: string;   // YYYY-MM-DD
  isActiveNow?: boolean;
  createdAt: string;
  updatedAt: string;
  color: string;
  isDefault?: boolean;
  data: PlanVariantData;
  stats?: PlanVariantStats;
}

export interface PlanDiffItem {
  id: string;
  classId: string;
  className: string;
  day: number;
  hour: number;
  hourLabel: string;
  status: 'added' | 'removed' | 'changed' | 'room_changed' | 'teacher_changed';
  variantALesson?: Lesson | null;
  variantBLesson?: Lesson | null;
  details: {
    subjectA?: string;
    subjectB?: string;
    teacherA?: string;
    teacherB?: string;
    roomA?: string;
    roomB?: string;
  };
}

// -------------------------------------------------------------
// SZYBKIE ZASTĘPSTWA DZIENNE (DAILY SUBSTITUTIONS)
// -------------------------------------------------------------
export * from './types/substitutions';

// -------------------------------------------------------------
// AUDYTOR HIGIENY PLANU UCZNIA WG MEN (STUDENT HYGIENE AUDITOR)
// -------------------------------------------------------------
export * from './types/hygiene';

// -------------------------------------------------------------
// ZAAWANSOWANE RAPORTY I KODY QR (EXCEL & MOBILE QR CODES)
// -------------------------------------------------------------
export * from './types/reports';

// -------------------------------------------------------------
// PORÓWNYWARKA WARIANTÓW SPLIT-SCREEN DIFF (MODULE 4)
// -------------------------------------------------------------
export * from './types/variantDiff';


