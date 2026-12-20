# Historia Zmian — SalePlan Pro (CHANGELOG)

Wszystkie istotne zmiany i wydania w projekcie **SalePlan Pro** są dokumentowane w tym pliku.  
Projekt stosuje konwencję wersjonowania semantycznego (SemVer) oraz standardy dokumentacji wydań.

---

## [3.18.0] — 2026-12-20
### 🖥️ Stabilizacja i Optymalizacja Trybu Dwóch Ekranów (A1–A4)

#### Poprawki i Usprawnienia:
*   **A1 — Usunięcie pętli `HANDSHAKE ↔ ACK` i naprawa heartbeat (`src/components/CompanionWindowView.tsx`, `src/App.tsx`, `src/services/dualScreenService.ts`, `src/utils/validationSchemas.ts`)**:
    *   Efekt subskrypcji w `CompanionWindowView` uruchamia się teraz dokładnie raz przy montowaniu (`useEffect(..., [])`), a `lastHeartbeat` przeniesiono do `useRef`, dzięki czemu odpowiedź `HANDSHAKE_ACK` nie powoduje już lawiny komunikatów `HANDSHAKE`.
    *   Wprowadzono stały interwał `PING` co 3 s oraz odpowiedź `PONG` (bez pełnego stanu) z Okna 1; pełny stan jest wysyłany wyłącznie na `HANDSHAKE`.
    *   Stan połączenia w Oknie 1 opiera się na ostatnim sygnale z Ekranu 2 (`lastCompanionSeenAt` w refie, stanie i `sessionStorage`), a `COMPANION_CLOSED` natychmiast oznacza Ekran 2 jako nieaktywny — odświeżenie (F5) Okna 1 nie powoduje migotania trybu.
    *   Dodano pole `rev?: number` do `DualScreenMessage` i `DualScreenMessageSchema`; Okno 2 odrzuca przestarzałe komunikaty z `rev < lastAcceptedRevRef.current` (poza `HANDSHAKE_ACK`), zachowując porównanie `timestamp` wyłącznie jako rezerwę.
*   **A2 — Okno towarzyszące nie jest „drugim pisarzem” (`src/App.tsx`, `src/components/CompanionWindowView.tsx`)**:
    *   Przeniesiono `isCompanionMode` przed wszystkie efekty w `App.tsx` i pominięto w trybie `?mode=companion` inicjalizację migracji `initStorage`, subskrypcję `multiTabStateService`, debounced autosave, zapis przy zmianie zakładki, `flushNow` / `writeSyncMirror`, `pushAutosaveVersion`, `setBeforeLockHook`, synchronizację archiwum/snapshotów/dziennika/wariantów oraz interwały wykrywania ekranów.
    *   Usunięto z `CompanionWindowView.tsx` wszystkie bezpośrednie zapisy do bazy (`setStorageItem`, `persistAppStateAndSchedWithConflictCheck`) oraz efekty uboczne z updaterów `setState` (obliczanie stanu przez `appStateRef` / `planVariantsRef`).
    *   W Oknie 1 obsługa `UPDATE_LESSONS`, `UPDATE_SCHED_DATA`, `UPDATE_DUTIES` i `ASSIGN_ROOM_CLICK` przechodzi przez standardową zmianę stanu i autozapis z kontrolą rewizji (bez bezpośredniego `setStorageItem` i bez `forceOverwrite: true`).
*   **A3 — Wykrywanie i otwieranie drugiego ekranu (`src/services/dualScreenService.ts`)**:
    *   Usunięto fałszywą heurystykę szerokości `>= 2560`; gdy obecne jest `screen.isExtended`, aplikacja ufa wyłącznie tej wartości. Heurystyka pozostaje wyłącznie jako ostateczna rezerwa dla przeglądarek bez `isExtended` przy ekranach łączonych ultrawide (`width >= 3000` i proporcje `>= 3:1`).
    *   W `openCompanionWindow` najpierw synchronicznie wywoływane jest `window.open(...)` (przed `await getScreenDetails()`), aby uniknąć blokady pop-upów po monicie o uprawnienia, a następnie przenoszenie przez `moveTo` / `resizeTo`.
    *   Dodano nasłuch zdarzenia `screenschange` na obiekcie `ScreenDetails` (rezerwa interwałowa obniżona do 15 s) oraz zapamiętywanie etykiety docelowego monitora w `localStorage` (`saleplan_companion_screen_label`).
*   **A4 — Niezależna nawigacja Ekranu 2 i „Śledź Ekran 1” (`src/components/CompanionWindowView.tsx`, `src/App.tsx`, `src/services/dualScreenService.ts`, `src/utils/validationSchemas.ts`)**:
    *   Dodano stan `followMaster` zapisywany w `localStorage` (`saleplan_companion_follow_master`, domyślnie `true`) oraz przełącznik **„Śledź Ekran 1”** w nagłówku Ekranu 2.
    *   Ręczne kliknięcie zakładki na Ekranie 2 wyłącza `followMaster`; `STATE_SYNC` nigdy nie zmienia zakładki i nie przenosi już pola `currentTab`, a `TAB_CHANGE` przełącza zakładkę wyłącznie przy aktywnym śledzeniu.
    *   Dodano komunikat `REQUEST_TAB`, na który Okno 1 odpowiada aktualnym `TAB_CHANGE` po ponownym włączeniu śledzenia.
*   **Testy i jakość kodu**:
    *   Dodano testy Vitest: `CompanionHandshake.test.tsx`, `CompanionNoWrites.test.tsx`, `dualScreenService.test.ts` oraz `CompanionNavigation.test.tsx`.
    *   Liczba użyć `any` w projekcie spadła poniżej limitu budżetu (`178 / 181`).

---

## [3.17.1] — 2026-12-14
### 🔒 Naprawa Kodów QR (Brak Danych Demo), Rzeczywista Akceptacja Regulaminu z `TERMS_VERSION`, Ujednolicenie Licencji i Audyt Dev

#### Bezpieczeństwo i Poprawki:
*   **P1 — Kody QR nie otwierają już danych demonstracyjnych na urządzeniach bez zapisanego planu (`src/App.tsx`, `src/services/qrPlanService.ts`, `src/components/EksportIRaporty.tsx`)**:
    *   W trybie `?view=mobile_plan` aplikacja rozróżnia brak klucza `APP_STATE` w pamięci przeglądarki od stanu zapisanego przez użytkownika i zamiast widoku `MobilePlanViewer` z danymi demo prezentuje czytelny komunikat na telefonie z przyciskiem powrotu do programu.
    *   W `buildMobilePlanUrl` zastąpiono statyczną domenę w gałęzi bez `window` ścieżką względną z uwzględnieniem `yearKey`.
    *   W `EksportIRaporty.tsx` zaktualizowano opis funkcji oraz dodano ostrzeżenie o działaniu kodów QR wyłącznie w przeglądarce/profilu z zapisanym planem; na wydrukach A4 (`generateQrPrintHtml`) dodano stosowny dopisek przechodzący przez `escapeHtml`.
    *   <!-- Pomysł na przyszłość (wariant rozszerzony QR): kod QR ze skompresowaną migawką planu pojedynczej klasy w adresie URL albo eksport statycznego pliku HTML/PDF dla klasy działającego niezależnie między urządzeniami. -->
