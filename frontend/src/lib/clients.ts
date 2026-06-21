/**
 * @fileoverview Singleton delle istanze dei client SDK.
 *
 * Crea e riusa le istanze di KeycloakClient e AdminClient configurate
 * tramite variabili d'ambiente. Importare da qui per evitare istanze duplicate.
 *
 * KeycloakClient usa NEXT_PUBLIC_* (disponibili sia server che browser).
 * AdminClient usa AUTH_SERVICE_URL (server-only).
 */

import { AdminClient } from './auth/core/adminClient';
import { KeycloakClient } from './auth/core/keycloakClient';

export const keycloakClient = new KeycloakClient({
  url: process.env.NEXT_PUBLIC_KEYCLOAK_URL ?? 'http://localhost:8080',
  realm: process.env.NEXT_PUBLIC_KEYCLOAK_REALM ?? 'travel-app',
  clientId: process.env.NEXT_PUBLIC_KEYCLOAK_CLIENT_ID ?? 'travel-app',
});

export const adminClient = new AdminClient(
  process.env.AUTH_SERVICE_URL ?? 'http://auth-service:8000',
);

export const AUTH_SERVICE_URL =
  process.env.AUTH_SERVICE_URL ?? 'http://auth-service:8000';

export const APP_SERVICE_URL =
  process.env.APP_SERVICE_URL ?? 'http://app-service:8001';
