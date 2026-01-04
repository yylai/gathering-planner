/**
 * CSRF protection utilities
 * Validates request origin to prevent Cross-Site Request Forgery attacks
 * Compatible with Cloudflare Workers runtime
 */

/**
 * Validates the request origin to prevent CSRF attacks
 * Checks that the Origin or Referer header matches the expected host
 *
 * @param request - The incoming request
 * @param allowedOrigins - Optional array of allowed origins (defaults to same-origin)
 * @returns true if the request origin is valid, false otherwise
 */
export function validateOrigin(request: Request, allowedOrigins?: string[]): boolean {
  const origin = request.headers.get("Origin");
  const referer = request.headers.get("Referer");
  const host = request.headers.get("Host");

  // For same-origin requests, Origin header may be null
  // In that case, check Referer header or allow if no Origin/Referer (same-origin)
  if (!origin && !referer) {
    // Same-origin request (no Origin/Referer header)
    return true;
  }

  // If allowedOrigins is provided, check against that list
  if (allowedOrigins && allowedOrigins.length > 0) {
    if (origin && allowedOrigins.includes(origin)) {
      return true;
    }
    if (referer) {
      const refererUrl = new URL(referer);
      const refererOrigin = `${refererUrl.protocol}//${refererUrl.host}`;
      if (allowedOrigins.includes(refererOrigin)) {
        return true;
      }
    }
    return false;
  }

  // Default: check that Origin/Referer matches the Host header
  if (host) {
    const protocol = request.url.startsWith("https://") ? "https://" : "http://";
    const expectedOrigin = `${protocol}${host}`;

    if (origin === expectedOrigin) {
      return true;
    }

    if (referer) {
      try {
        const refererUrl = new URL(referer);
        const refererOrigin = `${refererUrl.protocol}//${refererUrl.host}`;
        if (refererOrigin === expectedOrigin) {
          return true;
        }
      } catch {
        // Invalid Referer URL, reject
        return false;
      }
    }
  }

  return false;
}

