/**
 * @fileoverview Implementazione di TokenStorage per Next.js (server-side).
 *
 * Fornisce:
 * - `createServerCookieStorage()` — wrappa il cookie store di `next/headers`
 *   nell'interfaccia `TokenStorage` del core SDK.
 * - `setTokenCookies()` — scrive tutti i cookie token con le opzioni di sicurezza corrette.
 * - `clearTokenCookies()` — rimuove tutti i cookie token al logout.
 *
 * ⚠️ Questo modulo usa API server-only di Next.js. Non importare in Client Components
 *    (`'use client'`). Il bundler di Next.js segnalerà l'errore a build time.
 *
 * @module auth/next/cookies
 */

import type { CookieOptions, TokenResponse, TokenStorage } from '../core/types';
import { TOKEN_KEYS } from '../core/tokenManager';

// ─── Interfaccia duck-typed per il cookie store di next/headers ───────────────

/**
 * Interfaccia minima del cookie store di Next.js compatibile con:
 * - `cookies()` da `next/headers` (Route Handlers, Server Components)
 * - `request.cookies` nel Middleware
 *
 * La firma è intenzionalmente duck-typed per non dipendere dai tipi interni
 * di Next.js, mantenendo il modulo più facile da testare.
 */
export interface CookieStore {
  /**
   * Legge un cookie per nome.
   * @param name - Nome del cookie.
   * @returns Oggetto con `value`, o undefined se assente.
   */
  get(name: string): { value: string } | undefined;

  /**
   * Scrive un cookie.
   * @param name - Nome del cookie.
   * @param value - Valore da persistere.
   * @param options - Attributi Set-Cookie opzionali.
   */
  set(name: string, value: string, options?: ServerCookieOptions): void;

  /**
   * Rimuove un cookie impostando max-age=0.
   * @param name - Nome del cookie da eliminare.
   */
  delete(name: string): void;
}

/** Opzioni cookie lato server (sottoinsieme di ResponseCookie di Next.js). */
export interface ServerCookieOptions {
  httpOnly?: boolean;
  secure?: boolean;
  sameSite?: 'strict' | 'lax' | 'none';
  maxAge?: number;
  path?: string;
}

// ─── Factory TokenStorage ─────────────────────────────────────────────────────

/**
 * Crea un'implementazione di `TokenStorage` che delega a un `CookieStore` di Next.js.
 *
 * Usato nell'adapter server-side per rendere il `TokenManager` del core compatibile
 * con il sistema di cookie di Next.js, senza che il core conosca `next/headers`.
 *
 * @param store - Cookie store ottenuto da `cookies()` di `next/headers`.
 * @returns Implementazione di `TokenStorage` pronta all'uso.
 *
 * @example
 * import { cookies } from 'next/headers';
 * const storage = createServerCookieStorage(cookies());
 * const token = storage.get('access_token');
 */
export function createServerCookieStorage(store: CookieStore): TokenStorage {
  return {
    get: (key) => store.get(key)?.value ?? null,

    set: (key, value, options?: CookieOptions) => {
      const opts: ServerCookieOptions = {
        httpOnly: options?.httpOnly,
        secure: options?.secure,
        sameSite: options?.sameSite,
        maxAge: options?.maxAge,
        path: options?.path ?? '/',
      };
      store.set(key, value, opts);
    },

    remove: (key) => store.delete(key),
  };
}

// ─── Helper per il salvataggio dei token ──────────────────────────────────────

/**
 * Scrive tutti i cookie token con le opzioni di sicurezza appropriate.
 *
 * Imposta `access_token`, `refresh_token`, `id_token` (se presente) come
 * cookie HTTP-only (non accessibili da JavaScript). I cookie di metadati
 * `token_expires_at` e `refresh_expires_at` sono senza `httpOnly` per
 * permettere al client di pianificare il refresh proattivo.
 *
 * @param store - Cookie store su cui scrivere (es. `cookies()` in Route Handler).
 * @param tokens - Risposta token di Keycloak (access_token, refresh_token, ecc.).
 * @param secure - Se true, aggiunge `Secure` ai cookie (true in produzione).
 *
 * @example
 * // In /api/auth/callback/route.ts
 * import { cookies } from 'next/headers';
 * const tokens = await keycloakClient.exchangeCode({ code, redirectUri, codeVerifier });
 * setTokenCookies(cookies(), tokens, process.env.NODE_ENV === 'production');
 */
export function setTokenCookies(
  store: CookieStore,
  tokens: TokenResponse,
  secure = process.env.NODE_ENV === 'production',
): void {
  const now = Date.now();
  const expiresAt = now + tokens.expires_in * 1000;
  const refreshExpiresAt = now + tokens.refresh_expires_in * 1000;

  /** Opzioni base per i cookie che contengono token (HTTP-only). */
  const tokenOpts: ServerCookieOptions = {
    httpOnly: true,
    secure,
    sameSite: 'strict',
    path: '/',
  };

  /** Opzioni per i cookie di metadati (leggibili lato client). */
  const metaOpts: ServerCookieOptions = {
    httpOnly: false,
    secure,
    sameSite: 'strict',
    path: '/',
  };

  store.set(TOKEN_KEYS.access, tokens.access_token, {
    ...tokenOpts,
    maxAge: tokens.expires_in,
  });

  store.set(TOKEN_KEYS.refresh, tokens.refresh_token, {
    ...tokenOpts,
    maxAge: tokens.refresh_expires_in,
  });

  if (tokens.id_token) {
    store.set(TOKEN_KEYS.id, tokens.id_token, {
      ...tokenOpts,
      maxAge: tokens.expires_in,
    });
  }

  store.set(TOKEN_KEYS.expiresAt, String(expiresAt), {
    ...metaOpts,
    maxAge: tokens.expires_in,
  });

  store.set(TOKEN_KEYS.refreshExpiresAt, String(refreshExpiresAt), {
    ...metaOpts,
    maxAge: tokens.refresh_expires_in,
  });
}

// ─── Helper per la rimozione dei token ────────────────────────────────────────

/**
 * Rimuove tutti i cookie token dallo store (logout).
 *
 * @param store - Cookie store da cui rimuovere i token.
 *
 * @example
 * // In /api/auth/logout/route.ts
 * clearTokenCookies(cookies());
 * return NextResponse.redirect(new URL('/', request.url));
 */
export function clearTokenCookies(store: CookieStore): void {
  Object.values(TOKEN_KEYS).forEach((key) => store.delete(key));
}
