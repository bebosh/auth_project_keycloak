/**
 * @fileoverview Tipi e interfacce fondamentali del Auth SDK core.
 *
 * Questo modulo definisce tutti i contratti condivisi tra il layer core
 * (framework-agnostic) e i layer adattatori specifici (es. auth-next).
 * Non ha dipendenze da framework: usabile in qualsiasi ambiente JS/TS.
 */

// ─── Configurazione ───────────────────────────────────────────────────────────

/**
 * Configurazione del realm Keycloak necessaria per inizializzare il client.
 *
 * @example
 * const config: KeycloakConfig = {
 *   url: 'http://localhost:8080',
 *   realm: 'travel-app',
 *   clientId: 'travel-app',
 * };
 */
export interface KeycloakConfig {
  /** URL base di Keycloak (senza trailing slash). Es: `http://localhost:8080` */
  url: string;
  /** Nome del realm. Es: `travel-app` */
  realm: string;
  /** Client ID del client pubblico PKCE. Es: `travel-app` */
  clientId: string;
}

// ─── Token ────────────────────────────────────────────────────────────────────

/**
 * Risposta dell'endpoint /token di Keycloak dopo uno scambio code→token
 * o un refresh token grant.
 */
export interface TokenResponse {
  /** JWT access token (scade in `expires_in` secondi). */
  access_token: string;
  /** Refresh token (scade in `refresh_expires_in` secondi). */
  refresh_token: string;
  /** ID token opzionale (presente con scope `openid`). */
  id_token?: string;
  /** Vita residua in secondi dell'access token. */
  expires_in: number;
  /** Vita residua in secondi del refresh token. */
  refresh_expires_in: number;
  /** Tipo di token (sempre "Bearer"). */
  token_type: string;
  /** Scope concessi separati da spazio. */
  scope: string;
}

/**
 * Set di token persistito con le informazioni di scadenza calcolate.
 * Usato internamente da TokenManager per decidere quando fare refresh.
 */
export interface TokenSet {
  accessToken: string;
  refreshToken: string;
  idToken?: string;
  /** Unix timestamp in ms della scadenza dell'access token. */
  expiresAt: number;
  /** Unix timestamp in ms della scadenza del refresh token. */
  refreshExpiresAt: number;
}

// ─── Utente ───────────────────────────────────────────────────────────────────

/**
 * Informazioni utente restituite dall'endpoint /userinfo di Keycloak.
 * Corrispondono ai claim standard OpenID Connect più i ruoli realm custom.
 */
export interface UserInfo {
  /** UUID Keycloak dell'utente (claim `sub`). */
  sub: string;
  /** Indirizzo email. */
  email: string;
  /** True se l'email è stata verificata. */
  email_verified: boolean;
  /** Username (claim `preferred_username`). */
  preferred_username: string;
  /** Nome (claim `given_name`). */
  given_name?: string;
  /** Cognome (claim `family_name`). */
  family_name?: string;
  /** Nome completo (claim `name`). */
  name?: string;
  /** Ruoli realm assegnati all'utente (claim `roles` custom). */
  roles: string[];
}

// ─── Storage ──────────────────────────────────────────────────────────────────

/**
 * Opzioni per la scrittura di un cookie.
 * Corrispondono agli attributi standard Set-Cookie.
 */
export interface CookieOptions {
  /** Se true, il cookie non è accessibile da JavaScript (XSS protection). */
  httpOnly?: boolean;
  /** Se true, inviato solo su connessioni HTTPS. */
  secure?: boolean;
  /** Politica SameSite per protezione CSRF. */
  sameSite?: 'strict' | 'lax' | 'none';
  /** Durata in secondi. Se omesso, il cookie è di sessione. */
  maxAge?: number;
  /** Path del cookie (default: '/'). */
  path?: string;
}

/**
 * Interfaccia di storage agnostica per la persistenza dei token.
 *
 * Consente al core SDK di funzionare con qualsiasi meccanismo di storage:
 * - HTTP-only cookies (Next.js server-side via `next/headers`)
 * - Document cookies (client-side)
 * - Memory storage (testing)
 *
 * @example
 * // Implementazione in-memory per testing
 * const memoryStorage: TokenStorage = {
 *   get: (key) => map.get(key) ?? null,
 *   set: (key, value) => { map.set(key, value); },
 *   remove: (key) => { map.delete(key); },
 * };
 */
export interface TokenStorage {
  /**
   * Recupera il valore associato alla chiave.
   * @param key - Nome del cookie/chiave.
   * @returns Il valore come stringa, o null se non presente.
   */
  get(key: string): string | null;

  /**
   * Scrive o sovrascrive un valore.
   * @param key - Nome del cookie/chiave.
   * @param value - Valore da persistere.
   * @param options - Opzioni cookie opzionali (httpOnly, maxAge, ecc.).
   */
  set(key: string, value: string, options?: CookieOptions): void;

  /**
   * Rimuove il valore associato alla chiave.
   * @param key - Nome del cookie/chiave da rimuovere.
   */
  remove(key: string): void;
}

// ─── PKCE ─────────────────────────────────────────────────────────────────────

/**
 * Parametri PKCE generati prima del redirect a Keycloak.
 * Il `codeVerifier` viene salvato nel cookie di sessione e usato nel callback.
 */
export interface PKCEParams {
  /** Stringa casuale di 128 caratteri URL-safe (RFC 7636). */
  codeVerifier: string;
  /** Hash SHA-256 del verifier, codificato in base64url (method S256). */
  codeChallenge: string;
  /** Valore casuale per protezione CSRF, confrontato nel callback. */
  state: string;
}

// ─── Admin ────────────────────────────────────────────────────────────────────

/** Payload per la creazione di un utente tramite Admin Client. */
export interface CreateUserPayload {
  email: string;
  username: string;
  first_name: string;
  last_name: string;
  password: string;
}

/** Payload per l'aggiornamento parziale di un utente tramite Admin Client. */
export interface UpdateUserPayload {
  first_name?: string;
  last_name?: string;
  email?: string;
  /** Solo admin: abilita/disabilita l'account. */
  enabled?: boolean;
}

/** Rappresentazione utente restituita dall'Auth Service. */
export interface UserResponse {
  id: string;
  email: string;
  username: string;
  first_name: string;
  last_name: string;
  email_verified: boolean;
  enabled: boolean;
  roles: string[];
  created_at: string | null;
}

/** Risposta paginata della lista utenti (endpoint admin). */
export interface UserListResponse {
  users: UserResponse[];
  total: number;
}

// ─── Errori ───────────────────────────────────────────────────────────────────

/**
 * Errore base del Auth SDK per operazioni di autenticazione.
 * Estende Error con il codice HTTP opzionale per distinguere
 * errori 401 (non autenticato) da 403 (non autorizzato) o 5xx.
 */
export class AuthError extends Error {
  /**
   * @param message - Descrizione dell'errore.
   * @param statusCode - Codice HTTP associato (opzionale).
   */
  constructor(
    message: string,
    public readonly statusCode?: number,
  ) {
    super(message);
    this.name = 'AuthError';
  }
}

/**
 * Errore per operazioni Admin API (CRUD utenti).
 * Restituisce il messaggio di dettaglio dell'Auth Service.
 */
export class AdminApiError extends Error {
  /**
   * @param message - Dettaglio dell'errore restituito dall'Auth Service.
   * @param statusCode - Codice HTTP della risposta.
   */
  constructor(
    message: string,
    public readonly statusCode: number,
  ) {
    super(message);
    this.name = 'AdminApiError';
  }
}
