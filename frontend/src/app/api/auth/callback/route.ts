/**
 * @fileoverview GET /api/auth/callback — Completamento flusso OAuth2 + PKCE.
 *
 * Riceve il codice di autorizzazione da Keycloak dopo il login:
 * 1. Legge `code` e `state` dai query param.
 * 2. Verifica `state` contro il cookie `oauth_state` (protezione CSRF).
 * 3. Legge `pkce_verifier` dal cookie di sessione.
 * 4. Scambia il codice con i token chiamando `keycloakClient.exchangeCode()`.
 * 5. Salva i token come cookie HTTP-only tramite `setTokenCookies()`.
 * 6. Reindirizza a `returnTo` (salvato nel cookie durante il login).
 */

import { cookies } from 'next/headers';
import { NextRequest, NextResponse } from 'next/server';
import { setTokenCookies } from '@/lib/auth/next/cookies';
import { keycloakClient } from '@/lib/clients';

const REDIRECT_URI = `${process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000'}/api/auth/callback`;

/**
 * Handler GET `/api/auth/callback`.
 *
 * @param request - Request con query params `code`, `state` (e opzionalmente `error`).
 * @returns Redirect a dashboard (o returnTo), oppure redirect a /login in caso di errore.
 */
export async function GET(request: NextRequest): Promise<NextResponse> {
  const { searchParams } = request.nextUrl;
  const code = searchParams.get('code');
  const state = searchParams.get('state');
  const error = searchParams.get('error');

  if (error) {
    console.error('[callback] Keycloak error:', error, searchParams.get('error_description'));
    return NextResponse.redirect(new URL('/login?error=auth_failed', request.url));
  }

  if (!code || !state) {
    return NextResponse.redirect(new URL('/login?error=missing_params', request.url));
  }

  const cookieStore = cookies();
  const storedState = cookieStore.get('oauth_state')?.value;
  const codeVerifier = cookieStore.get('pkce_verifier')?.value;
  const returnTo = cookieStore.get('auth_return_to')?.value ?? '/dashboard';

  // Pulizia cookie PKCE (usa-e-getta)
  cookieStore.delete('oauth_state');
  cookieStore.delete('pkce_verifier');
  cookieStore.delete('auth_return_to');

  if (!storedState || storedState !== state) {
    return NextResponse.redirect(new URL('/login?error=state_mismatch', request.url));
  }

  if (!codeVerifier) {
    return NextResponse.redirect(new URL('/login?error=missing_verifier', request.url));
  }

  try {
    const tokens = await keycloakClient.exchangeCode({ code, redirectUri: REDIRECT_URI, codeVerifier });
    setTokenCookies(cookieStore, tokens);
    return NextResponse.redirect(new URL(returnTo, request.url));
  } catch (err) {
    console.error('[callback] Token exchange failed:', err);
    return NextResponse.redirect(new URL('/login?error=token_exchange', request.url));
  }
}
