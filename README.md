# DreamPlanner

DreamPlanner służy do planowania dyspozycyjności pracowników i zleceniobiorców oraz układania miesięcznych grafików pracy. Administrator zarządza kontami i stanowiskami, manager tworzy grafiki, zbiera dyspozycyjność, obsadza zmiany i publikuje grafik, a pracownik zgłasza dostępność i przegląda swoje opublikowane zmiany.

## Spis treści

- [Technologie i architektura](#technologie-i-architektura)
- [Endpointy API](#endpointy-api)
  - [Stan usługi i uwierzytelnianie](#stan-usługi-i-uwierzytelnianie)
  - [Użytkownicy i stanowiska](#użytkownicy-i-stanowiska)
  - [Grafiki i zapotrzebowanie](#grafiki-i-zapotrzebowanie)
  - [Dyspozycyjność i obsada](#dyspozycyjność-i-obsada)
  - [Przykładowe JSON i kody odpowiedzi](#przykładowe-json-i-kody-odpowiedzi)
- [Uruchomienie lokalne](#uruchomienie-lokalne)
  - [Wymagania wstępne](#wymagania-wstępne)
  - [Uruchomienie backendu](#uruchomienie-backendu)
  - [Uruchomienie frontendu](#uruchomienie-frontendu)
  - [Adresy aplikacji](#adresy-aplikacji)
- [Testowanie](#testowanie)
- [CI/CD](#cicd)
- [Bezpieczeństwo i hardening](#bezpieczeństwo-i-hardening)
- [Monitoring i FinOps](#monitoring-i-finops)
- [Testy E2E](#testy-e2e)

## Technologie i architektura

| Warstwa | Technologie |
| --- | --- |
| Frontend | React, TypeScript, Vite |
| Backend | Python 3.12, FastAPI, Pydantic, SQLAlchemy, Alembic, JWT |
| Baza danych | PostgreSQL 16 lokalnie, Azure Database for PostgreSQL Flexible Server w Azure |
| Infrastruktura | Docker Compose, Docker, Azure App Service, Azure Container Registry, Azure Key Vault, GitHub Actions, Terraform |

Backend ma moduły funkcjonalne: routery obsługują HTTP, serwisy reguły biznesowe, a SQLAlchemy dostęp do danych. Alembic zarządza migracjami. Frontend wysyła żądania REST z przeglądarki. Chronione operacje używają JWT w nagłówku `Authorization: Bearer <token>`. Sesje są przechowywane w PostgreSQL, a token odświeżania w ciasteczku HttpOnly.

```mermaid
flowchart TD
    U["Użytkownik"]

    subgraph Presentation["Warstwa prezentacji"]
        FE["Frontend<br/>React / TypeScript / Vite"]
    end

    subgraph Application["Warstwa aplikacji"]
        API["REST API<br/>FastAPI"]
        AUTH["Uwierzytelnianie i autoryzacja"]
        BL["Logika biznesowa<br/>grafiki, dyspozycyjność, obsada"]
        ORM["Dostęp do danych<br/>SQLAlchemy"]
    end

    subgraph Data["Warstwa danych"]
        DB[("PostgreSQL")]
        MIG["Migracje schematu<br/>Alembic"]
    end

    subgraph Deployment["Infrastruktura"]
        GH["GitHub Actions"]
        ACR["Azure Container Registry"]
        FEHOST["Azure App Service<br/>frontend"]
        BEHOST["Azure App Service<br/>backend"]
    end

    U --> FE
    FE -->|"REST API / JSON"| API
    API -->|"JSON"| FE
    API --> AUTH
    AUTH --> BL
    BL --> ORM
    ORM -->|"SQL"| DB
    DB -->|"Wyniki zapytań"| ORM
    MIG -.->|"Zmiany schematu"| DB
    GH -->|"Budowa i publikacja obrazów"| ACR
    GH -->|"Uruchomienie migracji"| MIG
    ACR -->|"Obraz frontendu"| FEHOST
    ACR -->|"Obraz backendu"| BEHOST
    FEHOST -.->|"Hostuje"| FE
    BEHOST -.->|"Hostuje"| API
```

Diagram pokazuje logiczny przepływ danych. W Azure frontend i backend działają w osobnych App Service. Przeglądarka wywołuje publiczne API backendu przez HTTPS. Backend używa prywatnego połączenia z PostgreSQL.

## Endpointy API

Wszystkie ścieżki tabel mają prefiks `/api/v1`. "Zalogowany" oznacza ważny Bearer JWT i sesję. Logowanie oraz odświeżanie wymagają dozwolonego nagłówka `Origin`, operacje z ciasteczkiem sesji też podlegają tej kontroli. Pełny kontrakt, parametry list i odpowiedzi błędów są w `/docs` i `/openapi.json`.

### Stan usługi i uwierzytelnianie

| Metoda HTTP | Endpoint | Opis | Dostęp |
| --- | --- | --- | --- |
| `GET` | `/health` | Stan procesu API | Publiczny |
| `GET` | `/health/ready` | Gotowość API i bazy | Publiczny |
| `POST` | `/auth/sessions` | Logowanie, access JWT i refresh cookie | Publiczny; dozwolony `Origin` |
| `POST` | `/auth/sessions/current/refresh` | Odnowienie sesji z refresh cookie | Refresh cookie; dozwolony `Origin` |
| `DELETE` | `/auth/sessions/current` | Wylogowanie z bieżącej sesji | Zalogowany; dozwolony `Origin` |
| `DELETE` | `/auth/sessions` | Wylogowanie ze wszystkich sesji | Zalogowany; dozwolony `Origin` |
| `POST` | `/auth/activations` | Aktywacja konta kodem i ustawienie hasła | Publiczny; kod aktywacyjny |
| `POST` | `/auth/reactivations` | Reaktywacja konta kodem i nowe hasło | Publiczny; kod reaktywacji |

### Użytkownicy i stanowiska

| Metoda HTTP | Endpoint | Opis | Dostęp |
| --- | --- | --- | --- |
| `GET` | `/users/me` | Własny profil | Zalogowany |
| `POST` | `/users/me/password-change` | Zmiana własnego hasła | Zalogowany |
| `GET` | `/users` | Lista kont | `admin` |
| `GET` | `/users/{user_id}` | Szczegóły konta | `admin` |
| `POST` | `/users` | Nowe konto i kod aktywacyjny | `admin` |
| `PUT` | `/users/{user_id}/role` | Zmiana roli | `admin` |
| `POST` | `/users/{user_id}/deactivation` | Dezaktywacja konta | `admin` |
| `POST` | `/users/{user_id}/reactivation` | Kod reaktywacji | `admin` |
| `POST` | `/users/{user_id}/activation-tokens` | Ponowny kod aktywacji | `admin` |
| `GET` | `/employees` | Pracownicy do obsady | `admin`, `manager` |
| `GET` | `/positions` | Lista stanowisk | `admin`, `manager` |
| `GET` | `/positions/{position_id}` | Szczegóły stanowiska | `admin`, `manager` |
| `POST` | `/positions` | Nowe stanowisko | `admin` |
| `PATCH` | `/positions/{position_id}` | Zmiana nazwy | `admin` |
| `POST` | `/positions/{position_id}/deactivation` | Dezaktywacja stanowiska | `admin` |
| `POST` | `/positions/{position_id}/reactivation` | Reaktywacja stanowiska | `admin` |

### Grafiki i zapotrzebowanie

| Metoda HTTP | Endpoint | Opis | Dostęp |
| --- | --- | --- | --- |
| `GET` | `/schedules` | Lista grafików | `admin`, `manager` |
| `GET` | `/schedules/{schedule_id}` | Szczegóły grafiku | `admin`, `manager` |
| `POST` | `/schedules` | Nowy grafik miesięczny (`draft`) | `manager` |
| `DELETE` | `/schedules/{schedule_id}` | Trwałe usunięcie grafiku i danych zależnych | `admin`, `manager` |
| `POST` | `/schedules/{schedule_id}/collection-opening` | Otwarcie zbierania dyspozycyjności | `manager` |
| `POST` | `/schedules/{schedule_id}/collection-closing` | Zamknięcie zbierania | `manager` |
| `POST` | `/schedules/{schedule_id}/closing` | Przejście do obsadzania | `manager` |
| `POST` | `/schedules/{schedule_id}/publication` | Publikacja grafiku | `manager` |
| `GET` | `/me/schedules` | Grafiki zbierające dyspozycyjność | `employee` |
| `GET` | `/schedules/{schedule_id}/shift-requirements` | Lista zapotrzebowań | `admin`, `manager` |
| `GET` | `/schedules/{schedule_id}/shift-requirements/{requirement_id}` | Szczegóły zapotrzebowania | `admin`, `manager` |
| `POST` | `/schedules/{schedule_id}/shift-requirements` | Zapotrzebowanie w szkicu | `manager` |
| `PATCH` | `/schedules/{schedule_id}/shift-requirements/{requirement_id}` | Edycja w szkicu | `manager` |
| `DELETE` | `/schedules/{schedule_id}/shift-requirements/{requirement_id}` | Usunięcie w szkicu | `manager` |

Etapy grafiku: `draft` -> `collecting` -> `collection_closed` -> `closed` -> `published`.

### Dyspozycyjność i obsada

| Metoda HTTP | Endpoint | Opis | Dostęp |
| --- | --- | --- | --- |
| `GET` | `/schedules/{schedule_id}/availability-submissions` | Lista zgłoszeń | `admin`, `manager`; `employee` tylko własne |
| `GET` | `/schedules/{schedule_id}/availability-submissions/{submission_id}` | Zgłoszenie z przedziałami godzin | `admin`, `manager`; `employee` tylko własne |
| `POST` | `/schedules/{schedule_id}/availability-submissions` | Nowe zgłoszenie podczas `collecting` | `employee` |
| `PATCH` | `/schedules/{schedule_id}/availability-submissions/{submission_id}` | Zmiana lub wysłanie zgłoszenia | `employee`, tylko własne |
| `DELETE` | `/schedules/{schedule_id}/availability-submissions/{submission_id}` | Usunięcie własnej wersji roboczej | `employee` |
| `GET` | `/schedules/{schedule_id}/shift-assignments` | Przydziały w grafiku | `admin`, `manager` |
| `GET` | `/schedules/{schedule_id}/shift-assignments/{assignment_id}` | Szczegóły przydziału | `admin`, `manager` |
| `POST` | `/schedules/{schedule_id}/shift-assignments` | Przydzielenie pracownika | `manager` |
| `DELETE` | `/schedules/{schedule_id}/shift-assignments/{assignment_id}` | Usunięcie przydziału | `manager` |
| `GET` | `/me/shifts` | Własne opublikowane zmiany | `employee` |
| `GET` | `/me/shifts/{assignment_id}` | Szczegóły własnej zmiany | `employee` |

### Przykładowe JSON i kody odpowiedzi

Logowanie: `POST /api/v1/auth/sessions` z dozwolonym `Origin` -> `200 OK` (odpowiedź ustawia także refresh cookie):

```json
{"email":"anna@example.com","password":"przykladowe-haslo"}
```

```json
{"access_token":"<JWT>","token_type":"bearer","expires_in":600}
```

Utworzenie grafiku: `POST /api/v1/schedules` z Bearer JWT managera -> `201 Created`:

```json
{"year":2026,"month":11}
```

```json
{"id":"1","year":2026,"month":11,"status":"draft","created_by":"2","created_at":"2026-10-31T10:00:00Z","collection_opened_at":null,"collection_closed_at":null,"published_at":null}
```

Zapotrzebowanie: `POST /api/v1/schedules/1/shift-requirements` z Bearer JWT managera -> `201 Created`. Daty mają format `YYYY-MM-DD`, godziny `HH:MM:SS`.

```json
{"position_id":"3","work_date":"2026-11-05","start_time":"09:00:00","end_time":"17:00:00","required_workers":2,"note":null}
```

```json
{"id":"4","schedule_id":"1","position_id":"3","position_name":"Obsługa klienta","position_is_active":true,"work_date":"2026-11-05","start_time":"09:00:00","end_time":"17:00:00","required_workers":2,"note":null}
```

Dyspozycyjność: `POST /api/v1/schedules/1/availability-submissions` z Bearer JWT pracownika podczas `collecting` -> `201 Created`:

```json
{"entries":[{"work_date":"2026-11-05","start_time":"09:00:00","end_time":"17:00:00","status":"available","note":null}],"submit":true}
```

```json
{"id":"5","schedule_id":"1","user_id":"6","submitted_at":"2026-11-01T08:00:00Z","created_at":"2026-11-01T08:00:00Z","updated_at":"2026-11-01T08:00:00Z","entries":[{"id":"7","work_date":"2026-11-05","start_time":"09:00:00","end_time":"17:00:00","status":"available","note":null}]}
```

Przydział: `POST /api/v1/schedules/1/shift-assignments` z Bearer JWT managera w etapie `closed` -> `201 Created`:

```json
{"shift_requirement_id":"4","user_id":"6","warning_acknowledged":false}
```

```json
{"id":"8","schedule_id":"1","shift_requirement_id":"4","user_id":"6","assigned_by":"2","assigned_at":"2026-11-02T09:00:00Z","warning_type":null,"warning_acknowledged_at":null,"work_date":"2026-11-05","start_time":"09:00:00","end_time":"17:00:00"}
```

Identyfikatory i znaczniki czasu w przykładach są ilustracyjne. Listy zwracają `items`, `limit`, `offset`, `total`. Operacje bez treści, np. wylogowanie i usunięcie przydziału, zwracają `204 No Content` bez JSON.

| Kod HTTP | Znaczenie |
| --- | --- |
| `200` | Udany odczyt, aktualizacja lub zmiana etapu |
| `201` | Utworzenie zasobu |
| `204` | Sukces bez treści odpowiedzi |
| `400` | Niepoprawna składnia JSON |
| `401` | Brak lub nieważne uwierzytelnienie, błędne dane logowania albo kod |
| `403` | Brak uprawnień lub niedozwolony `Origin` |
| `404` | Zasób nie istnieje lub jest niedostępny dla użytkownika |
| `409` | Konflikt reguł lub stanu, np. zajęty miesiąc albo pełna obsada |
| `422` | Błędne dane wejściowe lub parametry |
| `429` | Limit prób operacji uwierzytelniania |
| `500` | Nieoczekiwany błąd serwera |
| `503` | Brak gotowości bazy albo konfiguracji uwierzytelniania |

Błędy używają `application/problem+json`, np. `403 Forbidden`:

```json
{"type":"about:blank","title":"Odmowa dostępu","status":403,"detail":"Brak uprawnienia."}
```

## Uruchomienie lokalne

Opisany wariant uruchamia PostgreSQL w Docker Compose, backend na hoście i frontend przez Vite. Backend i frontend uruchom w **osobnych terminalach**.

### Wymagania wstępne

- Python 3.12 i `uv` do obsługi backendu.
- Docker z Compose do uruchomienia PostgreSQL. Obraz w `backend/compose.yaml` to PostgreSQL 16.15. Można użyć własnej lokalnej bazy, podając odpowiednie adresy połączenia.
- Node.js 22 i npm do obsługi frontendu.

Sklonuj projekt i przejdź do jego katalogu:

```sh
git clone https://github.com/KacperPolarczyk/DreamPlanner.git
cd DreamPlanner
```

### Uruchomienie backendu

W pierwszym terminalu wykonaj poniższe kroki.

1. Przejdź do `backend/`, skopiuj szablon `.env` i wygeneruj klucz JWT:

   ```sh
   cd backend
   cp .env.example .env
   openssl rand -base64 32
   ```

   W `backend/.env` ustaw trzy różne lokalne hasła, dopasuj je w `DATABASE_URL` i `MIGRATION_DATABASE_URL`, a wygenerowany klucz wpisz jako `JWT_SIGNING_KEY_BASE64`. Zachowaj `http://localhost:5173` w `CORS_ORIGINS`. Nie dodawaj `.env` do repozytorium. Przy istniejącym wolumenie PostgreSQL zmiana wartości w `.env` nie zmienia haseł już utworzonych ról.

2. Zainstaluj zależności, uruchom bazę i wykonaj migracje:

   ```sh
   uv sync
   docker compose up -d --wait postgres
   uv run alembic upgrade head
   ```

3. Przy pierwszym uruchomieniu utwórz administratora - polecenie poprosi o hasło w terminalu:

   ```sh
   uv run python -m src.users.bootstrap_admin --email admin@example.com --full-name "Anna Nowak"
   ```

4. Uruchom API i pozostaw ten terminal otwarty:

   ```sh
   uv run uvicorn src.main:app --host 127.0.0.1 --port 8000 --workers 1 --no-proxy-headers
   ```

   Migracje nie uruchamiają się automatycznie przy starcie API.

### Uruchomienie frontendu

W drugim terminalu, z katalogu głównego projektu:

1. Przejdź do `frontend/` i skopiuj szablon konfiguracji:

   ```sh
   cd frontend
   cp .env.example .env.local
   ```

   W `frontend/.env.local` ustaw `VITE_API_BASE_URL=http://127.0.0.1:8000/api/v1`. Zmienne `VITE_` są wbudowywane w frontend, więc nie umieszczaj w nich sekretów. Adres frontendu musi być dozwolony przez backendowe `CORS_ORIGINS`.

2. Zainstaluj zależności i uruchom serwer Vite:

   ```sh
   npm ci
   npm run dev
   ```

### Adresy aplikacji

| Usługa | Adres lokalny |
| --- | --- |
| Frontend | `http://localhost:5173` |
| Backend API | `http://127.0.0.1:8000` |
| Swagger UI | `http://127.0.0.1:8000/docs` |
| OpenAPI JSON | `http://127.0.0.1:8000/openapi.json` |

Szczegółowe warianty uruchomienia backendu opisuje [backend/README.md](backend/README.md). Więcej o interfejsie i Vite: [frontend/README.md](frontend/README.md).

## Testowanie

Z katalogu `backend/`:

```sh
uv run pytest -m 'not integration'
uv run ruff check .
uv run ruff format --check .
```

`uv run pytest` obejmuje także testy `integration`, wymagające osobnej testowej bazy PostgreSQL. Z katalogu `frontend/` dostępne są `npm run lint` oraz `npm run build` (TypeScript i build Vite). `package.json` nie definiuje obecnie skryptu testów frontendu.

## CI/CD

Workflow [backend Azure](.github/workflows/backend-azure.yml) na pull requestach do `main` i po zmianach backendu na `main` wykonuje Ruff, kontrolę formatowania i testy bez grupy `integration`. Po udanych kontrolach na `main` publikuje obraz w Azure Container Registry, uruchamia migracje przed wdrożeniem, aktualizuje backend w App Service i sprawdza `/api/v1/health/ready`. Workflow [frontend Azure](.github/workflows/frontend-azure.yml) reaguje na zmiany frontendu na `main`: buduje obraz z `npm run build`, wysyła go do rejestru i aktualizuje frontend w App Service. Oba workflow można uruchomić ręcznie na `main` i używają GitHub OIDC. Zmiana samego głównego README nie uruchamia tych workflow.

## Bezpieczeństwo i hardening

### Reguły zaporowe

| Warstwa | Kierunek | Port | Źródło / Cel | Akcja | Opis |
|---|---|---|---|---|---|
| Web (Frontend App Service) | Inbound | 443 (HTTPS) | Internet (0.0.0.0/0) | Allow | Dostęp użytkowników, certyfikat Azure `*.azurewebsites.net` |
| Web (Frontend App Service) | Inbound | 80 (HTTP) | Internet (0.0.0.0/0) | Redirect 301 → 443 | Włączone HTTPS Only |
| Web (SPA w przeglądarce) | Outbound | 443 | Publiczne API backendu | HTTPS | Żądania wysyła przeglądarka, nie serwer nginx |
| App (Backend App Service) | Inbound | 443/TCP (HTTPS) | Przeglądarka użytkownika → publiczne API backendu | Allow | Publiczny dostęp do API, TLS kończy Azure App Service. Ruch nie jest ograniczony do podsieci frontendu. |
| App (Backend App Service) | Inbound | 80/TCP (HTTP) | Klient HTTP → publiczny adres backendu | Redirect 301 → 443 | `HTTPS Only` przekierowuje na HTTPS przed obsługą żądania przez kontener. |
| App (kontener FastAPI) | Wewnętrzny | 8000/TCP (HTTP) | Azure App Service → kontener Uvicorn | Przekazanie przez platformę | Wewnętrzna komunikacja z aplikacją FastAPI po terminacji TLS w Azure App Service. Port niedostępny bezpośrednio z Internetu. |
| App (Backend) | Outbound | 5432/TCP (PostgreSQL) | Backend przez `snet-backend` → PostgreSQL Private Endpoint | Allow | Prywatne połączenie SQL; serwer PostgreSQL wymusza szyfrowanie. |
| Data (PostgreSQL / Private Endpoint) | Inbound | 5432/TCP | `snet-backend` — `10.13.2.0/24` → `10.13.3.0/24` | Allow | Backend i aplikacja migracyjna; TLS `verify-full` |
| Data (PostgreSQL) | Inbound | 5432/TCP | Internet | Deny | Public Access wyłączony; brak publicznych reguł zapory |
| Data (Private Endpoint) | Inbound | Wszystkie | Pozostały ruch VNet | Deny | NSG `nsg-database`, priorytet 200 |
| Data (Private Endpoint) | Outbound | Odpowiedzi istniejących połączeń | Backend / aplikacja migracyjna | Stateful | NSG dopuszcza odpowiedzi na dozwolone połączenia; PE nie jest hostem aplikacyjnym |

### Izolacja bazy i migracje

Baza korzysta wyłącznie z Private Endpoint. Migracje i backend mają dostęp
z `snet-backend`; publiczny wyjątek DBA został usunięty.
Konfiguracja prywatnego dostępu oraz procedura przełączenia:
[prywatne migracje](database/private-migrations.md). Aplikacja migracyjna używa
tej samej podsieci integracyjnej co backend i oddzielnej tożsamości z odczytem
wyłącznie sekretu migracyjnego. Runner GitHub steruje zadaniem przez HTTPS,
bez bezpośredniego połączenia SQL i bez odczytywania hasła bazy.

Publiczne API nadal obsługuje przeglądarki bezpośrednio. CORS nie zastępuje
reguł dostępu sieciowego; ograniczenie API wyłącznie do warstwy web wymaga
wcześniejszego przygotowania proxy lub innej warstwy pośredniej. NSG podsieci
integracyjnej App Service nie ogranicza jego publicznego wejścia HTTPS.

### Hardening warstwy Web (frontend)

- Wymuszone HTTPS: przekierowanie HTTP → HTTPS (301), certyfikat TLS zarządzany przez Azure.
- Frontend komunikuje się z API wyłącznie przez HTTPS (`VITE_API_BASE_URL`).
- Własna konfiguracja nginx (`frontend/nginx.conf`):
  - `server_tokens off` – ukrycie wersji serwera,
  - `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`,
  - fallback SPA (`try_files ... /index.html`).

Weryfikacja:
```bash
curl -I http://app-dreamplanner-frontend-77076.azurewebsites.net   # 301 → https
curl -I https://app-dreamplanner-frontend-77076.azurewebsites.net  # 200 + nagłówki bezpieczeństwa
```

## Monitoring i FinOps

### Alert budżetowy (FinOps)

Budżet `budget-dreamplanner-monthly` obejmuje grupę `rg-dreamplanner-dev` i wynosi **100 EUR miesięcznie** (waluta rozliczeniowa subskrypcji). Aktywny próg kosztów rzeczywistych:

| Próg | Kwota | Powiadomienie |
|---|---|---|
| 80% | 80 EUR | E-mail do czterech skonfigurowanych członków zespołu |

Lista adresatów jest przekazywana przez lokalną zmienną Terraform `budget_contact_emails`; nie zapisujemy adresów w repozytorium. Alert informuje o kosztach, nie wyłącza zasobów i nie stanowi limitu wydatków. Koszty i powiadomienia mogą pojawiać się z opóźnieniem. Miesięczny budżet jest niezależny od pozostałego kredytu Azure for Students.

### Healthcheck

| Endpoint | Opis |
|---|---|
| `GET /api/v1/health` | Stan procesu API, bez zapytania do bazy |
| `GET /api/v1/health/ready` | Nowe połączenie z PostgreSQL i odczytowe `SELECT 1` |

Poprawna odpowiedź to HTTP 200 i `{"status":"ok"}`. Niedostępna baza powoduje HTTP 503. App Service Health Check backendu wskazuje `/api/v1/health/ready`; konfigurację odtwarza [skrypt administracyjny](scripts/configure-observability.sh). Frontend również odpytuje ten endpoint i wyświetla wskaźnik stanu API (`ApiStatus`).

### Logi i telemetria

Wspólny workspace `log-dreamplanner-dev-77076` w Poland Central zbiera:

- logi PostgreSQL (`PostgreSQLLogs`, tabela `PGSQLServerLogs`),
- stdout/stderr aplikacji (`AppServiceConsoleLogs`) oraz żądania HTTP (`AppServiceHTTPLogs`),
- metryki bazy, aplikacji i współdzielonego planu (`AzureMetrics`),
- telemetrię przeglądarki z workspace-based Application Insights `appi-dreamplanner-dev-77076`.

Frontend używa `@microsoft/applicationinsights-web` (`frontend/src/telemetry.ts`): odsłony, błędy JavaScript i wywołania REST. Connection string trafia do builda przez sekret GitHub `APPINSIGHTS_CONNECTION_STRING` jako `VITE_APPINSIGHTS_CONNECTION_STRING`. Zmiana sekretu wymaga ponownego uruchomienia workflow frontendu. Bez niego telemetria jest wyłączona. Connection string klienta jest widoczny w wynikowym JavaScript i służy do wysyłania telemetrii, nie do odczytu zasobów Azure. Backend wysyła logi przez Diagnostic settings; samo utworzenie Application Insights nie dodaje instrumentacji SDK do API.

Retencja workspace wynosi 30 dni, a dzienny limit danych workspace i Application Insights 0,1 GB. Limit jest zabezpieczeniem na wypadek wzrostu ruchu, może zostać przekroczony podczas przetwarzania danych i po osiągnięciu zatrzymuje zbieranie części telemetrii do resetu. Nie gwarantuje maksymalnej kwoty faktury. Włączone są wybrane kategorie logów, bez Query Store i pełnego logowania treści zapytań SQL.

### Dashboard

W Azure Monitor → Workbooks otwórz **DreamPlanner — monitoring**. Dashboard obejmuje ostatnią godzinę:

- liczbę odpowiedzi API według klas statusu HTTP,
- średni czas odpowiedzi API w milisekundach,
- CPU i RAM współdzielonego planu App Service w procentach,
- CPU i RAM PostgreSQL w procentach.

CPU/RAM planu obejmują frontend, backend i okresowo migracje; te dwa wykresy pobierają dane bezpośrednio z Azure Metrics. Pozostałe korzystają z Log Analytics. Dane monitoringu mają opóźnienie; pusty wykres nie oznacza zerowego zużycia. Szczegóły wdrożenia, zapytania KQL i weryfikacja: [Monitoring i koszty](docs/monitoring.md).

## Testy integracyjne API i PostgreSQL

Workflow `database-ci.yml` uruchamia migracje i testy na jednorazowym PostgreSQL 16.
Każdy moduł ma oddzielną bazę; role migracji i aplikacji mają rozdzielone uprawnienia.
Moduł `test_http_database_postgres.py` sprawdza pełną ścieżkę logowania i zapisu
HTTP → baza: statusy/nagłówki, odczyt zatwierdzonych danych z nowego połączenia,
konflikty unikalności, odmowę zapisu bez uprawnień i unieważnienie sesji.

[Instrukcja lokalnego uruchomienia i zakres testów](database/ci.md).
Runner kończy się błędem także przy pominięciu testów. Wyniki dostępne są w Summary
jobu **PostgreSQL - migrations and integration tests** oraz artefakcie
`postgres-test-results` (JUnit XML, `summary.json`, `summary.md`; retencja 14 dni).
Nie są to testy produkcyjnej bazy Azure; środowisko wdrożone weryfikuje osobny test
Playwright opisany poniżej.

## Testy E2E

Testy end-to-end interfejsu użytkownika napisane w **Playwright** (`frontend/e2e/`). Uruchamiają się na środowisku produkcyjnym w Azure.

### Scenariusz `positions.spec.ts` – kluczowa ścieżka administratora
1. Otwarcie aplikacji i logowanie kontem administratora.
2. Przejście do zakładki **Stanowiska**.
3. Dodanie stanowiska o unikalnej nazwie `E2E-<timestamp>` (formularz: input + submit).
4. Asercje: komunikat „Dodano stanowisko.” oraz nowy wiersz na liście ze statusem **Aktywne**.
5. Sprzątanie: dezaktywacja rekordu testowego (akceptacja okna potwierdzenia) i asercja statusu **Nieaktywne**.

Selektory oparte są na etykietach i rolach (`getByLabel`, `getByRole`), więc testy są odporne na zmiany stylów CSS.

### Uruchomienie lokalne
```bash
cd frontend
npm ci
npx playwright install chromium

export LIVE_APP_URL=https://app-dreamplanner-frontend-77076.azurewebsites.net
export E2E_USER='<email konta testowego>'
read -rsp "Hasło: " E2E_PASSWORD; echo
export E2E_PASSWORD

npx playwright test            # tryb headless
npx playwright test --headed   # z widoczną przeglądarką
npx playwright show-report     # raport HTML
```
Bez `E2E_USER` / `E2E_PASSWORD` test jest pomijany (skipped) zamiast kończyć się błędem.

### Testy w CI/CD (GitHub Actions)
Job **E2E tests (Playwright)** w workflow `frontend-azure.yml`:
- uruchamia się **po udanym deployu** frontendu (`needs:`), więc testuje faktycznie wdrożoną wersję,
- działa w trybie **headless** (Chromium),
- dane logowania pobiera z sekretów repozytorium `E2E_USER` i `E2E_PASSWORD`.

### Interpretacja wyników i artefakty
| Wynik | Znaczenie |
|---|---|
| `passed` | Kluczowa ścieżka użytkownika działa na produkcji |
| `failed` | Błąd – sprawdź artefakt `playwright-failures` |
| `skipped` | Brak sekretów `E2E_USER` / `E2E_PASSWORD` |

Artefakty przebiegu (Actions → przebieg → Summary → **Artifacts**):
- `playwright-report`: raport HTML, zapisywany zawsze,
- `playwright-failures`: zrzuty ekranu, nagrania wideo i trace, zapisywane **tylko przy błędzie** (`if: failure()`).

Trace otwiera się poleceniem `npx playwright show-trace <plik>.zip` albo na https://trace.playwright.dev.
