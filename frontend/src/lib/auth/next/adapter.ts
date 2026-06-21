/**
 * @fileoverview Adapter server-side per la gestione della sessione in Next.js.
 *
 * Fornisce helper per leggere e richiedere la sessione autenticata nei
 * Server Components, Route Handlers e API Routes. La sessione viene derivata
 * dai cookie HTTP-only decodificando il payload JWT localmente (trusted server context).
 *
 * La decodifica locale è sicura perché:
 * - I cookie sono HTTP-only (protetti da XSS)
 * - I cookie sono SameSite=strict (protetti da CSRF)
 * - Siamo in contesto server (ambiente fidato)
 * - Usiamo i claim solo per display/autorizzazione, non per decisioni crittografiche
 *
 * Per la verifica crittografica formale del token, usare l'endpoint
 * `POST /api/v1/auth/validate` dell'Auth Service (fatto dall'App Service).
 *
 * @module auth/next/adapter
 */

import { redirect } from 'next/navigation';
import { cookies } from 'next/headers';

import { TOKEN_KEYS } from '../core/tokenManager';
import type { CookieStore } from './cookies';

// ─── Interfaccia sessione ─────────────────────────────────────────────────────

/**
 * Sessione autenticata derivata dai cookie HTTP-only.
 *
 * Contiene i dati dell'utente estratti dal payload JWT dell'access token
 * e i token stessi per le chiamate API server-side.
 */
export interface Session {
  /** Access token JWT (da inviare come `Authorization: Bearer` alle API). */
  accessToken: string;
  /** Refresh token (usato dal middleware per il rinnovo silenzioso). */
  refreshToken: string;
  /** ID token per il logout (opzionale, migliora l'UX con Keycloak). */
  idToken?: string;
  /** UUID Keycloak dell'utente (claim `sub`). */
  userId: string;
  /** Indirizzo email. */
  email: string;
  /** Username (claim `preferred_username`). */
  username: string;
  /** Nome (claim `given_name`). */
  firstName?: string;
  /** Cognome (claim `family_name`). */
  lastName?: string;
  /** Ruoli realm dell'utente (es. `['user', 'admin']`). */
  roles: string[];
  /** Unix timestamp in ms della scadenza dell'access token. */
  expiresAt: number;
}

// ─── Lettura sessione ─────────────────────────────────────────────────────────

/**
 * Legge la sessione corrente dai cookie forniti senza effetti collaterali.
 *
 * Adatto per usarlo nei Server Components e Route Handlers dove si ha già
 * accesso al cookie store. Non fa redirect: restituisce null se non autenticato.
 *
 * @param cookieStore - Cookie store da `cookies()` di `next/headers` o dal middleware.
 * @returns Sessione se autenticato e token non scaduto, null altrimenti.
 *
 * @example
 * // In un Server Component
 * import { cookies } from 'next/headers';
 * const session = getSession(cookies());
 * if (!session) return <LoginPrompt />;
 */
export function getSession(cookieStore: CookieStore): Session | null {
  const accessToken = cookieStore.get(TOKEN_KEYS.access)?.value;
  const refreshToken = cookieStore.get(TOKEN_KEYS.refresh)?.value;

  if (!accessToken || !refreshToken) return null;

  // Verifica scadenza tramite il cookie meta (non-httpOnly)
  const expiresAtRaw = cookieStore.get(TOKEN_KEYS.expiresAt)?.value;
  const expiresAt = expiresAtRaw ? Number(expiresAtRaw) : 0;

  // Token scaduto: il middleware avrebbe dovuto fare refresh prima di arrivare qui
  if (expiresAt > 0 && Date.now() > expiresAt) return null;

  const payload = _decodeJwtPayload(accessToken);

  const roles = _extractRoles(payload);

  return {
    accessToken,
    refreshToken,
    idToken: cookieStore.get(TOKEN_KEYS.id)?.value,
    userId: String(payload['sub'] ?? ''),
    email: String(payload['email'] ?? ''),
    username: String(payload['preferred_username'] ?? ''),
    firstName: payload['given_name'] ? String(payload['given_name']) : undefined,
    lastName: payload['family_name'] ? String(payload['family_name']) : undefined,
    roles,
    expiresAt,
  };
}

