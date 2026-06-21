/**
 * @fileoverview POST /api/auth/logout — Revoca token e pulizia sessione.
 *
 * 1. Legge `refresh_token` e `id_token` dai cookie.
 * 2. Revoca il refresh token lato Keycloak (RFC 7009) — best effort.
 * 3. Cancella tutti i cookie di autenticazione.
 * 4. Restituisce `{ ok: true, logoutUrl }` con l'URL di logout Keycloak completo
 *    (include `id_token_hint` e `post_logout_redirect_uri`) per invalidare
 *    la sessione SSO — il client deve navigarci per un logout completo.
 */

import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { clearTokenCookies } from '@/lib/auth/next/cookies';
import { keycloakClient } from '@/lib/clients';
import { TOKEN_KEYS } from '@/lib/auth/core/tokenManager';

const POST_LOGOUT_REDIRECT = `${process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000'}`;

/**
 * Handler POST `/api/auth/logout`.
 *
 * @returns JSON con `logoutUrl` per il redirect SSO, oppure semplice `{ ok: true }`.
 */
export async function POST(): Promise<NextResponse> {
  const cookieStore = cookies();
  const refreshToken = cookieStore.get(TOKEN_KEYS.refresh)?.value;
  const idToken = cookieStore.get(TOKEN_KEYS.id)?.value;

  // Revoca refresh token — best effort (errori non bloccanti)
  if (refreshToken) {
    await keycloakClient.revokeToken(refreshToken).catch((err) => {
      console.warn('[logout] Token revocation failed (non-blocking):', err);
    });
  }

  // Pulizia cookie locali
  clearTokenCookies(cookieStore);

  // URL di logout Keycloak per invalidare la sessione SSO
  const logoutUrl = keycloakClient.buildLogoutUrl({
    redirectUri: POST_LOGOUT_REDIRECT,
    idToken,
  });

  return NextResponse.json({ ok: true, logoutUrl });
}
