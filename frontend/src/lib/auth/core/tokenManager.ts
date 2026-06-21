/**
 * @fileoverview Gestione del ciclo di vita dei token OAuth2.
 *
 * Il TokenManager è responsabile di:
 * - Persistere access_token, refresh_token e id_token tramite TokenStorage.
 * - Tracciare le scadenze (expiresAt, refreshExpiresAt).
 * - Pianificare il refresh automatico 1 minuto prima della scadenza (solo browser).
 * - Esporre metodi per verificare lo stato del token senza dipendenze da framework.
 *
 * Il design è storage-agnostic: il comportamento concreto dipende dall'implementazione
 * di TokenStorage iniettata (cookies HTTP-only server-side, document.cookie client-side,
 * memoria per i test).
 */

import type { CookieOptions, TokenResponse, TokenStorage } from './types';

/** Buffer in ms prima della scadenza entro cui avviare il refresh proattivo. */
const REFRESH_BUFFER_MS = 60_000;

/** Nomi dei cookie usati per la persistenza dei token. */
export const TOKEN_KEYS = {
  access: 'access_token',
  refresh: 'refresh_token',
  id: 'id_token',
  expiresAt: 'token_expires_at',
  refreshExpiresAt: 'refresh_expires_at',
} as const;

/** Tipo della funzione di refresh iniettata nel costruttore. */
type RefreshFn = (refreshToken: string) => Promise<TokenResponse>;

/**
 * Gestore del ciclo di vita dei token OAuth2, storage-agnostic.
 *
 * Deve essere istanziato con una specifica implementazione di {@link TokenStorage}
 * e una funzione di refresh che chiama il proprio backend (Next.js API Route o
 * direttamente Keycloak in contesti non-Next.js).
 *
 * @example
 * // In un adapter Next.js (server-side)
 * const manager = new TokenManager(serverCookieStorage, async (rt) => {
 *   const res = await fetch('/api/auth/refresh', { method: 'POST', body: JSON.stringify({ refresh_token: rt }) });
 *   return res.json();
 * });
 */
export class TokenManager {
  private refreshTimer?: ReturnType<typeof setTimeout>;

  /**
   * @param storage - Implementazione di TokenStorage per la persistenza.
   * @param onRefresh - Funzione chiamata per ottenere nuovi token con il refresh token.
   * @param defaultCookieOptions - Opzioni cookie applicate di default a ogni set().
   */
  constructor(
    private readonly storage: TokenStorage,
    private readonly onRefresh: RefreshFn,
    private readonly defaultCookieOptions?: CookieOptions,
  ) {}

  // ── Scrittura ─────────────────────────────────────────────────────────────

  /**
   * Persiste un set di token e pianifica il refresh automatico (solo browser).
   *
   * Salva access_token, refresh_token, id_token (se presente) e i timestamp
   * di scadenza calcolati. In ambiente browser pianifica automaticamente
   * il refresh 1 minuto prima della scadenza dell'access token.
   *
   * @param tokens - Risposta dell'endpoint /token di Keycloak.
   * @param cookieOptions - Override delle opzioni cookie per questa chiamata.
   *
   * @example
   * manager.save(tokenResponse, { httpOnly: true, secure: true, sameSite: 'strict' });
   */
  save(tokens: TokenResponse, cookieOptions?: CookieOptions): void {
    const opts: CookieOptions = { ...this.defaultCookieOptions, ...cookieOptions };
    const now = Date.now();
    const expiresAt = now + tokens.expires_in * 1000;
    const refreshExpiresAt = now + tokens.refresh_expires_in * 1000;

    this.storage.set(TOKEN_KEYS.access, tokens.access_token, {
      ...opts,
      maxAge: tokens.expires_in,
    });
    this.storage.set(TOKEN_KEYS.refresh, tokens.refresh_token, {
      ...opts,
      maxAge: tokens.refresh_expires_in,
    });
    if (tokens.id_token) {
      this.storage.set(TOKEN_KEYS.id, tokens.id_token, {
        ...opts,
        maxAge: tokens.expires_in,
      });
    }
    // Timestamps salvati senza httpOnly: letti lato client per decidere il refresh
    const metaOpts: CookieOptions = { ...opts, httpOnly: false };
    this.storage.set(TOKEN_KEYS.expiresAt, String(expiresAt), metaOpts);
    this.storage.set(TOKEN_KEYS.refreshExpiresAt, String(refreshExpiresAt), metaOpts);

    this._scheduleRefresh(expiresAt);
  }

  // ── Lettura ───────────────────────────────────────────────────────────────

  /**
   * Restituisce l'access token corrente, o null se assente.
   *
   * @returns Access token JWT o null.
   */
  getAccessToken(): string | null {
    return this.storage.get(TOKEN_KEYS.access);
  }

