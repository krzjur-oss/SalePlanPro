/**
 * SalePlan Pro – System Planowania Lekcji, Sal i Dyżurów Nauczycielskich
 * Moduł: Historia Zmian i Wersje (Changelog)
 * Opis: Prezentacja wydań systemu SalePlan Pro z podziałem na nowości, ulepszenia, poprawki i zabezpieczenia RODO.
 */

import React, { useState } from 'react';
import { 
  Calendar, Tag, Sparkles, CheckCircle2, AlertTriangle, ArrowUpCircle, Info, HelpCircle, ChevronRight, Activity, Filter
} from 'lucide-react';

interface ChangeItem {
  type: 'feature' | 'improvement' | 'fix' | 'security';
  text: string;
  badgeText?: string;
}

interface Version {
  version: string;
  date: string;
  title: string;
  description: string;
  badge?: string;
  changes: ChangeItem[];
}

export default function Changelog() {
  const [filter, setFilter] = useState<'all' | 'feature' | 'improvement' | 'fix'>('all');
  const [expandedVersion, setExpandedVersion] = useState<string | null>(null);

  const versions: Version[] = [
    {
      version: 'v3.18.1',
      date: '20 grudnia 2026',
      title: 'Poprawione dopasowanie okien na drugim ekranie: Plan klas, Plan sal, Dyżury; niezawodny wybór monitora',
      description: 'Wydanie naprawcze v3.18.1 ujednolica skalowanie wszystkich tabel drugiego ekranu (Plan klas, Plan sal, Dyżury, Matryca sal) w jednym współdzielonym hooku useFitScale z dwuwarstwowym opakowaniem (transform-origin: top left bez obcinania prawej krawędzi). Poprawiono układ komórek flex/colSpan i stałe szerokości przyklejonych kolumn w Planie sal, dodano tryb dopasowania szerokości (min. skala 55%) i ukryty domyślnie panel bilansu w Dyżurach na drugim ekranie oraz ulepszono jednoznaczny wybór monitora po geometrii (saleplan_companion_screen_v2), wczesne uprawnienie requestScreenPermission i weryfikację pozycji okna po otwarciu.',
      badge: 'Najnowsza',
      changes: [
        { type: 'fix', text: 'Autodopasowanie Planu klas, Planu sal i Matrycy sal (useFitScale.ts, DualScreen2PlanKlas.tsx, DualScreen2PlanSal.tsx, CompanionWindowView.tsx): Jedno współdzielone źródło prawdy z ResizeObserver, nasłuchem zmiany DPI i dwuwarstwowym opakowaniem eliminującym obcinanie prawej krawędzi oraz przesunięcie tabeli. Ręczny zoom startuje od aktualnej skali efektywnej.', badgeText: 'Etap A1 / A4' },
        { type: 'fix', text: 'Naprawa układu tabeli w Planie sal (DualScreen2PlanSal.tsx): Usunięto display: flex bezpośrednio z komórek td (naprawa colSpan w wierszu czyszczenia sal) oraz nadano stałe szerokości przyklejonym kolumnom Budynek (90 px), Piętro (80 px) i Sala (100 px).', badgeText: 'Plan Sal' },
        { type: 'improvement', text: 'Dyżury na drugim ekranie (Dyzury.tsx, CompanionWindowView.tsx): Dodano wariant companion z domyślnie ukrytym panelem bilansu, dopasowaniem do szerokości (min. 55%, zapis w localStorage), komunikatem przy zbyt dużej liczbie miejsc oraz poprawionym przewijaniem dla przyklejonych nagłówków.', badgeText: 'Etap A2' },
        { type: 'fix', text: 'Niezawodny wybór monitora i otwieranie okna towarzyszącego (dualScreenService.ts, App.tsx, CompanionWindowView.tsx): Zapis geometrii monitora w saleplan_companion_screen_v2 (bez kolizji identycznych etykiet), wczesne requestScreenPermission przy pierwszym kliknięciu, synchroniczne otwieranie na właściwym monitorze, weryfikacja moveTo/resizeTo z ponawianiem (300/1000 ms), zapamiętywanie ręcznego przeniesienia oraz jednorazowy komunikat przy odmowie uprawnienia (również w PWA).', badgeText: 'Etap A3' }
      ]
    },
    {
      version: 'v3.18.0',
      date: '20 grudnia 2026',
      title: 'Stabilizacja Trybu Dwóch Ekranów: Brak Pętli Handshake, Jeden Pisarz Bazy, Poprawione Wykrywanie Monitorów oraz Niezależna Nawigacja „Śledź Ekran 1”',
      description: 'Wydanie v3.18.0 realizuje etapy A1–A4 naprawy i optymalizacji trybu dwóch ekranów. Wyeliminowano pętlę HANDSHAKE ↔ ACK i wprowadzono lekki heartbeat PING/PONG oparty na refach oraz numerach rewizji rev, dzięki czemu odświeżenie Okna 1 nie powoduje migotania. Okno towarzyszące (?mode=companion) zostało całkowicie odcięte od zapisów do bazy i subskrypcji wielokartowych — wszystkie zmiany płyną jako intencje do Okna 1 i przechodzą przez standardowy autozapis z kontrolą rewizji. Usunięto fałszywą heurystykę szerokości 2560 px przy wykrywaniu monitorów, przeniesiono window.open przed getScreenDetails() i dodano zapamiętywanie etykiety monitora oraz listener screenschange. Wprowadzono niezależną nawigację na Ekranie 2 z trwałym przełącznikiem „Śledź Ekran 1” i nowym komunikatem REQUEST_TAB.',
      badge: 'Stabilna',
      changes: [
        { type: 'fix', text: 'Usunięcie pętli HANDSHAKE ↔ ACK i naprawa heartbeat (CompanionWindowView.tsx, App.tsx, dualScreenService.ts, validationSchemas.ts): Efekt komunikacji montuje się raz ([]), lastHeartbeat przeniesiono do useRef, co 3 s wysyłany jest PING z odpowiedzią PONG bez pełnego stanu, a stan połączenia w Oknie 1 wynika z lastCompanionSeenAt (zapisywanego w sessionStorage). Dodano weryfikację kolejności po polu rev.', badgeText: 'Etap A1' },
        { type: 'security', text: 'Okno towarzyszące bez bezpośrednich zapisów do bazy (App.tsx, CompanionWindowView.tsx): Przeniesienie isCompanionMode przed wszystkie efekty i pominięcie zapisów, migracji, luster localStorage, autozapisu oraz subskrypcji wielokartowej w oknie pomocniczym. Usunięcie setStorageItem i forceOverwrite z ścieżki komunikacji dwuekranowej.', badgeText: 'Etap A2' },
        { type: 'improvement', text: 'Wykrywanie i otwieranie drugiego monitora (dualScreenService.ts): Usunięcie heurystyki >= 2560 px (zaufanie do screen.isExtended, rezerwa tylko dla ultrawide >= 3000 px i proporcji >= 3:1), synchroniczne window.open przed await getScreenDetails(), obsługa screenschange z rezerwą 15 s oraz zapamiętywanie etykiety monitora w localStorage.', badgeText: 'Etap A3' },
        { type: 'feature', text: 'Niezależna nawigacja Ekranu 2 i „Śledź Ekran 1” (CompanionWindowView.tsx, App.tsx, dualScreenService.ts, validationSchemas.ts): Dodano przełącznik „Śledź Ekran 1” (localStorage), usunięto currentTab z STATE_SYNC, zablokowano nadpisywanie zakładki przez STATE_SYNC oraz dodano komunikat REQUEST_TAB.', badgeText: 'Etap A4' }
      ]
    },
    {
      version: 'v3.17.1',
      date: '14 grudnia 2026',
      title: 'Bezpieczna Obsługa Kodów QR Bez Danych Demo, Rzeczywista Akceptacja Regulaminu z Wersjonowaniem Dokumentów, Ujednolicenie Licencji oraz Aktualizacja Narzędzi Dev',
      description: 'Wydanie naprawcze v3.17.1 usuwa cztery potwierdzone audytem problemy. W widoku mobilnym (?view=mobile_plan) aplikacja wykrywa brak zapisanego stanu użytkownika w pamięci przeglądarki i zamiast danych demonstracyjnych prezentuje czytelny komunikat z powrotem do programu, a karty QR i moduł eksportu jasno informują o działaniu w obrębie tej samej przeglądarki. W oknie regulaminu usunięto domyślne zaznaczenie zgody oraz obejście przyciskiem zamknięcia, dodano blokadę przycisku i osobną stałą TERMS_VERSION (2026-12-14) wymuszającą ponowną akceptację przy zmianie dokumentów prawnych. Ujednolicono treść REGULAMIN, LICENSE, README.md, TermsModal oraz OProgramie pod jedną nazwą „Darmowa Licencja Szkolno-Prywatna (Zastrzeżona)” z jedynym adresem kontaktowym kjureczek@proton.me i klauzulą GitHub Pages w §4 RODO, a także zaktualizowano narzędzia developerskie ESLint do 0 podatności npm audit.',
      badge: 'Stabilna',
      changes: [
        { type: 'fix', text: 'Bezpieczny tryb kodów QR na urządzeniach bez zapisanego planu (App.tsx, qrPlanService.ts, EksportIRaporty.tsx): Wykrywanie braku APP_STATE w storage i wyświetlanie czytelnego komunikatu zamiast danych demonstracyjnych; usunięcie statycznej domeny spoza hosta z buildMobilePlanUrl oraz dodanie informacji o lokalnym zakresie działania na wydrukach QR i w interfejsie eksportu.', badgeText: 'Kody QR & Mobile' },
        { type: 'security', text: 'Rzeczywista akceptacja regulaminu i wersjonowanie dokumentów (TermsModal.tsx, App.tsx, legal.ts): Domyślnie odznaczony checkbox, aktywna blokada disabled/aria-disabled przycisku akceptacji, brak obejścia przez przycisk zamknięcia oraz osobna stała TERMS_VERSION (2026-12-14) niezależna od CURRENT_VERSION aplikacji.', badgeText: 'Zgoda & TERMS_VERSION' },
        { type: 'improvement', text: 'Ujednolicenie dokumentów prawnych (REGULAMIN, LICENSE, TermsModal.tsx, OProgramie.tsx, README.md, Changelog.tsx): Wspólna nazwa „Darmowa Licencja Szkolno-Prywatna (Zastrzeżona)”, wspólny zakres (użytek szkolny oraz prywatny/domowy), jedyny kontakt kjureczek@proton.me, poprawiona literówka w LICENSE oraz klauzula o logach IP serwera GitHub Pages w §4 RODO.', badgeText: 'Dokumentacja Prawna' },
        { type: 'security', text: 'Aktualizacja narzędzi developerskich (package-lock.json): Zaktualizowano łańcuch eslint / typescript-eslint / minimatch / cross-spawn do 0 podatności w npm audit z zachowaniem lokalnego pakietu xlsx oraz dodano testy regresyjne.', badgeText: 'Audyt Dev & Testy' }
      ]
    },
    {
      version: 'v3.17.0',
      date: '21 listopada 2026',
      title: 'Szablony Struktury Szkoły v2 z Wyborem Pojedynczych Elementów, Wspólny Silnik Awansu Klas (I–VIII i Rzymskie), Normalizacja Referencji, Ochrona RODO Uczniów SPE i Wspólny Modal Potwierdzeń',
      description: 'Wydanie v3.17.0 wprowadza architekturę wersji 2 Szablonów Struktury Szkoły (schemaVersion: 2) z jawnymi flagami zawartości (contents), walidacją Zod oraz limitem rozmiaru 5 MB, a także deterministycznym wyliczaniem statystyk i tagów wyłącznie z faktycznej struktury szablonu. Dodano wybór na poziomie pojedynczych elementów (klasy, nauczyciele, sale, przedmioty, miejsca dyżurów) z wyszukiwarką, analizą zależności oraz interaktywną zakładką „Podgląd zawartości” przed wdrożeniem. Ujednolicone tworzenie nowego roku szkolnego w Kreatorze Szkoły i Szablonach Struktury oparto na wspólnych funkcjach promoteClasses (cyfry arabskie, rzymskie I–VIII, „Klasa 5A”, profile), buildAppStateFromTemplate oraz normalizeAppStateReferences z oknem podsumowania „Co się stanie?”. Wprowadzono także domyślną ochronę danych osobowych uczniów SPE (RODO), opcjonalną anonimizację nauczycieli, szyfrowanie eksportu szablonów hasłem, włączenie szablonów do pełnej kopii zapasowej oraz ujednolicony, kolejkowy modal potwierdzeń zamiast natywnych okien przeglądarki.',
      badge: 'Stabilna',
      changes: [
        { type: 'feature', text: 'Szablony Struktury Szkoły v2 (types.ts, src/utils/structureTemplate.ts, StructureTemplatesModal.tsx): Wprowadzono schemaVersion: 2 oraz jawne flagi contents (pomijanie niezaznaczonych sekcji przy zapisie zamiast pustych tablic/obiektów), walidator validateTemplate ze schematem Zod i limitem 5 MB, wyliczanie computeTemplateStats / computeTemplateTags wyłącznie z pola structure, bezpieczne odczyty z pamięci i wyszarzanie brakujących sekcji przy wdrażaniu (ze wsparciem szablonów v1).', badgeText: 'Szablony v2' },
        { type: 'feature', text: 'Wybór na poziomie pojedynczych elementów i podgląd wdrożenia (StructureTemplatesModal.tsx): Rozdzielono kategorie (Klasy, Grupy szkolne, Uczniowie SPE, Nauczyciele, Personel niepedagogiczny, Dane szkoły, Dzwonki, Pensum bazowe, Miejsca dyżurów, Przerwy i ustawienia dyżurów, Ustawienia generatora i teacherConfigs); dodano rozwijane listy pojedynczych pozycji z wyszukiwarką, licznikami i opcją „Zaznacz wszystko / Odwróć”, aktywną zakładkę „Podgląd zawartości” przed wdrożeniem, analizę zależności z czyszczeniem odwołań przy zapisie oraz edycję, duplikowanie, nadpisywanie z ostrzeżeniem i kontrolę duplikatu nazwy.', badgeText: 'Selekcja & CRUD' },
        { type: 'feature', text: 'Wspólny silnik awansu klas (src/utils/classPromotion.ts): Wydzielono funkcję promoteClasses współdzieloną przez StructureTemplatesModal i KreatorSzkoly. Wyznaczanie maxGrade z typu szkoły (SP=8, LO=4, Technikum=5, BS=3) lub pola UI „Najwyższa klasa w szkole” z domyślnym maksimum z danych, obsługa cyfr rzymskich (I–VIII) i wzorców „Klasa 5A” / „1A (mat-fiz)”, raport klas pominiętych, przemapowanie homerooms oraz opcjonalne kopiowanie ramowych przydziałów dla nowych klas pierwszych.', badgeText: 'Awans Klas' },
        { type: 'feature', text: 'Czysty builder roku szkolnego i normalizacja referencji (buildAppStateFromTemplate, normalizeAppStateReferences, buildNewSchoolYearAppState): Ujednolicono wdrożenie szablonu i funkcję „Kopiuj rok” w jednej ścieżce z czyszczeniem osieroconych przydziałów, grup, uczniów SPE, homerooms i preferredRooms, oknem potwierdzenia „Co się stanie?”, walidacją formatu roku RRRR/RRRR, wykrywaniem kolizji z archiwum/schedData, blokadą zachowania starych lekcji przy awansie oraz zachowaniem generatorSettings i metadanych rewizji.', badgeText: 'Integralność Stanu' },
        { type: 'security', text: 'Ochrona RODO, anonimizacja kadry i szyfrowany eksport szablonów (anonymization.ts, BackupPasswordModal, App.tsx): Uczniowie SPE (specialStudents) są domyślnie wykluczeni z ostrzeżeniem RODO przy zaznaczeniu i dodatkową blokadą przed eksportem; przy zapisie czyszczone są chwilowe pola nauczycieli (substitutions, inactive, inactiveComment), dodano opcję „Anonimizuj nauczycieli”, ostrzeżenie o jawnym tekście JSON oraz szyfrowanie pliku hasłem; włączono STRUCTURE_TEMPLATES do pełnej kopii zapasowej, przywracania i resetu.', badgeText: 'Prywatność & RODO' },
        { type: 'improvement', text: 'Wspólny modal potwierdzeń, obsługa błędów zapisu i wydzielone wzorce (ConfirmDialogModal.tsx, confirmDialog.ts, src/data/builtinStructureTemplates.ts): Zastąpiono wszystkie natywne okna confirm()/alert() wspólnym kolejkowym modalem aplikacji, zabezpieczono zapisy setStorageItem blokami try/catch z czytelnymi alertami błędów, przeniesiono wbudowane szablony do osobnego modułu oraz naprawiono statystyki wzorca builtin_lo_standard (30 nauczycieli, 22 sale, 20 przedmiotów, 6 miejsc dyżurów).', badgeText: 'UX & Niezawodność' },
        { type: 'improvement', text: 'Jakość kodu i testy jednostkowe: Dodano rozbudowane testy Vitest dla v2 szablonów, awansu klas, normalizacji referencji, spójności wbudowanych wzorców, modala StructureTemplatesModal i kolejkowego modala potwierdzeń (łącznie 41 plików, 334 testy) oraz obniżono próg budżetu użyć any do 181.', badgeText: 'Jakość & Testy' }
      ]
    },
    {
      version: 'v3.16.0',
      date: '19 listopada 2026',
      title: 'Ujednolicony Opis Lekcji (lessonDisplay), Multi-Slotowe Dyżury we Wszystkich Widokach, Kompletne Wydruki Grup/Wspomagających i Czytelniejsze Siatki Klas oraz Sal',
      description: 'Wydanie v3.16.0 porządkuje i ujednolica prezentację lekcji oraz dyżurów w całej aplikacji i na wydrukach. Utworzono wspólny moduł src/utils/lessonDisplay.ts z kanoniczną funkcją describeLesson dla Etapu 1 i Etapu 2, przepięto na niego moduł Wydruków oraz uzupełniono wydruki klas, sal i nauczycieli o grupy, zajęcia łączone międzyklasowo, nauczycieli wspomagających i wychowawców klas. Tryb Kiosk, Podgląd Mobilny oraz Wydruki obsługują teraz wszystkie stanowiska wieloslotowych dyżurów (#N) wraz z per-slotową weryfikacją lekcji i podwójnych dyżurów, a Plan Klas i Plan Sal zyskały czytelniejsze skróty nauczycieli, pełne zawijanie notatek oraz wyraźne oznaczanie braku nauczyciela.',
      badge: 'Stabilna',
      changes: [
        { type: 'improvement', text: 'Wspólny moduł opisu lekcji (src/utils/lessonDisplay.ts): Wydzielono kanoniczną funkcję describeLesson(lessonOrCell, ctx) oraz helpery getSubjectShort / getGroupShort zwracające spójny model (classLabel, groupLabel, leadTeacher, supportTeacher, roomName, linkedWith, note) dla obu etapów planu; moduł Wydruki.tsx został przepięty na nowe API.', badgeText: 'Architektura' },
        { type: 'fix', text: 'Pełna obsługa wieloslotowych dyżurów w Kiosku, Mobilu i Wydrukach (KioskMode.tsx, MobilePlanViewer.tsx, Wydruki.tsx): Zastąpiono ręcznie składane klucze z separatorem „_” kanonicznym getDutySlotKey dla wszystkich slotów 1..teachersNeeded, dodano plakietki #N przy multi-stanowiskach oraz weryfikację lekcji i podwójnego dyżuru dla każdego slotu osobno.', badgeText: 'Dyżury Multi-Slot' },
        { type: 'feature', text: 'Kompletne wydruki klas z grupami, wspomagającymi i wychowawcą (Wydruki.tsx): Wydzielono wspólną funkcję getClassPrintItems dla obu kopii wydruku klas w Etapie 1 i 2 (wiele grup w jednej godzinie, [gr1] Przedmiot, „+ SKRÓT (wspom.)”, jednolity format sal „s. {sala}”, lekcje łączone oraz „Wychowawca: …” z homerooms w nagłówku).', badgeText: 'Wydruki Klas' },
        { type: 'feature', text: 'Rozszerzone wydruki sal i nauczycieli (Wydruki.tsx): getRoomLessons buduje etykiety łączone przez buildAssignmentCombinedClasses z deduplikacją po assignmentId + slot i wyświetla nauczyciela wspomagającego w matrycy HTML sal (z escapeHtml); getTeacherLessons oznacza rolę lead/support z dopiskiem „(wspomaganie)”.', badgeText: 'Wydruki Sal & Kadry' },
        { type: 'improvement', text: 'Czytelniejsze dyżury i notatki na wydrukach oraz w aplikacji (dutiesPrintHtml.ts, Dyzury.tsx, Wydruki.tsx): Wydruk dyżurów pokazuje notatki entry.note pod dyżurnym (maks. 2 linie, bez ucinania), opisy miejsc (place.desc) i połączone sale („sale: …”) w nagłówku kolumny; plany nauczyciela pokazują d.desc i d.note; Dyzury.tsx wyświetlają notatkę jako tekst w trybie prezentacji i na małych ekranach, a etap2Schedule przechowuje roomName osobno bez nadpisywania note komórki.', badgeText: 'Notatki & Opisy' },
        { type: 'fix', text: 'Czytelność nauczycieli, notatek i braków obsady w PlanKlas.tsx i PlanSal.tsx: Plan Klas prezentuje skróconą formę „I. Nazwisko (SKRÓT)” bez ucinania skrótu (pełna treść w title); Plan Sal wyświetla ostrzeżenie „Brak nauczyciela” zamiast domyślnego „Wychowawca” (z wyjątkiem oznaczonych zajęć wychowawczych) oraz zawijaną notatkę w osobnej linii bez limitu 80 px.', badgeText: 'Plan Klas & Sal' },
        { type: 'improvement', text: 'Testy jednostkowe i rygor typowania: Rozszerzono zestaw testów o scenariusze multi-slotowych dyżurów, wydruków klas/sal/nauczycieli, formatowania PlanKlas/PlanSal i describeLesson (35 plików, 277 testów) oraz obniżono próg użyć any w check-any-budget.mjs do 184.', badgeText: 'Jakość & Testy' }
      ]
    },
    {
      version: 'v3.15.0',
      date: '16 listopada 2026',
      title: 'Wielopróbowy Generator Planu z Raportem Okienek, Trwała Konfiguracja Nauczycieli, Bezpieczeństwo HTML/QR, Hash Synchronizacji v2 i Wendorowany Pakiet Excel',
      description: 'Wydanie v3.15.0 wzmacnia niezawodność generatora planu lekcji, bezpieczeństwo wydruków oraz jakość kodu i procesu CI/CD. Dodano wielopróbową optymalizację kolejności wiązek (5 deterministycznych prób), ścisłą kontrolę przekroczeń limitu okienek nauczycieli oraz pełną trwałość indywidualnych ustawień teacherConfigs w bazie IndexedDB i plikach eksportu. Wprowadzono sanityzację HTML wszystkich szablonów wydruku (w tym kart QR), wersjonowany skrót synchronizacji sal v2 eliminujący fałszywe alerty przy migracji starszych planów, wendorowany pakiet xlsx dla deterministycznego budowania offline, wydzielone chunki Vite oraz zautomatyzowany budżet użyć typu any w CI.',
      badge: 'Stabilna',
      changes: [
        { type: 'feature', text: 'Wielopróbowy generator planu i raport przekroczeń okienek (PlanGenerator.tsx): Dodano do 5 deterministycznych prób kolejności wiązek wybierających plan o największej liczbie ułożonych godzin i najmniejszej sumie okienek; przekroczenia limitu okienek (teacherConfigs[*].maxGaps / maxGapsPerTeacher) są jawnie raportowane i ustawiają success = false.', badgeText: 'Generator 5x' },
        { type: 'feature', text: 'Trwałość indywidualnych ustawień nauczycieli (teacherConfigs w generatorSettings): Stan ról, limitów okienek i rozkładu jest zapisywany z opóźnieniem (debounce) oraz po generowaniu, a także przechodzi pełną normalizację, walidację Zod i migrację w mergeEngine.', badgeText: 'Trwałość Stanu' },
        { type: 'security', text: 'Bezpieczeństwo wydruków QR i dokumentów HTML (qrPlanService.ts, EksportIRaporty.tsx): Każde pole tekstowe w szablonie HTML kart QR przechodzi przez escapeHtml(), dozwolone są wyłącznie obrazy data:image/png;base64, a nowo otwarte okna druku ustawiają opener = null.', badgeText: 'Bezpieczeństwo XSS' },
        { type: 'improvement', text: 'Wersjonowany hash synchronizacji Planu Sal v2 (planSyncHash.ts, mergeEngine.ts, App.tsx): Wyliczanie skrótu pomija zmiany kłódki (locked) i supportTeacherId na pojedynczej lekcji; starsze zapisy bez prefiksu v2: są automatycznie i bez fałszywego baneru przeliczane przy starcie lub imporcie.', badgeText: 'Synchronizacja v2' },
        { type: 'fix', text: 'Zgodność numeracji przerw w Dyżurach z Kreatorem Szkoły: Potwierdzono i udokumentowano mapowanie przerwa N → po lekcji N oraz poprawiono numerowanie przerw w KreatorSzkoly.tsx przy dodanej godzinie zerowej (0).', badgeText: 'Dyżury & Dzwonki' },
        { type: 'improvement', text: 'Offline-ready zależności, CI i podział chunków Vite: Wendorowany pakiet vendor/xlsx-0.20.3.tgz (npm ci bez dostępu do zewnętrznego CDN), usunięcie zbędnych uprawnień z metadata.json i bun.lock, wydzielenie chunków vendor-xlsx i vendor-qr w vite.config.ts oraz budżet typu any w ESLint/CI (npm run check:any).', badgeText: 'Build & CI' }
      ]
    },
    {
      version: 'v3.14.0',
      date: '14 listopada 2026',
      title: 'Aktywne Reguły Generatora (Okienka, Rozkład Przedmiotów, Rezerwa Zastępstw), Spójne Limity i Multi-Stanowiska w Dyżurach, Precyzyjne Sale Klas 1–3 i Detekcja Desynchronizacji Planu',
      description: 'Wydanie v3.14.0 domyka pełną spójność algorytmów układania planów, sal i dyżurów. Generator planu realizuje teraz wszystkie suwaki i opcje (limity okienek globalne i indywidualne, rozkład dniowy oraz blokadę >2 lekcji dziennie z jednego przedmiotu, ochronę rezerwy nauczycieli na zastępstwa, zachowanie ręcznych lekcji niezablokowanych i czyszczenie osieroconych blokad). Moduł Dyżurów zyskał jeden kanoniczny kalkulator limitów minutowych (computeTeacherMaxMinutes), obsługę wielu dyżurnych na jednym miejscu (teachersNeeded > 1), weryfikację dyspozycyjności nauczyciela także w dniach prowadzenia lekcji oraz baner wykrywający brak synchronizacji planu sal z planem lekcji. Plan Sal precyzyjnie rozpoznaje klasy 1–3 (isGrade1to3), bezbłędnie przydziela sale bez dedykowanej wychowawczej, deduplikuje grupy międzyoddziałowe i respektuje przypisane pracownie z Etapu 1.',
      badge: 'Stabilna',
      changes: [
        { type: 'feature', text: 'Generator planu – egzekucja limitu okienek i rozkładu zajęć: Implementacja globalnego limitu okienek (maxGapsPerTeacher) i limitów indywidualnych nauczycieli (teacherConfigs[*].maxGaps z opcją „Wg suwaka”), rozkładu etatu (spreadObligation), ochrony wskazanych przedmiotów przed skrajnymi godzinami (avoidExtremesSubjectIds), progu wolnych nauczycieli na zastępstwa (minAvailableSubstitutionTeachersPerSlot) oraz dziennego limitu jednego przedmiotu w klasie (preferowane max 2 lekcje dziennie, twardy limit 3).', badgeText: 'Optymalizator Planu' },
        { type: 'feature', text: 'Opcja „Zachowaj ręczne lekcje niezablokowane”: Nowy przełącznik w Ustawieniach Generatora (preserveUnlockedManualLessons) pozwalający chronić lekcje ułożone ręcznie bez konieczności ich ręcznego kłódkowania; spójne wykrywanie kolizji grup przez groupsOverlap(a, b, schoolGroups) oraz automatyczne usuwanie osieroconych lekcji z nieistniejącym assignmentId.', badgeText: 'Generator & Scalanie' },
        { type: 'feature', text: 'Spójny kalkulator limitów dyżurów i multi-stanowiska (dutyLimits.ts): Wspólna funkcja computeTeacherMaxMinutes dla generatora i panelu statystyk; twarde respektowanie zwolnień (dutyExempt, isAdministrative, zerowy etat FTE <= 0), indywidualnego maxDutyCount, maxPerTeacher oraz maxMinutesPerTeacher. Obsługa wielu stanowisk (teachersNeeded > 1) w harmonogramie, bilansie i na wydrukach oraz raport nieobsadzonych slotów po generowaniu.', badgeText: 'Dyżury & Limity' },
        { type: 'feature', text: 'Kontrola synchronizacji Planu Sal z Planem Lekcji (planSyncHash.ts): Obliczanie deterministycznego skrótu planu lekcji; w module Dyżurów pojawia się baner ostrzegawczy „Plan sal nie jest zsynchronizowany z planem lekcji” z przyciskiem szybkiego przejścia do Planu Sal po zmianie lekcji bez odświeżenia sal.', badgeText: 'Synchronizacja Planów' },
        { type: 'fix', text: 'Dostępność nauczyciela na dyżurach: Funkcja isTeacherAvailableForBreak uwzględnia teraz dyspozycyjność (Teacher.availability) również w dniach, w których nauczyciel ma zaplanowane lekcje.', badgeText: 'Dostępność Dyżurów' },
        { type: 'fix', text: 'Precyzyjny przydział sal dla klas 1–3 i pracowni (roomUtils.ts, PlanSal.tsx): Wydzielenie isGrade1to3(cls) opartego na cls.year (wykluczenie klas typu „10A”, „11B”), przydział sal klasom 1–3 nawet bez sali wychowawczej/dedykowanej, brak duplikowania wpisów przy genClearExisting=false, deduplikacja grup międzyoddziałowych (linkedGroupIds) i twarde respektowanie pracowni z Etapu 1 (asg.roomId).', badgeText: 'Plan Sal' },
        { type: 'improvement', text: 'Ostrzeżenie przy pustej dostępności w Kreatorze Szkoły: Odznaczenie wszystkich godzin dostępności nauczyciela lub pracownika wyświetla wyraźną informację „Brak zaznaczeń = dostępny zawsze (bez ograniczeń)”.', badgeText: 'Kreator Szkoły' }
      ]
    },
    {
      version: 'v3.13.1',
      date: '13 listopada 2026',
      title: 'Kanoniczne Mapowanie Dostępności Nauczycieli (Indeks Godziny vs Numer Lekcji)',
      description: 'Naprawiono błąd przesunięcia o 1 lekcję podczas weryfikacji dyspozycyjności nauczycieli (Teacher.availability). Wydzielono wspólny moduł src/utils/availability.ts z funkcją isTeacherAvailableAt mapującą 0-based indeks siatki na numer lekcji (hours[hourIndex].num) we wszystkich silnikach: PlanGenerator, conflictEngine, PlanSal, substitutionService oraz Dyzury. Dane użytkowników nie wymagają migracji.',
      badge: 'Stabilna',
      changes: [
        { type: 'fix', text: 'Wspólna funkcja isTeacherAvailableAt (src/utils/availability.ts): Jednolite mapowanie indeksu godziny na numer lekcji z planLekcji.hours w PlanGenerator (w tym lekcje NI), conflictEngine, PlanSal, substitutionService i Dyzury.', badgeText: 'Dostępność Kadry' }
      ]
    },
    {
      version: 'v3.13.0',
      date: '9 listopada 2026',
      title: 'Niezależny Silnik Detekcji Konfliktów, Partycje Grup i Międzyoddziały, Inteligentny Generator z Dostępnością Sal, Rotacja 30 Migawek i Bezpieczny Dziennik Błędów',
      description: 'Wydanie v3.13.0 wprowadza zaawansowany silnik detekcji konfliktów (detectConflicts) z pełną obsługą partycji grup (partitionId/studentIds), grup międzyoddziałowych (linkedGroupIds) oraz nauczycieli wspomagających i sal sportowych. Rozbudowano generator planu o wielowymiarowy model zajętości grup, oddziałów powiązanych i sal lekcyjnych. Wprowadzono limit 30 punktów przywracania z bezwzględną ochroną kopii ręcznych i dynamicznym ostrzeżeniem o rozmiarze, bezpieczny dziennik błędów w dbStorage z limitem 50 wpisów i obcinaniem stosu do 1 kB, a także szyfrowanie i deduplikację kopii ratunkowych w IndexedDB.',
      badge: 'Stabilna',
      changes: [
        { type: 'feature', text: 'Niezależny silnik detekcji konfliktów (conflictEngine): Czysta, modułowa funkcja detectConflicts(planLekcji) precyzyjnie weryfikująca kolizje nauczycieli, sal, oddziałów i dostępności; ten sam assignmentId traktowany jest jako legalna lekcja łączona, a lekcje całej klasy kolidują z grupami.', badgeText: 'Conflict Engine' },
        { type: 'feature', text: 'Partycje grup (partitionId) i grupy międzyoddziałowe (linkedGroupIds): Grupy o tym samym partitionId wykluczają się i mogą odbywać się równolegle; grupy o różnych partycjach kolidują przy wspólnych uczniach (studentIds). Pełna obsługa grup międzyoddziałowych w generatorze, Planie Sal i Planie Klas.', badgeText: 'Partycje & Grupy' },
        { type: 'feature', text: 'Udoskonalony generator planu lekcji (PlanGenerator): Zastąpienie prostego classBusy zaawansowanym modelem zajętości grup (klasa|dzień|godzina|groupId), preferencja równoległego układania grup tej samej klasy, weryfikacja oddziałów powiązanych (linkedClassIds), nauczycieli wspomagających oraz sal (z uwzględnieniem sal sportowych).', badgeText: 'Generator Planu' },
        { type: 'feature', text: 'Limit 30 punktów przywracania i ostrzeżenie o rozmiarze (SnapshotManager): Ograniczenie do 30 migawek z automatyczną rotacją najstarszych kopii automatycznych, bezwzględną ochroną migawek ręcznych (isManual: true), obliczaniem rozmiaru pamięci oraz alertem przy zbliżaniu się do limitu lub rozmiarze > 10 MB.', badgeText: 'Punkty Przywracania' },
        { type: 'improvement', text: 'Dziennik błędów zintegrowany z dbStorage: Przeniesienie rejestracji błędów z main.tsx do dbStorage z limitem 50 najnowszych wpisów, automatycznym skracaniem śladu stosu do 1 kB (... [skrócono do 1 kB]) oraz asynchronicznym zapisem w IndexedDB.', badgeText: 'Dziennik Błędów' },
        { type: 'improvement', text: 'Optymalizacja autozapisu w App.tsx: Przerzedzanie wersji do 3/h przez 24 h i 1/dobę przez 14 dni; w stanie Reacta przechowywane są tylko metadane, a pełny stan wczytywany jest asynchronicznie dopiero przy przywracaniu; usunięcie starego klucza AUTOSAVE_VERSIONS po migracji.', badgeText: 'Autozapis & Pamięć' },
        { type: 'improvement', text: 'Plan Sal bez parsowania tekstu: Zastąpienie podatnego na błędy parsowania łańcuchów 5A (gr1) jednoznacznymi metadanymi _bridgeMeta.classId oraz _bridgeMeta.groupId z bezpośrednim mapowaniem grup w siatce sal.', badgeText: 'Plan Sal' },
        { type: 'improvement', text: 'Bezpieczne wstawianie lekcji: placeAssignmentOnCell wyświetla czytelne potwierdzenie z listą usuwanych lekcji zamiast cichego kasowania istniejących przydziałów.', badgeText: 'Ergonomia Edycji' },
        { type: 'security', text: 'Szyfrowanie i deduplikacja kopii ratunkowych: Funkcja saveRecoveryBackup szyfruje kopie przez setStorageItem przy odblokowanej sesji i oblicza skrót hash zawartości, zapobiegając duplikowaniu identycznych kopii awaryjnych.', badgeText: 'Kryptografia & IDB' },
        { type: 'security', text: 'Precyzyjna obsługa błędów transakcji w persistence.ts: executeCommit zwraca obiekt stanu { status, error }, QuotaExceededError zgłasza czytelny brak miejsca na dysku, a błąd getDB() nie kończy się fałszywym statusem powodzenia.', badgeText: 'Trwałość Transakcji' }
      ]
    },
    {
      version: 'v3.12.0',
      date: '7 listopada 2026',
      title: 'Atomowa Architektura Trwałości Danych, Niezawodny Autozapis z Przerzedzaniem (3/h, 1/doba), Wzmocnione PWA i Oficjalny Pipeline GitHub Pages',
      description: 'Przełomowe wydanie v3.12.0 wprowadza fundamentalną modernizację silnika trwałości danych i niezawodności w środowisku przeglądarkowym i wielu kartach: pojedynczą atomową transakcję IndexedDB (commitState) z weryfikacją rewizji i szyfrowaniem poza transakcją, kolejkę zapisu z koordynacją Web Locks (saleplan-write), wykrywanie konfliktów oparte wyłącznie na lekkich metadanych STATE_META, bezstratny autozapis w dyskretnych kluczach autosave_<ts> z algorytmem redukcji (3 z bieżącej godziny, 1 z doby), natychmiastowe zrzucanie bufora (flushNow) na zdarzeniach visibilitychange i pagehide z ostrzeżeniem beforeunload, bezpieczną aktualizację Service Workera po potwierdzeniu przez użytkownika, czysty tryb Cache-First z wyścigiem nawigacji (timeout 3 s) oraz oficjalny dwuetapowy workflow wdrażania GitHub Actions.',
      badge: 'Stabilna',
      changes: [
        { type: 'feature', text: 'Atomowa transakcja zapisu stanu commitState(): APP_STATE, SCHED_DATA i STATE_META zapisywane w jednej niepodzielnej transakcji IndexedDB z porównaniem rewizji; szyfrowanie danych przeniesione poza transakcję, co eliminuje timeouty bazy.', badgeText: 'IndexedDB Atomicity' },
        { type: 'feature', text: 'Kolejka zapisu i koordynacja Web Locks (saleplan-write): Wszystkie operacje zapisu przechodzą przez pojedynczą kolejkę promisów (ostatni stan wygrywa, oczekujące wywołania łączone), a między kartami synchronizowane są przez navigator.locks.', badgeText: 'Web Locks API' },
        { type: 'feature', text: 'Nowa architektura autozapisu (pushAutosaveVersion): Wersje zapisywane pod osobnymi kluczami autosave_<ts> nie częściej niż co 5 min lub po 50 zmianach, z porównaniem rewizji zamiast kosztownego JSON.stringify oraz algorytmem redukcji (3/h, 1/doba).', badgeText: 'Autozapis & Przerzedzanie' },
        { type: 'improvement', text: 'Optymalizacja detekcji konfliktów kart: checkSaveConflict odczytuje wyłącznie lekki rekord STATE_META, eliminując zbędne narzuty pobierania i deszyfrowania całych planów lekcji.', badgeText: 'Multi-Tab Sync' },
        { type: 'improvement', text: 'Wymuszone opróżnianie bufora zapisu (flushNow): Natychmiastowy zapis stanu na zdarzeniach visibilitychange (hidden) i pagehide oraz blokada opuszczenia karty w beforeunload, gdy saveStatus !== saved.', badgeText: 'Zero utraty danych' },
        { type: 'security', text: 'Ochrona przed uszkodzeniem bazy i selektywna blokada: Rozdzielenie braku klucza od błędu walidacji Zod z zapisem uszkodzonych rekordów do *_recovery_backup_ (max 3 kopie) i blokadą zapisu tylko dla wadliwego klucza.', badgeText: 'Zod & Resilience' },
        { type: 'security', text: 'Zarządzanie kluczami i transparentna zmiana hasła: Wyodrębnienie ENCRYPTED_KEYS i listManagedKeys() w dbStorage; zmiana hasła szyfrowania w pełni zachowuje DAILY_SUBSTITUTIONS i wszystkie klucze dynamiczne.', badgeText: 'Kryptografia v2' },
        { type: 'improvement', text: 'Szacowanie pamięci i persystencja: Funkcja refreshStorageStats z 30-sekundowym debounce oparta na navigator.storage.estimate() oraz żądanie trwałego magazynu navigator.storage.persist() po pierwszym zapisie.', badgeText: 'Storage API' },
        { type: 'improvement', text: 'Wzmocnione PWA Service Worker: Pre-cache dynamicznych zasobów CURRENT_ASSETS (błąd przerywa instalację), czysty Cache-First dla /assets/* z event.waitUntil, wyścig nawigacji z 3 s timeoutem i deterministyczny buildId.', badgeText: 'PWA Service Worker' },
        { type: 'improvement', text: 'Oficjalny dwuetapowy pipeline GitHub Actions: Rozdzielenie build i deploy w deploy.yml z dedykowanym środowiskiem github-pages, obsługą .nojekyll i eliminacją błędów Deployment cancelled.', badgeText: 'CI/CD GitHub Pages' }
      ]
    },
    {
      version: 'v3.11.0',
      date: '4 listopada 2026',
      title: 'Modularyzacja Architektury (Kreator i Plan Klas), Optymalizacja Silnika Diff i Wariantów, Integracja Pensum w Dyżurach',
      description: 'Wydanie v3.11.0 wprowadza gruntowną modularyzację monolitycznych komponentów programu (zmniejszenie objętości kodu o ponad 2400 linii i podział na niezależne podmoduły w Kreatorze Szkoły i Planie Klas), optymalizację silnika porównywania wariantów Split-Screen Diff (indeksowanie slotów wg sal/nauczycieli, obsługa grup i sanityzacja eksportu Excel) oraz bezpośrednie uwzględnienie pensum bazowego szkoły w kalkulatorze limitów dyżurów.',
      badge: 'Stabilna',
      changes: [
        { type: 'improvement', text: 'Modularyzacja KreatorSzkoly.tsx: Dekompozycja kroków kreatora na niezależne komponenty (KreatorStepBuildings, KreatorStepSubjects, KreatorStepCorridors, KreatorStepSummary) oraz moduł wspólnych stałych constants.ts.', badgeText: 'Architektura' },
        { type: 'improvement', text: 'Modularyzacja PlanKlas.tsx: Wydzielenie zakładek i okien dialogowych (PlanKlasAssignTab, PlanKlasTeachersTab, PlanKlasSpeSlotModal, PlanKlasEditCellModal) z zachowaniem pełnej spójności stanu i responsywności.', badgeText: 'Plan Klas' },
        { type: 'improvement', text: 'Optymalizacja obliczeń Split-Screen Diff: W computeAllDiffs zbiory zmienionych nauczycieli i sal budowane są bezpośrednio ze zmian oddziałów bez nadmiarowych podwójnych przeliczeń.', badgeText: 'Silnik Diff' },
        { type: 'improvement', text: 'Jednoliniowy indeks slotów (lessonsBySlot): W widokach porównania wariantów wg sal i nauczycieli zastosowano szybki indeks dzień|godzina zamiast wielokrotnego przeszukiwania tablic.', badgeText: 'Wydajność' },
        { type: 'fix', text: 'Precyzyjna ekwiwalencja komórek planu: Rozszerzono funkcję areSlotsEquivalent o weryfikację identyfikatora oddziału (classId) oraz podziału na grupy.', badgeText: 'Detekcja zmian' },
        { type: 'fix', text: 'Sanityzacja nazw plików eksportu Excel: Bezpieczne czyszczenie znaków specjalnych (\\ / : * ? " < > |) oraz kontrola maksymalnej długości nazwy pliku raportu diff.', badgeText: 'Eksport Excel' },
        { type: 'improvement', text: 'Integracja pensum bazowego w module Dyżurów: W Dyzury.tsx funkcja getPersonFteProportion przekazuje szkolne pensum bazowe (basePensumConfig) i zasady nadgodzin (overtimeDefaultHandling) do kalkulatora obciążenia.', badgeText: 'Dyżury & Pensum' },
        { type: 'security', text: 'Optymalizacja silnika i czyszczenie repozytorium: Usunięcie zbędnych zmiennych w kalkulatorze obciążeń, zabezpieczenie konfiguracji środowiska w .gitignore oraz pomyślny audyt 20 pakietów testowych.', badgeText: 'Audyt & Bezpieczeństwo' }
      ]
    },
    {
      version: 'v3.10.0',
      date: '2 listopada 2026',
      title: 'Kompleksowa Reforma Pensum i Nadgodzin w Szkole Podstawowej (Karta Nauczyciela art. 42) oraz Moduł 4: Porównywanie Wariantów Split-Screen Diff',
      description: 'Przełomowe wydanie v3.10.0 wprowadzające pełne odzwierciedlenie przepisów o czasie pracy nauczycieli w szkole podstawowej: zróżnicowane pensum (przedmiotowe 18h, wspomagający 20h, świetlica 26h, bibliotekarz 30h, specjaliści i doradcy 22h, pracownicy niepedagogiczni 40h), proporcjonalny wzór pensum łączonego, rozróżnienie jednostek czasu (45 min lekcyjne vs 60 min świetlicowe/opiekuńcze), wyliczanie sugerowanego limitu dyżurów korytarzowych wg godzin tablicowych, kontrolę 40-godzinnego budżetu czasu pracy, nowy edytor TeacherWorkloadEditor w Kreatorze Szkoły, a także Moduł 4: tryb porównywania wariantów planu lekcji Split-Screen Diff z funkcją cherry-pickingu zajęć.',
      badge: 'Stabilna',
      changes: [
        { type: 'feature', text: 'Zróżnicowane pensum wg stanowisk i funkcji (Karta Nauczyciela art. 42 ust. 3): Nauczyciel przedmiotowy (18h), współorganizujący kształcenie (20h), świetlica (26h), biblioteka (30h), pedagog/psycholog/logopeda/terapeuta (maks. 22h), doradca zawodowy (maks. 22h) oraz obsługa niepedagogiczna (40h wg Kodeksu Pracy).', badgeText: 'Karta Nauczyciela' },
        { type: 'feature', text: 'Proporcjonalny wzór pensum łączonego: Obliczanie uśrednionego pensum przy łączeniu etatów wg reguły organu prowadzącego: P = Σh_i / Σ(h_i / P_i), z precyzyjnym wyznaczaniem ułamka etatu (FTE) oraz godzin ponadwymiarowych (nadgodzin).', badgeText: 'Pensum łączone' },
        { type: 'feature', text: 'Rozdzielenie jednostek czasu – 45 min vs 60 min: Godziny lekcyjne (45 min) oraz godziny opiekuńcze/świetlicowe (60 min) prezentowane w osobnych kolumnach w tabelach obciążeń, statystykach i arkuszach Excel z prawidłowym przeliczeniem etatu.', badgeText: 'Jednostki 45m / 60m' },
        { type: 'feature', text: 'Proporcjonalny przydział i limity dyżurów korytarzowych: Sugerowany limit minutowy dyżurów na przerwach wyliczany proporcjonalnie do godzin bezpośrednio prowadzonych przy tablicy (h_tablica / 18) oraz wymiaru etatu, z możliwością zwolnienia personelu realizującego wyłącznie czynności opiekuńcze lub specjalistyczne.', badgeText: 'Dyżury korytarzowe' },
        { type: 'feature', text: 'Monitor pełnego 40-godzinnego budżetu czasu pracy: Prezentacja całkowitego tygodniowego czasu pracy (pensum zajęć z uczniami + dyżury na przerwach + przygotowanie, sprawdzanie prac i czynności statutowe szkoły) z ostrzeżeniem o przekroczeniu limitu.', badgeText: 'Budżet 40h' },
        { type: 'feature', text: 'Nowy edytor TeacherWorkloadEditor w Kreatorze Szkoły: Interaktywny panel stanowisk i pensum w profilu nauczyciela z gotowymi szablonami stanowisk, swobodnym dodawaniem funkcji i natychmiastowym kalkulatorem wskaźników KPI.', badgeText: 'Kreator Szkoły' },
        { type: 'feature', text: 'Moduł 4: Tryb Porównywania Wariantów Planu (Split-Screen Diff): Równoległy widok side-by-side dwóch wersji planu z silnikiem wykrywania różnic, filtrowaniem zmian, natychmiastową detekcją kolizji oraz przenoszeniem wybranych lekcji (cherry-picking) między wariantami.', badgeText: 'Split-Screen Diff' },
        { type: 'improvement', text: 'Kompleksowe zestawienie w Statystykach i raportach Excel: Nowy panel KPI, rozbudowana tabela obciążeń z podziałem na 45m/60m, pensum łączone, nadgodziny, wskaźniki dyżurów oraz dedykowany arkusz „Czas Pracy i Pensum” w eksporcie .xlsx.', badgeText: 'Statystyki & Excel' }
      ]
    },
    {
      version: 'v3.9.13',
      date: 'Październik 2026',
      title: 'Nowa Stała Ikona i Logo Programu (Białe SP + Żółte "pro" Pismem Pisanym) oraz Ręczne Układanie Miejsc Dyżurów',
      description: 'Oficjalna identyfikacja wizualna systemu SalePlan Pro: stała ikona oraz logotyp zawierające duże, drukowane białe litery „SP” oraz dynamiczny, żółty odręczny dopisek „pro” pismem pisanym. Ponadto w Etapie 3 (Dyżury) wprowadzono pełne ręczne układanie kolejności miejsc dyżurowania (przeciąganie Drag & Drop, strzałki, szybkie sortowanie po piętrach i nazwach), z natychmiastowym odzwierciedleniem w harmonogramie i na wydrukach.',
      badge: 'Stabilna',
      changes: [
        { type: 'feature', text: 'Nowa stała ikona i logotyp programu: Elegancki emblemat marki złożony z dużych drukowanych liter „SP” w kolorze białym oraz żółtego dopisku „pro” pismem pisanym (odręcznym/kaligraficznym) na głębokim kobaltowym squircle.', badgeText: 'Identyfikacja wizualna' },
        { type: 'feature', text: 'Pełna integracja ikony w systemie: Nowa ikona stała się domyślną favikoną przeglądarki, ikonami Progressive Web App (PWA 192x192, 512x512 oraz maskable), nagłówkiem ekranu głównego, okna towarzyszącego (Monitor 2) oraz modułu O programie.', badgeText: 'Logo & Favicon' },
        { type: 'feature', text: 'Ręczne układanie kolejności miejsc dyżurów (Etap 3): W zakładce „Miejsca Dyżurowania” użytkownik może dowolnie porządkować listę punktów dyżurów – metodą Drag & Drop (chwyć i upuść) lub za pomocą precyzyjnych przycisków strzałek (góra/dół/początek/koniec).', badgeText: 'Etap 3 Dyżury' },
        { type: 'improvement', text: 'Szybkie szablony porządkowania: Dodano przyciski szybkiego układania miejsc dyżurów: logicznie wg pięter (piwnica → parter → piętra → obiekty sportowe), alfabetycznie (A-Z) oraz odwracanie kolejności.', badgeText: 'Układ kolumn' },
        { type: 'improvement', text: 'Spójność w całym module dyżurów: Kolejność ustalona w punktach dyżurów natychmiast definiuje kolejność kolumn w siatce Harmonogramu Dziennego (z numerami #1, #2...) oraz na kartach wydruków i PDF.', badgeText: 'Harmonogram' }
      ]
    },
    {
      version: 'v3.9.12',
      date: 'Październik 2026',
      title: 'Ręczne Oznaczanie Zbędnych Dyżurów w Etapie 3 (Dyżury Niepotrzebne / Zwolnione)',
      description: 'Wprowadzenie pełnej możliwości ręcznego definiowania i oznaczania stanowisk oraz godzin, w których dyżur korytarzowy jest zbędny (niepotrzebny). Funkcjonalność obejmuje bezpośrednie przełączanie w siatce harmonogramu, zaawansowane okno edycji z opcją zastosowania na cały tydzień roboczy, wykluczenie ze statystyk zapotrzebowania, zabezpieczenie przed automatycznym nadpisaniem przez generator oraz dedykowany modal zarządzania i czyste wydruki.',
      changes: [
        { type: 'feature', text: 'Ręczne oznaczanie zbędnych dyżurów w komórkach harmonogramu (Etap 3): Szybki przycisk 🚫 oraz dedykowana karta w tabeli dziennej pozwalają jednym kliknięciem oznaczyć dany punkt dyżurowania na danej przerwie jako zbędny/niepotrzebny.', badgeText: 'Dyżury zbędne' },
        { type: 'feature', text: 'Zaawansowany modal konfiguracji slotu: Możliwość oznaczenia dyżuru jako zbędny z podaniem uzasadnienia (np. brak zajęć na piętrze, zamknięte skrzydło) oraz opcją zastosowania reguły na wszystkie dni robocze (Pn–Pt) o tej godzinie.', badgeText: 'Reguły tygodniowe' },
        { type: 'improvement', text: 'Ochrona przed generatorem dyżurów: Silnik auto-sugestii dyżurów (Auto-sugestia) w pełni respektuje oznaczenia zbędnych dyżurów – nie obsadza ich personelem i nie usuwa ich podczas ponownego losowania harmonogramu.', badgeText: 'Silnik generatora' },
        { type: 'improvement', text: 'Precyzyjny bilans zapotrzebowania i statystyki: Czas trwania zbędnych dyżurów jest automatycznie odejmowany z wymaganego bilansu tygodniowego, a wskaźnik pokrycia (100%) nie traktuje ich jako braków.', badgeText: 'Bilans & Zapotrzebowanie' },
        { type: 'improvement', text: 'Wykaz zbędnych dyżurów oraz czyste wydruki: Nowy przycisk „Zbędne dyżury” w pasku narzędzi otwiera zbiorczy panel zarządzania wyłączeniami z opcją natychmiastowego przywracania, a arkusze wydruku i podglądu wyświetlają czytelną plakietkę „🚫 Zbędny”.', badgeText: 'Wydruki i Zarządzanie' }
      ]
    },
    {
      version: 'v3.9.11',
      date: 'Październik 2026',
      title: 'Ewidencja Zadań Poza Tablicą w Module Nauczyciele, Moduł Personelu Niepedagogicznego i Integracja z Pulą Dyżurów',
      description: 'Kompleksowa obsługa pracowników szkoły nieprowadzących tradycyjnych lekcji tablicowych: ewidencja czynności poza tablicą (świetlica, biblioteka, pedagog, psycholog, logopeda, wspomagający) w profilu nauczyciela, dedykowany moduł personelu niepedagogicznego (obsługa, asystenci, woźni) oraz sprawiedliwe bilansowanie ich obecności w puli dyżurów korytarzowych.',
      badge: 'Stabilna',
      changes: [
        { type: 'feature', text: 'Zadania poza tablicą w module Nauczyciele: Ewidencja czynności świetlicowych, bibliotecznych i wsparcia pedagogiczno-psychologicznego bezpośrednio w profilu nauczyciela z tygodniową pulą godzin i statusem udziału w dyżurach.', badgeText: 'Nauczyciele & Specjaliści' },
        { type: 'feature', text: 'Dedykowany moduł pracowników niepedagogicznych: Osobna ewidencja dla personelu obsługi, woźnych, asystentów ucznia i szatniarzy w Kreatorze Szkoły z określeniem wymiaru etatu, stanowiska i siatki dostępności.', badgeText: 'Personel niepedagogiczny' },
        { type: 'feature', text: 'Pełna integracja w silniku dyżurów (Dyzury.tsx): Zunifikowana pula personelu uwzględniająca godziny tablicowe, czynności poza tablicą oraz etat pracowników obsługi do proporcjonalnego wyznaczania limitów minutowych dyżurów.', badgeText: 'Silnik dyżurów' },
        { type: 'improvement', text: 'Inteligentna weryfikacja obecności w szkole: Obecność personelu na przerwach międzylekcyjnych sprawdzana na podstawie lekcji lub indywidualnej siatki dostępności, z wyróżnieniem ról przy ręcznym i automatycznym przydziale.', badgeText: 'Dostępność i Ergonomia' },
        { type: 'improvement', text: 'Wielokanałowe filtry i bilans obciążenia: Boczny panel bilansu dyżurów z podziałem na nauczycieli tablicowych, specjalistów poza tablicą i obsługę, a także pełne wsparcie w modułach Wydruków, Statystyk i raportach HTML.', badgeText: 'Raporty i Statystyki' }
      ]
    },
    {
      version: 'v3.9.10',
      date: 'Październik 2026',
      title: 'Szczegółowa Identyfikacja Karty i Podgląd Zmian w Oknie Równoległej Edycji (Konflikt Kart)',
      description: 'Rozszerzenie okna dialogowego wykrywania równoległej edycji w wielu kartach o precyzyjne wskazanie karty dokonującej zapisu (nazwa modułu, etykieta karty, dokładny czas) oraz zaawansowany silnik różnicowy pokazujący bilans i szczegółową listę wprowadzonych zmian (lekcje, dyżury, obsada, nauczyciele, klasy, sale i plan sal).',
      badge: 'Stabilna',
      changes: [
        { type: 'feature', text: 'Wskazanie karty dokonującej zmian: Okno konfliktu precyzyjnie informuje, w której karcie zapisano nowszą wersję (np. Karta: Dyżury Nauczycielskie, Karta: Plan Klas, Karta: Kreator Szkoły), z jakim modułem, czasem zapisu (np. „15 s temu”) oraz porównaniem rewizji.', badgeText: 'Identyfikacja karty' },
        { type: 'feature', text: 'Zaawansowany silnik różnicowy (Conflict Diff): Obliczanie i prezentacja dokładnych różnic pomiędzy bieżącą kartą a wersją zapisaną w bazie (z podziałem na pigułki bilansu: lekcje, dyżury, nauczyciele, oddziały, sale, uczniowie SPE).', badgeText: 'Silnik różnicowy' },
        { type: 'feature', text: 'Kategoryzowana lista wprowadzonych zmian: Filtry (Lekcje, Dyżury, Struktura, Plan Sal) oraz szczegółowe wpisy z plakietkami (+ Dodano w innej karcie, ~ Zmiana przydziału, - Usunięto) z czytelnym podaniem klasy, terminu, sali i nauczyciela.', badgeText: 'Przegląd zmian' },
        { type: 'improvement', text: 'Informacyjny baner aktualizacji: Pasek powiadomienia w górnej części ekranu MultiTabRefreshBanner wyświetla nazwę karty źródłowej dokonującej zapisu.', badgeText: 'Powiadomienia w tle' },
        { type: 'improvement', text: 'Zapis metadanych karty w STATE_META: Usługa multiTabStateService i warstwa persistence rejestrują etykietę karty oraz aktywny moduł podczas każdego zapisu z pełnym pokryciem testami jednostkowymi.', badgeText: 'Metadane sesji' }
      ]
    },
    {
      version: 'v3.9.9',
      date: 'Październik 2026',
      title: 'Miejsce Realizacji Nauczania Indywidualnego: Oznaczenie Zajęć w Szkole oraz w Domu Ucznia',
      description: 'Wprowadzenie możliwości określenia miejsca realizacji zajęć w ramach nauczania indywidualnego (NI) – w budynku szkoły (sala/gabinet) lub w domu ucznia (poza szkołą). Funkcjonalność zintegrowana w Kreatorze Szkoły, Planie Klas, Arkuszu Wsparcia Ucznia, module Wydruków oraz walidacji bazy danych.',
      badge: 'Stabilna',
      changes: [
        { type: 'feature', text: 'Przełącznik „Zajęcia realizowane w szkole / w domu” w Kreatorze Szkoły (Krok 8): Podczas dodawania lub edycji ucznia z pulą nauczania indywidualnego (NI) użytkownik może wybrać, czy zajęcia odbywają się w budynku szkoły czy w domu ucznia.', badgeText: 'Kreator Szkoły' },
        { type: 'feature', text: 'Konfiguracja miejsca zajęć w Planie Klas: Zarówno w formularzu szybkiego dodawania ucznia SPE, jak i w profilu ucznia dodano dedykowaną kontrolkę wyboru lokalizacji NI (🏫 W szkole / 🏠 W domu).', badgeText: 'Plan Klas' },
        { type: 'improvement', text: 'Widoczne oznaczenia na kartach i listach uczniów: Dodano etykiety lokalizacji NI na liście uczniów w Kreatorze Szkoły, nagłówku ucznia oraz na bocznej liście uczniów w Planie Klas.', badgeText: 'Etykiety statusu' },
        { type: 'improvement', text: 'Wizualizacja w Arkuszu Wsparcia Ucznia i Wydrukach: Arkusz wsparcia prezentuje oznaczenie lokalizacji w nagłówku orzeczenia oraz w komórkach lekcji (wskazanie gabinetu dla zajęć w szkole lub oznaczenie „poza szkołą” dla zajęć domowych), a lista wyboru uczniów w Wydrukach informuje o trybie NI.', badgeText: 'Wydruki & Arkusz' },
        { type: 'improvement', text: 'Rozszerzenie modelu danych i walidacji Zod: Pole homeTeachingInSchool zostało włączone do typu SpecialStudent w types.ts, schematu SpecialStudentSchema w validationSchemas.ts z pełnym pokryciem testami jednostkowymi.', badgeText: 'Spójność schematów' }
      ]
    },
    {
      version: 'v3.9.8',
      date: 'Październik 2026',
      title: 'Naprawa Przewijania Tabeli Dyżurów w Poziomie i Pionie oraz Responsywności Etapu 3',
      description: 'Rozwiązanie problemu wychodzenia tabeli dyżurów poza ekran przy dużej liczbie punktów dyżurów i przypisanych osób. Wprowadzenie dedykowanego przewijania horyzontalnego i wertykalnego z przypiętą kolumną przerw, optymalizacja flex/grid min-width/height oraz możliwość zwijania bocznego panelu bilansu.',
      badge: 'Stabilna',
      changes: [
        { type: 'fix', text: 'Dedykowany kontener przewijania poziomego (overflow-x-auto): Tabela harmonogramu dyżurów została umieszczona w niezależnym obszarze przewijania z minimalną szerokością kolumn (min-w-[150px]), dzięki czemu duża liczba stanowisk i nauczycieli nigdy nie obcina widoku ani nie wypycha elementów poza ekran monitora.', badgeText: 'Przewijanie w poziomie' },
        { type: 'fix', text: 'Odblokowanie przewijania pionowego (min-h-0 / flex overflow): Dodano właściwości min-h-0 i min-w-0 do nadrzędnych kontenerów flexbox i grid w Etapie 3, eliminując blokadę suwaka przy długich listach przerw, dyżurach adaptacyjnych i nadzorze szatni WF.', badgeText: 'Przewijanie w pionie' },
        { type: 'improvement', text: 'Przypięta kolumna „Godzina / Przerwa” (sticky left-0): Podczas przewijania poziomego w prawo pierwsza kolumna z numerem i godzinami przerwy pozostaje zawsze widoczna i czytelna na ekranie.', badgeText: 'Sticky Column' },
        { type: 'feature', text: 'Przełącznik widoku bocznego panelu bilansu: Dodano przycisk „Zwiń bilans / Pokaż bilans”, umożliwiający rozciągnięcie siatki dyżurów na pełną szerokość ekranu dla szkół o rozbudowanej strukturze korytarzy.', badgeText: 'Tryb pełnoekranowy' },
        { type: 'improvement', text: 'Stylowanie scrollbarów custom-scrollbar: Płynne, estetyczne suwaki o szerokości 8px na wszystkich urządzeniach i przeglądarkach.', badgeText: 'UX & Ergonomia' }
      ]
    },
    {
      version: 'v3.9.7',
      date: 'Październik 2026',
      title: 'Naprawa Walidacji Schematów Pokoje/Segmenty i Zabezpieczenie UX przed Fałszywym Uszkodzeniem Danych',
      description: 'Precyzyjne dostosowanie schematów walidacji Zod (SegmentRoomSchema, SegmentSchema, FloorSchema, BuildingSchema) do struktur modelu danych types.ts, wyeliminowanie fałszywych alarmów uszkodzenia danych bazy oraz dodanie bezpiecznej auto-normalizacji i kopii awaryjnej.',
      badge: 'Stabilna',
      changes: [
        { type: 'fix', text: 'Dedykowany schemat SegmentRoomSchema: Pokoje w kondygnacjach i segmentach (floors[].segments[].rooms[]) walidowane są schematem SegmentRoomSchema z polem "num" (zgodnie z modelem Room z types.ts) zamiast RoomSchema wymagającego "name".', badgeText: 'SegmentRoomSchema' },
        { type: 'improvement', text: 'Tolerancyjne rzutowanie numeru pokoju: Obsługa "num" jako string i number z automatyczną transformacją, a w przypadku starszych zapisów z polem "name" automatyczne mapowanie na "num" za pomocą z.preprocess.', badgeText: 'Zgodność wsteczna' },
        { type: 'fix', text: 'Pełna zgodność FloorSchema i BuildingSchema: Dodano obsługę kolorów pięter (color) oraz dodatkowych atrybutów budynków (address, multi, singleClassLimit, hasCustomStructure, customFloors, customSegments).', badgeText: 'Zgodność types.ts' },
        { type: 'security', text: 'Bezpieczna auto-normalizacja w initStorage: W przypadku wystąpienia niekrytycznych niezgodności schematu przy poprawnym formacie JSON, system automatycznie normalizuje strukturę danych (sanitizeAppState), zapisuje kopię awaryjną w osobnym kluczu i kontynuuje pracę bez blokowania użytkownika fałszywym modalem.', badgeText: 'Auto-Recovery' },
        { type: 'improvement', text: 'Szczegółowa diagnostyka w konsoli: Wszelkie błędy walidacji schematów logują dokładną ścieżkę i opis niezgodności (parsed.error.issues), ułatwiając szybką identyfikację ewentualnych problemów z formatem danych.', badgeText: 'Logi Zod' }
      ]
    },
    {
      version: 'v3.9.6',
      date: 'Październik 2026',
      title: 'Tarcza Bezpieczeństwa RODO v2, Wielokartowa Synchronizacja i Pełny Pakiet Testów Jakościowych CI',
      description: 'Kompleksowa modernizacja silnika bezpieczeństwa bazy danych (AES-256-GCM z derywacją PBKDF2 600 000 iteracji i Single-Session CryptoKey w RAM), wdrożenie niezależnej magistrali wielu kart (BroadcastChannel saleplan-state) z detekcją konfliktów i ochroną przed nadpisaniem, a także wdrożenie automatycznych testów jednostkowych i integracyjnych z weryfikacją w GitHub Actions CI.',
      badge: 'Stabilna',
      changes: [
        { type: 'security', text: 'Tarcza Bezpieczeństwa RODO v2 (Format "encrypted-v2"): Przejście na podwyższoną derywację klucza PBKDF2 (600 000 iteracji wg najnowszych zaleceń OWASP/NIST) z unikalną solą kryptograficzną dla każdego wpisu w IndexedDB.', badgeText: '600k Iteracji PBKDF2' },
        { type: 'security', text: 'Single-Session CryptoKey (Derywacja ONCE w RAM): Klucz kryptograficzny CryptoKey wyliczany jest jednorazowo przy odblokowaniu i bezpiecznie cache’owany wyłącznie w pamięci operacyjnej sesji (RAM), co zapewnia błyskawiczny zapis i odczyt (< 1 s dla baz > 5 MB) oraz całkowicie eliminuje jawne hasło z sessionStorage.', badgeText: 'Klucz w RAM' },
        { type: 'security', text: 'Pre-Encryption Backup i Automatyczny Rollback: Przed zaszyfrowaniem bazy danych system tworzy lokalną kopię awaryjną oraz testuje odczyt każdego klucza. W przypadku najmniejszej niezgodności następuje natychmiastowy rollback do stanu pierwotnego, zapobiegając utracie danych.', badgeText: 'Auto-Rollback' },
        { type: 'feature', text: 'Magistrala Wielokartowa "saleplan-state" (BroadcastChannel): Dedykowany, niezależny kanał synchronizacji stanu wielu kart tego samego programu, pilnujący spójności bez względu na liczbę otwartych zakładek w przeglądarce.', badgeText: 'Wielokartowość' },
        { type: 'feature', text: 'Licznik Rewizji i Identyfikator Karty (revision & tabId): Każdy zapis planu (APP_STATE i SCHED_DATA) otrzymuje rosnący numer rewizji oraz unikalny identyfikator karty, co umożliwia precyzyjne śledzenie kolejności zapisów.', badgeText: 'Wersjonowanie Zapisów' },
        { type: 'feature', text: 'Wykrywanie Konfliktów i Ochrona Przed Nadpisaniem: W przypadku wykrycia nowszej wersji zapisanej przez inną kartę, system blokuje ciche nadpisanie i wyświetla modal „Plan został zmieniony w innej karcie” z opcjami: Wczytaj zmiany lub Zachowaj moją wersję (z automatycznym zapisem kopii drugiej wersji do Punktów Przywracania).', badgeText: 'Anty-Nadpisanie' },
        { type: 'improvement', text: 'Powiadomienia w Czasie Rzeczywistym: Pozostałe otwarte karty otrzymują komunikat o zatwierdzeniu nowej wersji i wyświetlają dyskretny baner z możliwością natychmiastowego odświeżenia widoku.', badgeText: 'Baner Odświeżenia' },
        { type: 'improvement', text: 'Pełny Zestaw Testów Automatycznych (Vitest + Testing Library + Fake-IndexedDB): 41 testów jednostkowych i integracyjnych pokrywających silnik kryptograficzny, operacje na zablokowanej/odblokowanej bazie danych, sanityzację HTML przeciw XSS, czystość wydruków oraz smoke testy renderowania aplikacji.', badgeText: '41 Testów Vitest' },
        { type: 'improvement', text: 'Automatyzacja CI w GitHub Actions: Zintegrowano testy z workflow ciągłej integracji (.github/workflows/deploy.yml) – każdy commit i pull request podlega automatycznej walidacji typów TypeScript, lintera oraz testów jednostkowych przed wdrożeniem na GitHub Pages.', badgeText: 'CI / GitHub Actions' }
      ]
    },
    {
      version: 'v3.9.5',
      date: 'Wrzesień 2026',
      title: 'Inteligentny Tryb Dwóch Ekranów (Dual-Screen Workspace) z Dynamicznym Oknem Towarzyszącym',
      description: 'Automatyczne wykrywanie konfiguracji wielomonitorowej i podział środowiska planowania na dwa niezależne okna. Na Ekranie 1 znajduje się główny pulpit (Plan Klas, Kreator, Plan Sal, Dyżury), a na Ekranie 2 dedykowane Okno Towarzyszące z interaktywną Matrycą Sal w czasie rzeczywistym, Płachtą Dyrektorską, rzutem kondygnacji i bilansem szkoły.',
      badge: 'Stabilna',
      changes: [
        { type: 'feature', text: 'Sprzętowe i Heurystyczne Wykrywanie Dwóch Ekranów: Program analizuje Screen Details API (screen.isExtended) oraz geometrię pulpitu. Przycisk „Tryb pracy: 1 Ekran / 2 Ekrany” pojawia się w nagłówku wyłącznie przy wykryciu więcej niż jednego monitora (z opcją symulacji w menu dla celów testowych).', badgeText: 'Auto-Detekcja Ekranów' },
        { type: 'feature', text: 'Podział na Dwa Okna (Ekran 1 + Ekran 2): Kliknięcie przycisku otwiera drugie, niezależne okno przeglądarki bezpośrednio na sąsiednim monitorze z natychmiastowym nawiązaniem szybkiej magistrali BroadcastChannel.', badgeText: 'Drugie Okno' },
        { type: 'feature', text: 'Interaktywna Matryca Sal i Podświetlanie Slotów: Podczas najeżdżania kursorem lub przeciągania kafelków na Ekranie 1, Okno Towarzyszące na Ekranie 2 natychmiast rozświetla dany dzień i godzinę w tabeli sal, filtrując sale ogólne, sportowe i SPE oraz umożliwiając przypisanie sali jednym kliknięciem.', badgeText: 'Matryca Sal na Żywo' },
        { type: 'feature', text: 'Równoległa Płachta Dyrektorska i Zintegrowane Widoki: Na drugim monitorze planista ma stały wgląd w Płachtę Dyrektorską ze słownikiem skrótów, rzuty kondygnacji pięter, strefy dyżurów i bilans obciążenia bez konieczności opuszczania Planu Klas.', badgeText: 'Równoległy Podgląd' },
        { type: 'improvement', text: 'Etap 3 (Dyżury nauczycielskie na dwóch ekranach): w przygotowaniu – pełna integracja z natychmiastową synchronizacją UPDATE_DUTIES (< 1 s) oraz detekcją konfliktów wersji.', badgeText: 'Etap 3: w przygotowaniu' },
        { type: 'improvement', text: 'Dwukierunkowa Synchronizacja w Czasie Rzeczywistym: Wszelkie zmiany w planie, wariantach, dyżurach czy bazie IndexedDB są natychmiast rozgłaszane pomiędzy oknami bez opóźnień z automatycznym odrzucaniem nieaktualnych wersji.', badgeText: 'BroadcastChannel Sync' }
      ]
    },
    {
      version: 'v3.9.0',
      date: 'Wrzesień 2026',
      title: 'Skróty Przedmiotów z Kreatora na Płachcie Dyrektorskiej, Słownik Skrótów, Rekonstrukcja Planu Klas i Czyste Menu',
      description: 'Wprowadzenie oficjalnych skrótów przedmiotów z Kreatora Szkoły na Płachcie Dyrektorskiej oraz dołączenie kompletnego Słownika Skrótów Przedmiotów, Kadry i Sal na dedykowanej Karcie końcowej. Kompleksowa naprawa wyświetlania nagłówka i przycisków akcji w Planie Klas na ekranach o ograniczonej szerokości, uporządkowanie menu głównego oraz likwidacja konfliktów z-index.',
      badge: 'Stabilna',
      changes: [
        { type: 'feature', text: 'Oficjalne Skróty Przedmiotów z Kreatora Szkoły na Płachcie Dyrektorskiej: Zamiast obcinanych pełnych nazw w wąskich komórkach tabeli zastosowano jednoznaczne skróty zdefiniowane w Kreatorze Szkoły (np. [JP], [MAT], [ANG], [INF], [WF]). W pasku narzędzi dodano selektor trybu: „Skróty oficjalne (Kreator)” oraz „Pełne nazwy”.', badgeText: 'Skróty Przedmiotów' },
        { type: 'feature', text: 'Kompletny Słownik Skrótów Przedmiotów, Kadry i Sal (Karta Końcowa): Na dedykowanej karcie dołączono urzędowy Słownik Skrótów Przedmiotów z kolorami kategorii i liczbą godzin, słownik inicjałów kadry pedagogicznej, wykaz sal lekcyjnych oraz oficjalną metrykę zatwierdzenia planu z pieczęcią i podpisem Dyrektora.', badgeText: 'Słownik Skrótów' },
        { type: 'improvement', text: 'Podręczny Pasek Skrótów pod Tabelą Płachty: Pod każdą tabelą (w arkuszu tygodniowym A3/A2 oraz w arkuszach dziennych) umieszczono kompaktowy pasek szybkiego odczytu najczęstszych skrótów przedmiotów.', badgeText: 'Pasek Skrótów' },
        { type: 'fix', text: 'Elastyczny, Dwupoziomowy Nagłówek w Planie Klas: Wyeliminowano pionowe ściskanie tytułu oddziału i opisu do wąskiej kolumny słów. Tytuł klasy wraz ze znacznikiem oddziału i opisem otrzymał pełną szerokość roboczą (flex-1 min-w-0), co zapobiega łamaniu wyrazów i zachowuje wzorową czytelność.', badgeText: 'Responsywny Nagłówek' },
        { type: 'improvement', text: 'Wydzielony Pasek Narzędziowy i Ochrona Przycisków: Przyciski akcji przeniesiono do niezależnego dolnego wiersza z logicznym podziałem na grupę pomocniczą (Wariant, Kłódki, Szybka zamiana) oraz akcje główne (Autogenerator planu, Przeniesienie do Etapu 2). Wdrożono reguły whitespace-nowrap i elastyczny przepływ, eliminując ucinanie przycisków na krawędzi karty.', badgeText: 'Pasek Akcji' },
        { type: 'improvement', text: 'Uporządkowanie Paska Nawigacji i Paska Operacyjnego: Usunięto zduplikowane przyciski Płachta Dyrektorska, Tablica TV / Kiosk oraz Warianty i Semestry Planu z głównego paska nawigacji i paska narzędziowego, zachowując je w logicznych modułach Wydruki i Publikacje oraz na pasku operacyjnym obok punktów przywracania.', badgeText: 'Czyste Menu' },
        { type: 'fix', text: 'Prawidłowa Hierarchia Warstw i Z-Index: Rozwiązano problem przesłaniania rozwijanego menu nawigacji przez pasek narzędziowy Płachty Dyrektorskiej. Wymuszono wyższy priorytet stosowy nagłówka (z-50) nad obszarem roboczym (z-0) i obniżono z-index paska płachty do z-10.', badgeText: 'Z-Index Fix' }
      ]
    },
    {
      version: 'v3.8.9',
      date: 'Wrzesień 2026',
      title: 'Pełna Izolacja Wydruku i Stabilizacja Matrycy Płachty Dyrektorskiej',
      description: 'Precyzyjne rozwiązanie problemu przenikania elementów tła aplikacji do wydruku Płachty Dyrektorskiej oraz likwidacja przesunięć i rozbicia komórek matrycy w oknie drukowania systemowego.',
      badge: 'Stabilna',
      changes: [
        { type: 'fix', text: 'Całkowite Odcięcie Tła Aplikacji przy Druku Modalu: Wdrożono rygorystyczne ukrywanie głównego kontenera aplikacji (#app-main-workspace) podczas drukowania z otwartej Płachty Dyrektorskiej, uniemożliwiając przenikanie jakichkolwiek widoków, formularzy czy pasków nawigacji do podglądu i wydruku arkuszy.', badgeText: 'Czysty Wydruk' },
        { type: 'fix', text: 'Stabilizacja Geometrii Tabeli i Kolumn: Wymuszono natywne reguły table/table-cell z matematycznym wyliczaniem szerokości kolumn dla wszystkich 25–45 obiektów. Zapobiega to łamaniu wierszy i przestawianiu treści lekcji na wydruku.', badgeText: 'Brak Przesunięć' },
        { type: 'improvement', text: 'Eliminacja Zbędnych Pustych Stron: Wyczyszczono powielone separatory stron, zapewniając precyzyjny podział 5 dni na 5 czystych kart A3/A2 plus dedykowana karta legendy i pieczęci.', badgeText: 'Paginacja 5+1' }
      ]
    },
    {
      version: 'v3.8.8',
      date: 'Wrzesień 2026',
      title: 'Optymalizacja Wydruku Wielostronicowego Płachty Dyrektorskiej (A3/A2) dla Dużych Szkół',
      description: 'Kompleksowa naprawa wydruku Płachty Dyrektorskiej dla szkół o dużej skali (25–50 oddziałów, 35–45 sal, 40–50 nauczycieli). Rozwiązano problem obcinania treści i generowania tylko jednej strony – wprowadzono dedykowany tryb podziału na dni (5 osobnych kart A3 dla każdego dnia tygodnia), auto-dopasowanie szerokości kolumn oraz opcjonalny podział kolumn na części (Część 1 / Część 2).',
      badge: 'Stabilna',
      changes: [
        { type: 'fix', text: 'Wielostronicowy Podział na Dni (5 stron A3): Wyeliminowano blokowanie podziału stron przez kontenery flex i rowSpan. Wprowadzono układ „Każdy dzień na nowej karcie (5 stron A3)”, gdzie Poniedziałek, Wtorek, Środa, Czwartek i Piątek mają pełną wysokość strony poziomej ze wszystkimi 8–10 godzinami lekcyjnymi bez żadnego ucinania wierszy.', badgeText: 'Druk A3 Wielostronicowy' },
        { type: 'feature', text: 'Inteligentne Auto-Dopasowanie Kolumn dla 25–50 Obiektów: Dynamiczne skalowanie typografii i marginesów (w tym tryb „Super-gęsty”) gwarantujące, że nawet 42 nauczycieli czy 35 gabinetów mieści się na szerokość arkusza A3/A2 w orientacji poziomej bez ucinania prawej krawędzi.', badgeText: 'Auto-Fit Kolumn' },
        { type: 'feature', text: 'Podział Kolumn na Części (Część 1 / Część 2): Opcjonalny przełącznik dzielący oddziały lub kadrę na pół (np. Nauczyciele 1–21 na arkuszu A, Nauczyciele 22–42 na arkuszu B) dla maksymalnej czcionki i czytelności na tablicy w pokoju nauczycielskim.', badgeText: 'Dzielenie Kolumn' },
        { type: 'improvement', text: 'Dedykowana Karta Słowniczka i Pieczęci: Legenda kadry pedagogicznej, sal i klucza kolorów drukowana jest na estetycznej dedykowanej karcie z miejscem na pieczęć szkoły i podpis dyrektora.', badgeText: 'Legenda i Pieczęć' },
        { type: 'improvement', text: 'Szybkie Zakładki Podglądu Dni: Możliwość natychmiastowego przełączania podglądu ekranowego między wszystkimi dniami a pojedynczymi dniami (Pn, Wt, Śr, Czw, Pt) wraz z płynnym powiększeniem Zoom (40%–150%).', badgeText: 'Nawigacja Podglądu' }
      ]
    },
    {
      version: 'v3.8.7',
      date: 'Wrzesień 2026',
      title: 'Płachta Dyrektorska (Wielkoformatowy Arkusz A3/A2) oraz Tablica TV / Kiosk Mode',
      description: 'Kompleksowe wdrożenie dwóch kluczowych modułów prezentacji i publikacji planu szkoły: Płachty Dyrektorskiej do wydruków wielkoformatowych na arkuszach A3/A2/A4 z pełną konfiguracją widoku i kolorystyki oraz Tablicy TV / Trybu Kiosk dla rzutników i telewizorów w holu szkoły z zegarem na żywo, odliczaniem do dzwonka i automatyczną karuzelą klas.',
      badge: 'Stabilna',
      changes: [
        { type: 'feature', text: 'Płachta Dyrektorska (Wielkoformatowy Arkusz A3/A2): Całościowy podgląd szkoły w jednym arkuszu – możliwość zestawienia wszystkich oddziałów klasowych, wszystkich nauczycieli lub gabinetów w podziale na dni tygodnia i godziny lekcyjne, ze stylami @page dostosowanymi do ploterów i drukarek A3/A2 w orientacji poziomej.', badgeText: 'Płachta A3/A2' },
        { type: 'feature', text: 'Tablica Informacyjna TV (Kiosk Mode): Interaktywny tryb prezentacyjny dla rzutników i telewizorów w holu szkoły oraz pokoju nauczycielskim z zegarem czasu rzeczywistego, licznikiem czasu do najbliższego dzwonka, dynamicznym panelem „Na żywo”, automatyczną karuzelą planów klas oraz grafikiem obłożenia sal.', badgeText: 'Tablica TV' },
        { type: 'improvement', text: 'Inteligentny Filtr Tablicy TV „Na żywo”: Automatyczne ukrywanie kafelków klas, które w danej godzinie lekcyjnej nie mają zajęć lub mają okienko. Dodano wskaźnik liczby ukrytych oddziałów oraz szybki przełącznik „Tylko z lekcjami” / „Pokaż wszystkie” zapamiętywany w ustawieniach.', badgeText: 'Tryb Na Żywo' },
        { type: 'fix', text: 'Pełny Kontrast Motywu Jasnego (Rzutnik) w Tablicy TV: Poprawiono czytelność i kontrast wszystkich tekstów, nagłówków klas, kafelków lekcji, siatki tygodniowej, grafików sal oraz paska ogłoszeń po przełączeniu na motyw jasny (dla rzutników) – wyeliminowano problem niewidocznego/zlewającego się tekstu na jasnym tle.', badgeText: 'Motyw Rzutnik' },
        { type: 'fix', text: 'Dedykowany Wydruk Płachty Dyrektorskiej: Wyeliminowano drukowanie pierwszej strony kreatora w tle podczas wydruku otwartej płachty (@media print ukrywa obszar roboczy aplikacji, izolując sam wielkoformatowy arkusz szkoły).', badgeText: 'Druk A3/A2' },
        { type: 'improvement', text: 'Personalizacja Płachty Dyrektorskiej: Wybór gęstości siatki (Kompaktowa, Standardowa, Rozszerzona), trybu kolorowania według dziedzin przedmiotowych lub monochromatycznego o wysokim kontraście, widoczności sal, nauczycieli, grup, legendy przedmiotowej oraz zoomu ekranowego 50%–150%.', badgeText: 'Personalizacja' },
        { type: 'improvement', text: 'Pasek Ogłoszeń i Symulator w Kiosku TV: Możliwość definiowania paska informacyjnego (Ticker) dla uczniów i rodziców oraz symulator dowolnego dnia i godziny do testowania widoków przed rozpoczęciem zajęć.', badgeText: 'Kiosk / Rzutnik' },
        { type: 'improvement', text: 'Szybki Dostęp w UI: Dedykowane przyciski w module Wydruki (Płachta A3, Tablica TV), bezpośrednie skróty na górnym pasku narzędziowym oraz w menu głównym (hamburger).', badgeText: 'Nawigacja UI' }
      ]
    },
    {
      version: 'v3.8.6',
      date: 'Wrzesień 2026',
      title: 'Podręcznik i Instrukcje Wszystkich Modułów oraz Akceptacja Regulaminu i Licencji',
      description: 'Dodano kompleksowy, interaktywny podręcznik użytkownika z podziałem na wszystkie moduły od Kreatora Szkoły po Statystyki, z wyszukiwarką fraz i dobrymi praktykami planistycznymi. Wprowadzono także bezpieczną procedurę pierwszego uruchomienia wymagającą zapoznania się i akceptacji Regulaminu oraz Licencji Użytkowania.',
      badge: 'Stabilna',
      changes: [
        { type: 'feature', text: 'Interaktywny Podręcznik w „O programie”: Nowa dedykowana zakładka zawierająca szczegółowe instrukcje krok po kroku dla wszystkich 8 modułów aplikacji (Kreator Szkoły 1–10, Plan Klas, Plan Sal, Dyżury Nauczycielskie, Uczniowie SPE, Statystyki, Wydruki oraz Bezpieczeństwo i Kopia Zapasowa).', badgeText: 'Instrukcje' },
        { type: 'feature', text: 'Procedura pierwszego uruchomienia i akceptacja licencji: Nowy pełnoekranowy modal akceptacji Regulaminu, Polityki Prywatności (100% lokalne przetwarzanie RODO w przeglądarce) oraz zastrzeżonej licencji użytkowania chroniącej prawa autorskie twórcy mgr Krzysztofa Jureczka.', badgeText: 'Regulamin & RODO' },
        { type: 'improvement', text: 'Wyszukiwarka i ergonomia dokumentacji: Możliwość natychmiastowego przeszukiwania procedur podręcznika, rozwijania i zwijania kroków oraz czytania wyróżnionych wskazówek (pro-tips) i ostrzeżeń.', badgeText: 'UX / Dokumentacja' },
        { type: 'improvement', text: 'Dostęp do dokumentów prawnych w dowolnym momencie: Przycisk w sekcji Regulaminu umożliwiający ponowne otwarcie pełnego okna licencyjnego w trybie podglądu.', badgeText: 'Licencja' }
      ]
    },
    {
      version: 'v3.8.5',
      date: 'Wrzesień 2026',
      title: 'Szybka Edycja Komórek w Planie Klas oraz Grupy Łączone SPE',
      description: 'Nowy interaktywny modal szybkiej edycji komórki w siatce lekcji Planu Klas bez konieczności wcześniejszego wybierania pędzla, kompleksowa obsługa zajęć specjalistycznych w grupach łączonych międzyoddziałowych (logopedia, psycholog, pedagog, korekta) z automatyczną replikacją i synchronizacją slotów do planów powiązanych uczniów ze SPE.',
      badge: 'Stabilna',
      changes: [
        { type: 'feature', text: 'Modal Szybkiej Edycji Komórki: Kliknięcie w dowolną komórkę planu lekcji (pustą lub zajętą) otwiera dedykowany modal umożliwiający bezpośredni wybór i wstawienie przydziału z puli danej klasy, usunięcie istniejącej lekcji lub przypisanie nauczyciela wspomagającego bez konieczności wcześniejszego zaznaczania pędzla na dolnym pasku.', badgeText: 'Szybka Edycja' },
        { type: 'feature', text: 'Zajęcia w Grupach Łączonych dla Uczniów SPE: Wprowadzono pełną obsługę zajęć specjalistycznych prowadzonych w grupach łączonych międzyoddziałowych dla logopedii, psychologa, pedagoga oraz terapii pedagogicznej (korekta) wraz z polami tygodniowego wymiaru godzin w profilu ucznia.', badgeText: 'SPE / Terapia' },
        { type: 'improvement', text: 'Automatyczna synchronizacja grup łączonych SPE: Zapisanie lub modyfikacja slotu zajęć grupowych automatycznie replikuje i synchronizuje wpis w planie wszystkich powiązanych uczniów SPE należących do danej grupy terapeutycznej.', badgeText: 'Automatyzacja' },
        { type: 'improvement', text: 'Ergonomia i elastyczność planowania: Pełna koegzystencja trybu szybkiej edycji okienkowej, tradycyjnego trybu „pędzla” z dolnego paska oraz technologii przeciągania kart lekcji (Drag-and-Drop) dostosowanej do preferencji każdego planisty.', badgeText: 'Ergonomia UI' }
      ]
    },
    {
      version: 'v3.8.4',
      date: 'Wrzesień 2026',
      title: 'Optymalizacja Przewijania i Responsywności Siatki Planu Lekcji',
      description: 'Kompleksowe rozwiązanie problemu przewijania w widoku pojedynczej klasy i widoku zbiorczym: odblokowanie przewijania pionowego poprzez usunięcie sztywnych ograniczeń wysokości flexboxa, inteligentna obsługa gestów dotykowych bez blokowania natywnego scrollowania przeglądarki oraz przyklejony nagłówek tabeli z dniami tygodnia.',
      badge: 'Stabilna',
      changes: [
        { type: 'fix', text: 'Pełne przewijanie pionowe w widoku klasy: Zastąpiono sztywną klasę h-full elastycznym min-h-full z marginesem dolnym pb-12 oraz dodano reguły min-h-0 w nadrzędnych kontenerach flexbox, co odblokowało scrollowanie do wszystkich godzin popołudniowych (5, 6, 7, 8+).', badgeText: 'Przewijanie UI' },
        { type: 'improvement', text: 'Przyklejony nagłówek dni tygodnia (sticky thead): Nagłówek tabeli z dniami tygodnia (Poniedziałek – Piątek) pozostaje zablokowany u góry podczas przewijania planu w dół, zapewniając stałą orientację w dniach tygodnia.', badgeText: 'Ergonomia' },
        { type: 'improvement', text: 'Płynna obsługa dotyku na kartach lekcji: Zmieniono regułę touch-none na touch-pan-y na komórkach planu oraz zaktualizowano detekcję gestów w handleTouchMove, umożliwiając natychmiastowe, naturalne przewijanie ekranu palcem.', badgeText: 'Dotyk / Mobile' },
        { type: 'improvement', text: 'Bezpieczna szerokość tabeli i horyzontalny scroll: Dodano minimalną szerokość siatki (min-w-[550px]) z obsługą przewijania w poziomie, chroniąc przed ściskaniem kolumn na ekranach tabletów i laptopów.', badgeText: 'Responsywność' }
      ]
    },
    {
      version: 'v3.8.3',
      date: 'Wrzesień 2026',
      title: 'Wizualne Wyróżnienie i Analiza Nauczycieli z Ponad 2h Okienek w Module Statystyki',
      description: 'Rozszerzenie modułu Statystyki i analityki higieny pracy kadry: automatyczna detekcja nauczycieli mających ponad 2 godziny okienek (przestojów) w tygodniowym planie zajęć, wyraziste wyróżnienie kolorystyczne z gradientem i plakietkami ostrzegawczymi, filtry szybkiego dostępu, dedykowany baner wykonawczy w zakładce Analiza Okienek oraz rozszerzenie automatycznego audytu planu lekcji.',
      badge: 'Stabilna',
      changes: [
        { type: 'feature', text: 'Wizualne wyróżnienie nauczycieli z >2h okienek: W zakładce "Praca & Dyżury Kadry" wiersze nauczycieli z ponad 2 godzinami okienek otrzymują charakterystyczne, bursztynowe tło z obramowaniem, plakietkę ostrzegawczą oraz zestawienie rozkładu dni i lekcji.', badgeText: 'Wyróżnienie UI' },
        { type: 'feature', text: 'Filtry szybkiego dostępu: Dodano przełączniki filtrujące widok nauczycieli ("Wszyscy" vs "⚠️ >2h okienek") w zestawieniu obciążenia godzinowego kadry oraz w zakładce Analizy Okienek.', badgeText: 'Ergonomia' },
        { type: 'feature', text: 'Panel wykonawczy w zakładce Analiza Okienek: Wprowadzono baner podsumowujący liczbę pedagogów wymagających optymalizacji planu wraz z kafelkami szybkiego podglądu dni i godzin przestoju.', badgeText: 'Optymalizacja' },
        { type: 'improvement', text: 'Integracja z Automatycznym Audytem i Higieną Planu: Do raportu audytu dodano dedykowaną sekcję "Optymalizacja higieny pracy" oraz ostrzeżenia w statusie systemowym dla dyrekcji szkoły.', badgeText: 'Audyt i Walidacja' },
        { type: 'improvement', text: 'Dynamiczne wskaźniki na zakładkach: Przyciski zakładek "Praca & Dyżury Kadry" oraz "Analiza Okienek" prezentują licznik pedagogów z nadmiarowymi okienkami.', badgeText: 'Nawigacja' },
        { type: 'improvement', text: 'Uporządkowanie głównego menu nawigacji: Usunięto nadmiarowy przycisk "Plan SPE & NI" z głównego paska nawigacji – obsługa uczniów SPE i toku NI jest w pełni zintegrowana wewnątrz Etapu 1 (Plan Klas) poprzez bezpośredni przełącznik "Klasy / Uczniowie SPE" w lewym panelu bocznym.', badgeText: 'Czysty UI' },
        { type: 'security', text: 'Weryfikacja szyfrowania kopii zapasowej przed scaleniem: W oknie ImportModal.tsx zaimplementowano sprawdzanie obecności nagłówka szyfrowania (AES-256 GCM) przed próbą zaimportowania do bazy danych. W przypadku zaszyfrowanego pliku wyświetlany jest dedykowany formularz z polem typu password oraz przyciskiem "Odszyfruj". Blokowane jest scalanie i podgląd nieodszyfrowanych danych, a po poprawnym deszyfrowaniu schemat JSON jest weryfikowany przed dołączeniem do bazy.', badgeText: 'Kopie Zapasowe' }
      ]
    },
    {
      version: 'v3.8.2',
      date: 'Wrzesień 2026',
      title: 'Lekcje WF a Dyżury Korytarzowe (Nadzór Szatni i Sal Sportowych) oraz Dyżury Adaptacyjne Klas 1',
      description: 'Zaawansowana integracja modułu Dyżurów Nauczycielskich z planem lekcji: automatyczne rozróżnianie charakteru prowadzonych zajęć przez nauczycieli wieloprzedmiotowych (WF i sport vs przedmioty ogólne). Nauczyciele podczas lekcji WF sprawują opiekę w szatniach sportowych/na sali i są zwalniani z dyżurów korytarzowych, natomiast przy innych przedmiotach są normalnie kierowani na korytarze. Dodano pełne wsparcie dla dyżurów adaptacyjnych i odprowadzających w klasach 1.',
      badge: 'Stabilna',
      changes: [
        { type: 'feature', text: 'Lekcje WF a dyżury korytarzowe: Automatyczne rozróżnianie charakteru lekcji – nauczyciel prowadzący WF sprawuje bezpośredni nadzór nad uczniami w szatniach sportowych i nie otrzymuje dyżurów korytarzowych na przyległych przerwach.', badgeText: 'Nadzór WF' },
        { type: 'feature', text: 'Wsparcie nauczycieli dwuprzedmiotowych: Gdy ten sam nauczyciel uczy innych przedmiotów (np. biologii, edukacji zdrowotnej), system traktuje go jako w pełni dyspozycyjnego i normalnie planuje mu dyżury na korytarzach szkolnych.', badgeText: 'Optymalizacja' },
        { type: 'feature', text: 'Elastyczna konfiguracja przerw szatniowych: Wybór przerw objętych nadzorem (przed i po lekcji WF, tylko po lekcji na opuszczenie szatni, tylko przed lekcją) oraz opcja wliczania minut nadzoru do tygodniowego limitu dyżurów (FTE).', badgeText: 'Przerwy i Limity' },
        { type: 'feature', text: 'Interaktywny selektor przedmiotów sportowych: Automatyczne wykrywanie zajęć WF, gimnastyki, basenu i tańca z możliwością manualnego włączania lub wykluczania dowolnych przedmiotów w szkole.', badgeText: 'Słownik WF' },
        { type: 'improvement', text: 'Dedykowana tabela nadzoru szatni i sal sportowych w Harmonogramie Dziennym oraz wyszczególnienie czasu WF w bilansie tygodniowym obciążenia kadry.', badgeText: 'Harmonogram' },
        { type: 'feature', text: 'Dyżury adaptacyjne klas 1: Obsługa opieki nauczycieli w salach lekcyjnych klas pierwszych oraz dyżurów odprowadzających uczniów do szatni/świetlicy z blokadą kolizji na korytarzu.', badgeText: 'Edukacja Wczesnoszkolna' }
      ]
    },
    {
      version: 'v3.8.1',
      date: 'Wrzesień 2026',
      title: 'Zintegrowany Moduł Nauczania Specjalnego (SPE / NI) w Lewym Panelu Planu Klas',
      description: 'Główna ergonomiczna i wizualna ewolucja modułu Plan Klas: przeniesienie listy uczniów ze specjalnymi potrzebami edukacyjnymi (SPE i NI) do głównego lewego panelu bocznego (Sidebar), unifikacja zwijania paska bocznego do wąskiej kolumny (uwalniając 100% szerokości ekranu na siatkę planu ucznia), wyeliminowanie zbędnego podwójnego paska bocznego oraz rozbudowa arkuszy wsparcia IPET/WOPFU i siatki godzinowej.',
      badge: 'Stabilna',
      changes: [
        { type: 'feature', text: 'Zintegrowano listę uczniów SPE i NI bezpośrednio w lewym panelu bocznym Planu Klas z szybkim przełącznikiem zakładek (🏫 Oddziały klasowe vs 👤 Uczniowie SPE i NI).', badgeText: 'Nawigacja' },
        { type: 'improvement', text: 'Wdrożono jednolite zwijanie i rozwijanie lewego panelu bocznego (PanelLeftClose / PanelLeftOpen) – po zwinięciu panel staje się smukłym paskiem z plakietką aktywnego ucznia, a siatka planu zajęć uzyskuje pełną szerokość ekranu.', badgeText: 'Ergonomia UI' },
        { type: 'improvement', text: 'Usunięto zduplikowany lewy panel boczny wewnątrz widoku Nauczania Specjalnego, zapewniając czysty, jednolity układ przestrzenny zgodny z widokiem oddziałów klasowych.', badgeText: 'Architektura UI' },
        { type: 'feature', text: 'Dodano wyszukiwarkę uczniów SPE w lewym pasku oraz formularz szybkiego dodawania nowego orzeczenia/ucznia bez konieczności opuszczania Planu Klas.', badgeText: 'Szybkie Akcje' },
        { type: 'feature', text: 'Pełna siatka planu tygodniowego ucznia: wizualizacja zajęć realizowanych w oddziale (🤝 wspomaganie z nauczycielem prowadzącym) oraz zajęć indywidualnych (👤 gabinet / 1 na 1), z rozróżnieniem sal i podsumowaniem godzin.', badgeText: 'Plan SPE' },
        { type: 'improvement', text: 'Zintegrowano arkusze wsparcia w planie ucznia SPE: Profil ucznia, WOPFU, IPET oraz Terapia / Rewalidacja z możliwością zapisu notatek i zaleceń poradni.', badgeText: 'IPET & WOPFU' }
      ]
    },
    {
      version: 'v3.8.0',
      date: 'Wrzesień 2026',
      title: 'Obsługa Uczniów ze Specjalnymi Potrzebami Edukacyjnymi (SPE / NI / Rewalidacja) i Nowy Formularz Przydziałów',
      description: 'Kompleksowy moduł wsparcia kształcenia specjalnego i zindywidualizowanego (Nauczanie Indywidualne, Wspomaganie w klasie, Rewalidacja, Terapia Korekcyjno-Kompensacyjna). Wdrożono nowy krok ewidencji uczniów SPE w Kreatorze Szkoły, pełną integrację przydziałów w trybie klasowym i nauczycielskim, rozliczanie pensum kadry z uwzględnieniem zajęć specjalnych oraz automatyczne uwzględnianie jednostek SPE w silniku planu lekcji.',
      badge: 'Stabilna',
      changes: [
        { type: 'feature', text: 'Dodano dedykowany moduł uczniów ze specjalnymi potrzebami edukacyjnymi (SPE) w Kreatorze Szkoły z obsługą wielu form wsparcia jednocześnie (NI, Wspomaganie / IPET, Rewalidacja, Korekta) i deklaracją tygodniowego wymiaru godzin.', badgeText: 'SPE / IPET' },
        { type: 'feature', text: 'Zintegrowano formularz przydziałów lekcyjnych w Kreatorze Szkoły w trybie nauczycielskim (1. Nauczyciel -> 2. Oddział szkolny lub uczeń SPE -> 3. Podgrupa -> 4. Przedmiot / rodzaj zajęć -> 5. Sugerowana sala -> 6. Rozkład i bloki) z automatycznym podpowiadaniem zadeklarowanych form wsparcia ucznia.', badgeText: 'Kreator Przydziałów' },
        { type: 'improvement', text: 'Zapewniono całkowitą niezależność kroków w formularzu przydziałów – wybór kolejnych pól nie resetuje ani nie nadpisuje wcześniej wybranych danych (nauczyciela, oddziału czy podgrupy).', badgeText: 'Ergonomia' },
        { type: 'feature', text: 'Rozliczanie pensum i nadgodzin: Godziny zajęć indywidualnych i specjalnych są automatycznie wliczane do całkowitego obciążenia nauczycieli oraz wyliczenia nadgodzin w zestawieniach kadrowych.', badgeText: 'Pensum & Nadgodziny' },
        { type: 'feature', text: 'Rozbudowano zestawienie przydziałów lekcyjnych – zajęcia SPE są czytelnie prezentowane w widoku według klas, według nauczycieli oraz w sekcji toku indywidualnego.', badgeText: 'Zestawienia' },
        { type: 'improvement', text: 'Zsynchronizowano silnik generatora i walidatora planu lekcji z jednostkami zajęć indywidualnych i specjalnych (unikanie kolizji uczniów oraz nauczycieli prowadzących i wspomagających).', badgeText: 'Silnik Planu' }
      ]
    },
    {
      version: 'v3.7.2',
      date: 'Wrzesień 2026',
      title: 'Szczegółowy Plan Nauczycieli z Właściwymi Salami i Dyżurami Międzylekcyjnymi',
      description: 'Kompleksowa rozbudowa modułu Wydruki i Publikacje: w komórkach planu tygodniowego nauczycieli wyświetlane są pełne dane (przedmiot, klasa z oznaczeniem grupy oraz rzeczywista sala przypisana w Planie Sal / Etap 2, zamiast sal sugerowanych), a pomiędzy godzinami lekcyjnymi zintegrowano wiersze przerw z wyznaczonymi dyżurami nauczycielskimi i ich lokalizacją.',
      badge: 'Stabilna',
      changes: [
        { type: 'fix', text: 'Precyzyjne pobieranie sali z Planu Sal: Wyeliminowano problem wyświetlania sal sugerowanych lub notatek – w planach nauczycieli i klas na wydrukach wyświetlana jest teraz rzeczywista sala lekcyjna wynikająca z faktycznego przydziału w matrycy sal (Plan Sal / schedData).', badgeText: 'Plan Sal' },
        { type: 'feature', text: 'Zintegrowano wyświetlanie dyżurów międzylekcyjnych w planie nauczycieli – harmonogram dyżurów jest automatycznie wstrzykiwany w wiersze przerw pomiędzy lekcjami (wraz z nazwą miejsca i piętrem).', badgeText: 'Dyżury' },
        { type: 'feature', text: 'Wdrożono czytelny, pionowy układ danych w komórkach planu nauczyciela: Przedmiot (wyraźny nagłówek), Klasa (z grupą np. "3a (gr1)") oraz Sala lekcyjna (np. "s. 104"), bez zbędnych obwódek.', badgeText: 'Układ Lekcji' },
        { type: 'improvement', text: 'Dodano przełącznik „Dyżury na przerwach” w panelu sterowania wydrukami oraz w widoku podglądu tygodniowego, pozwalający na elastyczne włączanie lub ukrywanie przerw z dyżurami.', badgeText: 'Kontrola Druku' },
        { type: 'improvement', text: 'Zapewniono pełną zgodność z oboma etapami planowania: Etap 1 (Plan Klas) oraz Etap 2 (Plan Sal / Obłożenie Gabinetów) oraz przy eksporcie do kalendarza (.ics).', badgeText: 'Kompatybilność' }
      ]
    },
    {
      version: 'v3.7.1',
      date: 'Sierpień / Wrzesień 2026',
      title: 'Optymalizacja Wydruków Płachty Gabinetów oraz Autonaprawa Pamięci Podręcznej',
      description: 'Aktualizacja usprawniająca generowanie i drukowanie macierzy gabinetów (płachty sal) w orientacji poziomej, wdrożenie minimalistycznego, wysoce czytelnego układu pionowego danych w komórkach (klasa, grupa, przedmiot, nauczyciel bez zbędnych ramek i obwódek) oraz zaawansowanych mechanizmów autokorekty stanu i awaryjnego resetu pamięci podręcznej.',
      badge: 'Stabilna',
      changes: [
        { type: 'feature', text: 'Zoptymalizowano prezentację danych w komórkach płachty sal: dane ułożone przejrzyście jedno pod drugim (Klasa, Grupa, Przedmiot, Nauczyciel) bez zbędnych ramek, cieni i plakietek, co zapewnia maksymalną ostrość i czytelność dla uczniów i nauczycieli po wydrukowaniu.', badgeText: 'Układ Komórek' },
        { type: 'fix', text: 'Wyeliminowano powtórzenia wpisów i dublowanie etykiet w komórkach płachty sal na wydrukach (deduplikacja lekcji, oczyszczenie nazw klas ze wstrzykniętych nazw przedmiotów).', badgeText: 'Wydruki Sal' },
        { type: 'improvement', text: 'Zoptymalizowano formatowanie i dopełnienia tabeli wydruku gabinetów z regułami ochrony przed dzieleniem stron (break-inside: avoid), zapewniając idealne dopasowanie arkusza do formatu A4.', badgeText: 'Druk A4' },
        { type: 'improvement', text: 'Wdrożono automatyczną autokorektę i łagodne uzgadnianie powiązań (sortAppState i sanitizeAppState), zapobiegając błędom aplikacji przy wczytywaniu niekompletnych struktur danych.', badgeText: 'Stabilność' },
        { type: 'feature', text: 'Dodano funkcję „Awaryjny reset pamięci podręcznej” w module ErrorBoundary umożliwiającą natychmiastowe przywrócenie poprawnego działania aplikacji jednym kliknięciem.', badgeText: 'Autonaprawa' }
      ]
    },
    {
      version: 'v3.7.0',
      date: 'Wrzesień 2026',
      title: 'Obsługa Równoległych Zajęć w Grupach na Tej Samej Godzinie w Planie Klas',
      description: 'Przełomowa funkcja w module Plan Klas umożliwiająca jednoczesne prowadzenie zajęć w grupach (np. Informatyka gr1 i Informatyka gr2, Język angielski gr1 i gr2, WF chłopcy i WF dziewczęta) w tym samym slocie godzinowym przez różnych nauczycieli w oddzielnych salach, z czytelnym oznaczeniem grup i brakiem fałszywych kolizji.',
      badge: 'Stabilna',
      changes: [
        { type: 'feature', text: 'Wprowadzono możliwość wstawiania wielu zajęć grupowych w tym samym oknie godzinowym (np. gr1 i gr2) dla tej samej klasy – każda grupa ma przypisanego swojego nauczyciela i salę.', badgeText: 'Grupy' },
        { type: 'feature', text: 'Dodano czytelne, kolorowe plakietki grup (np. "👥 gr1", "👥 gr2", "👥 chł", "👥 dz") wewnątrz kafelków lekcji w planie pojedynczym oraz w widoku wszystkich klas.', badgeText: 'Wizualizacja' },
        { type: 'improvement', text: 'Zmodernizowano silnik detekcji kolizji – system nie zgłasza fałszywego konfliktu dla różnych grup tej samej klasy odbywających lekcje w tej samej godzinie, ani dla obiektów sportowych (hala, basen, sale gimnastyczne, orlik), na których może przebywać wiele grup/klas jednocześnie.', badgeText: 'Obiekty Sportowe' },
        { type: 'improvement', text: 'Dodano przycisk szybkiego wstawiania "+ Dodaj 2. grupę" w zajętych częściowo slotach godzinowych oraz pełne wsparcie dla przeciągania i pędzla.', badgeText: 'Ergonomia' },
        { type: 'improvement', text: 'Zsynchronizowano generowanie wydruków i transfer do Planu Sal (Etap 2) z pełną obsługą wielu grup na jednej godzinie lekcyjnej.', badgeText: 'Wydruki & Mostek' }
      ]
    },
    {
      version: 'v3.6.0',
      date: 'Wrzesień 2026',
      title: 'Szablony Struktury Szkoły – Zapis i Wczytywanie Konfiguracji Nowego Roku Szkolnego',
      description: 'Nowy, kompleksowy moduł w Kreatorze Szkoły umożliwiający błyskawiczny zapis aktualnej struktury organizacyjnej szkoły (klasy i grupy, grono pedagogiczne z pensum, przedmioty, budynki, sale i pracownie) jako wielorazowy szablon. Pozwala to na zainicjowanie nowego roku szkolnego bez żmudnego, ręcznego wpisywania danych od zera z opcjonalną automatyczną promocją roczników.',
      badge: 'Stabilna',
      changes: [
        { type: 'feature', text: 'Dodano funkcję zapisu bieżącego stanu szkoły do uniwersalnego szablonu struktury (SchoolStructureTemplate) z możliwością wyboru zapisywanych modułów (klasy, nauczyciele, sale, przedmioty, dyżury).', badgeText: 'Szablony' },
        { type: 'feature', text: 'Wprowadzono automatyczną promocję klas o jeden poziom wyżej (np. 1A → 2A, 2B → 3B, a oddziały 8/4LO opuszczają szkołę) z zachowaniem wychowawstw i sal.', badgeText: 'Promocja Klas' },
        { type: 'feature', text: 'Dodano wbudowane szablony wzorcowe dla Szkoły Podstawowej (SP 1-8) oraz Liceum Ogólnokształcącego (LO 1-4) z kompletną siatką przedmiotów MEN i strukturą sal.', badgeText: 'Wzorce' },
        { type: 'feature', text: 'Wdrożono eksport i import szablonów struktury do pojedynczego pliku JSON – możliwość współdzielenia sprawdzonych struktur między placówkami i administratorami.', badgeText: 'Eksport / Import' },
        { type: 'feature', text: 'Zintegrowano szybki dostęp do Szablonów Struktury bezpośrednio z poziomu paska bocznego Kreatora Szkoły, Kroku 1 (Dane Szkoły) oraz Kroku 10 (Podsumowanie i Start).', badgeText: 'Kreator Szkoły' },
        { type: 'improvement', text: 'Wszystkie szablony są trwale przechowywane w lokalnej bazie IndexedDB (klucz STRUCTURE_TEMPLATES) z automatyczną kopią bezpieczeństwa w archiwum przed wdrożeniem nowego roku.', badgeText: 'Trwałość' }
      ]
    },
    {
      version: 'v3.5.0',
      date: 'Sierpień 2026',
      title: 'Centrum Wieloosobowego Scalania i Selektywnego Importu Danych (Klasy 1-3, 4-8, Dyżury)',
      description: 'Przełomowy moduł pracy zespołowej umożliwiający scalanie planów przygotowywanych przez różne osoby (np. siatka lekcji od dyrekcji, sale edukacji wczesnoszkolnej 1-3 od jednego zespołu, sale klas 4-8 od drugiego oraz harmonogram dyżurów od koordynatora) w jeden spójny, kompletny plan szkolny bez ryzyka nadpisania pracy innych.',
      badge: 'Stabilna',
      changes: [
        { type: 'feature', text: 'Wprowadzono wieloplikowe wczytywanie i kolejkę plików JSON (możliwość zaznaczenia wielu plików naraz, dodawania kolejnych oraz przeciągania Drag & Drop).', badgeText: 'Praca Zespołowa' },
        { type: 'feature', text: 'Dodano inteligentne profile scalania jednym kliknięciem: "🌟 Inteligentny podział ról", "🎓 Siatka lekcji", "🧸 Sale klas 1-3", "🏫 Sale klas 4-8", "🛡️ Dyżury" oraz "🔄 Wszystko (Zastąp)".', badgeText: 'HIT' },
        { type: 'feature', text: 'Wdrożono granularne filtry zakresu klas (wszystkie oddziały, tylko edukacja wczesnoszkolna 1-3, tylko klasy 4-8 lub precyzyjny wybór z listy klas).', badgeText: 'Filtry' },
        { type: 'feature', text: 'Zaimplementowano selektywne scalanie obłożenia sal (Plan Sal / Etap 2) z zachowaniem już przypisanych gabinetów pozostałych roczników oraz obsługą sal wieloklasowych (np. sale gimnastyczne).', badgeText: 'Plan Sal' },
        { type: 'feature', text: 'Dodano możliwość łączenia bazy nauczycieli i przedmiotów w trybie "Dołącz nowych / uzupełnij brakujące" (bez niszczenia istniejących danych).', badgeText: 'Kadra & Zasoby' },
        { type: 'feature', text: 'Wdrożono interaktywną kartę "Podgląd Scalenia" prezentującą dokładny bilans wynikowy (liczba oddziałów, nauczycieli, lekcji, obłożenie sal 1-3 vs 4-8 oraz dyżury) przed zatwierdzeniem.', badgeText: 'Podgląd' },
        { type: 'security', text: 'Dodano automatyczne tworzenie punktu przywracania (Undo) przed wykonaniem każdego scalenia wieloplikowego, gwarantując 100% bezpieczeństwo danych.', badgeText: 'Bezpieczeństwo' }
      ]
    },
    {
      version: 'v3.4.0',
      date: 'Sierpień 2026',
      title: 'Migracja silnika bazy danych na IndexedDB – zniesienie limitu 5 MB dla dużych szkół',
      description: 'Przełomowa modernizacja warstwy przechowywania danych. Dotychczasowy magazyn localStorage z limitem 5 MB został zastąpiony zaawansowanym adapterem IndexedDB o niemal nieograniczonej pojemności (setki megabajtów / gigabajty), zapewniając płynną pracę największym placówkom oświatowym z setkami oddziałów i rozbudowaną historią autozapisów.',
      badge: 'Stabilna',
      changes: [
        { type: 'feature', text: 'Wprowadzono moduł Selektywnego Eksportu i Importu danych (JSON) – możliwość precyzyjnego wyboru, które elementy mają zostać zapisane lub wczytane (plan lekcji, konfiguracja zasobów i sal, archiwum roczne, migawki snapshotów, dziennik zdarzeń).', badgeText: 'Eksport/Import' },
        { type: 'feature', text: 'Wdrożono maskowanie wpisywanego hasła (kropki/gwiazdki) z dedykowanym przełącznikiem oraz checkboxem „Pokaż hasło” w oknach eksportu i odszyfrowywania kopii.', badgeText: 'Bezpieczeństwo' },
        { type: 'feature', text: 'Wdrożono asynchroniczny silnik IndexedDB jako główne źródło prawdy (Source of Truth) dla stanu aplikacji, siatki lekcji, archiwum rocznego, punktów przywracania (snapshotów) oraz logów audytowych.', badgeText: 'Baza Danych' },
        { type: 'feature', text: 'Wprowadzono automatyczną, bezstratną migrację danych z dotychczasowego localStorage do IndexedDB przy pierwszym uruchomieniu po aktualizacji.', badgeText: 'Migracja' },
        { type: 'feature', text: 'Dodano dynamiczny wskaźnik stanu bazy IndexedDB w stopce aplikacji z podglądem zajętości oraz informacją o dostępnej przestrzeni bez ograniczeń.', badgeText: 'UI' },
        { type: 'improvement', text: 'Zwiększono liczbę bezpiecznych wersji autozapisu w locie oraz rozbudowano przestrzeń na punkty przywracania stanu bez obaw o przekroczenie limitów przeglądarki.', badgeText: 'Wydajność' },
        { type: 'security', text: 'Zachowano 100% filozofię Offline-First: żadne dane szkolne, osobowe czy harmonogramy nie opuszczają urządzenia i nie są wysyłane do chmury.', badgeText: 'RODO/GDPR' }
      ]
    },
    {
      version: 'v3.3.0',
      date: 'Lipiec 2026',
      title: 'Optymalizacja wydajności, podział kodu (Code Splitting) oraz porządki w zależnościach',
      description: 'Główna aktualizacja optymalizacyjna wprowadzająca dynamiczne ładowanie modułów (React.lazy / Suspense), zaawansowany podział paczek (manualChunks w Rollup/Vite), redukcję nieużywanych pakietów oraz czyszczenie logów produkcyjnych.',
      badge: 'Stabilna',
      changes: [
        { type: 'improvement', text: 'Wdrożono leniwe ładowanie modułów (React.lazy + Suspense) dla wszystkich głównych zakładek aplikacji (Kreator, Plan Klas, Plan Sal, Dyżury, Wydruki, Statystyki, Ustawienia, O programie, Menedżer snapshotów), znacznie przyspieszając wstępne ładowanie strony.', badgeText: 'Wydajność' },
        { type: 'improvement', text: 'Skonfigurowano podział paczek produkcyjnych (Code Splitting / manualChunks) w Vite dla zewnętrznych bibliotek (Recharts, Lucide, Motion, React), redukując rozmiar głównego pliku JS poniżej 500 kB.', badgeText: 'Vite' },
        { type: 'improvement', text: 'Usunięto nieużywane zależności z package.json (express, dotenv, @google/genai, sharp) oraz zaktualizowano plik lockfile, zmniejszając rozmiar instalacji projektu.', badgeText: 'Pakiety' },
        { type: 'security', text: 'Owinięto bloki logowania i diagnostyki snapshotów warunkiem import.meta.env.DEV, eliminując zbędne komunikaty w konsoli na środowisku produkcyjnym.', badgeText: 'Bezpieczeństwo' },
        { type: 'fix', text: 'Zaktualizowano dane kontaktowe w pliku licencji (kjureczek@proton.me oraz organizacja GitHub krzjur-oss) oraz poprawiono konfigurację weryfikacyjną GitHub Actions (node-version: 20).', badgeText: 'Poprawka' }
      ]
    },
    {
      version: 'v3.2.1',
      date: 'Lipiec 2026',
      title: 'Zarządzanie rejestrem błędów diagnostycznych oraz rozbudowa portfolio projektów autorskich',
      description: 'Aktualizacja wprowadza możliwość bezpośredniego usuwania logów diagnostycznych z pamięci przeglądarki z poziomu panelu Statystyk oraz rozszerza wykaz polecanych, przydatnych aplikacji oświatowych i użytkowych w zakładce O programie.',
      changes: [
        { type: 'feature', text: 'Dodano dedykowany przycisk czyszczenia rejestru błędów systemowych z pamięci lokalnej przeglądarki (localStorage) w module Statystyk (Dziennik Błędów).', badgeText: 'Logi' },
        { type: 'feature', text: 'Dodano aplikację SCANVENTORY (https://krzjur-oss.github.io/isk/) do wykazu innych programów autorskich w zakładce informacyjnej.', badgeText: 'Projekty' },
        { type: 'feature', text: 'Dodano grę edukacyjną Szkoła Myszki (https://krzjur-oss.github.io/Szkola-myszki/) do sekcji oprogramowania wspierającego uczniów i nauczycieli.', badgeText: 'Projekty' },
        { type: 'improvement', text: 'Wdrożono okno dialogowe z potwierdzeniem chęci usunięcia logów diagnostycznych w celu zabezpieczenia przed przypadkowym skasowaniem wpisów.', badgeText: 'Bezpieczeństwo' }
      ]
    },
    {
      version: 'v3.2.0',
      date: 'Lipiec 2026',
      title: 'Szybka zbiorcza edycja pensum, pasek wyszukiwania nauczycieli i natychmiastowy autozapis',
      description: 'Najnowsza wersja koncentruje się na znacznym przyspieszeniu zarządzania pensum całej kadry nauczycielskiej jednocześnie, wprowadzeniu błyskawicznego wyszukiwania w bazie kadrowej oraz bezkompromisowym bezpieczeństwie danych dzięki natychmiastowemu autozapisowi przy przełączaniu modułów.',
      changes: [
        { type: 'feature', text: 'Dodano dynamiczną tabelę do szybkiej edycji pensum (etatów) oraz nadgodzin wszystkich nauczycieli jednocześnie w Kroku 6 Kreatora Szkoły.', badgeText: 'HIT' },
        { type: 'feature', text: 'Wdrożono inteligentne filtry kategorii kadry (Wszyscy, Kadra kierownicza, Obniżone pensum, Standard, Nieaktywni) z licznikami w czasie rzeczywistym.', badgeText: 'Kadra' },
        { type: 'feature', text: 'Dodano szablony jednego kliknięcia (Dyrektor 0h, Wicedyrektor 12h, Obniżone 15h, Etat 18h) do błyskawicznego nadawania pensum.', badgeText: 'Błyskawiczne' },
        { type: 'feature', text: 'Dodano responsywny pasek wyszukiwania nad tabelą szybkiej edycji pensum, umożliwiający błyskawiczne znajdowanie nauczycieli w dużej bazie kadrowej.', badgeText: 'Szukaj' },
        { type: 'improvement', text: 'Wprowadzono mechanizm wymuszający natychmiastowy, bezpośredni zapis stanu do localStorage przy każdym przełączeniu modułu/zakładki w bocznej nawigacji, całkowicie eliminując ryzyko utraty danych.', badgeText: 'Bezpieczeństwo' },
        { type: 'improvement', text: 'Dodano w czasie rzeczywistym podsumowanie statystyczne w stopce szybkiej edycji (średnie pensum w szkole, całkowita suma nadgodzin, licznik odfiltrowanych osób).', badgeText: 'Statystyka' }
      ]
    },
    {
      version: 'v3.1.0',
      date: 'Lipiec 2026',
      title: 'Wykresy zapotrzebowania na dyżury, funkcje administracyjne kadry oraz przestrzenie przejściowe',
      description: 'Aktualizacja wprowadzająca zaawansowaną analitykę "godzin szczytu" dyżurów za pomocą biblioteki recharts, możliwość oznaczania ról administracyjnych kadry pedagogicznej oraz graficzne oznaczenie korytarzy i schodów o charakterze przejściowym.',
      changes: [
        { type: 'feature', text: 'Dodano interaktywny wykres słupkowy (Recharts) w zakładce Statystyki, wizualizujący zapotrzebowanie na dyżury z podziałem na poszczególne przerwy w celu identyfikacji godzin szczytu.', badgeText: 'HIT' },
        { type: 'feature', text: 'Wprowadzono funkcjonalność oznaczania ról administracyjnych nauczycieli (np. Dyrektor, Wicedyrektor, Kierownik) w kroku 6 Kreatora Szkoły.', badgeText: 'Kadra' },
        { type: 'improvement', text: 'Dodano graficzne wyróżnienie ("Przejściowy 🚶‍♂️") dla miejsc dyżurowania o charakterze przejściowym (łączniki, szatnie, przejścia) w module Dyżurów.', badgeText: 'Wizualne' },
        { type: 'improvement', text: 'Dodano filtry analizy dyżurów według dni tygodnia (oraz widok zbiorczy całego tygodnia) wraz ze szczegółowymi wskaźnikami KPI (pokrycie, wakaty).', badgeText: 'Analityka' },
        { type: 'fix', text: 'Naprawiono błąd dopasowania pięter przy weryfikacji i walidacji aktywności korytarzy w harmonogramie dyżurów.' }
      ]
    },
    {
      version: 'v3.0.0',
      date: 'Lipiec 2026',
      title: 'Wdrożenie trybu prezentacji, optymalizacja drag & drop oraz ulepszenia administracyjne',
      description: 'Główna aktualizacja koncentrująca się na ułatwieniu demonstrowania planu lekcji i dyżurów, poprawie ergonomii pracy oraz znacznym zwiększeniu wydajności przy renderowaniu dużych siatek godzinowych.',
      changes: [
        { type: 'feature', text: 'Dodano pełnoekranowy "Tryb Prezentacji" (Eye / EyeOff), który ukrywa boczne panele nawigacyjne, ułatwiając wyświetlanie planu na rzutnikach lub dużych ekranach.', badgeText: 'HIT' },
        { type: 'improvement', text: 'Zablokowano możliwość edycji i przeciągania elementów (lekcji i nauczycieli) w trybie prezentacji, zapobiegając przypadkowym zmianom.', badgeText: 'Bezpieczeństwo' },
        { type: 'improvement', text: 'Przebudowano układ dyżurów w trybie prezentacji na czysty, czterokolumnowy widok bez zbędnych statystyk i pustych przycisków.', badgeText: 'Ergonomia' },
        { type: 'fix', text: 'Naprawiono problem z brakiem eksportu niektórych ikon ("TvOff") w bibliotece lucide-react poprzez przejście na standardowe, uniwersalne ikony "Eye" i "EyeOff".' },
        { type: 'improvement', text: 'Optymalizacja pozycjonowania i zachowania kursora podczas operacji drag & drop na ekranach dotykowych i urządzeniach mobilnych.' },
        { type: 'improvement', text: 'Zaktualizowano sekcję "O programie" o precyzyjne informacje o autorze, jego lokalizacji (Tarnowskie Góry) oraz motywacji (porządek i automatyzacja administracji).' }
      ]
    },
    {
      version: 'v2.1.0',
      date: 'Czerwiec 2026',
      title: 'Wyszukiwarka i zaawansowany system walidacji w czasie rzeczywistym',
      description: 'Wprowadzenie ulepszeń usprawniających codzienną pracę administracyjną, kładących nacisk na błyskawiczne lokalizowanie zasobów i automatyczną ewidencję braków.',
      changes: [
        { type: 'feature', text: 'Wdrożono real-time filtry wyszukiwania nauczycieli i klas w panelach bocznych.' },
        { type: 'improvement', text: 'Zintegrowano automatyczny kalkulator wymiaru godzin lekcyjnych nauczyciela (etat / siatka godzin) w panelu bilansu dyżurów.' },
        { type: 'feature', text: 'Wprowadzono system ostrzeżeń o kolizjach sal lekcyjnych (gdy ta sama sala zostanie przydzielona dwóm klasom jednocześnie).' },
        { type: 'fix', text: 'Rozwiązano błąd nakładania się tooltipów z notatkami w widoku tygodniowym planu klas.' }
      ]
    },
    {
      version: 'v2.0.0',
      date: 'Kwiecień 2026',
      title: 'Moduł Planowania Sal i Grafik Dyżurów Nauczycielskich',
      description: 'Ogromny krok naprzód – rozbudowa aplikacji o Etap 2 (Plan Sal) i Etap 3 (Dyżury), czyniąca z SalePlan Pro kompletny system organizacji tygodnia szkolnego.',
      badge: 'Stabilna',
      changes: [
        { type: 'feature', text: 'Uruchomiono Etap 2: Plan Sal z dynamiczną siatką gabinetów lekcyjnych i podglądem zajętości w poszczególnych godzinach.' },
        { type: 'feature', text: 'Uruchomiono Etap 3: Dyżury Nauczycielskie z interaktywną mapą rejonów dyżurowania i czasem trwania przerw.' },
        { type: 'feature', text: 'Wdrożono zaawansowany algorytm "Auto-sugestia dyżurów" analizujący okienka i dostępność nauczycieli.' },
        { type: 'security', text: 'Dodano mechanizm szyfrowania i deszyfrowania lokalnych kopii zapasowych (backupów JSON) kluczem użytkownika.' }
      ]
    },
    {
      version: 'v1.0.0',
      date: 'Luty 2026',
      title: 'Inicjalne wydanie SalePlan Pro',
      description: 'Premiera pierwszego wydania systemu, oferującego nowoczesne, w pełni lokalne środowisko do zarządzania bazowym planem lekcji klas oświatowych.',
      changes: [
        { type: 'feature', text: 'Stworzono Etap 1: Plan Klas – interaktywna siatka godzin lekcyjnych z inteligentnym podziałem na grupy językowe i WF.' },
        { type: 'feature', text: 'Zaimplementowano bazę danych nauczycieli, oddziałów klasowych oraz przedmiotów szkolnych.' },
        { type: 'improvement', text: 'Wprowadzono system Offline-First oparty o localStorage – zero wysyłania danych na zewnętrzne serwery.' },
        { type: 'feature', text: 'Stworzono panel statystyk z automatycznym audytem braków kadrowych i błędów w siatce.' }
      ]
    }
  ];

  // Statystyki zmian
  const totalVersions = versions.length;
  const totalChangesCount = versions.reduce((sum, v) => sum + v.changes.length, 0);
  const featuresCount = versions.reduce((sum, v) => sum + v.changes.filter(c => c.type === 'feature').length, 0);

  const getFilteredVersions = () => {
    if (filter === 'all') return versions;
    return versions.map(v => ({
      ...v,
      changes: v.changes.filter(c => c.type === filter)
    })).filter(v => v.changes.length > 0);
  };

  const getBadgeStyle = (type: string) => {
    switch (type) {
      case 'feature':
        return 'bg-emerald-50 text-emerald-700 border-emerald-100';
      case 'improvement':
        return 'bg-blue-50 text-blue-700 border-blue-100';
      case 'fix':
        return 'bg-amber-50 text-amber-700 border-amber-100';
      case 'security':
        return 'bg-purple-50 text-purple-700 border-purple-100';
      default:
        return 'bg-slate-50 text-slate-700 border-slate-100';
    }
  };

  const getBadgeLabel = (type: string) => {
    switch (type) {
      case 'feature': return 'Nowość';
      case 'improvement': return 'Ulepszenie';
      case 'fix': return 'Poprawka';
      case 'security': return 'Bezpieczeństwo';
      default: return 'Inne';
    }
  };

  const toggleExpand = (ver: string) => {
    setExpandedVersion(expandedVersion === ver ? null : ver);
  };

  const filteredVersions = getFilteredVersions();

  return (
    <div className="space-y-6 animate-fade-in" id="component-changelog">
      {/* PANEL STATYSTYK I FILTRÓW */}
      <div className="bg-white border border-slate-200 rounded-2xl shadow-xs p-5 space-y-4">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <h3 className="text-sm font-black text-slate-800 uppercase tracking-wide flex items-center gap-2">
              <Activity size={16} className="text-blue-500 animate-pulse" /> Statystyki rozwoju systemu
            </h3>
            <p className="text-[11px] text-slate-400 mt-0.5 font-medium">Chronologiczny zapis prac, poprawek i ulepszeń podnoszących komfort administracji.</p>
          </div>
          <div className="flex items-center gap-4 bg-slate-50 px-3 py-2 rounded-xl border border-slate-100">
            <div className="text-center">
              <p className="text-[9px] text-slate-400 font-bold uppercase">Wydania</p>
              <p className="text-sm font-black text-slate-800">{totalVersions}</p>
            </div>
            <div className="w-px h-6 bg-slate-200" />
            <div className="text-center">
              <p className="text-[9px] text-slate-400 font-bold uppercase font-mono">Zmiany</p>
              <p className="text-sm font-black text-slate-800">{totalChangesCount}</p>
            </div>
            <div className="w-px h-6 bg-slate-200" />
            <div className="text-center">
              <p className="text-[9px] text-slate-400 font-bold uppercase">Nowe Funkcje</p>
              <p className="text-sm font-black text-emerald-600">{featuresCount}</p>
            </div>
          </div>
        </div>

        {/* PRZYCISKI FILTROWANIA */}
        <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100">
          <span className="text-[10px] text-slate-400 font-black uppercase flex items-center gap-1 mr-1">
            <Filter size={11} /> Filtruj zmiany:
          </span>
          <button
            onClick={() => setFilter('all')}
            className={`px-3 py-1 rounded-lg text-xs font-bold transition-all ${
              filter === 'all' 
                ? 'bg-slate-900 text-white shadow-xs' 
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            Wszystkie ({totalChangesCount})
          </button>
          <button
            onClick={() => setFilter('feature')}
            className={`px-3 py-1 rounded-lg text-xs font-bold transition-all ${
              filter === 'feature' 
                ? 'bg-emerald-600 text-white shadow-xs' 
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            Nowości ({featuresCount})
          </button>
          <button
            onClick={() => setFilter('improvement')}
            className={`px-3 py-1 rounded-lg text-xs font-bold transition-all ${
              filter === 'improvement' 
                ? 'bg-blue-600 text-white shadow-xs' 
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            Ulepszenia ({versions.reduce((sum, v) => sum + v.changes.filter(c => c.type === 'improvement').length, 0)})
          </button>
          <button
            onClick={() => setFilter('fix')}
            className={`px-3 py-1 rounded-lg text-xs font-bold transition-all ${
              filter === 'fix' 
                ? 'bg-amber-600 text-white shadow-xs' 
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            Poprawki ({versions.reduce((sum, v) => sum + v.changes.filter(c => c.type === 'fix').length, 0)})
          </button>
        </div>
      </div>

      {/* TIMELINE */}
      <div className="relative border-l-2 border-slate-200 pl-6 ml-3 space-y-8 py-2">
        {filteredVersions.map((v, vIdx) => {
          const isExpanded = expandedVersion === v.version;
          return (
            <div key={v.version} className="relative group animate-fade-in">
              {/* Kropka osi czasu */}
              <div className={`absolute -left-[31px] top-1.5 w-4 h-4 rounded-full border-2 bg-white flex items-center justify-center transition-all ${
                vIdx === 0 
                  ? 'border-blue-600 ring-4 ring-blue-50 scale-110' 
                  : 'border-slate-300 group-hover:border-slate-400'
              }`}>
                <div className={`w-1.5 h-1.5 rounded-full ${vIdx === 0 ? 'bg-blue-600' : 'bg-slate-400'}`} />
              </div>

              {/* Karta wersji */}
              <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden transition-all duration-200 hover:border-slate-300 hover:shadow-xs">
                {/* Nagłówek Karty */}
                <div className="p-5 md:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50/50 border-b border-slate-100">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-lg font-black text-slate-800 font-mono tracking-tight">{v.version}</span>
                      <span className="text-[10px] text-slate-400 font-bold uppercase flex items-center gap-1 bg-white border border-slate-100 px-2 py-0.5 rounded-md">
                        <Calendar size={10} /> {v.date}
                      </span>
                      {v.badge && (
                        <span className="bg-blue-100 text-blue-800 font-black text-[9px] uppercase px-2 py-0.5 rounded-full tracking-wider">
                          {v.badge}
                        </span>
                      )}
                    </div>
                    <h4 className="text-xs md:text-sm font-extrabold text-slate-700 leading-snug">
                      {v.title}
                    </h4>
                  </div>
                  <button
                    onClick={() => toggleExpand(v.version)}
                    className="text-[11px] font-bold text-blue-600 hover:text-blue-700 flex items-center gap-1 bg-white border border-slate-200 px-3 py-1.5 rounded-lg shadow-2xs hover:shadow-xs transition shrink-0 cursor-pointer"
                  >
                    {isExpanded ? 'Ukryj opis' : 'Szczegóły wydania'}
                  </button>
                </div>

                {/* Opis / Rozwinięcie */}
                {isExpanded && (
                  <div className="px-5 py-4 bg-slate-50 border-b border-slate-100 text-[11px] md:text-xs text-slate-500 leading-relaxed animate-fade-in flex gap-2.5 items-start">
                    <Info size={14} className="text-slate-400 mt-0.5 shrink-0" />
                    <p>{v.description}</p>
                  </div>
                )}

                {/* Lista zmian */}
                <div className="p-5 md:p-6 space-y-3.5">
                  <p className="text-[10px] text-slate-400 font-black uppercase tracking-wider">
                    Lista wprowadzonych zmian ({v.changes.length}):
                  </p>
                  <div className="space-y-2.5">
                    {v.changes.map((change, cIdx) => (
                      <div key={cIdx} className="flex items-start gap-3 text-xs text-slate-600 leading-relaxed">
                        {/* Ikona / znacznik typu */}
                        <span className={`shrink-0 border px-2 py-0.5 rounded text-[9px] font-black uppercase tracking-wider ${getBadgeStyle(change.type)}`}>
                          {getBadgeLabel(change.type)}
                        </span>
                        
                        {/* Treść */}
                        <div className="flex-1 font-semibold text-slate-700 pt-0.5 flex items-center gap-2 flex-wrap">
                          <span>{change.text}</span>
                          {change.badgeText && (
                            <span className="bg-slate-900 text-amber-300 font-black font-mono text-[8px] uppercase px-1.5 rounded-sm tracking-wide leading-none py-0.5">
                              {change.badgeText}
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* STOPKA PODPOWIEDZI */}
      <div className="bg-slate-100 rounded-xl p-4 border border-slate-200 flex items-start gap-2.5 text-[11px] text-slate-500">
        <HelpCircle size={15} className="text-slate-400 shrink-0 mt-0.5" />
        <div>
          <span className="font-extrabold text-slate-700 block">Wskazówka dla Użytkownika</span>
          Aplikacja jest stale ulepszana. Masz pomysł na usprawnienie lub znalazłeś błąd? Zgłoś to na naszym repozytorium GitHub, klikając link w panelu informacyjnym po lewej stronie.
        </div>
      </div>
    </div>
  );
}