*   **P2 — Rzeczywista akceptacja regulaminu i osobne wersjonowanie dokumentów (`src/components/TermsModal.tsx`, `src/App.tsx`, `src/constants/legal.ts`)**:
    *   Pole oświadczenia w `TermsModal` startuje jako odznaczone (`useState(false)`), przycisk akceptacji posiada atrybuty `disabled` / `aria-disabled`, stan wizualnie nieaktywny, podpowiedź tekstową oraz strażnik w handlerze, a przycisk zamknięcia (`✕`) jest widoczny wyłącznie w trybie `isReviewMode`.
    *   Wprowadzono stałą `TERMS_VERSION = '2026-12-14'` niezależną od `CURRENT_VERSION` aplikacji (`3.17.1`), zapisywaną w payloadzie akceptacji (`termsVersion`) i wymuszającą jednorazową ponowną akceptację przy zmianie dokumentów prawnych lub braku pola `termsVersion`.
*   **P3 — Ujednolicenie dokumentów prawnych (`REGULAMIN`, `LICENSE`, `TermsModal.tsx`, `OProgramie.tsx`, `README.md`, `Changelog.tsx`)**:
    *   Wprowadzono we wszystkich dokumentach i interfejsie jednolitą nazwę licencji **„Darmowa Licencja Szkolno-Prywatna (Zastrzeżona)”** (EN: *Free School and Private Use License (Proprietary)*), wspólny zakres (bezpłatny użytek szkolny oraz prywatny/domowy), jedyny adres kontaktowy `kjureczek@proton.me`, spójne oznaczenie autora (`mgr Krzysztof Jureczek`), poprawioną pisownię w `LICENSE` (`jakiejkolwiek`) oraz jedno zdanie w §4 RODO o logach IP serwera hostingowego GitHub Pages.
*   **P4 — Aktualizacja narzędzi deweloperskich i testy regresyjne (`package-lock.json`, `TermsModal.test.tsx`, `App.test.tsx`, `qrPlanService.test.ts`)**:
    *   Zaktualizowano łańcuch `eslint` / `@typescript-eslint/*` / `minimatch` / `cross-spawn` poleceniem `npm audit fix` do **0 podatności** przy zachowaniu lokalnego pakietu `xlsx` (`vendor/xlsx-0.20.3.tgz`) oraz dodano testy regresyjne dla P1–P3.

---

## [3.17.0] — 2026-11-21
### 🏗️ Szablony Struktury Szkoły v2, Selekcja Pojedynczych Elementów, Wspólny Awans Klas (I–VIII / Rzymskie), Normalizacja Referencji, Ochrona RODO i Wspólny Modal Potwierdzeń

#### Nowości i Usprawnienia:
*   **Szablony Struktury Szkoły v2 (`src/types.ts`, `src/utils/structureTemplate.ts`, `src/components/StructureTemplatesModal.tsx`)**:
    *   Rozszerzono `SchoolStructureTemplate` o `schemaVersion: 2` oraz jawne flagi `contents` (`schoolInfo`, `timeslots`, `pensumConfig`, `infrastructure`, `subjects`, `teachers`, `supportStaff`, `classes`, `schoolGroups`, `specialStudents`, `homerooms`, `assignments`, `dutySpots`, `dutyBreaksSettings`, `generatorSettings`); przy zapisie pomijane są klucze niezaznaczonych sekcji zamiast zapisywania pustych tablic i obiektów.
    *   Utworzono walidator `validateTemplate(raw)` oparty na schematach Zod (`src/utils/validationSchemas.ts`) z limitem rozmiaru pliku **5 MB** oraz funkcje `computeTemplateStats(structure)` i `computeTemplateTags(structure)` wyliczające statystyki i tagi wyłącznie ze struktury szablonu; błędne rekordy odczytywane z pamięci lub importowane z pliku są pomijane bez blokowania listy, a render wykorzystuje bezpieczne fallbacki.
    *   Przy wdrażaniu sekcje są warunkowane przez `template.contents` (dla szablonów v1 wyliczane z niepustości pól), a sekcje nieobecne w szablonie są automatycznie odznaczone i wyszarzone.
    *   Wydzielono wbudowane wzorce do `src/data/builtinStructureTemplates.ts`, naprawiono dane wzorca `builtin_lo_standard` (30 nauczycieli, 22 sale, 20 przedmiotów, 6 miejsc dyżurów) oraz dodano testy spójności wzorców.
*   **Wybór na Poziomie Elementów, Zależności, Podgląd i CRUD (`StructureTemplatesModal.tsx`, `structureTemplate.ts`)**:
    *   Rozdzielono kategorie szablonu na niezależne sekcje: **Klasy** / **Grupy szkolne** / **Uczniowie SPE**, **Nauczyciele** / **Personel niepedagogiczny**, **Dane szkoły** / **Dzwonki** / **Pensum bazowe**, **Miejsca dyżurów** / **Przerwy i ustawienia dyżurów** oraz **Ustawienia generatora i role (`teacherConfigs`)**.
    *   W zakładce **Zapisz** pod każdą kategorią dodano rozwijaną listę pojedynczych elementów z wyszukiwarką, licznikiem i akcjami *„Zaznacz wszystko / Odwróć”*.
    *   Zaimplementowano aktywną zakładkę **Podgląd zawartości (`preview`)** z tabelą zawartości szablonu i możliwością odznaczania pojedynczych klas, nauczycieli, sal czy przydziałów przed wdrożeniem.
    *   Dodano analizę zależności (`analyzeTemplateSelectionDependencies`, `resolveMissingAssignmentDependencies`) proponującą lub wymagającą dołączenia powiązanych elementów przy wyborze przydziałów, czyszczącą odwołania do niewybranych pozycji podczas zapisu, a także edycję nazwy/opisu/tagów, duplikowanie, aktualizację istniejącego szablonu bieżącą strukturą z ostrzeżeniem o nadpisaniu oraz kontrolę duplikatu nazwy.
*   **Wspólny Silnik Awansu Klas (`src/utils/classPromotion.ts`, `KreatorSzkoly.tsx`, `StructureTemplatesModal.tsx`)**:
    *   Wydzielono wspólną funkcję `promoteClasses(classes, { maxGrade, mode, schoolType })` usuwającą duplikację kodu z Kreatora Szkoły i Szablonów Struktury.
    *   Wyliczanie `maxGrade` z typu szkoły (`sp=8`, `lo=4`, `tech=5`, `bs=3`) lub pola **„Najwyższa klasa w szkole”** (domyślnie maksymalny poziom w danych) z odrzuceniem klas przekraczających próg; pełna obsługa cyfr rzymskich (`I–VIII`), wzorców `„Klasa 5A”`, `„5a”`, `„1A (mat-fiz)”` oraz jawne raportowanie klas nierozpoznanych jako **„pominięte”**.
    *   Automatyczne przemapowanie danych powiązanych: `homerooms` na nowe nazwy klas (`remapHomeroomsAfterPromotion`), zachowanie `assignments` dla klas promowanych oraz opcjonalne kopiowanie ramowych przydziałów z dotychczasowych klas pierwszych (`remapAssignmentsAfterPromotion`). Domyślny tryb to `exact` dla wzorców wbudowanych i bez `sourceYear`, a `promote` dla szablonów z bieżącego roku.
