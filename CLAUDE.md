# CLAUDE.md — progetto_auth

## Panoramica

Sistema fullstack dimostrativo di autenticazione centralizzata multi-applicazione.
Obiettivo: mostrare un'architettura OAuth2+PKCE con Auth SDK estraibile come pacchetto npm,
senza dipendere da Auth.js/NextAuth.js.

---

## Architettura

```
┌─────────────────────────────────────────────────────────────────┐
│  Docker Network: auth-network                                   │
│  ┌─────────────┐    ┌──────────────┐    ┌──────────────┐      │
│  │ Keycloak    │◄──►│ Auth Service │◄──►│ Keycloak DB  │      │
│  │ :8080       │    │ FastAPI :8000│    │ PostgreSQL   │      │
│  └─────────────┘    └──────────────┘    └──────────────┘      │
└─────────────────────────────────────────────────────────────────┘
                              │ Docker Bridge
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│  Docker Network: app-network                                    │
│  ┌─────────────┐    ┌──────────────┐    ┌──────────────┐      │
│  │ Next.js 14  │◄──►│ App Service  │◄──►│ App DB       │      │
│  │ :3000       │    │ FastAPI :8001│    │ PostgreSQL   │      │
│  └─────────────┘    └──────────────┘    └──────────────┘      │
└─────────────────────────────────────────────────────────────────┘
```

---

## Stack Tecnologico

| Livello          | Tecnologia                       | Versione     |
| ---------------- | -------------------------------- | ------------ |
| **Frontend**     | Next.js 14 (App Router)          | 14.2+        |
|                  | TypeScript (strict mode)         | 5.4+         |
|                  | Material UI                      | 5.15+        |
|                  | React Hook Form                  | 7.51+        |
|                  | Zod                              | 3.23+        |
|                  | Axios                            | 1.7+         |
|                  | MUI X Date Pickers               | 7.0+         |
|                  | TanStack Query                   | 5.10+        |
|                  | Day.js                           | 1.11+        |
| **Auth Service** | FastAPI                          | 0.111        |
| **App Service**  | FastAPI + SQLAlchemy + Alembic   | 0.111 / 2.0  |
| **IdP**          | Keycloak (Quarkus distribution)  | 25.0         |
| **Database**     | PostgreSQL                       | 16           |

---

## Decisioni Architetturali Chiave (NON modificabili)

- **NO Auth.js / NextAuth.js** — usare esclusivamente il custom Auth SDK.
- **Pattern BFF** — le Next.js API Routes fungono da proxy verso i backend.
- **OAuth2 + PKCE** — flusso Authorization Code con PKCE obbligatorio.
- **Token in HTTP-only cookies** — `access_token` (15 min) + `refresh_token` (7 giorni). Zero token in `localStorage` o `sessionStorage`.
- **Auth SDK a layer** — `auth-core` (vanilla TypeScript, zero framework deps) + `auth-next` (adapter Next.js, ~200 LOC).
- **Sync utenti via Webhook** — Auth Service notifica App Service sugli eventi CRUD utente.
- **TypeScript strict mode** — nessun `any`.
- **Zod** — validazione sia client che server.
- **Axios** con interceptor per auto-refresh token.
- **MUI tema custom** — primary: `#1976d2`.

---

## Backend

### Auth Service — `http://auth-service:8000`

| Metodo | Path                                      | Descrizione                              |
| ------ | ----------------------------------------- | ---------------------------------------- |
| POST   | `/api/v1/users`                           | Crea utente (registrazione + email verify) |
| GET    | `/api/v1/users/{id}`                      | Profilo utente                           |
| PUT    | `/api/v1/users/{id}`                      | Update utente                            |
| DELETE | `/api/v1/users/{id}`                      | Delete utente                            |
| POST   | `/api/v1/users/forgot-password`           | Reset password                           |
| POST   | `/api/v1/auth/validate`                   | Token introspection                      |
| POST   | `/api/v1/webhooks/keycloak-events`        | Ricezione eventi Keycloak                |

### App Service — `http://app-service:8001`

