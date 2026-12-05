// External URLs come from carrier/loan data. Only open HTTPS URLs.
export function safeHttps(value) {
  if (typeof value !== 'string') return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}

export function safePhone(value) {
  if (typeof value !== 'string' || !/^[+\d\s().-]+$/.test(value)) return null;
  const digits = value.replace(/\D/g, '');
  if (digits.length === 10) return '+1' + digits;
  return digits.length === 11 && digits.startsWith('1') ? '+' + digits : null;
}

export function formatMoney(value, language = 'es') {
  if (value === null || value === undefined || value === '') return null;
  const amount = Number(value);
  const locale = language === 'es' ? 'es-US' : 'en-US';
  return Number.isFinite(amount) && amount >= 0
    ? new Intl.NumberFormat(locale, { style: 'currency', currency: 'USD' }).format(amount)
    : null;
}

// Treat date-only values as calendar dates in UTC so they never shift a day by timezone.
export function formatDate(value, language = 'en') {
  if (typeof value !== 'string' || !value.trim()) return null;
  const raw = value.trim();
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})(?:$|T)/.exec(raw);
  let date;

  if (dateOnly) {
    const [, year, month, day] = dateOnly;
    date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
    if (
      date.getUTCFullYear() !== Number(year) ||
      date.getUTCMonth() !== Number(month) - 1 ||
      date.getUTCDate() !== Number(day)
    ) return raw;
  } else {
    date = new Date(raw);
    if (!Number.isFinite(date.getTime())) return raw;
  }

  const locale = language === 'es' ? 'es-US' : 'en-US';
  return new Intl.DateTimeFormat(locale, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date);
}
