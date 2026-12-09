// Tiện ích: parse số kiểu VN, ngày, cache.

/** Parse số từ Google Sheets: number, "1.234.567", "1,234,567 ₫", "2,10%", "12.5" */
export function num(v: unknown): number {
  if (v === null || v === undefined || v === '') return 0;
  if (typeof v === 'number') return isFinite(v) ? v : 0;
  let s = String(v).replace(/[₫\s ]/g, '').trim();
  if (!s || s === '-' || s === 'N/A') return 0;
  let pct = false;
  if (s.endsWith('%')) { pct = true; s = s.slice(0, -1); }
  let out: number;
  if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) out = parseFloat(s.replace(/\./g, '').replace(',', '.'));
  else if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) out = parseFloat(s.replace(/,/g, ''));
  else if (/^-?\d+,\d+$/.test(s)) out = parseFloat(s.replace(',', '.'));
  else out = parseFloat(s.replace(/,/g, ''));
  if (isNaN(out)) return 0;
  return pct ? out / 100 : out;
}

const EPOCH = Date.UTC(1899, 11, 30);

/** Chuẩn hoá ngày về 'yyyy-mm-dd'. Nhận serial number, 'dd/mm/yyyy', 'yyyy-mm-dd', 'Date(y,m,d)' */
export function toISO(v: unknown): string | null {
  if (v === null || v === undefined || v === '') return null;
  if (typeof v === 'number') {
    if (v < 20000 || v > 80000) return null;
    const d = new Date(EPOCH + Math.floor(v) * 86400000);
    return d.toISOString().slice(0, 10);
  }
  const s = String(v).trim();
  let m = /^Date\((\d{4}),(\d{1,2}),(\d{1,2})/.exec(s);
  if (m) return `${m[1]}-${String(+m[2] + 1).padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(s);
  if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  return null;
}

export function todayISO(): string {
  // Giờ Việt Nam
  return new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10);
}

export function addDays(iso: string, n: number): string {
  const d = new Date(iso + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000) + 1;
}

export function daysInMonth(y: number, m: number): number {
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

/** Lùi 1 tháng, giữ ngày (kẹp vào ngày cuối tháng) */
export function shiftMonth(iso: string, n: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1 + n, 1));
  const dim = daysInMonth(t.getUTCFullYear(), t.getUTCMonth() + 1);
  t.setUTCDate(Math.min(d, dim));
  return t.toISOString().slice(0, 10);
}

/** Danh sách tháng 'yyyy-mm' giao với khoảng [from, to] */
export function monthsIn(from: string, to: string): string[] {
  const out: string[] = [];
  let [y, m] = from.slice(0, 7).split('-').map(Number);
  const end = to.slice(0, 7);
  for (let i = 0; i < 36; i++) {
    const k = `${y}-${String(m).padStart(2, '0')}`;
    out.push(k);
    if (k >= end) break;
    m++; if (m > 12) { m = 1; y++; }
  }
  return out;
}

export function safeDiv(a: number, b: number): number {
  return b ? a / b : 0;
}

export function pctChange(cur: number, prev: number): number | null {
  if (!prev) return null;
  return (cur - prev) / Math.abs(prev);
}

// Cache trong bộ nhớ (theo instance serverless)
const cache = new Map<string, { t: number; p: Promise<unknown> }>();
export function cached<T>(key: string, ttlSec: number, fn: () => Promise<T>): Promise<T> {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.t < ttlSec * 1000) return hit.p as Promise<T>;
  const p = fn();
  cache.set(key, { t: Date.now(), p });
  p.catch(() => cache.delete(key));
  return p;
}