| Metodo | Path                                             | Descrizione                    |
| ------ | ------------------------------------------------ | ------------------------------ |
| GET    | `/api/v1/itineraries`                            | Lista itinerari utente         |
| POST   | `/api/v1/itineraries`                            | Crea itinerario con tappe      |
| GET    | `/api/v1/itineraries/{id}`                       | Dettaglio itinerario           |
| PUT    | `/api/v1/itineraries/{id}`                       | Update itinerario              |
| DELETE | `/api/v1/itineraries/{id}`                       | Delete itinerario              |
| POST   | `/api/v1/itineraries/{id}/stops`                 | Aggiungi tappa                 |
| PUT    | `/api/v1/itineraries/{id}/stops/{stop_id}`       | Update tappa                   |
| DELETE | `/api/v1/itineraries/{id}/stops/{stop_id}`       | Delete tappa                   |
| GET    | `/api/v1/users/me`                               | Profilo utente (read-only)     |
| POST   | `/api/v1/webhooks/users`                         | Ricezione sync utenti          |

### Keycloak — `http://keycloak:8080`

- **Realm:** `travel-app`
- **Client pubblico:** `travel-app` (PKCE abilitato, redirect → `http://localhost:3000/api/auth/callback`)
- **Client service:** `auth-service` (Admin API)
- **Ruoli:** `user`, `admin`
- **Password policy:** min 8 caratteri, 1 maiuscola, 1 numero, 1 speciale
- **Email verification:** obbligatoria per il login
- **SMTP (dev):** MailHog su `mailhog:1025`

---

## Schema Database — App Service

```sql
users (
  id           SERIAL PRIMARY KEY,
  keycloak_uuid UUID UNIQUE,
  email        TEXT,
  first_name   TEXT,
  last_name    TEXT,
  username     TEXT,
  is_active    BOOLEAN,
  created_at   TIMESTAMP,
  updated_at   TIMESTAMP
)

itineraries (
  id           SERIAL PRIMARY KEY,
  user_id      UUID,
  title        TEXT,
  description  TEXT,
  start_date   DATE,
  end_date     DATE,
  status       TEXT,   -- draft | published | archived
  created_at   TIMESTAMP,
  updated_at   TIMESTAMP
)

stops (
  id             SERIAL PRIMARY KEY,
  itinerary_id   INT REFERENCES itineraries(id),
  location_name  TEXT,
  address        TEXT,
  latitude       DECIMAL(10,8),
  longitude      DECIMAL(11,8),
  stop_date      DATE,
  stop_order     INT,
  notes          TEXT,
  created_at     TIMESTAMP,
  updated_at     TIMESTAMP
)
```

---

## Frontend — Struttura

Tutti i file frontend vanno in `frontend/src/`.

### A. Auth SDK Core — `src/lib/auth/core/`

Vanilla TypeScript, zero dipendenze da framework. Deve essere estraibile in pacchetto npm senza modifiche.

| File               | Responsabilità                                                                                   |
| ------------------ | ------------------------------------------------------------------------------------------------ |
| `pkce.ts`          | Genera `code_verifier` (128 char) + `code_challenge` (S256)                                      |
| `tokenManager.ts`  | Gestione access/refresh token, auto-refresh con buffer 1 min prima della scadenza, storage-agnostic |
| `keycloakClient.ts`| Costruisce URL login/logout, scambia code per token, chiama userinfo, refresh token              |
| `types.ts`         | Interfacce condivise: `TokenResponse`, `KeycloakConfig`, `UserInfo`                              |

Storage interface (da rispettare esattamente):
```typescript
interface TokenStorage {
  get(key: string): string | null;
  set(key: string, value: string, options?: CookieOptions): void;
  remove(key: string): void;
}
```

### B. Auth Adapter Next.js — `src/lib/auth/next/` (~200 LOC totali)

| File         | Responsabilità                                                                       |
| ------------ | ------------------------------------------------------------------------------------ |
| `adapter.ts` | Server-side: `getSession()` per Server Components, login/logout helpers              |
| `hooks.ts`   | `useAuth()` hook per Client Components, `AuthProvider` con Context                  |
| `cookies.ts` | Implementazione `TokenStorage` con `next/headers` (server) e `document.cookie` (client) |

### C. API Routes BFF — `src/app/api/`

