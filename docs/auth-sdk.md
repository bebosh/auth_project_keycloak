# Auth SDK — Architettura e Utilizzo

L'Auth SDK è progettato come pacchetto estraibile: il layer `auth-core` è **vanilla TypeScript senza dipendenze da framework** e può essere pubblicato su npm senza modifiche.

---

## Struttura a layer

```
auth-core/          ← Vanilla TS · zero deps di framework
  types.ts          → Interfacce condivise (KeycloakConfig, TokenStorage, UserInfo, ...)
  pkce.ts           → Generazione PKCE (Web Crypto API — browser e Node.js 18+)
  keycloakClient.ts → Comunicazione con gli endpoint OIDC di Keycloak
  tokenManager.ts   → Ciclo di vita token (save, refresh, scadenza, auto-timer)
  adminClient.ts    → CRUD utenti verso Auth Service

auth-next/          ← Adapter Next.js (~200 LOC) · dipende da next/headers
  cookies.ts        → TokenStorage implementato con next/headers
  adapter.ts        → getSession(), requireSession(), requireAdmin() (Server Components)
  hooks.ts          → AuthProvider + useAuth() (Client Components)
  adminHooks.ts     → Hook TanStack Query per il pannello admin
```

---

## auth-core

### KeycloakClient

```typescript
import { KeycloakClient } from '@/lib/auth/core';

const client = new KeycloakClient({
  url: 'http://localhost:8080',
  realm: 'travel-app',
  clientId: 'travel-app',
});

// URL di login (PKCE)
const loginUrl = client.buildLoginUrl({ redirectUri, codeChallenge, state });

// Scambio code → token (callback)
const tokens = await client.exchangeCode({ code, redirectUri, codeVerifier });

// Refresh silenzioso
const newTokens = await client.refreshToken(refreshToken);

// Userinfo
const profile = await client.getUserInfo(accessToken);

// Revoca token (logout)
await client.revokeToken(refreshToken);

// URL di logout SSO
const logoutUrl = client.buildLogoutUrl({ redirectUri, idToken });
```

### PKCE

```typescript
import { generatePKCEParams } from '@/lib/auth/core';

const { codeVerifier, codeChallenge, state } = await generatePKCEParams();
// codeVerifier: 128 char URL-safe (crypto.getRandomValues)
// codeChallenge: base64url(SHA-256(verifier)) — Web Crypto API
// state: 32 char random per CSRF
```

### TokenManager

```typescript
import { TokenManager } from '@/lib/auth/core';

const manager = new TokenManager(
  storage,       // implementazione TokenStorage
  refreshFn,     // (refreshToken: string) => Promise<TokenResponse>
  cookieOptions, // CookieOptions opzionali
);

manager.save(tokens);              // salva + schedula auto-refresh (solo browser)
manager.isAccessTokenExpired();    // true se scaduto (buffer 60s)
await manager.refreshIfNeeded();   // refresh se necessario, restituisce nuovo access token
manager.clear();                   // cancella tutti i token (logout)
```

### AdminClient

```typescript
import { AdminClient } from '@/lib/auth/core';

const admin = new AdminClient('http://auth-service:8000');

const list = await admin.listUsers(accessToken, { search: 'mario', first: 0, maxCount: 20 });
const user = await admin.getUser(accessToken, userId);
const created = await admin.createUser(accessToken, payload);
const updated = await admin.updateUser(accessToken, userId, payload);
await admin.deleteUser(accessToken, userId);
```

### TokenStorage (interfaccia)

```typescript
interface TokenStorage {
  get(key: string): string | null;
  set(key: string, value: string, options?: CookieOptions): void;
  remove(key: string): void;
}

// Implementazioni disponibili:
// - createServerCookieStorage(cookieStore) → auth-next/cookies.ts (server)
// - Implementazione custom per testing (in-memory map)
```

---

## auth-next (Next.js Adapter)

### Server Components / Route Handlers

