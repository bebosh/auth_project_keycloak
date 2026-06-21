/**
 * @fileoverview Client per il protocollo OpenID Connect di Keycloak.
 *
 * Incapsula tutta la comunicazione diretta con gli endpoint Keycloak:
 * - Costruzione URL per login (con PKCE) e logout
 * - Scambio authorization code → token (callback)
 * - Refresh del token
 * - Recupero userinfo
 * - Revoca del token (logout server-side)
 *
 * Usa esclusivamente `fetch` nativo (disponibile in browser e Node.js 18+)
 * e `URLSearchParams` per la codifica form. Nessuna dipendenza esterna.
 *
 * @see {@link https://www.keycloak.org/docs/latest/server_admin/#openid-connect-endpoints}
 */

import { AuthError, type KeycloakConfig, type TokenResponse, type UserInfo } from './types';

/**
 * Client OpenID Connect per Keycloak, framework-agnostic.
 *
 * Deve essere istanziato con la {@link KeycloakConfig} del realm e usato
 * sia server-side (Next.js API routes) sia client-side (browser).
 *
 * @example
 * const client = new KeycloakClient({
 *   url: 'http://localhost:8080',
 *   realm: 'travel-app',
 *   clientId: 'travel-app',
 * });
 *
 * // Nel login handler:
 * const loginUrl = client.buildLoginUrl({ redirectUri, codeChallenge, state });
 * redirect(loginUrl);
 */
export class KeycloakClient {
  /**
   * @param config - Configurazione del realm Keycloak.
   */
  constructor(private readonly config: KeycloakConfig) {}

  // ── URL base ──────────────────────────────────────────────────────────────

  /**
   * URL base del realm (es. `http://localhost:8080/realms/travel-app`).
   * Tutti gli endpoint OIDC sono derivati da questo URL.
   */
  get realmUrl(): string {
    return `${this.config.url}/realms/${this.config.realm}`;
  }

  /** Endpoint di autorizzazione per il redirect iniziale. */
  get authorizationEndpoint(): string {
    return `${this.realmUrl}/protocol/openid-connect/auth`;
  }

  /** Endpoint per lo scambio code→token e il refresh. */
  get tokenEndpoint(): string {
    return `${this.realmUrl}/protocol/openid-connect/token`;
  }

  /** Endpoint per recuperare il profilo utente con l'access token. */
  get userinfoEndpoint(): string {
    return `${this.realmUrl}/protocol/openid-connect/userinfo`;
  }

  /** Endpoint per il logout e la revoca della sessione Keycloak. */
  get logoutEndpoint(): string {
    return `${this.realmUrl}/protocol/openid-connect/logout`;
  }

  /** Endpoint per la revoca dei token (RFC 7009). */
  get revokeEndpoint(): string {
    return `${this.realmUrl}/protocol/openid-connect/revoke`;
  }

  // ── Costruzione URL ───────────────────────────────────────────────────────

  /**
   * Costruisce l'URL di autorizzazione per il redirect a Keycloak con PKCE S256.
   *
   * L'URL include tutti i parametri OAuth2 richiesti dal flusso Authorization Code
   * con PKCE: client_id, response_type, scope, redirect_uri, state e PKCE challenge.
   *
   * @param params.redirectUri - URL di callback del frontend (es. `/api/auth/callback`).
   * @param params.codeChallenge - Challenge S256 generato da {@link generateChallenge}.
   * @param params.state - Valore casuale per protezione CSRF.
   * @returns URL completo a cui fare redirect per avviare il login.
   *
   * @example
   * const url = client.buildLoginUrl({
   *   redirectUri: 'http://localhost:3000/api/auth/callback',
   *   codeChallenge: 'E9Melhoa2Ow...',
   *   state: 'xyz',
   * });
   */
  buildLoginUrl(params: {
    redirectUri: string;
    codeChallenge: string;
    state: string;
  }): string {
    const url = new URL(this.authorizationEndpoint);
    url.searchParams.set('client_id', this.config.clientId);
    url.searchParams.set('response_type', 'code');
    url.searchParams.set('scope', 'openid email profile');
    url.searchParams.set('redirect_uri', params.redirectUri);
    url.searchParams.set('code_challenge', params.codeChallenge);
    url.searchParams.set('code_challenge_method', 'S256');
    url.searchParams.set('state', params.state);
    return url.toString();
  }

  /**
   * Costruisce l'URL per il logout con redirect post-logout.
   *
   * Keycloak invalida la sessione SSO e reindirizza a `redirectUri` dopo il logout.
   * L'`idToken` (id_token_hint) permette a Keycloak di identificare la sessione
   * senza richiedere conferma all'utente.
   *
   * @param params.redirectUri - URL a cui reindirizzare dopo il logout.
   * @param params.idToken - ID token (opzionale, migliora l'UX del logout).
   * @returns URL di logout Keycloak.
   *
   * @example
   * const url = client.buildLogoutUrl({
   *   redirectUri: 'http://localhost:3000',
   *   idToken: session.idToken,
   * });
   */
  buildLogoutUrl(params: { redirectUri: string; idToken?: string }): string {
    const url = new URL(this.logoutEndpoint);
    url.searchParams.set('client_id', this.config.clientId);
    url.searchParams.set('post_logout_redirect_uri', params.redirectUri);
    if (params.idToken) {
      url.searchParams.set('id_token_hint', params.idToken);
    }
    return url.toString();
  }