| Route                          | Metodo         | Azione                                                                      |
| ------------------------------ | -------------- | --------------------------------------------------------------------------- |
| `/api/auth/login`              | GET            | Genera PKCE, salva `code_verifier` in cookie, redirect a Keycloak           |
| `/api/auth/callback`           | GET            | Legge `code` + `code_verifier`, scambia per token, salva cookie, redirect `/dashboard` |
| `/api/auth/refresh`            | POST           | Rinnova `access_token` con `refresh_token`                                  |
| `/api/auth/logout`             | POST           | Revoca token, cancella cookie, redirect a `/`                               |
| `/api/auth/me`                 | GET            | Chiama Auth Service `/validate` + Keycloak userinfo, restituisce profilo    |
| `/api/users`                   | POST           | Proxy registrazione → Auth Service                                          |
| `/api/users/me`                | GET/PUT        | Proxy profilo → Auth Service                                                |
| `/api/users/forgot-password`   | POST           | Proxy forgot password → Auth Service                                        |
| `/api/itineraries`             | GET/POST       | Proxy → App Service con Bearer token                                        |
| `/api/itineraries/[id]`        | GET/PUT/DELETE | Proxy → App Service con Bearer token                                        |

### D. Middleware — `src/middleware.ts`

- Protegge le route `/dashboard/*` e `/admin/*`
- Controlla il cookie `access_token`
- Se mancante o scaduto: tenta refresh, altrimenti redirect a `/login`
- Aggiunge header `x-user-id` per i Server Components

### E. Pagine

| Route                           | Tipo                 | Contenuto                                               |
| ------------------------------- | -------------------- | ------------------------------------------------------- |
| `/login`                        | Auth                 | Form login (redirect a Keycloak) + link registrazione   |
| `/register`                     | Auth                 | Form registrazione (chiama `/api/users`)                |
| `/forgot-password`              | Auth                 | Form email per reset password                           |
| `/dashboard`                    | Protetta             | Lista itinerari utente con card MUI                     |
| `/dashboard/itineraries/new`    | Protetta             | Form creazione itinerario + tappe                       |
| `/dashboard/itineraries/[id]`   | Protetta             | Dettaglio/modifica itinerario con mappa tappe           |
| `/profile`                      | Protetta             | Profilo utente (read-only, dati da sync Keycloak)       |
| `/admin`                        | Protetta (admin)     | Dashboard admin con lista utenti                        |
| `/admin/users`                  | Protetta (admin)     | Lista utenti con ricerca/filtro                         |
| `/admin/users/[id]`             | Protetta (admin)     | Dettaglio utente con possibilità di modifica/disattivazione |
| `/admin/users/new`              | Protetta (admin)     | Form creazione utente manuale                           |

### F. Componenti Principali

| Componente       | Libreria                       | Note                                                                              |
| ---------------- | ------------------------------ | --------------------------------------------------------------------------------- |
| `LoginForm`      | MUI TextField, Button          | Solo redirect a Keycloak                                                          |
| `RegisterForm`   | React Hook Form + Zod          | Validazione: email, username 3–50 char, password 8+ con maiuscola/numero/speciale |
| `ItineraryList`  | MUI Card, Grid                 | Lista con filtro per stato (draft/published/archived)                             |
| `ItineraryForm`  | RHF + Zod + MUI X DatePicker   | Titolo, date inizio/fine, descrizione                                             |
| `StopForm`       | RHF + Zod                      | Nome luogo, indirizzo, coordinate, data, ordine                                   |
| `ItineraryCard`  | MUI Card                       | Preview con numero tappe, date                                                    |
| `Navbar`         | MUI AppBar                     | Logo, nav, user avatar con menu logout; link `/admin` visibile solo per `admin`   |
| `ProtectedRoute` | HOC                            | Wrapper per route protette; `AdminRoute` per route admin-only                     |
| `UserList`       | MUI DataGrid                   | Lista utenti per admin con ricerca, paginazione                                   |
| `UserForm`       | RHF + Zod + MUI                | Form CRUD utente (admin only)                                                     |

---

## Pannello Admin

Le pagine admin (`/admin/*`) sono integrate nel frontend Next.js. La **logica** (API calls, hooks per gestione utenti) va estratta nell'SDK come parte del layer `auth-core`:

- `auth-core/adminClient.ts` — chiamate all'Auth Service Admin API (CRUD utenti)
- `auth-next/adminHooks.ts` — hooks `useUsers()`, `useUser(id)`, `useCreateUser()`, `useUpdateUser()`, `useDeleteUser()`

Il pannello admin è protetto dal middleware (ruolo `admin` da Keycloak JWT).

---

## Flusso Auth

### 1. Login
```
Utente → /api/auth/login
  → genera PKCE (code_verifier + code_challenge)
  → salva code_verifier in cookie HTTP-only
  → redirect a Keycloak /auth?response_type=code&code_challenge=xxx&...
```