/**
 * Legge la sessione dai cookie di sistema e reindirizza a `/login` se assente.
 *
 * Uso tipico nelle pagine protette: garantisce che il corpo della funzione
 * venga eseguito solo con una sessione valida.
 *
 * Nota: `redirect()` di Next.js lancia un'eccezione interna gestita dal framework,
 * quindi TypeScript la considera come never — non serve un `return` esplicito.
 *
 * @returns Sessione autenticata (non null).
 *
 * @example
 * // In /dashboard/page.tsx
 * export default async function Dashboard() {
 *   const session = await requireSession();
 *   // Qui session è garantito non-null
 *   const data = await fetch('...', {
 *     headers: { Authorization: `Bearer ${session.accessToken}` }
 *   });
 * }
 */
export async function requireSession(): Promise<Session> {
  const session = getSession(cookies());
  if (!session) {
    redirect('/login');
  }
  return session;
}

/**
 * Legge la sessione e verifica il ruolo admin. Reindirizza se non autenticato
 * o non ha il ruolo `admin`.
 *
 * @returns Sessione autenticata con ruolo admin.
 *
 * @example
 * // In /admin/page.tsx
 * export default async function AdminDashboard() {
 *   const session = await requireAdmin();
 * }
 */
export async function requireAdmin(): Promise<Session> {
  const session = getSession(cookies());
  if (!session) redirect('/login');
  if (!session.roles.includes('admin')) redirect('/dashboard');
  return session;
}

// ─── Utility ──────────────────────────────────────────────────────────────────

/**
 * Verifica se l'utente nella sessione ha un determinato ruolo realm.
 *
 * @param session - Sessione corrente.
 * @param role - Nome del ruolo da verificare (es. `'admin'`).
 * @returns True se il ruolo è presente.
 *
 * @example
 * const session = await requireSession();
 * if (hasRole(session, 'admin')) { ... }
 */
export function hasRole(session: Session, role: string): boolean {
  return session.roles.includes(role);
}

// ─── Privati ──────────────────────────────────────────────────────────────────

/**
 * Decodifica il payload di un JWT senza verificarne la firma.
 *
 * Sicuro in contesto server con cookie HTTP-only. Non usare lato client
 * per decisioni di sicurezza.
 *
 * @param token - JWT da decodificare.
 * @returns Payload deserializzato, o oggetto vuoto se malformato.
 */
function _decodeJwtPayload(token: string): Record<string, unknown> {
  try {
    const [, encodedPayload] = token.split('.');
    if (!encodedPayload) return {};
    // atob disponibile in Node.js 18+ e tutti i browser moderni
    const json = atob(encodedPayload.replace(/-/g, '+').replace(/_/g, '/'));
    return JSON.parse(json) as Record<string, unknown>;
  } catch {
    return {};
  }
}

/**
 * Estrae i ruoli realm dal payload JWT.
 *
 * Keycloak mappa i ruoli nel claim custom `roles` (configurato nel realm export
 * tramite protocol mapper `realm-roles-claim`) e/o in `realm_access.roles`.
 * Questo metodo prova entrambi per robustezza.
 *
 * @param payload - Payload JWT decodificato.
 * @returns Array di nomi di ruoli.
 */
function _extractRoles(payload: Record<string, unknown>): string[] {
  // Claim custom configurato nel realm (vedi realm-export.json → protocolMappers)
  if (Array.isArray(payload['roles'])) {
    return payload['roles'] as string[];
  }
  // Fallback al claim standard OpenID Connect di Keycloak
  const realmAccess = payload['realm_access'] as Record<string, unknown> | undefined;
  if (Array.isArray(realmAccess?.['roles'])) {
    return realmAccess['roles'] as string[];
  }
  return [];
}
