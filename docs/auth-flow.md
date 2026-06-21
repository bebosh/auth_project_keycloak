# Flusso di Autenticazione — OAuth2 + PKCE

Documento end-to-end del flusso di autenticazione implementato in `progetto_auth`.  
Protocollo: **Authorization Code + PKCE** (RFC 7636), Identity Provider: **Keycloak 25**.

---

## Architettura dei token

| Cookie | httpOnly | Contenuto | Scadenza |
|--------|----------|-----------|----------|
| `access_token` | ✅ | JWT (Bearer per le API) | 15 min |
| `refresh_token` | ✅ | Token Keycloak | 7 giorni |
| `id_token` | ✅ | JWT identità utente (logout hint) | 15 min |
| `token_expires_at` | ❌ | Unix timestamp ms scadenza access | 15 min |
| `refresh_expires_at` | ❌ | Unix timestamp ms scadenza refresh | 7 giorni |

I token sono sempre in **HTTP-only cookies** (zero localStorage/sessionStorage).  
`token_expires_at` e `refresh_expires_at` sono **non-httpOnly** per permettere al client di pianificare il refresh proattivo senza accedere ai token stessi.

---

## 1. Login (Authorization Code + PKCE)

```
Browser                Next.js BFF              Keycloak
  │                       │                        │
  │── GET /api/auth/login ─►│                        │
  │                       │ generatePKCEParams()    │
  │                       │ (verifier 128 char,     │
  │                       │  challenge S256)        │
  │                       │ set cookie pkce_verifier│
  │                       │ set cookie oauth_state  │
  │◄─ redirect ───────────│                        │
  │                       │                        │
  │── GET /auth?client_id=travel-app               │
  │       &response_type=code                      │
  │       &code_challenge=<S256>                   │
  │       &code_challenge_method=S256 ────────────►│
  │                       │                        │
  │◄───────────────────── Keycloak Login Page ─────│
  │ (user inserisce credenziali)                   │
  │── POST credenziali ──────────────────────────►│
  │◄── redirect /api/auth/callback?code=xxx ───────│
```

### Parametri PKCE generati da `pkce.ts`

```typescript
// code_verifier: 128 char random URL-safe (crypto.getRandomValues)
// code_challenge: base64url(SHA-256(verifier)) — Web Crypto API
// state: 32 char random per protezione CSRF
```

---

## 2. Callback — scambio code → token

```
Browser                Next.js BFF              Keycloak
  │                       │                        │
  │─ GET /api/auth/callback?code=xxx&state=yyy ───►│
  │                       │ verifica state cookie  │
  │                       │ legge pkce_verifier    │
  │                       │ cancella cookie PKCE   │
  │                       │                        │
  │                       │── POST /token ────────►│
  │                       │   grant_type=authorization_code
  │                       │   code=xxx             │
  │                       │   code_verifier=<128>  │
  │                       │◄─ { access_token,      │
  │                       │     refresh_token,     │
  │                       │     id_token,          │
  │                       │     expires_in: 900 }  │
  │                       │                        │
  │                       │ setTokenCookies()      │
  │                       │ (5 cookie HTTP-only)   │
  │◄── redirect /dashboard ─│                        │
```

**Errori gestiti:**
- `error` nel query param → redirect `/login?error=auth_failed`
- `state` mismatch → redirect `/login?error=state_mismatch`
- `pkce_verifier` mancante → redirect `/login?error=missing_verifier`
- Exchange fallita → redirect `/login?error=token_exchange`

---

## 3. Chiamate API protette (BFF Pattern)

```
Browser          Next.js API Route       App/Auth Service
  │                    │                        │
  │─ GET /api/itineraries ─►│                        │
  │                    │ legge access_token     │
  │                    │ dal cookie (server)    │
  │                    │                        │
  │                    │── GET /api/v1/itineraries ──►│
  │                    │   Authorization: Bearer <JWT>│
  │                    │◄─ 200 JSON ────────────│
  │◄─ 200 JSON ────────│                        │
```

Il browser non vede mai il token — il BFF lo aggiunge server-side.

---

## 4. Refresh proattivo (client-side)

```
Browser (AuthProvider)       BFF /api/auth/refresh
  │                                │
  │ (mount) legge token_expires_at  │
  │ dal cookie (non-httpOnly)       │
  │ scheduleTimeout(expires - 60s)  │
  │                                │
  │ ... (T - 60s) ...              │
  │─ POST /api/auth/refresh ───────►│
  │                                │ legge refresh_token (httpOnly)
  │                                │── POST /token ──► Keycloak
  │                                │◄── nuovi token ──
  │                                │ setTokenCookies()
  │◄─ 200 OK ──────────────────────│
  │ ricarica profilo (/api/auth/me) │
```

---

## 5. Refresh nel Middleware (server-side)

Il middleware di Next.js verifica il token **prima** di ogni request verso route protette:

```
Request /dashboard/*
  │
  ├─ access_token presente e non scaduto → continua + header x-user-id
  │
  ├─ token scaduto + refresh_token valido
  │   → keycloakClient.refreshToken() inline
  │   → imposta nuovi cookie nella response
  │   → continua + header x-user-id
  │
  └─ nessun token o refresh fallito
      → redirect /login?returnTo=/dashboard/...
```

Il refresh nel middleware è **inline** (nessun round-trip BFF aggiuntivo): chiama direttamente l'endpoint `/token` di Keycloak tramite `keycloakClient.refreshToken()`.

---

## 6. Logout

```
Browser (useAuth)      BFF /api/auth/logout        Keycloak
  │                          │                        │
  │─ POST /api/auth/logout ──►│                        │
  │                          │── POST /revoke ────────►│
  │                          │   token=<refresh_token>│
  │                          │◄─ 200 OK ──────────────│
  │                          │ clearTokenCookies()    │
  │◄─ { logoutUrl: "http://localhost:8080/realms/travel-app/protocol/openid-connect/logout?..." } ─│
  │                          │                        │
  │ window.location = logoutUrl                       │
  │────────────────────────────────────────────────►│
  │                          │                     Keycloak invalida
  │◄─ redirect "/"           │                     sessione SSO
```

Il logout è a **due fasi**:
1. BFF revoca il refresh token (RFC 7009) e pulisce i cookie HTTP-only.
2. Browser naviga all'URL di logout Keycloak (con `id_token_hint`) per invalidare la sessione SSO.

---

## Protezione CSRF

- `state` PKCE: valore random verificato nel callback.
- Cookies `SameSite=Strict`: impediscono l'invio cross-site.
- In produzione: `Secure=true` (solo HTTPS).

## Sicurezza XSS

- Tutti i token in cookie `HttpOnly`: JavaScript non può leggerli.
- Solo `token_expires_at` e `refresh_expires_at` sono leggibili (non contengono dati sensibili).