*   **Ujednolicony Builder Roku Szkolnego i Normalizacja Referencji (`buildAppStateFromTemplate`, `normalizeAppStateReferences`, `buildNewSchoolYearAppState`)**:
    *   Przebudowano wdrażanie szablonu oraz **„Kopiuj rok”** w Kreatorze Szkoły na jedną wspólną ścieżkę opartą na czystej funkcji `buildAppStateFromTemplate`.
    *   Dodano normalizację referencji usuwającą osierocone przydziały (`classId`, `teacherId`, `subjectId`, `roomId`, `groupId`, `linkedClassIds`), `schoolGroups`, `specialStudents`, `homerooms` i `preferredRooms` z raportem odrzuconych elementów i przyczyn.
    *   Przed zatwierdzeniem wyświetlane jest okno potwierdzenia **„Co się stanie?”** ze statystykami docelowymi, liczbą odrzuconych referencji i ostrzeżeniami o zależnościach; dodano walidację roku docelowego regexem `/^(\d{4})\/(\d{4})$/` (drugi rok = pierwszy + 1), wykrywanie kolizji z archiwum i `schedData` (nadpisz / wybierz inny rok / anuluj), blokadę `clearLessons = false` przy aktywnym awansie klas oraz zachowanie `generatorSettings` i pól meta (`revision` / `tabId`).
*   **Jakość Kodu i Testy**:
    *   Dodano kompleksowe testy jednostkowe i komponentowe (`StructureTemplatesModal.test.tsx`, `structureTemplate.test.ts`, `classPromotion.test.ts`, `builtinStructureTemplates.test.ts`, `ConfirmDialogModal.test.tsx`, `structureTemplatesBackup.test.ts`) — łącznie **41 plików, 334 testy**.
    *   Obniżono próg budżetu użyć `any` w `scripts/check-any-budget.mjs` ze `184` do **`181`**.

#### Bezpieczeństwo i Poprawki:
*   **Ochrona Prywatności RODO i Szyfrowanie Szablonów (`anonymization.ts`, `BackupPasswordModal.tsx`, `App.tsx`)**:
    *   Uczniowie SPE (`specialStudents`) są domyślnie odznaczeni pod osobną pozycją *„Uczniowie ze wsparciem (dane osobowe)”* z wyraźnym ostrzeżeniem RODO przy zaznaczeniu oraz dodatkowym potwierdzeniem przed eksportem lub wdrożeniem jako wzorzec.
    *   Przy zapisie szablonu z nauczycieli usuwane są pola chwilowe (`substitutions`, `inactive`, `inactiveComment`); dodano opcję **„Anonimizuj nauczycieli”**, ostrzeżenie o jawnym tekście przy eksporcie JSON oraz opcjonalne szyfrowanie pliku szablonu hasłem (`BackupPasswordModal`).
    *   Dołączono klucz `STRUCTURE_TEMPLATES` do pełnej kopii zapasowej (eksport/import w `App.tsx`, `ExportModal`, `ImportModal`) oraz procedury resetu danych.
*   **Wspólny Modal Potwierdzeń i Bezpieczny Zapis (`ConfirmDialogModal.tsx`, `confirmDialog.ts`, `StructureTemplatesModal.tsx`)**:
    *   Zastąpiono wszystkie natywne wywołania `window.confirm()` i `window.alert()` w aplikacji wspólnym, kolejkowym i dostępnym modalem potwierdzeń (`requestConfirm` / `requestAlert`).
    *   Zabezpieczono operacje zapisu `setStorageItem` w `StructureTemplatesModal` blokami `try/catch` zgłaszającymi czytelny komunikat błędu zamiast fałszywego potwierdzenia zapisu.

---

## [3.16.0] — 2026-11-19
### 🧩 Ujednolicony Opis Lekcji (`lessonDisplay`), Multi-Slotowe Dyżury we Wszystkich Widokach, Kompletne Wydruki Grup/Wspomagających i Czytelniejsze Siatki Klas/Sal

#### Nowości i Usprawnienia:
*   **Wspólny Moduł Opisu Lekcji (`src/utils/lessonDisplay.ts`, `Wydruki.tsx`)**:
    *   Utworzono kanoniczną funkcję `describeLesson(lessonOrCell, ctx)` oraz wspólne helpery `getSubjectShort` i `getGroupShort`, zwracające jednolitą strukturę (`classLabel`, `groupLabel`, `groupShort`, `subjectName`, `subjectShort`, `leadTeacher`, `supportTeacher`, `roomName`, `linkedWith`, `note`) dla Etapu 1 i Etapu 2.
    *   Moduł `Wydruki.tsx` został przepięty na `describeLesson` (usunięcie duplikacji w funkcjach pobierania lekcji klas, sal i nauczycieli).
*   **Kompletne Wydruki Klas, Sal i Nauczycieli (`Wydruki.tsx`)**:
    *   **Wydruk klas (`getClassPrintItems`)**: Wspólna logika dla obu kopii wydruku klas w Etapie 1 i 2 — obsługa wielu grup na tej samej godzinie (`[gr1] Przedmiot`), nauczyciela wspomagającego (`+ SKRÓT (wspom.)`), zajęć łączonych międzyklasowo, ujednoliconego formatu sal `s. {sala}` oraz wiersza **`Wychowawca: …`** (z `appState.homerooms`) w nagłówkach kart klas.
    *   **Wydruk sal (`getRoomLessons`, `generateRoomsMatrixHtml`)**: Budowanie łączonych etykiet klas przez `buildAssignmentCombinedClasses` (`5A gr1 + 5B gr2`), deduplikacja wpisów po `assignmentId` + slocie oraz wyświetlanie nauczyciela wspomagającego z `escapeHtml`.
    *   **Plan nauczyciela (`getTeacherLessons`)**: Rozróżnienie roli `'lead' | 'support'` z wyraźnym dopiskiem `(wspomaganie)` w obu wariantach renderowania planu nauczyciela oraz wyświetlanie `d.desc` i `d.note` przy wpisach dyżurów.
