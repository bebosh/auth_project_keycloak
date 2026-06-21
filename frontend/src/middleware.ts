/**
 * @fileoverview Middleware di protezione route per Next.js App Router.
 *
 * Intercetta le request verso `/dashboard/*`, `/admin/*` e `/profile/*` e:
 * 1. Verifica la validità dell'access token leggendo i cookie.
 * 2. Tenta un refresh silenzioso se il token è scaduto (inline, senza BFF).
 * 3. Propaga i nuovi cookie nella response in caso di refresh riuscito.
 * 4. Aggiunge l'header `x-user-id` per i Server Components downstream.
 * 5. Reindirizza a `/login?returnTo=<path>` se non autenticato.
 *
 * Il refresh inline chiama direttamente Keycloak (evita round-trip aggiuntivo
 * verso la BFF API). Il middleware gira nel Node.js runtime (non Edge) per
 * compatibilità con le variabili d'ambiente server-side.
 *
 * @see src/lib/auth/next/cookies.ts per la struttura dei cookie.
 */

import { NextRequest, NextResponse } from 'next/server';
import { keycloakClient } from '@/lib/clients';
import { TOKEN_KEYS } from '@/lib/auth/core/tokenManager';

/** Route protette che richiedono autenticazione. */
const PROTECTED_PREFIXES = ['/dashboard', '/admin', '/profile'];

/**
 * Middleware principale Next.js.
 *
 * @param request - Oggetto request in ingresso.
 * @returns NextResponse con gli header appropriati, o redirect a /login.
 */
export async function middleware(request: NextRequest): Promise<NextResponse> {
  const { pathname } = request.nextUrl;

  const isProtected = PROTECTED_PREFIXES.some((p) => pathname.startsWith(p));
  if (!isProtected) return NextResponse.next();

  const accessToken = request.cookies.get(TOKEN_KEYS.access)?.value;
  const expiresAtRaw = request.cookies.get(TOKEN_KEYS.expiresAt)?.value;
  const refreshToken = request.cookies.get(TOKEN_KEYS.refresh)?.value;

  const now = Date.now();
  const expiresAt = expiresAtRaw ? Number(expiresAtRaw) : 0;

  // Token presente e non scaduto (con buffer 30s per latenza)
  const isValid = Boolean(accessToken) && expiresAt > 0 && now < expiresAt - 30_000;

  if (isValid && accessToken) {
    return _continueWithToken(request, accessToken);
  }

  // Token mancante o scaduto — tenta refresh inline
  if (refreshToken) {
    const refreshExpiresAtRaw = request.cookies.get(TOKEN_KEYS.refreshExpiresAt)?.value;
    const refreshExpiresAt = refreshExpiresAtRaw ? Number(refreshExpiresAtRaw) : 0;

    if (refreshExpiresAt > now) {
      try {
        const tokens = await keycloakClient.refreshToken(refreshToken);
        return _continueWithNewTokens(request, tokens, now);
      } catch {
        // Refresh token revocato o scaduto → redirect al login
      }
    }
  }

  const loginUrl = new URL('/login', request.url);
  loginUrl.searchParams.set('returnTo', pathname);
  return NextResponse.redirect(loginUrl);
}

export const config = {
  matcher: ['/dashboard/:path*', '/admin/:path*', '/profile/:path*'],
};

// ─── Privati ──────────────────────────────────────────────────────────────────

/**
 * Costruisce la NextResponse con header `x-user-id` estratto dal JWT.
 *
 * @param request - Request originale.
 * @param accessToken - JWT access token valido.
 * @returns NextResponse con header x-user-id.
 */
function _continueWithToken(request: NextRequest, accessToken: string): NextResponse {
  const response = NextResponse.next({
    request: { headers: new Headers(request.headers) },
  });
  const userId = _extractSub(accessToken);
  if (userId) response.headers.set('x-user-id', userId);
  return response;
}

/**
 * Imposta i nuovi cookie nella response dopo un refresh riuscito.
 *
 * @param request - Request originale.
 * @param tokens - Nuovi token Keycloak.
 * @param now - Timestamp corrente in ms.
 * @returns NextResponse con cookie aggiornati e header x-user-id.
 */
function _continueWithNewTokens(
  request: NextRequest,
  tokens: { access_token: string; refresh_token: string; id_token?: string; expires_in: number; refresh_expires_in: number },
  now: number,
): NextResponse {
  const response = NextResponse.next({
    request: { headers: new Headers(request.headers) },
  });

  const secure = process.env.NODE_ENV === 'production';
  const base = { httpOnly: true, secure, sameSite: 'strict' as const, path: '/' };
  const meta = { ...base, httpOnly: false };

  response.cookies.set(TOKEN_KEYS.access, tokens.access_token, { ...base, maxAge: tokens.expires_in });
  response.cookies.set(TOKEN_KEYS.refresh, tokens.refresh_token, { ...base, maxAge: tokens.refresh_expires_in });
  if (tokens.id_token) {
    response.cookies.set(TOKEN_KEYS.id, tokens.id_token, { ...base, maxAge: tokens.expires_in });
  }
  response.cookies.set(TOKEN_KEYS.expiresAt, String(now + tokens.expires_in * 1000), { ...meta, maxAge: tokens.expires_in });
  response.cookies.set(TOKEN_KEYS.refreshExpiresAt, String(now + tokens.refresh_expires_in * 1000), { ...meta, maxAge: tokens.refresh_expires_in });

  const userId = _extractSub(tokens.access_token);
  if (userId) response.headers.set('x-user-id', userId);

  return response;
}

/**
 * Decodifica il claim `sub` dal payload JWT senza verificare la firma.
 *
 * @param token - JWT access token.
 * @returns UUID utente, o undefined se il JWT è malformato.
 */
function _extractSub(token: string): string | undefined {
  try {
    const payload = JSON.parse(
      Buffer.from(token.split('.')[1], 'base64url').toString('utf8'),
    ) as Record<string, unknown>;
    return typeof payload['sub'] === 'string' ? payload['sub'] : undefined;
  } catch {
    return undefined;
  }
}