  /**
   * Restituisce il refresh token corrente, o null se assente.
   *
   * @returns Refresh token o null.
   */
  getRefreshToken(): string | null {
    return this.storage.get(TOKEN_KEYS.refresh);
  }

  /**
   * Restituisce l'ID token corrente, o null se assente.
   *
   * @returns ID token JWT o null.
   */
  getIdToken(): string | null {
    return this.storage.get(TOKEN_KEYS.id);
  }

  // ── Stato ─────────────────────────────────────────────────────────────────

  /**
   * Verifica se l'access token è scaduto o sta per scadere (buffer 1 minuto).
   *
   * Ritorna true anche se il timestamp di scadenza non è disponibile
   * (token non presente o storage non inizializzato).
   *
   * @returns True se il token è scaduto o manca meno di 1 minuto alla scadenza.
   */
  isAccessTokenExpired(): boolean {
    const raw = this.storage.get(TOKEN_KEYS.expiresAt);
    if (!raw) return true;
    return Date.now() >= Number(raw) - REFRESH_BUFFER_MS;
  }

  /**
   * Verifica se il refresh token è scaduto.
   *
   * Se il refresh token è scaduto, l'utente deve autenticarsi nuovamente.
   *
   * @returns True se il refresh token è scaduto o assente.
   */
  isRefreshTokenExpired(): boolean {
    const raw = this.storage.get(TOKEN_KEYS.refreshExpiresAt);
    if (!raw) return true;
    return Date.now() >= Number(raw);
  }

  /**
   * Controlla se esiste una sessione attiva (access token presente e non scaduto).
   *
   * @returns True se l'utente è autenticato con un token valido.
   */
  hasValidSession(): boolean {
    return !!this.getAccessToken() && !this.isAccessTokenExpired();
  }

  // ── Refresh ───────────────────────────────────────────────────────────────

  /**
   * Esegue il refresh del token se l'access token è scaduto o in scadenza.
   *
   * Chiama la funzione `onRefresh` iniettata nel costruttore. Se il refresh
   * fallisce (refresh token scaduto, revocato, ecc.) cancella tutti i token
   * e restituisce null, forzando il re-login.
   *
   * @returns Il nuovo access token se il refresh è riuscito, null altrimenti.
   *
   * @example
   * const token = await manager.refreshIfNeeded();
   * if (!token) {
   *   redirect('/login');
   * }
   */
  async refreshIfNeeded(): Promise<string | null> {
    if (this.hasValidSession()) {
      return this.getAccessToken();
    }

    const refreshToken = this.getRefreshToken();
    if (!refreshToken || this.isRefreshTokenExpired()) {
      this.clear();
      return null;
    }

    try {
      const tokens = await this.onRefresh(refreshToken);
      this.save(tokens);
      return tokens.access_token;
    } catch {
      this.clear();
      return null;
    }
  }

  // ── Pulizia ───────────────────────────────────────────────────────────────

  /**
   * Rimuove tutti i token dallo storage e annulla il timer di refresh.
   *
   * Chiamato durante il logout o quando il refresh token è scaduto.
   */
  clear(): void {
    this._clearRefreshTimer();
    Object.values(TOKEN_KEYS).forEach((key) => this.storage.remove(key));
  }

  // ── Privati ───────────────────────────────────────────────────────────────

  /**
   * Pianifica il refresh automatico dell'access token in ambiente browser.
   *
   * Il timer viene impostato per eseguirsi 1 minuto prima della scadenza.
   * In ambiente server (Node.js API routes, SSR) il setTimeout è disponibile
   * ma non ha senso pianificarlo: il server è stateless tra le request.
   * Usiamo `typeof window !== 'undefined'` come guard per il browser.
   *
   * @param expiresAt - Unix timestamp in ms della scadenza dell'access token.
   */
  private _scheduleRefresh(expiresAt: number): void {
    this._clearRefreshTimer();

    if (typeof window === 'undefined') return;

    const delay = expiresAt - Date.now() - REFRESH_BUFFER_MS;
    if (delay <= 0) return;

    this.refreshTimer = setTimeout(async () => {
      const refreshToken = this.getRefreshToken();
      if (!refreshToken || this.isRefreshTokenExpired()) {
        this.clear();
        return;
      }
      try {
        const tokens = await this.onRefresh(refreshToken);
        this.save(tokens);
      } catch {
        this.clear();
      }
    }, delay);
  }

  /** Annulla il timer di refresh se attivo. */
  private _clearRefreshTimer(): void {
    if (this.refreshTimer !== undefined) {
      clearTimeout(this.refreshTimer);
      this.refreshTimer = undefined;
    }
  }
}
