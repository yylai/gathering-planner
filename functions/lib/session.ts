/**
 * Session management for Cloudflare Workers using Web Crypto API
 * Replaces Node.js crypto with Web Crypto for HMAC-based session signing
 */

const SESSION_COOKIE_NAME = "event_session";
const SESSION_MAX_AGE = 60 * 60 * 24 * 30; // 30 days in seconds

export interface SessionData {
  email: string;
  timestamp: number;
}

interface Env {
  EVENT_SESSION_SECRET: string;
}

const encoder = new TextEncoder();
const decoder = new TextDecoder();

/**
 * Convert ArrayBuffer to base64url encoding
 */
function arrayBufferToBase64Url(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=/g, '');
}

/**
 * Convert base64url to ArrayBuffer
 */
function base64UrlToArrayBuffer(base64url: string): ArrayBuffer {
  const base64 = base64url
    .replace(/-/g, '+')
    .replace(/_/g, '/');
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

/**
 * Create HMAC signature using Web Crypto API
 */
async function sign(secret: string, data: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );

  const signature = await crypto.subtle.sign(
    'HMAC',
    key,
    encoder.encode(data)
  );

  return arrayBufferToBase64Url(signature);
}

/**
 * Verify HMAC signature using constant-time comparison
 */
async function verify(secret: string, data: string, signature: string): Promise<boolean> {
  const expectedSignature = await sign(secret, data);

  // Constant-time comparison to prevent timing attacks
  if (signature.length !== expectedSignature.length) {
    return false;
  }

  let result = 0;
  for (let i = 0; i < signature.length; i++) {
    result |= signature.charCodeAt(i) ^ expectedSignature.charCodeAt(i);
  }

  return result === 0;
}

/**
 * Sign session data and create a token
 */
async function signSession(env: Env, data: SessionData): Promise<string> {
  const payload = JSON.stringify(data);
  const payloadBase64 = arrayBufferToBase64Url(encoder.encode(payload));
  const signature = await sign(env.EVENT_SESSION_SECRET, payloadBase64);
  return `${payloadBase64}.${signature}`;
}

/**
 * Verify and parse session token
 */
async function verifySession(env: Env, token: string): Promise<SessionData | null> {
  try {
    const [payloadBase64, signature] = token.split('.');
    if (!payloadBase64 || !signature) {
      return null;
    }

    const isValid = await verify(env.EVENT_SESSION_SECRET, payloadBase64, signature);
    if (!isValid) {
      return null;
    }

    const payload = decoder.decode(base64UrlToArrayBuffer(payloadBase64));
    const data: SessionData = JSON.parse(payload);

    // Check if session is expired (30 days)
    const now = Date.now();
    if (now - data.timestamp > SESSION_MAX_AGE * 1000) {
      return null;
    }

    return data;
  } catch {
    return null;
  }
}

/**
 * Get session from request cookies
 */
export async function getSessionFromRequest(env: Env, request: Request): Promise<SessionData | null> {
  const cookies = request.headers.get('cookie');
  if (!cookies) {
    return null;
  }

  const sessionCookie = cookies
    .split(';')
    .map(c => c.trim())
    .find(c => c.startsWith(`${SESSION_COOKIE_NAME}=`));

  if (!sessionCookie) {
    return null;
  }

  const token = sessionCookie.split('=')[1];
  if (!token) {
    return null;
  }

  return verifySession(env, decodeURIComponent(token));
}

/**
 * Create a Set-Cookie header for the session
 *
 * Security settings:
 * - HttpOnly: Prevents JavaScript access to cookie (XSS protection)
 * - Secure: Only sent over HTTPS
 * - SameSite=Lax: Provides CSRF protection for GET requests and top-level POST requests
 *   Note: For stricter CSRF protection, consider SameSite=Strict, but this may break
 *   legitimate cross-site navigation scenarios. Origin header validation provides additional protection.
 */
export async function createSessionCookie(env: Env, data: SessionData): Promise<string> {
  const token = await signSession(env, data);
  return `${SESSION_COOKIE_NAME}=${token}; HttpOnly; Secure; SameSite=Lax; Max-Age=${SESSION_MAX_AGE}; Path=/`;
}

/**
 * Create a Set-Cookie header to clear the session
 */
export function clearSessionCookie(): string {
  return `${SESSION_COOKIE_NAME}=; HttpOnly; Secure; SameSite=Lax; Max-Age=0; Path=/`;
}