*   **Czytelniejsze Wydruki i Widok Dyżurów (`src/utils/dutiesPrintHtml.ts`, `src/components/Dyzury.tsx`, `src/components/Wydruki.tsx`)**:
    *   Wydruk dyżurów wyświetla notatkę `entry.note` pod skrótem dyżurnego dla wszystkich wpisów (maks. 2 linie, bez `white-space: nowrap`, z `escapeHtml`), a w nagłówkach kolumn prezentuje opis miejsca (`place.desc`) oraz połączone sale (`sale: 101, 102…`).
    *   W `Dyzury.tsx` notatki są wyświetlane jako tekst zamiast ikony `📝` w trybie prezentacji oraz na małych ekranach (`md:hidden`).
    *   W `etap2Schedule` wydzielono osobne pole `roomName`, dzięki czemu `cell.note` nie jest nadpisywane, a `getLessonDisplay` pomija `, s. …`, gdy sala nie została przypisana.
*   **Jakość Kodu i Testy**:
    *   Dodano testy dla `lessonDisplay`, multi-slotowych dyżurów w Kiosku/Mobilu/Wydrukach, wydruków z wieloma grupami i wspomagającymi oraz poprawek wyświetlania `PlanKlas`/`PlanSal` (łącznie **35 plików, 277 testów**).
    *   Obniżono próg budżetu jawnych użyć `any` w `scripts/check-any-budget.mjs` ze `185` do **`184`**.

#### Poprawki:
*   **Wieloslotowe Dyżury (`KioskMode.tsx`, `Wydruki.tsx`, `MobilePlanViewer.tsx`)**:
    *   Zastąpiono ręcznie składane klucze dyżurów (w tym błędny separator `_` w trybie Kiosk) kanonicznym `getDutySlotKey(placeId, day, breakNum, slotIdx)` dla wszystkich slotów `1..max(1, teachersNeeded)`.
    *   Dodano numerację slotów `#N` przy `teachersNeeded > 1`, obsługę wszystkich slotów w `getTeacherDutiesForBreak`, `getTeacherDuty` oraz `hasAnyDutiesOnThisDay`, a także per-slotową weryfikację lekcji i podwójnego dyżuru.
*   **Czytelność Kadry, Notatek i Braków Obsady (`PlanKlas.tsx`, `PlanSal.tsx`)**:
    *   W `PlanKlas.tsx` zastąpiono ucinaną (`truncate`) pełną nazwę nauczyciela czytelnym skrótem `{I}. {Nazwisko} (SKRÓT)` z pełnymi danymi w `title`, aby skrót nauczyciela nigdy nie był obcinany.
    *   W `PlanSal.tsx` komórki bez przypisanego nauczyciela wyświetlają ostrzegawczy komunikat **`Brak nauczyciela`** zamiast domyślnego „Wychowawca” (z wyjątkiem komórek oznaczonych jako zajęcia wychowawcze / `isHomeroom`), a notatka zajęcia jest wyświetlana w osobnej linii z zawijaniem bez limitu szerokości `80 px`.

---

## [3.15.0] — 2026-11-16
### 🛡️ Bezpieczeństwo Wydruków QR, Wielopróbowy Generator z Raportem Okienek, Trwałe `teacherConfigs`, Hash Synchronizacji `v2:` oraz Offline-Ready Build

#### Nowości i Usprawnienia:
*   **Wielopróbowy Generator Planu i Raport Przekroczeń (`PlanGenerator.tsx`)**:
    *   Dodano do **5 deterministycznych prób** kolejności wiązek w `runPlanGenerationAlgorithm` — generator wybiera wariant o największej liczbie ułożonych lekcji oraz najmniejszej sumie okienek (zachowując identyczną kolejność bazową w pierwszej próbie).
    *   Po ułożeniu planu system zlicza okienka każdego nauczyciela względem jego limitu (`teacherConfigs[*].maxGaps ?? maxGapsPerTeacher`), raportuje przekroczenia z podaniem skrótu i liczby okienek oraz ustawia `success: false`, gdy wystąpi przekroczenie lub wybór slotu fallback naruszającego limit.
*   **Trwała Konfiguracja Nauczycieli w Generatorze (`types.ts`, `PlanGenerator.tsx`, `mergeEngine.ts`, `validationSchemas.ts`, `utils.ts`)**:
    *   Dodano pole `generatorSettings.teacherConfigs` przechowujące indywidualne ustawienia roli, `maxGaps` i `spreadObligation` dla każdego nauczyciela.
    *   Stan jest automatycznie wczytywany z `appState`, scalany z aktualną listą kadry i zapisywany zarówno po wygenerowaniu planu, jak i z opóźnieniem (debounce) przy każdej zmianie w UI; konfiguracja przechodzi przez import/eksport JSON, migawki i walidację Zod.
*   **Wersjonowany Hash Synchronizacji Planu Sal `v2:` (`src/utils/planSyncHash.ts`, `mergeEngine.ts`, `App.tsx`)**:
    *   Skrót `computePlanLessonsHash` pomija teraz przełączanie blokady lekcji (`locked`) oraz `supportTeacherId` na pojedynczej lekcji, reagując na rzeczywiste zmiany slotów, przydziałów, nauczycieli, grup i sal (`assignments`).
    *   Dodano prefiks wersji `"v2:"`; starsze zapisy bez prefiksu nie wywołują fałszywego baneru desynchronizacji i są cicho przeliczane przy starcie lub wczytaniu stanu, jeśli plan sal zawiera wpisy.
*   **Inżynieria Wydania, Zależności Offline i CI (`eslint.config.js`, `scripts/check-any-budget.mjs`, `vite.config.ts`, `package.json`)**:
    *   Wendorowano pakiet `vendor/xlsx-0.20.3.tgz` (`"xlsx": "file:vendor/xlsx-0.20.3.tgz"`), umożliwiając bezbłędne działanie `npm ci` bez dostępu do `cdn.sheetjs.com`, oraz usunięto zbędny `bun.lock` i nieużywane uprawnienia z `metadata.json`.
    *   Włączono w ESLint reguły `no-undef` (poza plikami TS/TSX), `@typescript-eslint/no-unused-vars` (`warn`, wzorzec `^_`), `prefer-const` (`warn`) i `no-empty` (`allowEmptyCatch`), a w CI dodano skrypt `npm run check:any` pilnujący nieprzekraczalnego, malejącego progu użyć `any`.
    *   Wydzielono w `vite.config.ts` osobne chunki `vendor-xlsx` oraz `vendor-qr`, redukując rozmiar głównego pakietu `index` poniżej progu ostrzeżeń Vite.

#### Bezpieczeństwo i Poprawki:
*   **Sanityzacja HTML w Wydrukach QR i Okien Druku (`src/services/qrPlanService.ts`, `src/components/EksportIRaporty.tsx`)**:
    *   Każda wartość tekstowa w `generateQrPrintHtml` (`schoolName`, `yearLabel`, `item.title`, `item.subtitle`, `item.tag`, `alt`) jest kodowana przez `escapeHtml`, a obrazy QR akceptowane wyłącznie w formacie `data:image/png;base64,`.
    *   W `handlePrintQrSheets` ustawiono `printWindow.opener = null`.
