/**
 * HTML sanitization utilities to prevent XSS attacks
 * Escapes HTML special characters to prevent script injection
 * Compatible with Cloudflare Workers runtime
 */

/**
 * Escapes HTML special characters to prevent XSS attacks
 * Converts <, >, &, ", ' to their HTML entity equivalents
 */
export function sanitizeHtml(text: string | null | undefined): string | null {
  if (!text) {
    return null;
  }

  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#x27;")
    .replace(/\//g, "&#x2F;");
}

/**
 * Sanitizes a string by removing or escaping potentially dangerous content
 * This is a more aggressive sanitization that also handles control characters
 */
export function sanitizeText(text: string | null | undefined): string | null {
  if (!text) {
    return null;
  }

  // Trim whitespace
  const trimmed = text.trim();
  if (trimmed.length === 0) {
    return null;
  }

  // Remove control characters (except newlines, tabs, carriage returns)
  const cleaned = trimmed.replace(/[\x00-\x08\x0B-\x0C\x0E-\x1F\x7F]/g, "");

  // Escape HTML
  return sanitizeHtml(cleaned);
}

