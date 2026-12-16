export function getTransactionUrl(value: unknown): string {
  const raw = String(value ?? '').trim();
  if (!raw) return '';
  if (/^https?:\/\//i.test(raw)) return raw;
  return `https://tonviewer.com/transaction/${encodeURIComponent(raw)}`;
}
