/**
 * Return a URL that is safe to place in an anchor href.
 *
 * Only absolute HTTPS URLs are allowed. `javascript:`, `data:`, `blob:` and
 * plain-HTTP links are rejected so stored task/admin links cannot execute
 * script or downgrade transport.
 */
export function safeExternalHref(value: unknown): string | undefined {
  const raw = String(value ?? "").trim();
  if (!raw) return undefined;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === "https:" ? parsed.toString() : undefined;
  } catch {
    return undefined;
  }
}

/** Safe href for Telegram links; falls back to undefined for anything else. */
export function safeTelegramHref(value: unknown): string | undefined {
  const href = safeExternalHref(value);
  if (!href) return undefined;
  const host = new URL(href).hostname.toLowerCase();
  return host === "t.me" || host === "telegram.me" || host === "telegram.dog" ? href : undefined;
}
