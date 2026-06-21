/**
 * @fileoverview POST /api/auth/refresh — Rinnovo silenzioso dell'access token.
 *
 * Chiamato dall'`AuthProvider` (hooks.ts) quando l'access token sta per scadere
 * (buffer 1 minuto) e dal middleware in caso di token già scaduto.
 *
 * 1. Legge il `refresh_token` dai cookie HTTP-only.
 * 2. Chiama `keycloakClient.refreshToken()`.
 * 3. Aggiorna i cookie con i nuovi token.
 * 4. Restituisce 200 OK o 401 Unauthorized.
 */

import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { setTokenCookies } from '@/lib/auth/next/cookies';
import { keycloakClient } from '@/lib/clients';
import { TOKEN_KEYS } from '@/lib/auth/core/tokenManager';

/**
 * Handler POST `/api/auth/refresh`.
 *
 * @returns `{ ok: true }` con nuovi cookie, oppure 401.
 */
export async function POST(): Promise<NextResponse> {
  const cookieStore = cookies();
  const refreshToken = cookieStore.get(TOKEN_KEYS.refresh)?.value;

  if (!refreshToken) {
    return NextResponse.json({ detail: 'Refresh token mancante' }, { status: 401 });
  }

  try {
    const tokens = await keycloakClient.refreshToken(refreshToken);
    setTokenCookies(cookieStore, tokens);
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('[refresh] Token refresh failed:', err);
    // Pulizia cookie per forzare re-login
    Object.values(TOKEN_KEYS).forEach((k) => cookieStore.delete(k));
    return NextResponse.json({ detail: 'Sessione scaduta' }, { status: 401 });
  }
}
