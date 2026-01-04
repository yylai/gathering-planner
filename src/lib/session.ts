import { createHmac, timingSafeEqual } from "crypto";

const SESSION_SECRET = process.env.EVENT_SESSION_SECRET || "default-secret-change-in-production";
const SESSION_COOKIE_NAME = "event_session";
const SESSION_MAX_AGE = 60 * 60 * 24 * 30; // 30 days

export interface SessionData {
  email: string;
  timestamp: number;
}

/**
 * Sign session data and return a token
 */
export function signSession(data: SessionData): string {
  const payload = JSON.stringify(data);
  const hmac = createHmac("sha256", SESSION_SECRET);
  hmac.update(payload);
  const signature = hmac.digest("hex");
  return `${Buffer.from(payload).toString("base64url")}.${signature}`;
}

/**
 * Verify and parse session token
 */
export function verifySession(token: string): SessionData | null {
  try {
    const [payloadBase64, signature] = token.split(".");
    if (!payloadBase64 || !signature) {
      return null;
    }

    const payload = Buffer.from(payloadBase64, "base64url").toString("utf-8");
    const hmac = createHmac("sha256", SESSION_SECRET);
    hmac.update(payload);
    const expectedSignature = hmac.digest("hex");

    // Use timing-safe comparison to prevent timing attacks
    if (
      signature.length !== expectedSignature.length ||
      !timingSafeEqual(Buffer.from(signature), Buffer.from(expectedSignature))
    ) {
      return null;
    }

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
export function getSessionFromRequest(request: Request): SessionData | null {
  const cookies = request.headers.get("cookie");
  if (!cookies) {
    return null;
  }

  const sessionCookie = cookies
    .split(";")
    .map((c) => c.trim())
    .find((c) => c.startsWith(`${SESSION_COOKIE_NAME}=`));

  if (!sessionCookie) {
    return null;
  }

  const token = sessionCookie.split("=")[1];
  if (!token) {
    return null;
  }

  return verifySession(token);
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
export function createSessionCookie(data: SessionData): string {
  const token = signSession(data);
  return `${SESSION_COOKIE_NAME}=${token}; HttpOnly; Secure; SameSite=Lax; Max-Age=${SESSION_MAX_AGE}; Path=/`;
}

/**
 * Create a Set-Cookie header to clear the session
 */
export function clearSessionCookie(): string {
  return `${SESSION_COOKIE_NAME}=; HttpOnly; Secure; SameSite=Lax; Max-Age=0; Path=/`;
}

