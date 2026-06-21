/**
 * @fileoverview POST /api/users/forgot-password — Reset password via email.
 *
 * Proxy verso Auth Service `POST /api/v1/users/forgot-password`.
 * Endpoint pubblico (non richiede autenticazione).
 *
 * Auth Service invia l'email di reset tramite Keycloak/MailHog.
 * Anti-enumerazione: risponde sempre 200 OK anche se l'email non esiste.
 */

import { NextRequest, NextResponse } from 'next/server';
import { AUTH_SERVICE_URL } from '@/lib/clients';

/**
 * Handler POST `/api/users/forgot-password`.
 *
 * @param request - Body JSON con `email`.
 * @returns Sempre 200 OK (anti-enumerazione).
 */
export async function POST(request: NextRequest): Promise<NextResponse> {
  const body = await request.text();

  await fetch(`${AUTH_SERVICE_URL}/api/v1/users/forgot-password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body,
  }).catch((err) => {
    console.error('[forgot-password] Auth service error:', err);
  });

  // Risposta uniforme per anti-enumerazione
  return NextResponse.json({ message: 'Se l\'email esiste, riceverai le istruzioni per il reset.' });
}