```typescript
import { cookies } from 'next/headers';
import { getSession, requireSession, requireAdmin, hasRole } from '@/lib/auth/next';

// In un Server Component
const session = getSession(cookies()); // null se non autenticato
if (!session) redirect('/login');

// In una pagina protetta (redirect automatico se non autenticato)
const session = await requireSession();
// session.accessToken, session.userId, session.roles, ...

// Solo admin (redirect a /dashboard se non admin)
const session = await requireAdmin();

// Verifica ruolo
if (hasRole(session, 'admin')) { /* ... */ }
```

La struttura `Session`:
```typescript
interface Session {
  accessToken: string;   // per chiamate API server-side
  refreshToken: string;
  idToken?: string;
  userId: string;        // UUID Keycloak (claim sub)
  email: string;
  username: string;
  firstName?: string;
  lastName?: string;
  roles: string[];
  expiresAt: number;     // Unix timestamp ms
}
```

### Client Components

```typescript
'use client';
import { useAuth } from '@/lib/auth/next';

function Navbar() {
  const { user, isAuthenticated, isLoading, login, logout, refresh } = useAuth();

  if (isLoading) return <Skeleton />;
  if (!isAuthenticated) return <Button onClick={() => login()}>Accedi</Button>;

  return (
    <Box>
      <Typography>{user.email}</Typography>
      {user.isAdmin && <Chip label="Admin" />}
      <Button onClick={logout}>Logout</Button>
    </Box>
  );
}
```

`AuthProvider` va nel root layout (dentro `Providers`):
```typescript
// components/layout/Providers.tsx
export function Providers({ children }) {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>{children}</AuthProvider>
    </QueryClientProvider>
  );
}
```

### Cookie helpers

```typescript
import { setTokenCookies, clearTokenCookies } from '@/lib/auth/next';
import { cookies } from 'next/headers';

// Nel callback route
setTokenCookies(cookies(), tokens); // scrive 5 cookie con opzioni sicurezza corrette

// Nel logout route
clearTokenCookies(cookies()); // cancella tutti i cookie token
```

---

## Estrazione come pacchetto npm

`auth-core` è già pronto per essere pubblicato. I passi per estrarlo:

### 1. Crea il pacchetto

```
packages/auth-core/
  src/
    types.ts
    pkce.ts
    keycloakClient.ts
    tokenManager.ts
    adminClient.ts
    index.ts
  package.json
  tsconfig.json
  README.md
```

### 2. `package.json` del pacchetto

```json
{
  "name": "@your-org/auth-core",
  "version": "1.0.0",
  "main": "./dist/index.js",
  "types": "./dist/index.d.ts",
  "exports": {
    ".": {
      "types": "./dist/index.d.ts",
      "default": "./dist/index.js"
    }
  },
  "peerDependencies": {},
  "devDependencies": {
    "typescript": "^5.4.0"
  }
}
```

### 3. Nessuna modifica al codice

Il layer `auth-core` non ha **nessuna dipendenza da framework**:
- Usa solo `fetch` nativo (Node.js 18+, browser, Edge Runtime)
- Usa solo `crypto.subtle` e `crypto.getRandomValues` (Web Crypto API)
- Usa solo `URLSearchParams` e `TextEncoder` (standard JS)
- Nessun import da `next/*`, `react`, `axios`, o qualsiasi altra libreria

### 4. Usare il pacchetto in altri progetti

```typescript
// In un progetto React/Vue/SvelteKit/Express
import { KeycloakClient, TokenManager, generatePKCEParams } from '@your-org/auth-core';
```

`auth-next` (l'adapter) rimane nel progetto specifico per Next.js e non va estratto.

---

## Configurazione via env

| Variabile | Dove | Uso |
|-----------|------|-----|
| `NEXT_PUBLIC_KEYCLOAK_URL` | `.env.local` | URL base Keycloak (browser + server) |
| `NEXT_PUBLIC_KEYCLOAK_REALM` | `.env.local` | Nome del realm |
| `NEXT_PUBLIC_KEYCLOAK_CLIENT_ID` | `.env.local` | Client ID pubblico PKCE |
| `AUTH_SERVICE_URL` | `.env` | URL Auth Service (server-only) |
| `APP_SERVICE_URL` | `.env` | URL App Service (server-only) |