*   **Spójność Numeracji Przerw przy Godzinie `0` (`KreatorSzkoly.tsx`, `dutyLimits.ts`, `Dyzury.tsx`)**:
    *   Potwierdzono w kodzie Kreatora Szkoły konwencję `przerwa N` → po lekcji `N` i poprawiono generowanie numerów przerw w `handleSaveStep1` (`num: currentLesson.num`), aby numeracja przerw była spójna także przy obecnej godzinie `0`.

---

## [3.14.0] — 2026-11-14
### 🚀 Aktywne Reguły Generatora, Spójne Limity i Multi-Stanowiska w Dyżurach, Precyzyjne Sale Klas 1–3 i Kontrola Synchronizacji Planów

#### Nowości i Usprawnienia:
*   **Aktywna realizacja wszystkich opcji Generatora Planu (`PlanGenerator.tsx`, `UstawieniaGeneratorow.tsx`)**:
    *   **Limity okienek (`maxGapsPerTeacher` i `teacherConfigs[*].maxGaps`)**: Suwak globalny oraz indywidualne limity na nauczyciela (z domyślną opcją dziedziczenia „Wg suwaka”) są aktywnie egzekwowane podczas układania planu.
    *   **Rozkład etatu i ochrona skrajnych godzin**: Opcja `spreadObligation` pilnuje rozłożenia zajęć na minimalną liczbę dni, `avoidExtremesSubjectIds` penalizuje skrajne godziny dla wskazanych przedmiotów, a `forceOptionalToExtremes` przesuwa zajęcia dodatkowe na początek lub koniec dnia.
    *   **Rezerwa kadrowa na zastępstwa (`minAvailableSubstitutionTeachersPerSlot`)**: Generator chroni zadaną minimalną liczbę wolnych nauczycieli w każdym slocie lekcyjnym.
    *   **Reguła dziennego rozkładu przedmiotu w klasie**: Preferencja maksymalnie 2 lekcji tego samego przedmiotu dziennie (z twardym limitem 3) oraz premiowanie rozkładu na różne dni tygodnia.
    *   **Zachowanie ręcznych lekcji niezablokowanych (`preserveUnlockedManualLessons`)**: Nowa opcja w ustawieniach generatora chroniąca ręcznie ułożone lekcje bez konieczności przypinania kłódki.
*   **Spójny model kolizji i metryki w Generatorze (`conflictEngine.ts`, `PlanGenerator.tsx`)**:
    *   Zastąpienie prostego `groupBusy` funkcją `groupsOverlap(a, b, schoolGroups)` opartą na `partitionId` i `studentIds`.
    *   Poprawne wyliczanie `totalRegular` (suma `hoursPerWeek` po odjęciu lekcji zablokowanych), osobne raportowanie kolizji `conflicts` oraz automatyczne usuwanie (przed i po generowaniu) osieroconych lekcji z nieistniejącym `assignmentId` z czytelnym ostrzeżeniem.
*   **Kanoniczne limity dyżurów i wiele stanowisk (`src/utils/dutyLimits.ts`, `Dyzury.tsx`, `dutiesPrintHtml.ts`)**:
    *   Wydzielenie wspólnej funkcji `computeTeacherMaxMinutes` / `computeTeacherDutyLimits` używanej zarówno przez generator dyżurów, jak i panel statystyk.
    *   Twarde wykluczenie osób zwolnionych (`dutyExempt`, `isAdministrative`) oraz o zerowym udziale etatu (`FTE <= 0`).
    *   Twarda egzekucja indywidualnego `teacher.maxDutyCount`, limitu `dyz.settings.maxPerTeacher` oraz `dyz.settings.maxMinutesPerTeacher` (pętla buforów rozluźnia wyłącznie limity `autoBalance`).
    *   **Obsługa wielu dyżurnych w jednym miejscu (`teachersNeeded > 1`)**: Klucze slotów z sufiksem stanowiska (`miejsce|dzień|przerwa|slotIdx`) w generatorze, siatce harmonogramu, statystykach zapotrzebowania i na wydrukach, a także lista nieobsadzonych slotów po generowaniu.
*   **Wykrywanie desynchronizacji Planu Sal (`src/utils/planSyncHash.ts`, `Dyzury.tsx`, `PlanSal.tsx`, `App.tsx`)**:
    *   Wyznaczanie deterministycznego skrótu lekcji (`computePlanLessonsHash`) i zapis `planSyncHash` przy imporcie lub automatycznym generowaniu sal.
    *   Baner ostrzegawczy **„Plan sal nie jest zsynchronizowany z planem lekcji”** w module Dyżurów z przyciskiem szybkiego przejścia do Planu Sal.
*   **Ostrzeżenie przy pustej dostępności w Kreatorze Szkoły (`KreatorSzkoly.tsx`)**:
    *   Po odznaczeniu wszystkich godzin dostępności nauczyciela lub pracownika wyświetlane jest wyraźne ostrzeżenie: *„Brak zaznaczeń = dostępny zawsze (bez ograniczeń)”*.

#### Poprawki:
*   **Precyzyjny przydział sal dla klas 1–3 i pracowni (`src/utils/roomUtils.ts`, `PlanSal.tsx`)**:
    *   Wydzielenie funkcji `isGrade1to3(cls)` opartej na `cls.year` z bezpiecznym fallbackiem `/^[1-3](?!\d)/` (klasy `"10A"`, `"11B"` nie są już mylone z klasami 1–3).
    *   Klasy 1–3 bez przypisanej sali wychowawczej ani sal `isGrade1_3` otrzymują dowolną wolną salę (usunięcie sztucznego progu `-4000` na rzecz jawnego warunku braku wolnej sali).
    *   Brak dublowania lekcji przy ponownym generowaniu z wyłączonym czyszczeniem (`genClearExisting = false`) dzięki porównaniu po `_bridgeMeta`.
    *   Deduplikacja lekcji grup międzyoddziałowych (`linkedGroupIds`) oraz traktowanie przypisanej pracowni z Etapu 1 (`asg.roomId` dla sal specjalistycznych) jako twardego wymogu.
*   **Dostępność nauczyciela w `isTeacherAvailableForBreak` (`dutyLimits.ts`, `Dyzury.tsx`)**:
    *   Uwzględnienie siatki dyspozycyjności `Teacher.availability` na danej przerwie również w dniach, w których nauczyciel prowadzi zajęcia lekcyjne.

---

## [3.13.1] — 2026-11-13
### 🛠️ Poprawka mapowania dostępności nauczycieli (indeks godziny vs numer lekcji)