### 2. Callback
```
Keycloak → /api/auth/callback?code=xxx&state=xxx
  → legge code + code_verifier dal cookie
  → POST Keycloak /token (grant_type=authorization_code)
  → riceve access_token + refresh_token + id_token
  → salva in HTTP-only cookies (secure, samesite=strict)
  → redirect a /dashboard
```

### 3. Chiamate API protette
```
Client → Next.js API Route
  → legge cookie access_token
  → inoltra ad App/Auth Service con Authorization: Bearer xxx
  → se 401 → chiama /api/auth/refresh
  → se refresh fallisce → redirect a /login
```

### 4. Logout
```
POST /api/auth/logout
  → chiama Keycloak /logout con refresh_token
  → cancella tutti i cookie
  → redirect a /
```

---

## Variabili d'Ambiente

### `frontend/.env.local` (pubbliche, usate dal browser)
```
NEXT_PUBLIC_KEYCLOAK_URL=http://localhost:8080
NEXT_PUBLIC_KEYCLOAK_REALM=travel-app
NEXT_PUBLIC_KEYCLOAK_CLIENT_ID=travel-app
```

### `frontend/.env` (server-side)
```
AUTH_SERVICE_URL=http://auth-service:8000
APP_SERVICE_URL=http://app-service:8001
```

---

## Requisiti Funzionali

- [ ] Registrazione con email verification (Keycloak → MailHog in dev)
- [ ] Login/Logout con OAuth2 + PKCE
- [ ] Password reset via email
- [ ] CRUD itinerari (titolo, descrizione, date inizio/fine, stato)
- [ ] CRUD tappe per itinerario (luogo, indirizzo, coordinate, data, ordine)
- [ ] Lista itinerari con filtro per stato
- [ ] Profilo utente (read-only, dati sincronizzati da Keycloak)
- [ ] Pannello Admin: CRUD utenti (crea, modifica, disattiva/elimina)
- [ ] Responsive design con Material UI
- [ ] Gestione errori con toast/snackbar per errori API
- [ ] Loading states con skeleton/spinner

## Requisiti Non-Funzionali

- Auth SDK `auth-core` estraibile come pacchetto npm senza modifiche
- Zero token in `localStorage` / `sessionStorage`
- TypeScript strict mode, nessun `any`
- Zod per validazione form (client e server)
- Axios con interceptor per auto-refresh token
- Componenti MUI con tema custom (`primary: #1976d2`)

---

## Documentazione (obbligatoria)

### JSDoc
Ogni funzione pubblica, hook, componente e interfaccia deve avere JSDoc completo:
- descrizione del comportamento
- `@param` con tipo e descrizione
- `@returns` con tipo e descrizione
- `@throws` per gli errori previsti
- `@example` per funzioni non ovvie

### File MD esplicativi
Creare file Markdown che correlano FE e BE per ogni flusso principale:

| File                             | Contenuto                                              |
| -------------------------------- | ------------------------------------------------------ |
| `docs/auth-flow.md`              | Diagramma e descrizione del flusso OAuth2+PKCE end-to-end |
| `docs/auth-sdk.md`               | Architettura Auth SDK, come usarlo, come estrarlo      |
| `docs/user-sync.md`              | Flusso webhook di sincronizzazione utenti tra servizi  |
| `docs/admin-panel.md`            | Funzionalità admin, ruoli, protezione route            |
| `docs/itineraries-flow.md`       | Flusso CRUD itinerari e tappe dal FE al DB             |

---

## Output Atteso

```
frontend/
  src/
    lib/auth/
      core/        # pkce.ts, tokenManager.ts, keycloakClient.ts, types.ts, adminClient.ts
      next/        # adapter.ts, hooks.ts, cookies.ts, adminHooks.ts
    app/
      api/         # auth/*, users/*, itineraries/*
      (auth)/      # login, register, forgot-password
      dashboard/   # index, itineraries/new, itineraries/[id]
      admin/       # index, users/index, users/[id], users/new
      profile/
    components/    # tutti i componenti MUI
    middleware.ts
  Dockerfile
docs/              # file MD esplicativi
docker-compose.app.yml
README.md          # istruzioni avvio completo
```

Verifica finale: `make start-all` → `http://localhost:3000` funzionante con tutti i flussi auth.