  // ── Chiamate HTTP ─────────────────────────────────────────────────────────

  /**
   * Scambia il codice di autorizzazione con i token (callback PKCE).
   *
   * Chiamato nell'API Route `/api/auth/callback` dopo il redirect da Keycloak.
   * Il `codeVerifier` deve corrispondere al `codeChallenge` inviato al login.
   *
   * @param params.code - Codice di autorizzazione ricevuto da Keycloak nel callback.
   * @param params.redirectUri - Stesso redirectUri usato nel login (validazione Keycloak).
   * @param params.codeVerifier - Verifier PKCE salvato nel cookie durante il login.
   * @returns Promise con i token (access_token, refresh_token, id_token, expires_in).
   * @throws {@link AuthError} Se lo scambio fallisce (codice invalido, verifier errato, ecc.).
   *
   * @example
   * const tokens = await client.exchangeCode({
   *   code: searchParams.get('code')!,
   *   redirectUri: 'http://localhost:3000/api/auth/callback',
   *   codeVerifier: cookies().get('pkce_verifier')?.value!,
   * });
   */
  async exchangeCode(params: {
    code: string;
    redirectUri: string;
    codeVerifier: string;
  }): Promise<TokenResponse> {
    const body = new URLSearchParams({
      grant_type: 'authorization_code',
      client_id: this.config.clientId,
      code: params.code,
      redirect_uri: params.redirectUri,
      code_verifier: params.codeVerifier,
    });

    return this._postToken(body);
  }

  /**
   * Ottiene nuovi token usando il refresh token (silent refresh).
   *
   * Chiamato automaticamente da {@link TokenManager.refreshIfNeeded} o dal middleware
   * Next.js quando l'access token risulta scaduto. Se il refresh token è scaduto
   * o revocato, Keycloak restituisce 400 e viene lanciato {@link AuthError}.
   *
   * @param refreshToken - Refresh token corrente.
   * @returns Promise con i nuovi token.
   * @throws {@link AuthError} Se il refresh token è invalido o scaduto.
   *
   * @example
   * try {
   *   const newTokens = await client.refreshToken(currentRefreshToken);
   *   manager.save(newTokens);
   * } catch (e) {
   *   // Refresh token scaduto → reindirizza al login
   *   redirect('/login');
   * }
   */
  async refreshToken(refreshToken: string): Promise<TokenResponse> {
    const body = new URLSearchParams({
      grant_type: 'refresh_token',
      client_id: this.config.clientId,
      refresh_token: refreshToken,
    });

    return this._postToken(body);
  }

  /**
   * Recupera il profilo dell'utente dall'endpoint /userinfo di Keycloak.
   *
   * Restituisce i claim standard OpenID Connect (sub, email, given_name, ecc.)
   * più i ruoli realm custom configurati nel realm tramite protocol mapper.
   *
   * @param accessToken - Access token JWT valido.
   * @returns Promise con le informazioni utente.
   * @throws {@link AuthError} Se il token non è valido o la richiesta fallisce.
   *
   * @example
   * const userInfo = await client.getUserInfo(session.accessToken);
   * console.log(userInfo.roles); // ['user', 'admin']
   */
  async getUserInfo(accessToken: string): Promise<UserInfo> {
    const response = await fetch(this.userinfoEndpoint, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    if (!response.ok) {
      throw new AuthError(
        `Userinfo request failed: ${response.statusText}`,
        response.status,
      );
    }

    return response.json() as Promise<UserInfo>;
  }

  /**
   * Revoca il refresh token lato Keycloak, invalidando la sessione SSO.
   *
   * Chiamato nel logout handler prima di cancellare i cookie locali.
   * La revoca è best-effort: gli eventuali errori di rete vengono loggati
   * ma non bloccano la pulizia dei cookie locali.
   *
   * @param refreshToken - Refresh token da revocare.
   *
   * @example
   * await client.revokeToken(session.refreshToken).catch(console.error);
   * tokenManager.clear();
   * redirect('/');
   */
  async revokeToken(refreshToken: string): Promise<void> {
    const body = new URLSearchParams({
      client_id: this.config.clientId,
      token: refreshToken,
      token_type_hint: 'refresh_token',
    });

    await fetch(this.revokeEndpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
    });
  }

  // ── Privati ───────────────────────────────────────────────────────────────

  /**
   * Invia una richiesta POST all'endpoint /token con i parametri forniti.
   *
   * Metodo condiviso da {@link exchangeCode} e {@link refreshToken}.
   *
   * @param body - Parametri form-encoded da inviare.
   * @returns Promise con la risposta token di Keycloak.
   * @throws {@link AuthError} Se la risposta non è 2xx.
   */
  private async _postToken(body: URLSearchParams): Promise<TokenResponse> {
    const response = await fetch(this.tokenEndpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
    });

    if (!response.ok) {
      const errorBody = await response.text().catch(() => response.statusText);
      throw new AuthError(`Token request failed: ${errorBody}`, response.status);
    }

    return response.json() as Promise<TokenResponse>;
  }
}
