// External URLs come from carrier/loan data. Only open HTTPS URLs.
export function safeHttps(value) {
  if (typeof value !== 'string') return null;
  try { const url = new URL(value); return url.protocol === 'https:' && !url.username && !url.password ? url.href : null; } catch { return null; }
}
export function safePhone(value) {
  if (typeof value !== 'string' || !/^[+\d\s().-]+$/.test(value)) return null;
  const digits = value.replace(/\D/g, '');
  if (digits.length === 10) return '+1' + digits;
  return digits.length === 11 && digits.startsWith('1') ? '+' + digits : null;
}
export function formatMoney(value) {
  if (value === null || value === undefined || value === '') return null;
  const amount = Number(value); return Number.isFinite(amount) && amount >= 0 ? new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(amount) : null;
}