#### Poprawiono:
*   **Kanoniczne mapowanie dostępności nauczycieli (`src/utils/availability.ts`)**: Wyodrębniono wspólną funkcję `isTeacherAvailableAt(teacher, day, hourIndex, hours)` (oraz `isTeacherAvailableAtNum` / `formatAvailabilityKey`), która mapuje 0-based indeks godziny w siatce na numer lekcji (`hours[hourIndex].num`) i porównuje go z wpisami `"dzień-numerLekcji"` (np. `"0-1"`). Pusta lista lub brak pola `availability` nadal oznacza brak ograniczeń.
*   **Ujednolicenie sprawdzania dostępności we wszystkich modułach**:
    *   `PlanGenerator`: naprawiono przesunięcie o 1 lekcję w `scoreBundleSlot` oraz sekcji Nauczania Indywidualnego (NI), a także zachowano strukturę mapy `specialLessons` przy końcowym sprawdzeniu przez `detectConflicts`.
    *   `conflictEngine`: `detectConflicts` mapuje teraz indeks godziny na numer lekcji z `planLekcji.hours` zarówno dla lekcji klasowych, jak i specjalnych (w tym nauczycieli wspomagających).
    *   `PlanSal`: naprawiono kontrolę dostępności nauczyciela prowadzącego i wspomagającego (~l. 1105 i ~l. 1139) z uwzględnieniem `planLekcji.hours` oraz pustej dostępności jako braku ograniczeń.
    *   `substitutionService` i `Dyzury`: ujednolicono sprawdzanie dostępności po numerze lekcji / numerze przerwy przez wspólną funkcję i format klucza.
*   **Uwaga migracyjna**: **Dane użytkowników nie wymagają żadnej migracji** — formularze w `KreatorSzkoly` i `PlanKlas` od początku poprawnie zapisywały dyspozycyjność w formacie `"dzień-numerLekcji"` (`${day}-${h.num}`, np. `"0-1"`). Poprawka usuwa błąd interpretacji o 1 lekcję wyłącznie po stronie silników planowania i walidacji.

---

## [3.13.0] — 2026-11-09
### 🚀 Niezależny Silnik Detekcji Konfliktów, Partycje Grup i Międzyoddziały, Inteligentny Generator z Dostępnością Sal, Rotacja 30 Migawek i Bezpieczny Dziennik Błędów

#### Nowości i Usprawnienia:
*   **Niezależny silnik detekcji konfliktów (`src/utils/conflictEngine.ts`)**: Czysta, modułowa i w 100% testowalna funkcja `detectConflicts(planLekcji)` zwracająca listę konfliktów (`teacher`, `room`, `class`, `availability`).
    *   Ten sam `assignmentId` stanowi legalną lekcję łączoną (brak fałszywych kolizji).
    *   Lekcja całej klasy koliduje z każdą inną lekcją tej samej klasy w danym slocie (inną całą klasą lub dowolną grupą).
    *   Dwie różne grupy tej samej klasy nie kolidują pod warunkiem różnych nauczycieli i sal.
    *   Uwzględnienie nauczycieli wspomagających (`supportTeacherId`), dostępności kadry oraz limitów sal sportowych.
    *   Zintegrowany z `PlanKlas`, `swapAdvisorService`, `PlanGenerator` i procedurą scalania.
*   **Model partycji grup (`partitionId`) oraz uczniów (`studentIds`)**:
    *   Grupy o tym samym `partitionId` wzajemnie się wykluczają i mogą odbywać się równolegle w tym samym oddziale (np. gr1 i gr2).
    *   Grupy o różnych identyfikatorach partycji kolidują w przypadku posiadania wspólnych uczniów (`studentIds` lub domyślny podział klasy).
*   **Grupy międzyoddziałowe (`linkedGroupIds`)**:
    *   Pełna obsługa blokowania i synchronizacji zajęć łączonych między oddziałami w `placeAssignmentOnCell`, `PlanSal` i `PlanGenerator`.
*   **Plan Sal bez parsowania tekstu**:
    *   Zastąpienie zawodnego parsowania napisów typu `5A (gr1)` bezpośrednimi metadanymi strukturalnymi `_bridgeMeta.classId` oraz `_bridgeMeta.groupId`.
*   **Bezpieczne wstawianie lekcji z potwierdzeniem**:
    *   Funkcja `placeAssignmentOnCell` wyświetla interaktywne potwierdzenie z listą usuwanych lekcji zamiast cichego kasowania istniejących przydziałów.
*   **Zaawansowany generator planu (`PlanGenerator.tsx`)**:
    *   Zastąpienie uproszczonego `classBusy` wielowymiarowym modelem zajętości z grupami (`klasa|dzień|godzina|groupId`).
    *   Preferowane równoległe układanie jednostek tego samego oddziału o różnych nauczycielach i grupach.
    *   Obsługa klas powiązanych (`linkedClassIds`), nauczycieli wspomagających oraz modelu `roomBusy` z wyjątkami dla sal gimnastycznych.
    *   Końcowa weryfikacja poprawności wygenerowanego planu przez silnik `detectConflicts`.
*   **Rotacja 30 punktów przywracania i ostrzeżenie o rozmiarze (`SnapshotManager` / `snapshotUtils.ts`)**:
    *   Wprowadzenie limitu `MAX_SNAPSHOTS_LIMIT = 30`.
    *   W pierwszej kolejności usuwane są najstarsze migawki automatyczne, natomiast migawki ręczne (`isManual: true`) podlegają **bezwzględnej ochronie**.
    *   Dynamiczne szacowanie rozmiaru pamięci (`calculateSnapshotsSize`) oraz ostrzeżenie bursztynowe przy zajętości > 10 MB lub zbliżaniu się do limitu 30 kopii.
    *   Wskaźnik pamięci i odznaki `Ręczny (chroniony)` / `Automatyczny` w interfejsie.
*   **Dziennik błędów w `dbStorage` ze skracaniem stosu do 1 kB**:
    *   Funkcja `logAppError` rejestrująca błędy w IndexedDB i localStorage z limitem 50 wpisów (`MAX_ERROR_LOGS_LIMIT = 50`).
    *   Automatyczne skracanie śladu stosu do 1024 znaków (`MAX_ERROR_STACK_LENGTH = 1024`) z dopiskiem `... [skrócono do 1 kB]`.
*   **Szyfrowanie i deduplikacja kopii ratunkowych**:
    *   `saveRecoveryBackup` zapisuje dane z wykorzystaniem szyfrowania AES-256-GCM przy odblokowanej sesji.
    *   Przed utworzeniem nowej kopii ratunkowej weryfikuje hash zawartości, eliminując powielanie identycznych kopii awaryjnych.
*   **Trwałość transakcji w `persistence.ts`**:
    *   `executeCommit` zwraca obiekt `{ status: 'ok' | 'conflict' | 'error', error? }`.
    *   Błędy braku miejsca (`QuotaExceededError`) są precyzyjnie raportowane jako błąd pamięci.
    *   Awaria połączenia z bazą `getDB()` nie kończy się fałszywym statusem sukcesu.

---

## [3.12.0] — 2026-11-07
### ⚡ Atomowa Architektura Trwałości Danych, Niezawodny Autozapis z Przerzedzaniem (3/h, 1/doba), Wzmocnione PWA i Oficjalny Pipeline GitHub Pages

