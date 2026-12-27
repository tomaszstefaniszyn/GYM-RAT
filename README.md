# GYM RAT

Dwie aplikacje na telefon (PWA) dla trenera i klientów. Teksty są po polsku. Obie korzystają z jednej bazy: plan, który trener wpisze, od razu jest u klienta, a odhaczenie ćwiczenia (zielony X i przekreślenie) jest wspólne.

| Aplikacja | Kto | Adres |
| --- | --- | --- |
| **GYM RAT SPLINTER** | trener | `/trener` |
| **GYM RAT** | klient | `/c/<token>` z maila |

To jeden projekt Next.js i jeden deploy. Osobne manifesty PWA dają dwie ikony na ekranie telefonu.

## Szybki start lokalnie (bez kont)

Potrzebny jest Node.js 20.9+, zalecana wersja LTS.

```bash
npm install
cp .env.example .env.local
# Uzupełnij TRAINER_EMAILS, TRAINER_PASSWORD i SESSION_SECRET (patrz poniżej).
npm run dev
```

Otwórz [http://localhost:3000/trener](http://localhost:3000/trener).

Zaloguj się adresem z `TRAINER_EMAILS` i hasłem `TRAINER_PASSWORD` z `.env.local`. Ustaw własne losowe hasło (minimum 16 znaków) i niezależny losowy `SESSION_SECRET` (minimum 32 znaki, np. `openssl rand -base64 32`). Brak wymaganych zmiennych uniemożliwia logowanie; nie ma wbudowanego hasła. Hasło jest sprawdzane tylko na serwerze. Zły e-mail i złe hasło dają ten sam komunikat.

Baza lokalna to wbudowany Postgres (PGlite) w katalogu `data/pglite`. Nic nie trzeba stawiać. Katalog `data/` nie trafia do gita.

### Zaproszenie bez konta pocztowego

Zostaw puste `GMAIL_USER`, `GMAIL_APP_PASSWORD` i `RESEND_API_KEY`. Po wysłaniu zaproszenia:

- w oknie „WYŚLIJ ZAPROSZENIE” pojawia się link (można go skopiować),
- linki z tokenem dostępu nie są zapisywane w logu aplikacji.

Treść maila jest dokładnie taka:

> Cześć, zapraszam Cię do Twojego panelu treningowego w aplikacji Gym Rat. Kliknij w poniższy link, aby otworzyć swój plan treningowy

i pod spodem link `https://…/c/<token>`.

### Anonimowe dane testowe

```bash
npm run db:seed
```

Wstawia pięć fikcyjnych kont oznaczonych jako klienci testowi, z przykładowymi treningami. **Kasuje wszystkich klientów w lokalnej bazie PGlite.** Skrypt odmawia pracy z `DATABASE_URL` oraz w trybie produkcyjnym. Zatrzymaj `npm run dev` na czas seeda — plik PGlite może być otwarty tylko przez jeden proces. Linki demonstracyjne znajdziesz w lokalnym pliku `data/demo-links.json`; nie dodawaj go do Git.

Sprawdzenie API (wyłącznie lokalny serwer z testową bazą i pocztą wyłączoną; w terminalu ustaw te same `TRAINER_EMAILS` i `TRAINER_PASSWORD` co na serwerze testowym):

```bash
npm run e2e
```

## Jak z tego korzystać

**Trener**

1. Wejście mailem z allowlisty i hasłem.
2. Lista klientów. `+` otwiera „WYŚLIJ ZAPROSZENIE:” (imię i e-mail).
3. Pod imieniem widać treningi i datę dodania, np. `Trening A · 30.10.2025`.
4. Ekran klienta: zdjęcie, imię (otwiera profil), e-mail. Nie ma już „Klient od”.
5. „Dodaj trening +” tworzy trening z pustym blokiem „Rozgrzewka” i otwiera edycję.
6. Trening składa się z bloków. W bloku są ćwiczenia: nazwa, serie, powtórzenia, opis i zdjęcie (z kadrowaniem). „Zapisz plan” zapisuje strukturę. Checkbox wykonania zapisuje się od razu. Na dole zostaje „Usuń trening”.

**Klient**

1. Otwiera link z maila. Token jest długi i nie do zgadnięcia.
2. Link zaproszenia wymienia token na niezależną sesję w ciasteczku HttpOnly, po czym przekierowuje do `/panel`. Ikona PWA otwiera plan z tej sesji.
3. Ekran główny: logo, „GYM RAT”, „Mój profil” i kafelki treningów. Pusty plan ma czytelny stan.
4. Trening jest tylko do odczytu poza checkboxem wykonania i rozwijaniem bloków oraz opisów. Klient edytuje wyłącznie własny profil, bez uprawnień do zmiany karnetu i wejść. Próba zapisu struktury treningu zwraca 403.
5. W profilu klient może się wylogować. Aby wrócić, otwiera ponownie zaproszenie.

Gdy klient wejdzie na `/panel` bez aktywnej sesji, zobaczy prośbę o otwarcie maila. Poprzednio zapisany token w localStorage jest migrowany do nowej sesji przy pierwszym otwarciu, a następnie usuwany.

## Konta, sekrety i deploy

Do działania u ludzi potrzebne są Supabase, Vercel i konto Gmail. Lokalnie żadne nie jest wymagane.

| Usługa | Po co | Sekret |
| --- | --- | --- |
| [Supabase](https://supabase.com) | Postgres (dane i, jeśli nie używasz Storage, także zdjęcia) | `DATABASE_URL` |
| [Supabase Storage](https://supabase.com/docs/guides/storage) | opcjonalnie pliki zdjęć | `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_BUCKET` |
| Gmail (zalecane) | maile z zaproszeniem, bez własnej domeny | `GMAIL_USER`, `GMAIL_APP_PASSWORD` |
| [Resend](https://resend.com) | maile, gdy masz zweryfikowaną domenę | `RESEND_API_KEY`, `EMAIL_FROM` |
| [Vercel](https://vercel.com) | hosting | zmienne poniżej |

Wygeneruj sekret sesji:

```bash
openssl rand -base64 32
```

### Zmienne środowiskowe

Wszystkie są w `.env.example`. Na Vercelu wpisz je w Settings → Environment Variables. Lokalnie skopiuj do `.env.local` tylko te, których chcesz użyć.

| Zmienna | Wymagana na produkcji | Znaczenie |
| --- | --- | --- |
| `DATABASE_URL` | tak | Connection string Postgresa. Puste lokalnie = PGlite. |
| `SESSION_SECRET` | tak, min. 32 znaki | Losowy sekret podpisu sesji trenera. |
| `APP_URL` | tak | Dokładny adres HTTPS produkcji bez ścieżki, parametrów i fragmentu. Linki w mailach nie korzystają z nagłówków hosta. |
| `TRAINER_EMAILS` | tak | Allowlista adresów e-mail, po przecinku. |
| `TRAINER_PASSWORD` | tak, min. 16 znaków | Nowe losowe hasło trenera. Tylko serwer, nigdy `NEXT_PUBLIC_`. |
| `GMAIL_USER` | zalecane do maili | Adres Gmail, z którego wychodzą zaproszenia. Nadawca: „Gym Rat”. |
| `GMAIL_APP_PASSWORD` | razem z `GMAIL_USER` | Hasło aplikacji Google (nie hasło do konta). |
| `RESEND_API_KEY` | nie, gdy jest Gmail | Zapasowy dostawca. Używany tylko, gdy brak `GMAIL_*`. |
| `EMAIL_FROM` | gdy jest klucz Resend | Nadawca Resend, np. `Gym Rat <zaproszenia@twojadomena.pl>`. |
| `SUPABASE_URL` | nie | Adres projektu, gdy zdjęcia mają iść do Storage. |
| `SUPABASE_SERVICE_ROLE_KEY` | nie | Klucz `service_role` (sekret, tylko serwer). |
| `SUPABASE_BUCKET` | nie | Nazwa bucketu. Domyślnie `avatars`. |

### 1. Supabase (baza)

1. Załóż projekt. Region `eu-central-1` (Frankfurt) jest blisko Polski.
2. Project Settings → Database → Connection string.
3. Wybierz **Session pooler** (port **5432** na hoście `pooler.supabase.com`), nie transaction pooler (port 6543).
4. Dopisz `?sslmode=require`, jeśli go nie ma.
5. Wklej ten URI jako `DATABASE_URL`.

Tabele (`clients`, `workouts`, `blocks`, `exercises`) tworzą się same przy pierwszym wejściu (`CREATE TABLE IF NOT EXISTS` oraz `ADD COLUMN IF NOT EXISTS`). Istniejące wiersze ćwiczeń są grupowane w bloki według dawnej kolumny BLOK, bez kasowania treści i odhaczeń. Można też założyć schemat wcześniej z komputera:

```bash
DATABASE_URL="postgresql://..." npm run db:migrate
```

Zdjęcia klientów domyślnie lądują w kolumnie w tej samej bazie (wystarczy sam Postgres). Osobny bucket jest opcjonalny.

### 2. Supabase Storage (opcjonalnie)

1. Storage → New bucket → nazwa `avatars`, **prywatny** (bez publicznego odczytu).
2. Project Settings → API: skopiuj Project URL (`SUPABASE_URL`) i klucz `service_role` (`SUPABASE_SERVICE_ROLE_KEY`).
3. Aplikacja wgrywa i odczytuje pliki tym kluczem po stronie serwera. Nie ustawiaj go jako `NEXT_PUBLIC_`.

Gdy upload do Storage się nie uda, trener zobaczy błąd i zdjęcie nie zniknie z poprzedniej wersji.

### 3. Gmail (zalecane — bez własnej domeny)

Zaproszenia wychodzą ze zwykłego konta Gmail przez SMTP (`smtp.gmail.com`, port 465). W skrzynce klienta nadawca nazywa się **Gym Rat**, a adres to `GMAIL_USER`. Własna domena nie jest potrzebna.

1. Włącz weryfikację dwuetapową: [myaccount.google.com/signinoptions/two-step-verification](https://myaccount.google.com/signinoptions/two-step-verification). Bez niej Google nie pokaże haseł aplikacji.
2. Otwórz [myaccount.google.com/apppasswords](https://myaccount.google.com/apppasswords).
3. Utwórz hasło aplikacji (nazwa np. „Gym Rat”). Google pokaże 16 znaków, często ze spacjami.
4. Ustaw:
   - `GMAIL_USER` — pełny adres, np. `tomaszstefaniszyn9@gmail.com`
   - `GMAIL_APP_PASSWORD` — te 16 znaków (spacje można zostawić)

Hasło do logowania na Gmaila tu nie działa. Konto firmowe Google Workspace może mieć hasła aplikacji wyłączone przez administratora — wtedy trzeba je włączyć w konsoli Workspace albo użyć Resend.

Zwykłe konto Gmail wysyła przez SMTP do około **500 wiadomości na dobę**. Dla zaproszeń klientów to duży zapas, ale to nie jest poczta masowa: przy nagłym ruchu Google może wysyłkę czasowo zatrzymać.

Gdy ustawione są i Gmail, i Resend, idzie Gmail.

### 4. Resend (opcjonalnie, gdy masz domenę)

1. Załóż konto i weź API key → `RESEND_API_KEY`.
2. Dodaj i zweryfikuj własną domenę (DNS: SPF i DKIM, Resend pokazuje rekordy).
3. `EMAIL_FROM` ustaw na adres z tej domeny, np. `Gym Rat <zaproszenia@twojadomena.pl>`.

Bez zweryfikowanej domeny Resend pozwala wysyłać tylko z `onboarding@resend.dev` i **tylko na adres właściciela konta Resend**. Dlatego przy braku domeny zostaw Resend puste i użyj Gmaila.

Logika wysyłki jest w `src/lib/email.ts`. Zdanie zaproszenia jest w `src/lib/invite.ts`.

### 5. Vercel

1. Wypchnij repozytorium na GitHuba.
2. [vercel.com/new](https://vercel.com/new) → Import. Framework: Next.js. Build: `npm run build`. Node 20+.
3. Wpisz zmienne z tabeli (przynajmniej `DATABASE_URL`, `SESSION_SECRET`, `TRAINER_EMAILS`, `TRAINER_PASSWORD`, `APP_URL`, a do maili `GMAIL_USER` i `GMAIL_APP_PASSWORD`). Wysyłka działa na Node.js (nie na Edge).
4. Deploy.
5. `APP_URL` ustaw na dokładny adres produkcji (np. `https://twoj-projekt.vercel.app`) i zrób redeploy, jeśli dopisałeś go po pierwszym buildzie.
6. Wejdź na `https://twoj-adres/trener` i zaloguj się mailem z allowlisty.

Vercel daje HTTPS, którego PWA wymaga poza localhostem.

### Instalacja na telefonie

**Trener (GYM RAT SPLINTER)**

- iPhone: Safari → `https://twoj-adres/trener` → Udostępnij → Do ekranu początkowego.
- Android: Chrome → menu → Zainstaluj aplikację / Dodaj do ekranu głównego.

**Klient (GYM RAT)**

- Otwiera link z maila w Safari albo Chrome.
- Dopiero z otwartego planu dodaje stronę do ekranu. Manifest ustawia `start_url` na `/panel`, więc ikona wraca do planu po sprawdzeniu sesji.
- Na iPhonie dodawaj stronę po przekierowaniu na `/panel`. Na Androidzie Chrome bierze `start_url` z manifestu.

Dwa manifesty (`/manifest-trener.webmanifest` i `/api/manifest-klient`) mają inne `id` i nazwy, więc na jednym telefonie mogą leżeć obie ikony.

## Logowanie trenera

Allowlista e-maili i hasło są konfigurowane wyłącznie przez zmienne środowiskowe. Ciasteczko sesji ma bezwzględną ważność 7 dni i jest losowym kluczem niezależnym od danych logowania. W tabeli `trainer_sessions` objętej RLS zapisywany jest wyłącznie HMAC klucza sesji, adres allowlisty i data wygaśnięcia. HMAC zależy od `SESSION_SECRET` i `TRAINER_PASSWORD`; zmiana któregokolwiek unieważnia wszystkie poprzednie sesje. Wylogowanie usuwa sesję w bazie, a ponowne logowanie w tym samym oknie zastępuje wcześniejszą sesję. Przy wdrożeniu tej wersji stare podpisane ciasteczka są celowo odrzucane i trener musi zalogować się ponownie. Brak lub zbyt krótki sekret/hasło blokuje logowanie.

Allowlista: `TRAINER_EMAILS=a@b.pl,c@d.pl`. Usunięcie adresu ze zmiennej unieważnia jego stare ciasteczko.

Logowanie jest ograniczone do 12 prób na adres IP i 100 prób łącznie w ciągu 15 minut od pierwszej próby w danym oknie. Liczą się również udane logowania. Po przekroczeniu limitu API zwraca 429 z `Retry-After`; blokada nie przedłuża się od kolejnych prób. Liczniki są współdzielone przez instancje aplikacji w tabeli `trainer_login_limits`, objętej RLS; nie zapisują surowych adresów IP ani e-maili. Na Vercelu używany jest nagłówek IP ustawiony przez platformę; poza Vercel lub gdy brakuje prawidłowego adresu stosowany jest wspólny licznik. Przy awarii bazy logowanie zwraca 503. Ogólny limit może tymczasowo ograniczyć także poprawne logowanie podczas rozproszonego ataku, dlatego zalecane jest dodatkowe filtrowanie ruchu na brzegu.

Przed wdrożeniem tej wersji ustaw komplet nowych zmiennych produkcyjnych w Vercel, odrębne testowe wartości dla Preview i uruchom `npm run test:security`, `npm run test:login-limit`, `npm run test:trainer-session` oraz lokalne E2E. Po wdrożeniu trener zaloguje się ponownie. Nie zmieniaj ani nie kopiuj sekretów do repozytorium. Przetestuj aktualizację na oddzielnej bazie, bez danych klientów. Istniejące linki klienta nadal działają; testy obejmują migrację mechanizmu sesji.

## Sesje klienta i zaproszenia

Istniejące adresy `/c/<token>` oraz odnośniki do profilu i treningu pozostają ważne. Serwer po weryfikacji przekierowuje klienta na adres bez klucza: `/panel`, `/panel/profil` lub `/panel/trening/<id>`. Nowe sesje wykorzystują niezależne losowe ciasteczko `gr_client` (HttpOnly, SameSite=Lax, Secure na HTTPS). W tabeli `client_sessions` objętej RLS przechowywany jest wyłącznie skrót klucza sesji, identyfikator klienta, skrót aktualnego zaproszenia i data wygaśnięcia. Utrzymano 400-dniową ważność sesji dla zgodności z poprzednim PWA. Wylogowanie usuwa konkretną sesję w bazie; archiwizacja lub zmiana tokenu zaproszenia unieważnia wszystkie powiązane sesje. Istniejące ciasteczka i localStorage są migrowane przy pierwszym otwarciu. Nowy manifest ma stałe `id` i `start_url` `/panel`; stare skróty z adresem zaproszenia nadal przekierowują do panelu.

Nowe adresy API wykorzystują niebędący sekretem identyfikator klienta i sprawdzają tożsamość w ciasteczku. Dzięki temu stare otwarte karty nie uzyskują dostępu do innego konta po zmianie sesji. Starsze adresy API z tokenem zaproszenia działają tylko z prawidłową sesją tego samego klienta. Sam link służy wyłącznie do ustanowienia sesji. Token zaproszenia pozostaje wielokrotnego użytku (traktuj go jak hasło); baza przechowuje wyłącznie skrót SHA-256 z prefiksem wersji `h1.`. Migracja 9 zachowuje działanie istniejących linków i sesji bez przechowywania surowych sekretów. Trener może wybrać **Nowy link dostępu** w menu klienta; dopiero potwierdzenie generuje nowe zaproszenie, unieważnia poprzedni link i wszystkie sesje klienta. Historia pozostaje bez zmian. Jeśli dostarczenie e-maila się nie powiedzie, można skopiować nowy link z okna. Migracja 9 jest jednokierunkowa: nie należy przywracać starego kodu bez osobnego planu odzyskiwania zgodności z bazą. Przed produkcją zweryfikuj istniejące skróty PWA na telefonach klientów.

## Bezpieczeństwo obrazów

Nowe obrazy są weryfikowane i ponownie kodowane na serwerze bez oryginalnych metadanych. Dozwolone formaty to JPEG, PNG, GIF i WebP; interfejs aplikacji nadal kadruje i konwertuje zdjęcia na JPEG. Limity: 2,5 MB danych binarnych dla JSON, 5 MiB dla multipart, 16 mln pikseli łącznie, maksymalny bok 6000 px i 100 klatek. Pliki uszkodzone, niezgodne z dozwolonym formatem lub przekraczające limity są odrzucane. Istniejące pliki nie są masowo przetwarzane ani usuwane.

## Logo

Źródło aplikacji to `public/logo.png` (oficjalny znak: szczur w czarnym kole, przezroczystość poza kołem). Ikony PWA:

```bash
npm run icons
```

Powstaną `public/icons/icon-192.png`, `icon-512.png`, `icon-maskable-512.png`, `apple-touch-icon.png` oraz favicon (`src/app/icon.png`).

## Przydatne komendy

| Komenda | Co robi |
| --- | --- |
| `npm run dev` | serwer deweloperski |
| `npm run build` / `npm start` | build produkcyjny |
| `npm run db:migrate` | zakłada tabele |
| `npm run db:seed` | anonimowe dane demo (kasuje klientów w lokalnej bazie) |
| `npm run test:security` | testy konfiguracji, haseł, sesji i walidacji obrazów |
| `npm run test:login-limit` | izolowane testy limitów logowania, współbieżności i wygasania |
| `npm run test:trainer-session` | izolowane testy sesji trenera, wylogowania, rotacji klucza i wygasania |
| `npm run e2e` | lokalny test API: logowanie, profil, bloki, 403 klienta, checkbox, awatar |
| `npm run icons` | ikony PWA z `public/logo.png` |
| `npm run lint` | ESLint |

Opcjonalny Postgres w Dockerze zamiast PGlite: `docker compose up -d` i `DATABASE_URL=postgresql://postgres:postgres@localhost:5432/gymrat`.

## Gdy coś nie działa

- **Logowanie jest chwilowo niedostępne** — sprawdź połączenie z bazą oraz poprawny sekret (min. 32 znaki) i hasło (min. 16 znaków).
- **Zbyt wiele prób logowania** — odczekaj czas wskazany przez `Retry-After` (maks. 15 minut).
- **Błąd połączenia z bazą** — użyj session poolera (port 5432) i `sslmode=require`. Transaction pooler (6543) bywa kapryśny; aplikacja wyłącza prepared statements (`prepare: false`), ale session pooler jest pewniejszy.
- **Mail nie dochodzi** — przy Gmailu sprawdź weryfikację dwuetapową i hasło aplikacji, nie zwykłe hasło. Przy Resendzie sprawdź `EMAIL_FROM` i zweryfikowaną domenę. Bez `GMAIL_*` i bez `RESEND_API_KEY` link jest w oknie zaproszenia, nie w logu procesu ani w skrzynce.
- **Klient nie widzi planu** — link musi być z właściwej domeny (`APP_URL`). Stary link działa, dopóki klient jest w bazie.
- **Pusta baza lokalna** — usuń `data/pglite` przy wyłączonym serwerze i uruchom aplikację albo `npm run db:seed` ponownie.
- **Dwa procesy i błąd PGlite** — nie odpalaj seeda równolegle z `npm run dev`.
