const inr = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 2,
  minimumFractionDigits: 0,
});

export const formatINR = (amount: number) => inr.format(Math.round(amount * 100) / 100);

/** Keep only digits; drop a leading +91 / 91 / 0 from pasted numbers. */
export function normalisePhone(input: string): string {
  let d = input.replace(/\D/g, '');
  if (d.length > 10 && d.startsWith('91')) d = d.slice(2);
  if (d.length === 11 && d.startsWith('0')) d = d.slice(1);
  return d.slice(0, 10);
}

export const isValidIndianMobile = (digits: string) => /^[6-9]\d{9}$/.test(digits);

/** +91 98410 23456 */
export function formatPhone(digits: string): string {
  const d = normalisePhone(digits);
  if (d.length !== 10) return d;
  return `+91 ${d.slice(0, 5)} ${d.slice(5)}`;
}

export const isValidPincode = (p: string) => /^[1-9]\d{5}$/.test(p);

const pad = (n: number) => String(n).padStart(2, '0');

export function toISODate(ts: number): string {
  const d = new Date(ts);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function parseISODate(date: string): Date {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(date: string, days: number): string {
  const d = parseISODate(date);
  d.setDate(d.getDate() + days);
  return toISODate(d.getTime());
}

/** Whole calendar days between two timestamps (local time). */
export function calendarDaysBetween(from: number, to: number): number {
  const a = parseISODate(toISODate(from)).getTime();
  const b = parseISODate(toISODate(to)).getTime();
  return Math.round((b - a) / 86_400_000);
}

export function formatDate(date: string, opts: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'short' }) {
  return parseISODate(date).toLocaleDateString('en-IN', opts);
}

export function formatDateTime(ts: number) {
  return new Date(ts).toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
}

export function formatTime(ts: number) {
  return new Date(ts).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true });
}

export function relativeDay(date: string, today: string): string {
  const diff = Math.round((parseISODate(date).getTime() - parseISODate(today).getTime()) / 86_400_000);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Tomorrow';
  if (diff === -1) return 'Yesterday';
  return formatDate(date);
}

export function timeAgo(ts: number, now: number): string {
  const s = Math.max(0, Math.round((now - ts) / 1000));
  if (s < 60) return 'just now';
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  return `${d} d ago`;
}

export const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join('');
