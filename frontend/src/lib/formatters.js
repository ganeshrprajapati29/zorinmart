const inr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
const num = new Intl.NumberFormat('en-IN');

const money = new Map([['INR', inr]]);
/** Formats an integer minor amount (paise / fen / cents). Returns null when price is not disclosed. */
export function formatPrice(priceMinor, currency = 'INR') {
  if (priceMinor == null) return null;
  const code = /^[A-Z]{3}$/.test(currency || '') ? currency : 'INR';
  if (!money.has(code)) money.set(code, new Intl.NumberFormat('en-IN', { style: 'currency', currency: code, maximumFractionDigits: 2 }));
  return money.get(code).format(priceMinor / 100);
}

export const formatNumber = (n) => num.format(n ?? 0);

export function formatDate(value, opts = { day: 'numeric', month: 'short', year: 'numeric' }) {
  if (!value) return '';
  return new Intl.DateTimeFormat('en-IN', opts).format(new Date(value));
}

export const pluralize = (n, word, plural = `${word}s`) => `${formatNumber(n)} ${n === 1 ? word : plural}`;

export const cn = (...classes) => classes.filter(Boolean).join(' ');
