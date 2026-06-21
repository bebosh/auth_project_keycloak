/**
 * @fileoverview Barrel export del modulo auth-core.
 *
 * Esporta tutte le API pubbliche del layer core dell'Auth SDK.
 * Questo modulo è framework-agnostic e può essere estratto come pacchetto npm
 * separato senza modifiche.
 *
 * @example
 * // Importazione dal layer core
 * import { KeycloakClient, TokenManager, generatePKCEParams } from '@/lib/auth/core';
 *
 * @packageDocumentation
 */

// Tipi e interfacce condivisi
export type {
  CookieOptions,
  CreateUserPayload,
  KeycloakConfig,
  PKCEParams,
  TokenResponse,
  TokenSet,
  TokenStorage,
  UpdateUserPayload,
  UserInfo,
  UserListResponse,
  UserResponse,
} from './types';

// Classi di errore
export { AdminApiError, AuthError } from './types';

// PKCE
export { generateChallenge, generatePKCEParams, generateState, generateVerifier } from './pkce';

// Token Manager
export { TOKEN_KEYS, TokenManager } from './tokenManager';

// Keycloak Client
export { KeycloakClient } from './keycloakClient';

// Admin Client
export { AdminClient } from './adminClient';
