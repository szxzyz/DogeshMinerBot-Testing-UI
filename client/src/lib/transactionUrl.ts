const ALLOWED_EXPLORER_HOSTS = new Set([
  "tonviewer.com",
  "www.tonviewer.com",
  "tonscan.org",
  "www.tonscan.org",
  "toncx.io",
  "www.toncx.io",
  "explorer.toncoin.org",
]);

/**
 * Build an explorer URL for a withdrawal transaction.
 *
 * An absolute URL is only accepted when it points at a known TON explorer over
 * HTTPS; everything else is treated as a transaction hash. This prevents an
 * admin/API-supplied `transactionHash` from turning into a phishing link.
 */
export function getTransactionUrl(value: unknown): string {
  const raw = String(value ?? "").trim();
  if (!raw) return "";

  try {
    const parsed = new URL(raw);
    if (parsed.protocol === "https:" && ALLOWED_EXPLORER_HOSTS.has(parsed.hostname.toLowerCase())) {
      return parsed.toString();
    }
    // Any other absolute URL is untrusted — do not render it as a link.
    if (parsed.protocol) return "";
  } catch {
    // Not an absolute URL: treat as a bare hash below.
  }

  if (raw.includes("://") || /^[a-z][a-z0-9+.-]*:/i.test(raw)) return "";
  return `https://tonviewer.com/transaction/${encodeURIComponent(raw)}`;
}