*   **Atomowa transakcja zapisu stanu (`commitState`)**: Zapis `APP_STATE`, `SCHED_DATA` i `STATE_META` w pojedynczej transakcji IndexedDB z atomowym porównaniem rewizji. Kosztowne szyfrowanie kryptograficzne AES-256-GCM / PBKDF2 odbywa się przed otwarciem transakcji, co zapobiega timeoutom transakcji IndexedDB (`TransactionInactiveError`).
*   **Kolejka promisów i koordynacja Web Locks (`saleplan-write`)**: Wszystkie wywołania zapisu zbiegają się w pojedynczej kolejce promisów – ostatni zgłoszony stan wygrywa, a oczekujące promisy są łączone i rozstrzygane wspólnie. Między równoległymi kartami przeglądarki wykluczenie wzajemne realizowane jest przez natywne `navigator.locks.request('saleplan-write', ...)`.
*   **Lekka detekcja konfliktów kart (`checkSaveConflict`)**: Weryfikacja konfliktu odczytuje wyłącznie kompaktowy rekord metadanych `STATE_META`, bez konieczności pobierania i deszyfrowania setek kilobajtów całego planu.
*   **Dyskretna architektura autozapisu (`pushAutosaveVersion`)**: Każda wersja autozapisu zapisywana jest pod osobnym kluczem `autosave_<ts>`. Wersja generowana jest nie częściej niż co 5 minut lub po 50 zmianach (porównanie po numerze rewizji, bez ciężkiego `JSON.stringify`).
*   **Wbudowany algorytm redukcji/przerzedzania autozapisu**: Przechowywanie do 3 wersji z bieżącej godziny oraz po 1 wersji z każdej wcześniejszej doby (do 14 dni wstecz), gwarantując pełną ochronę historii bez zapychania IndexedDB.
*   **Wymuszone opróżnianie bufora (`flushNow`) i ochrona przed utratą danych**: Zrzut bufora zapisu w tle na zdarzeniach `visibilitychange` (stan `hidden`) oraz `pagehide`. Blokada przypadkowego zamknięcia lub odświeżenia karty (`beforeunload` z `event.returnValue`), gdy stan nie został jeszcze utrwalony (`saveStatus !== 'saved'`).
*   **Odporność na uszkodzenia bazy i selektywne blokady**: Wyraźne rozróżnienie braku rekordu od błędu walidacji Zod. W przypadku uszkodzenia rekordu tworzona jest kopia `*_recovery_backup_` (ograniczona do 3 najświeższych kopii), a blokada zapisu dotyczy wyłącznie uszkodzonego klucza (`blockedWrites`), nie paraliżując pozostałych modułów.
*   **Zarządzanie kluczami i bezpieczna zmiana hasła**: Wyodrębnienie stałej `ENCRYPTED_KEYS` oraz funkcji `listManagedKeys()`, obejmującej dynamiczne klucze awaryjne i autozapisu. Zmiana hasła głównego deszyfruje i ponownie szyfruje wszystkie zarządzane rekordy, w tym moduł zastępstw `DAILY_SUBSTITUTIONS`.
*   **Optymalizacja statystyk pamięci (`refreshStorageStats`)**: Pomiary pamięci z 30-sekundowym debouncem oparte na `navigator.storage.estimate()` oraz żądanie trwałego magazynu `navigator.storage.persist()` po pierwszym zapisie.
*   **Wzmocniony Service Worker PWA (`public/sw.js`)**: Dynamiczny pre-cache z `CURRENT_ASSETS` (błąd pre-cache przerywa instalację), czysta strategia Cache-First dla `/assets/*` z `cache.put` opakowanym w `event.waitUntil`, wyścig z 3-sekundowym timeoutem dla nawigacji oraz przeładowanie strony po aktualizacji wyłącznie na żądanie użytkownika.
*   **Deterministyczny `buildId` w `vite.config.ts`**: Identyfikator kompilacji oparty na skrócie SHA-256 z nazw wygenerowanych plików pakietu, eliminujący niestabilny `Date.now()`.
*   **Oficjalny dwuetapowy workflow wdrażania GitHub Actions (`.github/workflows/deploy.yml`)**: Podział na niezależne joby `build` i `deploy`, eliminacja równoczesnych wdrożeń i błędu `Deployment cancelled`, automatyczne generowanie `.nojekyll` oraz oficjalna akcja `actions/deploy-pages@v4`.

---

## [3.11.0] — 2026-11-04
### 🧩 Modularyzacja Architektury (Kreator i Plan Klas), Optymalizacja Silnika Diff i Wariantów, Integracja Pensum w Dyżurach

*   **Modularyzacja komponentów monolitycznych**: Dekompozycja `KreatorSzkoly.tsx` na niezależne podkomponenty (`KreatorStepBuildings`, `KreatorStepSubjects`, `KreatorStepCorridors`, `KreatorStepSummary`, `constants.ts`) oraz `PlanKlas.tsx` na dedykowane moduły (`PlanKlasAssignTab`, `PlanKlasTeachersTab`, `PlanKlasSpeSlotModal`, `PlanKlasEditCellModal`) – zmniejszenie złożoności o ponad 2400 linii i znaczące przyspieszenie renderowania.
*   **Optymalizacja silnika Split-Screen Diff**: Budowanie zbiorów zmienionych nauczycieli i sal bezpośrednio ze zmian oddziałów w `computeAllDiffs` bez nadmiarowych podwójnych wywołań.
*   **Indeksowanie slotów wg sal i nauczycieli (`lessonsBySlot`)**: Wprowadzenie jednolinijkowego indeksu `dzień|godzina -> lista lekcji` zamiast powtarzanych przeszukiwań `Object.entries`, z pełną obsługą podziału na grupy.
*   **Ścisła ekwiwalencja komórek planu**: Rozszerzenie reguł `areSlotsEquivalent` o identyfikator oddziału (`classId`) oraz przynależność do grup.
*   **Sanityzacja eksportu diff do Excela**: Bezpieczne oczyszczanie nazw plików ze znaków specjalnych `/[\\/:*?"<>|]/g` oraz ochrona przed przekroczeniem limitu długości ścieżki.
*   **Integracja pensum w kalkulatorze limitów dyżurów**: Przekazywanie szkolnego pensum bazowego (`appState.school.basePensumConfig`) oraz reguł nadgodzin (`appState.school.overtimeDefaultHandling`) w funkcji `getPersonFteProportion` w module `Dyzury.tsx`.
*   **Audyt i higiena kodu**: Usunięcie zbędnych zmiennych w `calculateTeacherWorkload`, zabezpieczenie plików tymczasowych w `.gitignore`, pełna zgodność ESLint/TypeScript oraz 100% zdanych testów w 20 pakietach Vitest.

---

## [3.10.0] — 2026-10-28
### ⚖️ Kompleksowa Reforma Pensum i Obliczania Nadgodzin w Szkole Podstawowej (Karta Nauczyciela art. 42), Moduł Split-Screen Diff

