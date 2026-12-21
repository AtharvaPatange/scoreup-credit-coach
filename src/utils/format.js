export const inr = (n) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(Math.round(n || 0));

export const pct = (x) => (x == null ? '—' : `${Math.round(x * 100)}%`);

export const signed = (n) => (n > 0 ? `+${n}` : `${n}`);

export const scoreText = (s) => (s == null ? 'NH' : String(s));

export function nextDueDate(dueDay, from = new Date()) {
  const d = new Date(from.getFullYear(), from.getMonth(), Math.min(dueDay, 28));
  if (d < new Date(from.getFullYear(), from.getMonth(), from.getDate())) d.setMonth(d.getMonth() + 1);
  return d;
}

export function daysUntil(date, from = new Date()) {
  const a = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  return Math.round((date - a) / 86400000);
}
