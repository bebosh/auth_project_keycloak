/**
 * @fileoverview Implementazione PKCE (Proof Key for Code Exchange) per OAuth2.
 *
 * Implementa RFC 7636 usando la Web Crypto API nativa, disponibile sia nel browser
 * (window.crypto) sia in Node.js 18+ (globalThis.crypto). Non ha dipendenze esterne.
 *
 * Il flusso PKCE aggiunge un layer di sicurezza al Authorization Code Flow:
 * 1. Il client genera `code_verifier` (segreto locale) e `code_challenge` (hash pubblico).
 * 2. Il `code_challenge` viene inviato a Keycloak nel redirect URL.
 * 3. Nel callback, Keycloak verifica che `code_verifier` corrisponda al challenge salvato.
 * 4. Questo previene attacchi di intercettazione del codice di autorizzazione.
 *
 * @see {@link https://datatracker.ietf.org/doc/html/rfc7636} RFC 7636 - PKCE
 */

import type { PKCEParams } from './types';

/** Charset URL-safe per code_verifier e state (RFC 7636 §4.1). */
const PKCE_CHARSET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~';

/** Lunghezza del code_verifier in caratteri (RFC 7636: 43-128). */
const VERIFIER_LENGTH = 128;

/** Lunghezza del state in caratteri (sufficiente per protezione CSRF). */
const STATE_LENGTH = 32;

/**
 * Genera una stringa casuale URL-safe usando la Web Crypto API.
 *
 * @param length - Numero di caratteri da generare.
 * @returns Stringa casuale di `length` caratteri dal charset URL-safe.
 */
function generateRandomString(length: number): string {
  const array = new Uint8Array(length);
  crypto.getRandomValues(array);
  return Array.from(array, (byte) => PKCE_CHARSET[byte % PKCE_CHARSET.length]).join('');
}

/**
 * Codifica un ArrayBuffer in base64url (senza padding `=`).
 * Usato per convertire il digest SHA-256 nel formato richiesto da RFC 7636.
 *
 * @param buffer - Buffer da codificare.
 * @returns Stringa base64url senza padding.
 */
function base64urlEncode(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chars = Array.from(bytes, (b) => String.fromCharCode(b));
  return btoa(chars.join(''))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=/g, '');
}

/**
 * Genera il `code_verifier` PKCE: stringa casuale di 128 caratteri URL-safe.
 *
 * Il verifier viene salvato temporaneamente in un cookie HTTP-only durante il
 * redirect a Keycloak e recuperato nel callback per completare lo scambio code→token.
 *
 * @returns Stringa casuale di 128 caratteri (charset RFC 7636).
 *
 * @example
 * const verifier = generateVerifier();
 * // "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk..." (128 chars)
 */
export function generateVerifier(): string {
  return generateRandomString(VERIFIER_LENGTH);
}

/**
 * Genera il `code_challenge` S256 a partire dal `code_verifier`.
 *
 * Calcola SHA-256 del verifier e codifica il risultato in base64url:
 * `code_challenge = BASE64URL(SHA256(ASCII(code_verifier)))`
 *
 * @param verifier - Il code_verifier generato da {@link generateVerifier}.
 * @returns Promise che risolve con il code_challenge base64url (S256).
 *
 * @example
 * const verifier = generateVerifier();
 * const challenge = await generateChallenge(verifier);
 * // "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM"
 */
export async function generateChallenge(verifier: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(verifier);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return base64urlEncode(digest);
}

/**
 * Genera il parametro `state` per la protezione CSRF nel flusso OAuth2.
 *
 * Il state viene incluso nel redirect URL verso Keycloak e verificato
 * nel callback per assicurarsi che la risposta corrisponda alla request originale.
 *
 * @returns Stringa casuale di 32 caratteri URL-safe.
 */
export function generateState(): string {
  return generateRandomString(STATE_LENGTH);
}

/**
 * Genera tutti i parametri PKCE in un'unica chiamata.
 *
 * Comodo per la generazione completa prima del redirect a Keycloak:
 * salva `codeVerifier` e `state` nei cookie, invia `codeChallenge` nell'URL.
 *
 * @returns Promise con { codeVerifier, codeChallenge, state }.
 *
 * @example
 * const pkce = await generatePKCEParams();
 * // Salva pkce.codeVerifier e pkce.state in cookie HTTP-only
 * // Usa pkce.codeChallenge nel redirect URL verso Keycloak
 */
export async function generatePKCEParams(): Promise<PKCEParams> {
  const codeVerifier = generateVerifier();
  const [codeChallenge, state] = await Promise.all([
    generateChallenge(codeVerifier),
    Promise.resolve(generateState()),
  ]);
  return { codeVerifier, codeChallenge, state };
}
