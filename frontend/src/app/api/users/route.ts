/**
 * @fileoverview POST /api/users — Registrazione nuovo utente.
 *
 * Proxy verso Auth Service `POST /api/v1/users`.
 * Non richiede autenticazione (endpoint pubblico).
 *
 * Auth Service crea l'utente su Keycloak, invia l'email di verifica tramite
 * MailHog (dev) e sincronizza l'utente nell'App Service via webhook.
 */

import { NextRequest, NextResponse } from 'next/server';
import { AUTH_SERVICE_URL } from '@/lib/clients';

/**
 * Handler POST `/api/users`.
 *
 * @param request - Body JSON con `email`, `username`, `first_name`, `last_name`, `password`.
 * @returns Risposta dell'Auth Service (201 Created o errore).
 */
export async function POST(request: NextRequest): Promise<NextResponse> {
  const body = await request.text();

  const response = await fetch(`${AUTH_SERVICE_URL}/api/v1/users`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body,
  });

  const data = await response.json();
  return NextResponse.json(data, { status: response.status });
}
