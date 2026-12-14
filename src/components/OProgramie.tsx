/**
 * SalePlan Pro – System Planowania Lekcji, Sal i Dyżurów Nauczycielskich
 * Moduł: Informacje o Programie i Licencje (OProgramie)
 * Opis: Metryka autorska, Regulamin, Polityka Prywatności RODO, Darmowa Licencja Szkolno-Prywatna (Zastrzeżona) oraz skróty do podręcznika i historii zmian.
 */

import React, { useState } from 'react';
import { 
  Info, User, FileText, Shield, Award, HelpCircle, Heart, CheckCircle2, ChevronRight, Mail, ExternalLink, Globe, Github, History, BookOpen, Scale
} from 'lucide-react';
import Changelog from './Changelog';
import Instrukcje from './Instrukcje';
import TermsModal from './TermsModal';
import { SalePlanLogoMark } from './SalePlanLogo';
import { TERMS_VERSION, LEGAL_LICENSE_NAME, LEGAL_CONTACT_EMAIL } from '../constants/legal';

interface OProgramieProps {
  initialTab?: 'info' | 'instructions' | 'changelog';
}

export default function OProgramie({ initialTab = 'info' }: OProgramieProps) {
  const [activeTab, setActiveTab] = useState<'info' | 'instructions' | 'changelog'>(initialTab);
  const [showTermsModal, setShowTermsModal] = useState(false);

  React.useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  return (
    <div className="flex-1 bg-slate-50 overflow-y-auto p-6 md:p-8" id="page-o-programie">
      <div className="max-w-7xl mx-auto space-y-8 animate-fade-in pb-12">
        
        {/* NAGŁÓWEK SEKCIJI */}
        <div className="bg-slate-900 text-white rounded-3xl p-8 md:p-10 shadow-lg relative overflow-hidden flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="absolute top-0 right-0 w-96 h-96 bg-blue-600/10 rounded-full blur-3xl pointer-events-none" />
          <div className="space-y-3 relative z-10 max-w-xl text-center md:text-left">
            <span className="bg-blue-600/35 text-blue-300 font-extrabold px-3 py-1 rounded-full text-[10px] uppercase font-mono tracking-wider">
              O programie & systemie
            </span>
            <h2 className="text-2xl md:text-3xl font-black tracking-tight text-white flex items-center justify-center md:justify-start gap-1.5 leading-none">
              <span>SalePlan</span>
              <span 
                className="font-serif italic font-black text-amber-400 text-2xl md:text-3xl leading-none inline-block transform rotate-2"
                style={{ fontFamily: 'Georgia, cursive, serif' }}
              >
                pro
              </span>
            </h2>
            <p className="text-slate-300 text-xs md:text-sm leading-relaxed font-medium">
              Profesjonalny, lokalny system wspomagania układania tygodniowych planów zajęć lekcyjnych, przydziału gabinetów przedmiotowych oraz harmonogramowania dyżurów nauczycielskich na przerwach.
            </p>
          </div>
          <div className="flex flex-col items-center justify-center shrink-0 select-none z-10 gap-2">
            <SalePlanLogoMark size={84} className="shadow-2xl rounded-2xl" />
            <span className="text-[10px] uppercase font-black tracking-widest text-blue-300 font-mono bg-blue-950/80 px-2.5 py-0.5 rounded-full border border-blue-500/35">
              v3.17.1
            </span>
          </div>
        </div>

        {/* ZAKŁADKI / TABS SELECTOR */}
        <div className="flex border-b border-slate-200 gap-1 select-none overflow-x-auto">
          <button
            onClick={() => setActiveTab('info')}
            className={`px-5 py-3 text-xs font-black uppercase tracking-wider transition-all border-b-2 cursor-pointer flex items-center gap-2 shrink-0 ${
              activeTab === 'info'
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Info size={14} /> Informacje i regulaminy
          </button>
          <button
            onClick={() => setActiveTab('instructions')}
            className={`px-5 py-3 text-xs font-black uppercase tracking-wider transition-all border-b-2 cursor-pointer flex items-center gap-2 shrink-0 ${
              activeTab === 'instructions'
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <BookOpen size={14} /> Instrukcja obsługi & Podręcznik
          </button>
          <button
            onClick={() => setActiveTab('changelog')}
            className={`px-5 py-3 text-xs font-black uppercase tracking-wider transition-all border-b-2 cursor-pointer flex items-center gap-2 shrink-0 ${
              activeTab === 'changelog'
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <History size={14} /> Historia zmian i wersje
          </button>
        </div>

        {activeTab === 'info' ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* LEWA KOLUMNA: NAWIGACJA SZYBKA LUB STATYSTYKI */}
          <div className="space-y-6 md:col-span-1">
            <div className="bg-white border border-slate-200 rounded-2xl shadow-xs p-5 space-y-4">
              <h3 className="text-xs font-black text-slate-800 uppercase tracking-wider flex items-center gap-1.5 border-b border-slate-100 pb-2.5">
                <HelpCircle size={14} className="text-blue-500" /> Skrypty programu
              </h3>
              
              <div className="space-y-3">
                <div className="flex items-start gap-2.5">
                  <div className="p-1 rounded bg-blue-50 text-blue-600 shrink-0 mt-0.5">
                    <CheckCircle2 size={12} />
                  </div>
                  <div>
                    <h4 className="text-xs font-bold text-slate-700">Etap 1: Plan Klas</h4>
                    <p className="text-[10px] text-slate-400 mt-0.5 leading-snug">Konstrukcja siatki godzin oddziałów klasowych z automatycznym podziałem na grupy.</p>
                  </div>
                </div>

                <div className="flex items-start gap-2.5">
                  <div className="p-1 rounded bg-teal-50 text-teal-600 shrink-0 mt-0.5">
                    <CheckCircle2 size={12} />
                  </div>
                  <div>
                    <h4 className="text-xs font-bold text-slate-700">Etap 2: Plan Sal</h4>
                    <p className="text-[10px] text-slate-400 mt-0.5 leading-snug">Interaktywne przeciąganie i przydział sal, sprawdzanie dostępności gabinetów.</p>
                  </div>
                </div>

                <div className="flex items-start gap-2.5">
                  <div className="p-1 rounded bg-indigo-50 text-indigo-600 shrink-0 mt-0.5">
                    <CheckCircle2 size={12} />
                  </div>
                  <div>
                    <h4 className="text-xs font-bold text-slate-700">Etap 3: Dyżury</h4>
                    <p className="text-[10px] text-slate-400 mt-0.5 leading-snug">Ewidencja dyżurów ze wskaźnikami obciążeń nauczycieli na przerwach.</p>
                  </div>
                </div>

                <div className="flex items-start gap-2.5">
                  <div className="p-1 rounded bg-purple-50 text-purple-600 shrink-0 mt-0.5">
                    <CheckCircle2 size={12} />
                  </div>
                  <div>
                    <h4 className="text-xs font-bold text-slate-700">Dual-Screen & Publikacje</h4>
                    <p className="text-[10px] text-slate-400 mt-0.5 leading-snug">Obsługa 2 monitorów, Płachta Dyrektorska A3/A2 oraz Tablica TV Kiosk.</p>
                  </div>
                </div>
              </div>
            </div>

            {/* AUTOR - PODGLĄD */}
            <div className="bg-white border border-slate-200 rounded-2xl shadow-xs p-5 space-y-3">
              <h3 className="text-xs font-black text-slate-800 uppercase tracking-wider flex items-center gap-1.5 border-b border-slate-100 pb-2.5">
                <User size={14} className="text-blue-500" /> Informacje o Autorze
              </h3>
              <div className="space-y-2.5 text-xs text-slate-600">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center font-bold text-slate-700 text-sm">
                    KJ
                  </div>
                  <div>
                    <p className="font-extrabold text-slate-800">mgr Krzysztof Jureczek</p>
                    <p className="text-[10px] text-slate-400 font-semibold uppercase leading-none mt-0.5">Full Stack Developer & Nauczyciel</p>
                  </div>
                </div>
                <div className="pt-2 space-y-1.5">
                  <a 
                    href="https://github.com/KrzJur-oss/SalePlanPro"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-2 text-[11px] text-slate-500 hover:text-blue-600 transition font-medium"
                  >
                    <Github size={12} className="text-slate-400" /> github.com/KrzJur-oss
                  </a>
                  <a 
                    href="mailto:kjureczek@proton.me"
                    className="flex items-center gap-2 text-[11px] text-slate-500 hover:text-blue-600 transition font-medium"
                  >
                    <Mail size={12} className="text-slate-400" /> kjureczek@proton.me
                  </a>
                  <div className="flex items-center gap-2 text-[11px] text-slate-500 font-medium">
                    <Globe size={12} className="text-slate-400" /> Tarnowskie Góry, Śląskie, Polska
                  </div>
                </div>
                <p className="text-[10px] text-slate-500 leading-relaxed pt-1.5 border-t border-slate-100 italic">
                  Czynnie pracujący nauczyciel, pasjonat programowania oraz ułatwiania sobie i innym życia.
                </p>
                <div className="pt-2.5 border-t border-slate-100 space-y-1.5">
                  <span className="text-[9px] font-black uppercase tracking-wider text-slate-400 block mb-1">
                    Inne moje programy:
                  </span>
                  <a 
                    href="https://krzjur-oss.github.io/IABK/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between text-[11px] text-slate-600 hover:text-blue-600 transition font-semibold"
                  >
                    <span className="truncate">1. Interaktywny Atlas Budowy Komputera</span>
                    <ExternalLink size={10} className="text-slate-400 shrink-0 ml-1" />
                  </a>
                  <a 
                    href="https://krzjur-oss.github.io/Dziennik_Losowania_v2/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between text-[11px] text-slate-600 hover:text-blue-600 transition font-semibold"
                  >
                    <span className="truncate">2. Dziennik losowania</span>
                    <ExternalLink size={10} className="text-slate-400 shrink-0 ml-1" />
                  </a>
                  <a 
                    href="https://krzjur-oss.github.io/Dziennik_pupila/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between text-[11px] text-slate-600 hover:text-blue-600 transition font-semibold"
                  >
                    <span className="truncate">3. Dziennik Pupila</span>
                    <ExternalLink size={10} className="text-slate-400 shrink-0 ml-1" />
                  </a>
                  <a 
                    href="https://krzjur-oss.github.io/isk/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between text-[11px] text-slate-600 hover:text-blue-600 transition font-semibold"
                  >
                    <span className="truncate">4. SCANVENTORY</span>
                    <ExternalLink size={10} className="text-slate-400 shrink-0 ml-1" />
                  </a>
                  <a 
                    href="https://krzjur-oss.github.io/Szkola-myszki/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between text-[11px] text-slate-600 hover:text-blue-600 transition font-semibold"
                  >
                    <span className="truncate">5. Szkoła Myszki</span>
                    <ExternalLink size={10} className="text-slate-400 shrink-0 ml-1" />
                  </a>
                </div>
              </div>
            </div>

            {/* OFFLINE FIRST */}
            <div className="bg-gradient-to-br from-indigo-500/5 to-purple-500/5 border border-indigo-100 rounded-2xl p-5 space-y-2.5">
              <div className="flex items-center gap-1.5 text-indigo-800">
                <Shield size={14} className="shrink-0" />
                <span className="text-xs font-black uppercase tracking-wider">Bezpieczeństwo danych</span>
              </div>
              <p className="text-[11px] text-slate-600 leading-relaxed">
                SalePlan Pro działa w filozofii <strong>Offline First</strong>. Wszystkie wprowadzane dane, bazy roczne oraz archiwa są przechowywane w wydajnej, lokalnej bazie przeglądarki (<strong>IndexedDB</strong> – bez limitu 5 MB). Żadne dane wrażliwe nie opuszczają Twojego urządzenia.
              </p>
            </div>
          </div>

          {/* PRAWA KOLUMNA: OPISY, REGULAMIN, LICENCJA */}
          <div className="md:col-span-2 space-y-6">
            
            {/* 1. OPIS PROGRAMU */}
            <div className="bg-white border border-slate-200 rounded-2xl shadow-xs p-6 space-y-4">
              <h3 className="text-sm font-black text-slate-800 uppercase tracking-wide flex items-center gap-2 border-b border-slate-100 pb-3">
                <Info size={16} className="text-blue-500" /> 🖥️ Szczegółowy opis programu
              </h3>
              <div className="text-xs text-slate-600 space-y-3 leading-relaxed">
                <p>
                  Aplikacja <strong>SalePlan Pro</strong> powstała z myślą o ułatwieniu pracy dyrektorów, wicedyrektorów i koordynatorów szkolnych odpowiedzialnych za tworzenie i nadzór nad tygodniowym harmonogramem lekcji. W odróżnieniu od klasycznych, skomplikowanych programów arkuszowych, SalePlan stawia na <strong>intuicyjność wizualną</strong> połączoną z <strong>natychmiastową walidacją konfliktów</strong>.
                </p>
                <p className="font-semibold text-slate-700">Kluczowe funkcjonalności platformy:</p>
                <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2 pl-1">
                  <li className="flex items-start gap-1.5">
                    <ChevronRight size={14} className="text-blue-500 shrink-0 mt-0.5" />
                    <span><strong>Interaktywny Drag & Drop i Szybka Edycja:</strong> Przeciąganie lekcji wprost z puli na plan oraz modal bezpośredniej edycji/wstawiania lekcji po kliknięciu w dowolną komórkę.</span>
                  </li>
                  <li className="flex items-start gap-1.5">
                    <ChevronRight size={14} className="text-blue-500 shrink-0 mt-0.5" />
                    <span><strong>Dwupoziomowe sprawdzanie konfliktów:</strong> Błyskawiczne wykrywanie kolizji godzinowych u nauczycieli, sal oraz klas oddziałowych.</span>
                  </li>
                  <li className="flex items-start gap-1.5">
                    <ChevronRight size={14} className="text-blue-500 shrink-0 mt-0.5" />
                    <span><strong>Elastyczny podział:</strong> Wsparcie dla sekcji językowych, grup wuefowych oraz łączenia klas na zajęcia zblokowane.</span>
                  </li>
                  <li className="flex items-start gap-1.5">
                    <ChevronRight size={14} className="text-blue-500 shrink-0 mt-0.5" />
                    <span><strong>Moduł Nauczania Specjalnego (SPE i NI):</strong> Kompleksowy arkusz wsparcia, rewalidacja, nauczanie indywidualne oraz zajęcia w grupach łączonych (logopedia, psycholog, pedagog, korekta).</span>
                  </li>
                  <li className="flex items-start gap-1.5">
                    <ChevronRight size={14} className="text-blue-500 shrink-0 mt-0.5" />
                    <span><strong>Grafik Dyżurów:</strong> Zarządzanie dyżurami nauczycieli na korytarzach i klatkach schodowych z limitem obciążeń w minutach.</span>
                  </li>
                </ul>
              </div>
            </div>

            {/* 2. REGULAMIN KORZYSTANIA */}
            <div className="bg-white border border-slate-200 rounded-2xl shadow-xs p-6 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3 flex-wrap gap-2">
                <h3 className="text-sm font-black text-slate-800 uppercase tracking-wide flex items-center gap-2">
                  <FileText size={16} className="text-indigo-500" /> ⚖️ Regulamin i Polityka Prywatności
                </h3>
                <button
                  type="button"
                  onClick={() => setShowTermsModal(true)}
                  className="px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold text-xs flex items-center gap-1.5 transition cursor-pointer border border-indigo-200"
                >
                  <Scale size={13} />
                  <span>Otwórz pełny ekran akceptacji licencji</span>
                </button>
              </div>
              <div className="text-xs text-slate-600 space-y-4 leading-relaxed bg-slate-50/50 p-4 border border-slate-200 rounded-xl max-h-96 overflow-y-auto">
                <div className="text-center pb-3 border-b border-slate-200">
                  <h4 className="font-black text-slate-800 text-sm">Regulamin i Polityka Prywatności aplikacji „SalePlan Pro”</h4>
                  <p className="text-[10px] text-slate-500 mt-1 font-bold">
                    Wersja dokumentu: {TERMS_VERSION} · Obowiązuje od {TERMS_VERSION} (dla wersji 3.17.1 oraz kolejnych wersji programu)
                  </p>
                </div>

                <div className="space-y-1.5">
                  <h4 className="font-extrabold text-slate-700">§ 1. Postanowienia ogólne</h4>
                  <ol className="list-decimal pl-4 space-y-1">
                    <li>Niniejszy Regulamin określa zasady korzystania z aplikacji <strong>„SalePlan Pro”</strong> (dalej: „Aplikacja”), dostępnej pod bieżącym adresem internetowym.</li>
                    <li>Właścicielem, twórcą i jedynym autorem Aplikacji jest <strong>mgr Krzysztof Jureczek</strong> (dalej: „Autor”).</li>
                    <li>Aplikacja dystrybuowana jest na warunkach <strong>{LEGAL_LICENSE_NAME}</strong>. Regulamin i Licencja stanowią całość i obowiązują łącznie.</li>
                    <li>Korzystanie z Aplikacji oznacza pełną akceptację niniejszego Regulaminu oraz Licencji.</li>
                  </ol>
                </div>

                <div className="space-y-1.5">
                  <h4 className="font-extrabold text-slate-700">§ 2. Przeznaczenie i zakres użytku</h4>
                  <p>Aplikacja przeznaczona jest wyłącznie do:</p>
                  <ol className="list-decimal pl-4 space-y-1">
                    <li><strong>Bezpłatnego użytku szkolnego</strong> — wykorzystanie w placówkach oświatowych (przedszkola, szkoły podstawowe i ponadpodstawowe, uczelnie, świetlice, placówki opiekuńczo-wychowawcze i terapeutyczne) w ramach zajęć dydaktycznych i organizacyjnych.</li>
                    <li><strong>Bezpłatnego użytku prywatnego/domowego</strong> — korzystanie przez osoby fizyczne w celach własnych.</li>
                  </ol>
                  <p className="italic text-[11px] text-slate-500">Użytek komercyjny poza szkolnym i prywatnym nie jest objęty licencją. Kopiowanie i dystrybucja poza własnym użytkiem, usuwanie informacji o autorze, odsprzedaż, komercjalizacja oraz tworzenie produktów pochodnych wymagają uprzedniej pisemnej zgody Autora.</p>
                </div>

                <div className="space-y-1.5">
                  <h4 className="font-extrabold text-slate-700">§ 3. Zasady korzystania</h4>
                  <ol className="list-decimal pl-4 space-y-1">
                    <li>Aplikacja jest całkowicie bezpłatna dla zakresu wskazanego w § 2.</li>
                    <li>Aplikacja nie zawiera reklam, mikropłatności ani płatnych subskrypcji.</li>
                    <li>Użytkownik zobowiązuje się korzystać z Aplikacji zgodnie z jej przeznaczeniem oraz obowiązującym prawem.</li>
                  </ol>
                </div>

                <div className="space-y-1.5">
                  <h4 className="font-extrabold text-slate-700">§ 4. Ochrona danych osobowych i prywatność (RODO/GDPR)</h4>
                  <ol className="list-decimal pl-4 space-y-1">
                    <li>Aplikacja <strong>nie wymaga rejestracji ani logowania</strong> i nie zbiera danych osobowych na zewnętrznych serwerach.</li>
                    <li>Dane wprowadzane do Aplikacji (w tym plany lekcji, wykazy nauczycieli, gabinetów i dyżurów) przechowywane są <strong>wyłącznie lokalnie w pamięci przeglądarki użytkownika</strong> (baza danych <code>IndexedDB</code> z mechanizmem automatycznej migracji) i nigdy nie opuszczają jego urządzenia.</li>
                    <li>Administratorem danych osobowych wprowadzanych do programu (jeśli dotyczy) jest wyłącznie Użytkownik końcowy (np. szkoła, nauczyciel, osoba fizyczna) — Autor nie ma technicznego dostępu do tych danych.</li>
                    <li>Aplikacja nie używa reklamowych systemów śledzenia.</li>
                    <li>Użytkownik może w każdej chwili usunąć swoje dane, czyszcząc dane przeglądarki lub korzystając z funkcji czyszczenia w statystykach / resetu bazy.</li>
                    <li>Pliki aplikacji są pobierane z serwera hostingowego (GitHub Pages); dostawca hostingu może rejestrować adres IP w logach serwera. Nie dotyczy to danych wprowadzanych do programu.</li>
                  </ol>
                </div>

                <div className="space-y-1.5">
                  <h4 className="font-extrabold text-slate-700">§ 5. Prawa autorskie i licencja</h4>
                  <p>Wszelkie prawa do Aplikacji — kod źródłowy, interfejs graficzny, projekt wizualny, treści i dokumentacja — należą wyłącznie do Autora i są chronione prawem autorskim.</p>
                  <div className="border border-slate-200 rounded-lg overflow-hidden my-2 text-[11px]">
                    <div className="flex bg-slate-100 font-bold border-b border-slate-200">
                      <div className="w-1/4 p-2 border-r border-slate-200 text-center">Status</div>
                      <div className="w-3/4 p-2">Zakres uprawnień</div>
                    </div>
                    <div className="flex border-b border-slate-100">
                      <div className="w-1/4 p-2 border-r border-slate-200 font-bold text-red-600 text-center">❌ Zabronione</div>
                      <div className="w-3/4 p-2">Kopiowanie i dystrybucja poza własnym użytkiem, usuwanie informacji o autorze, odsprzedaż, komercjalizacja oraz tworzenie produktów pochodnych bez pisemnej zgody Autora.</div>
                    </div>
                    <div className="flex">
                      <div className="w-1/4 p-2 border-r border-slate-200 font-bold text-emerald-600 text-center">✅ Dozwolone</div>
                      <div className="w-3/4 p-2">Bezpłatne korzystanie zgodnie z przeznaczeniem (§ 2: użytek szkolny oraz prywatny/domowy).</div>
                    </div>
                  </div>
                  <p>Szczegółowe warunki licencyjne określa sekcja Licencji poniżej. W sprawach zgody na inne wykorzystanie prosimy o kontakt z Autorem.</p>
                </div>

                <div className="space-y-1.5">
                  <h4 className="font-extrabold text-slate-700">§ 6. Odpowiedzialność</h4>
                  <ol className="list-decimal pl-4 space-y-1">
                    <li>Aplikacja udostępniana jest w stanie „takim, jakim jest” (<em>as is</em>), bez jakichkolwiek gwarancji.</li>
                    <li>Autor nie ponosi odpowiedzialności za utratę danych, błędy działania, awarie sprzętu lub szkody wynikające z korzystania bądź niemożności korzystania z Aplikacji.</li>
                    <li>Zaleca się regularne tworzenie kopii zapasowych danych poprzez eksport bazy danych do pliku JSON.</li>
                  </ol>
                </div>

                <div className="space-y-1.5">
                  <h4 className="font-extrabold text-slate-700">§ 7. Postanowienia końcowe</h4>
                  <p>Niniejszy dokument obowiązuje od {TERMS_VERSION} dla wersji 3.17.1 oraz każdej kolejnej wersji programu, dopóki Autor nie opublikuje nowej wersji dokumentów. W sprawach nieuregulowanych zastosowanie mają przepisy prawa polskiego, w szczególności Kodeksu cywilnego oraz ustawy o prawie autorskim i prawach pokrewnych.</p>
                  <p className="font-semibold text-[11px] text-slate-700">Kontakt: {LEGAL_CONTACT_EMAIL} · github.com/krzjur-oss</p>
                </div>

                <div className="text-center pt-2 border-t border-slate-200 text-[10px] text-slate-400 font-bold">
                  © 2026 mgr Krzysztof Jureczek · Wszelkie prawa zastrzeżone
                </div>
              </div>
            </div>

            {/* 3. LICENCJA */}
            <div className="bg-white border border-slate-200 rounded-2xl shadow-xs p-6 space-y-4">
              <h3 className="text-sm font-black text-slate-800 uppercase tracking-wide flex items-center gap-2 border-b border-slate-100 pb-3">
                <Award size={16} className="text-emerald-500" /> 📄 {LEGAL_LICENSE_NAME}
              </h3>
              <div className="text-xs text-slate-600 space-y-4 leading-relaxed bg-slate-50 p-4 border border-slate-200 rounded-xl max-h-96 overflow-y-auto">
                <div className="text-center pb-3 border-b border-slate-200">
                  <h4 className="font-black text-slate-800 text-sm">{LEGAL_LICENSE_NAME}</h4>
                  <p className="text-[11px] font-bold text-slate-700 mt-1">Projekt: SalePlan Pro (wersja 3.17.1 i kolejne) · Wersja dokumentu: {TERMS_VERSION}</p>
                  <p className="text-[10px] text-slate-500 mt-0.5">Właściciel praw autorskich i twórca: mgr Krzysztof Jureczek</p>
                  <p className="text-[10px] text-slate-400 mt-0.5">Copyright © 2026 mgr Krzysztof Jureczek. Wszelkie prawa zastrzeżone.</p>
                  <p className="text-[10px] text-slate-500 mt-1 font-semibold">Kontakt: {LEGAL_CONTACT_EMAIL} · GitHub: github.com/krzjur-oss</p>
                </div>

                <div className="space-y-1.5">
                  <h4 className="font-extrabold text-slate-800 uppercase text-[10px] tracking-wider text-slate-500">Preambuła</h4>
                  <p className="italic text-slate-600">
                    Niniejsza licencja określa warunki korzystania z projektu <strong>„SalePlan Pro”</strong>. Intencją Autora jest bezpłatne udostępnienie aplikacji do użytku szkolnego (placówki oświatowe) oraz prywatnego/domowego (osoby fizyczne, cele własne), przy jednoczesnym zachowaniu praw autorskich, integralności kodu źródłowego oraz zakazie komercjalizacji, odsprzedaży, kopiowania i dystrybucji poza własnym użytkiem oraz tworzenia produktów pochodnych bez pisemnej zgody Autora.
                  </p>
                </div>

                <div className="space-y-1.5">
                  <h4 className="font-extrabold text-slate-700">§ 1. Definicje</h4>
                  <ol className="list-decimal pl-4 space-y-1">
                    <li><strong>Oprogramowanie</strong> – aplikacja „SalePlan Pro” wraz z kodem źródłowym, plikami wykonywalnymi, grafiką oraz dokumentacją.</li>
                    <li><strong>Autor / Licencjodawca</strong> – mgr Krzysztof Jureczek, jedyny twórca i wyłączny dysponent autorskich praw majątkowych i osobistych do Oprogramowania.</li>
                    <li><strong>Użytkownik / Licencjobiorca</strong> – każda placówka oświatowa (użytek szkolny) oraz każda osoba fizyczna korzystająca z Oprogramowania w celach własnych (użytek prywatny/domowy).</li>
                  </ol>
                </div>

                <div className="space-y-1.5">
                  <h4 className="font-extrabold text-slate-700">§ 2. Dozwolony użytek (Bezpłatny)</h4>
                  <p>Autor udziela Użytkownikowi bezpłatnej, niewyłącznej, nieprzenoszalnej i ograniczonej licencji na korzystanie z Oprogramowania wyłącznie w następujących celach:</p>
                  <ol className="list-decimal pl-4 space-y-1">
                    <li><strong>Użytek szkolny</strong> – wykorzystanie Oprogramowania w placówkach oświatowych (przedszkola, szkoły podstawowe i ponadpodstawowe, uczelnie, świetlice, placówki opiekuńczo-wychowawcze i terapeutyczne).</li>
                    <li><strong>Użytek prywatny/domowy</strong> – instalowanie i uruchamianie Oprogramowania przez osoby fizyczne na własny użytek w celach własnych.</li>
                  </ol>
                </div>

                <div className="space-y-1.5">
                  <h4 className="font-extrabold text-slate-700">§ 3. Zakazy i ograniczenia</h4>
                  <p>Wszelkie działania wykraczające poza § 2 wymagają uprzedniej, pisemnej zgody Autora. W szczególności <strong>zabrania się</strong>:</p>
                  <ol className="list-decimal pl-4 space-y-1">
                    <li><strong>Kopiowania i dystrybucji</strong> poza własnym użytkiem szkolnym lub prywatnym.</li>
                    <li><strong>Modyfikowania i tworzenia produktów pochodnych</strong> – wprowadzania zmian w kodzie źródłowym, dekompilacji, inżynierii wstecznej oraz tworzenia utworów zależnych bez pisemnej zgody Autora.</li>
                    <li><strong>Odsprzedaży i komercjalizacji</strong> – sprzedaży, pobierania opłat lub użytku komercyjnego poza zakresem szkolnym i prywatnym bez pisemnej zgody Autora.</li>
                    <li><strong>Usuwania oznaczeń autorskich</strong> – usuwania, ukrywania lub modyfikowania informacji o Autorze oraz prawach autorskich.</li>
                  </ol>
                </div>

                <div className="space-y-1.5">
                  <h4 className="font-extrabold text-slate-700">§ 4. Wyłączenie odpowiedzialności (As Is) i postanowienia końcowe</h4>
                  <ol className="list-decimal pl-4 space-y-1">
                    <li>Oprogramowanie dostarczane jest w stanie, w jakim się znajduje („AS IS”), bez jakichkolwiek gwarancji, wyraźnych lub dorozumianych.</li>
                    <li>Niniejsza licencja obowiązuje od {TERMS_VERSION} dla wersji 3.17.1 oraz każdej kolejnej wersji programu, dopóki Autor nie opublikuje nowej wersji dokumentów.</li>
                    <li>W sprawach nieuregulowanych zastosowanie mają przepisy ustawy z dnia 4 lutego 1994 r. o prawie autorskim i prawach pokrewnych oraz Kodeksu cywilnego RP.</li>
                  </ol>
                </div>

                <div className="text-right pt-2 border-t border-slate-200 text-[10px] text-slate-400 font-bold">
                  Obowiązuje od {TERMS_VERSION} · mgr Krzysztof Jureczek · {LEGAL_CONTACT_EMAIL}
                </div>
              </div>
            </div>

          </div>
        </div>
        ) : activeTab === 'instructions' ? (
          <Instrukcje />
        ) : (
          <Changelog />
        )}

        <TermsModal
          isOpen={showTermsModal}
          isReviewMode={true}
          onAccept={() => setShowTermsModal(false)}
          onClose={() => setShowTermsModal(false)}
        />

        {/* STOPKA O PROGRAMIE */}
        <div className="text-center text-[10px] text-slate-400 font-bold border-t border-slate-200 pt-5 flex items-center justify-center gap-3">
          <span>SalePlan Pro © 2026. Wszystkie prawa zastrzeżone.</span>
          <span className="text-slate-300">|</span>
          <span className="text-red-500 flex items-center gap-0.5"><Heart size={8} fill="currentColor" /> Napisane z pasją dla polskiej edukacji</span>
        </div>

      </div>
    </div>
  );
}
