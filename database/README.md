# PostgreSQL i instrukcja DBA DreamPlanner

Warstwa danych przechowuje konta, sesje, grafiki, dyspozycyjność i przydziały.
Model opisuje [data-model.md](data-model.md), a `schema.sql` jest referencyjnym
schematem. Struktury używane przez backend wdrażają migracje Alembic z
`backend/alembic/versions`; nie uruchamiaj referencyjnego SQL na tej samej bazie
po migracji początkowej.

## Konta SQL i role biznesowe

| Konto | Zastosowanie | Uprawnienia i sekret |
| --- | --- | --- |
| `dreamplanner_admin` | Administracja Azure PostgreSQL | Konto DBA; sekret `database-url-admin`, nie jest kontem aplikacji |
| `dreamplanner_migrator` | Migracje w Azure | DDL i własność struktur; sekret `database-url-migration` |
| `dreamplanner_migration` | Migracje lokalnego Compose i testów | Lokalny odpowiednik konta migracyjnego, inna nazwa niż w Azure |
| `dreamplanner_app` | Zwykła praca API | Odczyt i zapis DML oraz sekwencje; bez administracji rolami i bez DDL; sekret `database-url-app` w Azure |

Role `admin`, `manager` i `employee` należą do modelu aplikacji. Nie są kontami
logowania PostgreSQL. Frontend nie otrzymuje connection stringa SQL ani uprawnień
do Key Vault.

## Szybki start lokalnej bazy

Wymagania: działający Docker z Compose, Python 3.12 i `uv`. Poniższe polecenia
zakładają Bash, np. WSL lub Git Bash na Windows. Frontend uruchamia się osobno,
zgodnie z [główną instrukcją](../README.md#uruchomienie-frontendu).

1. Z katalogu repozytorium przejdź do backendu i skopiuj szablon:

   ```bash
   cd backend
   cp .env.example .env
   ```

2. W `.env` wpisz trzy różne lokalne hasła do `POSTGRES_SUPERUSER_PASSWORD`,
   `POSTGRES_APP_PASSWORD` i `POSTGRES_MIGRATION_PASSWORD`. Dopasuj hasła w
   `DATABASE_URL` oraz `MIGRATION_DATABASE_URL`; znaki specjalne w URI wymagają
   kodowania procentowego. Wygeneruj `JWT_SIGNING_KEY_BASE64` przez
   `openssl rand -base64 32` i wpisz go do lokalnego pliku. Zachowaj lokalne
   `CORS_ORIGINS` i `ENVIRONMENT=local`. Wartości pozostają poza Git.

3. Uruchom PostgreSQL 16, zainstaluj zależności i wykonaj migracje:

   ```bash
   uv sync --frozen --python 3.12
   docker compose up -d --wait postgres
   uv run --no-sync alembic upgrade head
   uv run --no-sync alembic current
   ```

   Compose inicjalizuje konta i default privileges przez `docker/init-roles.sh`.
   PostgreSQL jest wystawiony tylko na `127.0.0.1`. Oczekiwany head dla obecnych
   migracji to `20261023_02`; nowe zmiany należy dodawać jako kolejne rewizje.

4. W nowej bazie utwórz pierwszego administratora i uruchom API:

   ```bash
   uv run --no-sync python -m src.users.bootstrap_admin \
     --email admin@example.com --full-name "Administrator lokalny"
   uv run --no-sync uvicorn src.main:app --host 127.0.0.1 --port 8000 \
     --workers 1 --no-proxy-headers
   ```

   Hasło administratora podaje się interaktywnie. Swagger działa pod
   `http://127.0.0.1:8000/docs`, a gotowość bazy pod
   `http://127.0.0.1:8000/api/v1/health/ready`.

Zmiana haseł w `.env` nie zmienia istniejących kont w już zainicjalizowanym
wolumenie. Nie usuwaj wolumenu z danymi w celu samego restartu. Do zatrzymania
lokalnego stosu użyj `docker compose down`, bez `--volumes`.

## Baza i migracje w Azure

PostgreSQL korzysta z Private Endpoint i prywatnego DNS. Backend oraz aplikacja
`app-dreamplanner-migrations-77076` mają integrację wychodzącą z `snet-backend`.
W Terraform `public_network_access_enabled=false`; rzeczywisty stan sprawdzaj
odczytem Azure. Laptop bez połączenia z VNet nie ma bezpośredniego dostępu SQL.

Pipeline buduje obraz oznaczony SHA, uruchamia go w aplikacji migracyjnej i
weryfikuje identyfikator wykonania, SHA oraz sukces migracji. Dopiero wtedy
wdraża backend. Runner GitHub nie łączy się z bazą i nie pobiera hasła SQL.
Szczegóły: [prywatne migracje](private-migrations.md) i
[reguły sieci](network-requirements.md).

Systemowa tożsamość migracyjnego App Service ma odczyt tylko
`database-url-migration`. Backend używa systemowej tożsamości i odwołania do
`database-url-app`. Obecna definicja `backend_system_secrets` przyznaje backendowi
rolę Key Vault Secrets User na poziomie całego vaulta, a nie pojedynczego sekretu;
nie należy opisywać tego grantu jako ograniczonego do jednego sekretu. Tożsamość
CI ma uprawnienia do wdrażania aplikacji migracyjnej, co pośrednio umożliwia
uruchomienie kodu z kontem migracyjnym. Zmiany workflow podlegają kontroli PR.

## Weryfikacja bez ujawniania sekretów

- `GET /api/v1/health` sprawdza proces; `GET /api/v1/health/ready` wykonuje nowe
  połączenie z PostgreSQL i odczytowe `SELECT 1`. HTTP 200 readiness nie zastępuje
  testu wszystkich operacji zapisu.
- [Database CI](ci.md) używa jednorazowego PostgreSQL 16, oddzielnych baz i kont
  bez uprawnień administratora dla API. Weryfikuje migracje, trwałość HTTP → SQL,
  ograniczenia i odmowę DDL. Pominięte testy nie są zaliczeniem.
- `check_connection.py` wykonuje zapis i odczyt na własnej tabeli tymczasowej,
  sprawdza TLS i odmowę DDL, po czym usuwa tę tabelę. Uruchamiaj go wyłącznie
  z autoryzowanego hosta z prywatną trasą do bazy i świadomie wybranym vaultem.
  Nie stosuj go jako samego odczytu stanu.
- Publiczne błędy API nie powinny zawierać connection stringów, haseł ani SQL.
  Nie umieszczaj wartości sekretów, tokenów i kodów aktywacyjnych w zrzutach.

## Konfiguracja i źródła

Szablony to `database/.env.example`, `backend/.env.example` i
`frontend/.env.example`. Rzeczywiste `.env`, `*.tfvars`, stan i plany Terraform
są wykluczone przez `.gitignore`. Stan może zawierać sekrety mimo oznaczenia
zmiennych jako `sensitive`.

Pełny `terraform apply` wymaga przeglądu planu i stanu: konfiguracja nadal zawiera
historyczną deklarację usuniętej tożsamości użytkownika backendu. Bieżące
aplikacje używają tożsamości systemowych; nie odtwarzaj starej tożsamości tylko
dlatego, że pojawiła się w planie.

Pozostałe instrukcje: [Terraform](../terraform/README.md),
[monitoring i koszty](../docs/monitoring.md),
[procedura wydania](../docs/release.md),
[pełna referencja API](../docs/api-reference.md).