*   **Zróżnicowane pensum wg stanowisk w SP**: Przedmiotowy 18h, wspomagający 20h, świetlica 26h, biblioteka 30h, specjaliści (pedagog, psycholog, logopeda, terapeuta) 22h, doradca 22h oraz obsługa niepedagogiczna 40h (Kodeks Pracy).
*   **Wzór pensum łączonego**: Proporcjonalna formuła organu prowadzącego $P = \sum h_i / \sum (h_i / P_i)$ z dynamicznym wyliczaniem ułamka etatu (FTE) i godzin ponadwymiarowych (nadgodzin).
*   **Zróżnicowanie jednostek czasu (45 min lekcyjne vs 60 min świetlica/opieka)**: Prezentacja w odrębnych kolumnach w tabelach obciążeń, statystykach i arkuszach Excel `.xlsx`.
*   **Proporcjonalne limity dyżurów na przerwach**: Przydział minutowy dyżurów skalowany ściśle wg godzin bezpośrednio prowadzonych przy tablicy ($h_{\text{tablica}} / 18$) oraz etatu, z opcją zwolnienia personelu opiekuńczo-specjalistycznego.
*   **Kontrola 40-godzinnego tygodniowego budżetu czasu pracy**: Weryfikacja łącznego czasu (pensum + dyżury + przygotowanie do zajęć i czynności statutowe) z ostrzeżeniami o przeciążeniu.
*   **Nowy edytor TeacherWorkloadEditor w Kreatorze Szkoły**: Błyskawiczny dobór szablonu stanowiska, konfiguracja wielu ról i pensum łączonego z podglądem KPI na żywo.
*   **Zaktualizowany moduł Statystyk i raporty Excel**: Nowa tabela obciążeń, kafelki KPI, wykresy oraz arkusz „Czas Pracy i Pensum” w eksporcie `.xlsx`.
*   **Tryb Porównywania Wariantów Planu Lekcji Split-Screen Diff (Dual-View • Moduł 4)**:
    *   Widok side-by-side dla dowolnych dwóch wersji lub semestrów planu zajęć.
    *   Dynamiczne podświetlanie dodanych (+), usuniętych (-), zmienionych (~) i identycznych komórek lekcji.
    *   Cherry-picking lekcji: Selektywne przenoszenie pojedynczych zajęć z wariantu alternatywnego do głównego jednym kliknięciem.
    *   Sprawdzanie dostępności sal, nauczycieli i oddziałów w czasie rzeczywistym przed zatwierdzeniem zmian.

---

## [3.9.13] — 2026-10-20
*   **Identyfikacja wizualna**: Nowa stała ikona oraz logotyp zawierające duże, drukowane białe litery „SP” oraz dynamiczny, żółty odręczny dopisek „pro” pismem pisanym na głębokim kobaltowym tle.
*   **Ręczne układanie kolejności miejsc dyżurów**: Przeciąganie Drag & Drop, przyciski strzałek, szybkie sortowanie po piętrach (piwnica → parter → piętra) i nazwach (A-Z) z odzwierciedleniem w harmonogramie i wydrukach.

---

## [3.9.12] — 2026-10-15
*   **Ręczne oznaczanie zbędnych dyżurów w Etapie 3**: Oznaczanie dyżuru jako zbędny (niepotrzebny) w pustych komórkach harmonogramu dziennego, etykieta uzasadnienia i odznaka 🚫 ZBĘDNY.
*   **Ochrona przed autogeneratorem**: Silnik auto-sugestii dyżurów nie nadpisuje zbędnych slotów i nie przydziela na nie personelu.
*   **Korekta statystyk i zapotrzebowania**: Czas zbędnych przerw jest automatycznie odejmowany z sumarycznego zapotrzebowania tygodniowego.

---

## [3.9.11] — 2026-10-10
*   **Zadania poza tablicą w profilu nauczyciela**: Ewidencja czynności świetlicowych, bibliotecznych, wsparcia pedagogicznego, psychologicznego, logopedycznego i współorganizującego (wspomagającego).
*   **Personel niepedagogiczny**: Autonomiczny rejestr pracowników obsługi, asystentów ucznia i woźnych z wymiarem 40h tygodniowo i dyspozycyjnością.
*   **Bilansowanie FTE**: Proporcjonalne przeliczanie obciążenia (18h pensum vs 40h Kodeks Pracy).

---

## [3.9.10] — 2026-10-05
*   **Wielokartowy silnik różnicowy (Conflict Diff Engine)**: Identyfikacja karty dokonującej zmian, czas zapisu, wizualne pigułki bilansu i kategoryzowana lista wprowadzonych zmian.
*   **Metadane karty w `STATE_META`**: Bezpieczna rejestracja identyfikatorów i aktywnych modułów.

---

## [3.9.9] — 2026-09-28
*   **Nauczanie Indywidualne (NI) w szkole vs w domu**: Dedykowany przełącznik miejsca realizacji zajęć (w budynku szkoły / w domu ucznia) z pełną wizualizacją w profilach, arkuszu wsparcia i wydrukach.

---

## [3.9.8] — 2026-09-20
*   **Naprawa przewijania tabeli dyżurów**: Niezależny kontener `overflow-x-auto`, przypięta kolumna przerw (`sticky left-0`) oraz przełącznik zwijania bocznego panelu bilansu.

---

## [3.9.7] — 2026-09-15
*   **Tolerancyjna walidacja Zod**: Schematy `SegmentRoomSchema`, obsługa numerów pokoi jako string i number oraz auto-normalizacja w `initStorage`.

---

## [3.9.6] — 2026-09-08
*   **Tarcza Bezpieczeństwa RODO v2**: Derywacja klucza podniesiona do 600 000 iteracji PBKDF2 (SHA-256) z szyfrowaniem AES-256-GCM.
*   **Klucz sesji w pamięci RAM**: Brak haseł w `sessionStorage`, operacje poniżej 1 sekundy dla baz powyżej 5 MB.
*   **Pre-Encryption Backup**: Kopia zapasowa przed włączeniem szyfrowania z automatycznym rollbackiem.

---

## [3.9.5] — 2026-09-01
*   **Tryb Dwóch Ekranów (Dual-Screen Workspace)**: Wykrywanie drugiego monitora przez Screen Details API i niezależne okno towarzyszące (`?mode=companion`).

---

## [3.9.0] do [3.0.0]
*   **Oficjalne skróty przedmiotów z Kreatora na Płachcie Dyrektorskiej** (`[JP]`, `[MAT]`, `[ANG]`, `[WF]` itp.) oraz urzędowy Słownik Skrótów.
*   **Płachta Dyrektorska A3/A2**: Wydruki wielkoformatowe dla 25–50 klas, podział na dni, auto-dopasowanie czcionek i zoom ekranowy.
*   **Tablica TV / Kiosk**: Pełnoekranowy widok na monitory korytarzowe z zegarem i odliczaniem do dzwonka.
*   **Grupy równoległe i Nauczanie Specjalne (SPE i NI)**: Pule orzeczeniowe, WOPFU, IPET, grupy łączone terapii i profil ucznia w panelu bocznym.
*   **Offline-First & PWA**: Pełna funkcjonalność bez połączenia z siecią, instalacja na komputerach i urządzeniach mobilnych.
