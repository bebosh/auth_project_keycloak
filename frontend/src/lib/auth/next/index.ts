/**
 * @fileoverview Barrel export del modulo auth-next (adapter Next.js).
 *
 * Esporta le API pubbliche del layer Next.js dell'Auth SDK:
 * - Helpers server-side per cookie e sessione
 * - React hooks e Provider per Client Components
 * - Hook TanStack Query per il pannello admin
 *
 * @example
 * // Server Component o Route Handler
 * import { getSession, requireSession, setTokenCookies } from '@/lib/auth/next';
 *
 * // Client Component
 * import { useAuth, AuthProvider } from '@/lib/auth/next';
 *
 * // Admin panel
 * import { useUsers, useCreateUser } from '@/lib/auth/next';
 */

// Cookie helpers (server-side only)
export type { CookieStore, ServerCookieOptions } from './cookies';
export { clearTokenCookies, createServerCookieStorage, setTokenCookies } from './cookies';

// Session adapter (server-side only)
export type { Session } from './adapter';
export { getSession, hasRole, requireAdmin, requireSession } from './adapter';

// React hooks (client-side)
export type { AuthContextValue, AuthUser } from './hooks';
export { AuthProvider, useAuth } from './hooks';

// Admin hooks (client-side, TanStack Query)
export type { UserListParams } from './adminHooks';
export {
  useCreateUser,
  useDeleteUser,
  useUpdateUser,
  useUser,
  useUsers,
} from './adminHooks';
