/**
 * @fileoverview GET /api/auth/me — Profilo utente autenticato.
 *
 * Chiamato da `AuthProvider` (hooks.ts) al mount per caricare lo stato
 * dell'utente nel Context React. Combina:
 * - Validazione token tramite Auth Service `/api/v1/auth/validate`
 * - Userinfo da Keycloak `/userinfo`
 *
 * Restituisce `AuthUser` (vedi hooks.ts) pronto per il Context React.
 * Risponde 401 se il token è assente o non valido.
 */

import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { keycloakClient } from '@/lib/clients';
import { TOKEN_KEYS } from '@/lib/auth/core/tokenManager';
import { AUTH_SERVICE_URL } from '@/lib/clients';

/**
 * Handler GET `/api/auth/me`.
 *
 * @returns Profilo utente come `AuthUser`, oppure 401.
 */
export async function GET(): Promise<NextResponse> {
  const cookieStore = cookies();
  const accessToken = cookieStore.get(TOKEN_KEYS.access)?.value;

  if (!accessToken) {
    return NextResponse.json({ detail: 'Non autenticato' }, { status: 401 });
  }

  // Validazione formale tramite Auth Service (introspection endpoint)
  const validateResponse = await fetch(`${AUTH_SERVICE_URL}/api/v1/auth/validate`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (!validateResponse.ok) {
    return NextResponse.json({ detail: 'Token non valido' }, { status: 401 });
  }

  // Userinfo da Keycloak per i claim freschi (nome, email, ruoli)
  try {
    const userInfo = await keycloakClient.getUserInfo(accessToken);
    return NextResponse.json({
      sub: userInfo.sub,
      email: userInfo.email,
      username: userInfo.preferred_username,
      firstName: userInfo.given_name,
      lastName: userInfo.family_name,
      roles: userInfo.roles ?? [],
      isAdmin: (userInfo.roles ?? []).includes('admin'),
    });
  } catch (err) {
    console.error('[me] Userinfo request failed:', err);
    return NextResponse.json({ detail: 'Errore recupero profilo' }, { status: 500 });
  }
}
