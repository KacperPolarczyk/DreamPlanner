# Referencja REST API DreamPlanner

Zestawienie zweryfikowano 05.12.2026 na podstawie OpenAPI wygenerowanego z kodu
backendu na commicie `0670a74`. Obejmuje wszystkie 49 operacji. Po zmianie API
należy ponownie porównać zestawienie ze schematem. [Swagger produkcyjny](https://app-dreamplanner-backend-77076-ckceebf7f3gkg3fz.polandcentral-01.azurewebsites.net/docs)
udostępnia pełne typy, limity, parametry opcjonalne i przykładowe odpowiedzi.

Wszystkie ścieżki poniżej zawierają prefiks `/api/v1`. Parametry ścieżki są
wymagane. Przy JSON ustaw `Content-Type: application/json`. `Bearer` oznacza
ważny JWT i aktywną sesję. Uprawnienia z tabel przeglądowych README uzupełniają
OpenAPI o role biznesowe. Nagłówek `Origin` jest kontrolowany dla logowania,
odświeżania, wylogowania i operacji aktywacji; token aktywacji/reaktywacji
nie jest tokenem Bearer. Parametry `limit`, `offset`, `sort` i filtry są
opcjonalne tam, gdzie definiuje je OpenAPI; ich dozwolone wartości wskazuje Swagger.

| Metoda | Endpoint | Dostęp | Wymagane dane | Sukces | Błędy w OpenAPI |
| --- | --- | --- | --- | --- | --- |
| `POST` | `/api/v1/auth/sessions` | Publiczny; dozwolony `Origin` | JSON: `email`, `password` | `200` | `400`, `401`, `403`, `422`, `429`, `500`, `503` |
| `DELETE` | `/api/v1/auth/sessions` | Zalogowany; dozwolony `Origin` | brak body / parametrów wymaganych | `204` | `401`, `403`, `500`, `503` |
| `POST` | `/api/v1/auth/sessions/current/refresh` | Refresh cookie; dozwolony `Origin` | brak body / parametrów wymaganych | `200` | `401`, `403`, `429`, `500`, `503` |
| `DELETE` | `/api/v1/auth/sessions/current` | Zalogowany; dozwolony `Origin` | brak body / parametrów wymaganych | `204` | `401`, `403`, `500`, `503` |
| `POST` | `/api/v1/auth/activations` | Publiczny; kod aktywacyjny | JSON: `token`, `new_password` | `204` | `400`, `401`, `403`, `422`, `429`, `500` |
| `POST` | `/api/v1/auth/reactivations` | Publiczny; kod reaktywacji | JSON: `token`, `new_password` | `204` | `400`, `401`, `403`, `422`, `429`, `500` |
| `GET` | `/api/v1/health` | Publiczny | brak body / parametrów wymaganych | `200` | `500` |
| `GET` | `/api/v1/health/ready` | Publiczny | brak body / parametrów wymaganych | `200` | `500`, `503` |
| `POST` | `/api/v1/positions` | `admin` | JSON: `name` | `201` | `400`, `401`, `403`, `409`, `422`, `500`, `503` |
| `GET` | `/api/v1/positions` | `admin`, `manager` | brak body / parametrów wymaganych | `200` | `401`, `403`, `422`, `500`, `503` |
| `GET` | `/api/v1/positions/{position_id}` | `admin`, `manager` | `position_id` (path) | `200` | `401`, `403`, `404`, `422`, `500`, `503` |
| `PATCH` | `/api/v1/positions/{position_id}` | `admin` | `position_id` (path); JSON: `name` | `200` | `400`, `401`, `403`, `404`, `409`, `422`, `500`, `503` |
| `POST` | `/api/v1/positions/{position_id}/deactivation` | `admin` | `position_id` (path) | `200` | `401`, `403`, `404`, `422`, `500`, `503` |
| `POST` | `/api/v1/positions/{position_id}/reactivation` | `admin` | `position_id` (path) | `200` | `401`, `403`, `404`, `422`, `500`, `503` |
| `GET` | `/api/v1/schedules/{schedule_id}/shift-requirements` | `admin`, `manager` | `schedule_id` (path) | `200` | `401`, `403`, `404`, `422`, `500`, `503` |
| `POST` | `/api/v1/schedules/{schedule_id}/shift-requirements` | `manager` | `schedule_id` (path); JSON: `position_id`, `work_date`, `start_time`, `end_time`, `required_workers` | `201` | `400`, `401`, `403`, `404`, `409`, `422`, `500`, `503` |
| `GET` | `/api/v1/schedules/{schedule_id}/shift-requirements/{requirement_id}` | `admin`, `manager` | `schedule_id` (path); `requirement_id` (path) | `200` | `401`, `403`, `404`, `422`, `500`, `503` |
| `PATCH` | `/api/v1/schedules/{schedule_id}/shift-requirements/{requirement_id}` | `manager` | `schedule_id` (path); `requirement_id` (path); JSON: pola opcjonalne | `200` | `400`, `401`, `403`, `404`, `409`, `422`, `500`, `503` |
| `DELETE` | `/api/v1/schedules/{schedule_id}/shift-requirements/{requirement_id}` | `manager` | `schedule_id` (path); `requirement_id` (path) | `204` | `401`, `403`, `404`, `409`, `422`, `500`, `503` |
| `POST` | `/api/v1/schedules` | `manager` | JSON: `year`, `month` | `201` | `400`, `401`, `403`, `409`, `422`, `500`, `503` |
| `GET` | `/api/v1/schedules` | `admin`, `manager` | brak body / parametrów wymaganych | `200` | `401`, `403`, `422`, `500`, `503` |
| `GET` | `/api/v1/schedules/{schedule_id}` | `admin`, `manager` | `schedule_id` (path) | `200` | `401`, `403`, `404`, `422`, `500`, `503` |
| `DELETE` | `/api/v1/schedules/{schedule_id}` | `admin`, `manager` | `schedule_id` (path) | `204` | `401`, `403`, `404`, `422`, `500`, `503` |
| `POST` | `/api/v1/schedules/{schedule_id}/collection-opening` | `manager` | `schedule_id` (path) | `200` | `401`, `403`, `404`, `409`, `422`, `500`, `503` |
| `POST` | `/api/v1/schedules/{schedule_id}/collection-closing` | `manager` | `schedule_id` (path) | `200` | `401`, `403`, `404`, `409`, `422`, `500`, `503` |
| `POST` | `/api/v1/schedules/{schedule_id}/closing` | `manager` | `schedule_id` (path) | `200` | `401`, `403`, `404`, `409`, `422`, `500`, `503` |
| `POST` | `/api/v1/schedules/{schedule_id}/publication` | `manager` | `schedule_id` (path) | `200` | `401`, `403`, `404`, `409`, `422`, `500`, `503` |
| `GET` | `/api/v1/me/schedules` | `employee` | brak body / parametrów wymaganych | `200` | `401`, `403`, `422`, `500`, `503` |
| `GET` | `/api/v1/schedules/{schedule_id}/availability-submissions` | `admin`, `manager`; `employee` tylko własne | `schedule_id` (path) | `200` | `401`, `403`, `404`, `422`, `500`, `503` |
| `POST` | `/api/v1/schedules/{schedule_id}/availability-submissions` | `employee` | `schedule_id` (path); JSON: `entries` | `201` | `400`, `401`, `403`, `404`, `409`, `422`, `500`, `503` |
| `GET` | `/api/v1/schedules/{schedule_id}/availability-submissions/{submission_id}` | `admin`, `manager`; `employee` tylko własne | `schedule_id` (path); `submission_id` (path) | `200` | `401`, `403`, `404`, `422`, `500`, `503` |
| `PATCH` | `/api/v1/schedules/{schedule_id}/availability-submissions/{submission_id}` | `employee`, tylko własne | `schedule_id` (path); `submission_id` (path); JSON: pola opcjonalne | `200` | `400`, `401`, `403`, `404`, `409`, `422`, `500`, `503` |
| `DELETE` | `/api/v1/schedules/{schedule_id}/availability-submissions/{submission_id}` | `employee` | `schedule_id` (path); `submission_id` (path) | `204` | `401`, `403`, `404`, `409`, `422`, `500`, `503` |
| `GET` | `/api/v1/schedules/{schedule_id}/shift-assignments` | `admin`, `manager` | `schedule_id` (path) | `200` | `401`, `403`, `404`, `422`, `500`, `503` |
| `POST` | `/api/v1/schedules/{schedule_id}/shift-assignments` | `manager` | `schedule_id` (path); JSON: `shift_requirement_id`, `user_id` | `201` | `400`, `401`, `403`, `404`, `409`, `422`, `500`, `503` |
| `GET` | `/api/v1/schedules/{schedule_id}/shift-assignments/{assignment_id}` | `admin`, `manager` | `schedule_id` (path); `assignment_id` (path) | `200` | `401`, `403`, `404`, `422`, `500`, `503` |
| `DELETE` | `/api/v1/schedules/{schedule_id}/shift-assignments/{assignment_id}` | `manager` | `schedule_id` (path); `assignment_id` (path) | `204` | `401`, `403`, `404`, `409`, `422`, `500`, `503` |
| `GET` | `/api/v1/me/shifts` | `employee` | brak body / parametrów wymaganych | `200` | `401`, `403`, `422`, `500`, `503` |
| `GET` | `/api/v1/me/shifts/{assignment_id}` | `employee` | `assignment_id` (path) | `200` | `401`, `403`, `404`, `422`, `500`, `503` |
| `GET` | `/api/v1/users/me` | Zalogowany | brak body / parametrów wymaganych | `200` | `401`, `500`, `503` |
| `POST` | `/api/v1/users/me/password-change` | Zalogowany | JSON: `current_password`, `new_password` | `204` | `400`, `401`, `403`, `422`, `429`, `500`, `503` |
| `GET` | `/api/v1/users` | `admin` | brak body / parametrów wymaganych | `200` | `401`, `403`, `422`, `500`, `503` |
| `POST` | `/api/v1/users` | `admin` | JSON: `email`, `full_name`, `role` | `201` | `400`, `401`, `403`, `409`, `422`, `500`, `503` |
| `GET` | `/api/v1/users/{user_id}` | `admin` | `user_id` (path) | `200` | `401`, `403`, `404`, `422`, `500`, `503` |
| `PUT` | `/api/v1/users/{user_id}/role` | `admin` | `user_id` (path); JSON: `role` | `200` | `400`, `401`, `403`, `404`, `409`, `422`, `500`, `503` |
| `POST` | `/api/v1/users/{user_id}/deactivation` | `admin` | `user_id` (path) | `200` | `401`, `403`, `404`, `409`, `422`, `500`, `503` |
| `POST` | `/api/v1/users/{user_id}/reactivation` | `admin` | `user_id` (path) | `200` | `401`, `403`, `404`, `409`, `422`, `500`, `503` |
| `POST` | `/api/v1/users/{user_id}/activation-tokens` | `admin` | `user_id` (path) | `200` | `401`, `403`, `404`, `409`, `422`, `500`, `503` |
| `GET` | `/api/v1/employees` | `admin`, `manager` | brak body / parametrów wymaganych | `200` | `401`, `403`, `422`, `500`, `503` |

## Interpretacja statusów i walidacji

Kody dotyczą kontraktu deklarowanego przez backend. Nie są wynikiem wykonania
każdej operacji na produkcji. Błędy serwera i autoryzacji mają postać
`application/problem+json`; `422` może zawierać tablicę `errors`. `204` nie
zawiera JSON. Odpowiedzi `401` wymagają poprawnego uwierzytelnienia, `403`
oznacza odmowę dostępu/Origin, `409` konflikt reguł lub stanu. HTTP 500/503
nie powinny ujawniać sekretów ani szczegółów SQL. Pełne przykłady i znaczenie
statusów są w [README](../README.md#przykładowe-json-i-kody-odpowiedzi).

Pola zagnieżdżone, np. elementy `entries` w dyspozycyjności, wymagają także
pól określonych przez odpowiedni schemat Swagger. Zestawienie pokazuje pola
wymagane najwyższego poziomu, nie zastępuje całego schematu JSON.
