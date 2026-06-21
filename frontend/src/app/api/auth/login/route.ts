/**
 * @fileoverview GET /api/auth/login — Avvio flusso OAuth2 + PKCE.
 *
 * 1. Genera `codeVerifier` (128 char) e `codeChallenge` (S256) tramite pkce.ts.
 * 2. Genera un `state` random per protezione CSRF.
 * 3. Salva `codeVerifier` e `state` in cookie HTTP-only di sessione.
 * 4. Reindirizza il browser all'endpoint di autorizzazione di Keycloak.
 *
 * Il parametro opzionale `returnTo` (query string) viene salvato in un cookie
 * per redirigere l'utente alla pagina originale dopo il login.
 *
 * @see /api/auth/callback per la gestione del codice restituito da Keycloak.
 */

import { cookies } from 'next/headers';
import { NextRequest, NextResponse } from 'next/server';
import { generatePKCEParams } from '@/lib/auth/core/pkce';
import { keycloakClient } from '@/lib/clients';

const REDIRECT_URI = `${process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000'}/api/auth/callback`;

/** Cookie di sessione (no maxAge → scadono alla chiusura del browser). */
const SESSION_COOKIE_OPTS = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax' as const, // lax per permettere redirect da Keycloak (cross-site)
  path: '/',
};

/**
 * Handler GET `/api/auth/login`.
 *
 * @param request - Request con eventuale query param `returnTo`.
 * @returns Redirect a Keycloak /auth.
 */
export async function GET(request: NextRequest): Promise<NextResponse> {
  const returnTo = request.nextUrl.searchParams.get('returnTo') ?? '/dashboard';

  const { codeVerifier, codeChallenge, state } = await generatePKCEParams();

  const cookieStore = cookies();
  cookieStore.set('pkce_verifier', codeVerifier, SESSION_COOKIE_OPTS);
  cookieStore.set('oauth_state', state, SESSION_COOKIE_OPTS);
  cookieStore.set('auth_return_to', returnTo, { ...SESSION_COOKIE_OPTS, maxAge: 600 });

  const loginUrl = keycloakClient.buildLoginUrl({
    redirectUri: REDIRECT_URI,
    codeChallenge,
    state,
  });

  return NextResponse.redirect(loginUrl);
}
