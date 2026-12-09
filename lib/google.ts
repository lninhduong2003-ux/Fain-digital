// Kết nối Google Sheets bằng Service Account (không cần thư viện ngoài).
import crypto from 'crypto';
import { CACHE_SECONDS as CACHE, SHEET_GIDS } from './config';
import { cached, toISO } from './util';

interface SA { client_email: string; private_key: string }

/** Chuẩn hoá private key: xử lý \n bị escape, ngoặc kép thừa, \r, PEM bị dồn 1 dòng */
export function normalizeKey(k: string): string {
  let key = String(k || '').trim();
  if ((key.startsWith('"') && key.endsWith('"')) || (key.startsWith("'") && key.endsWith("'"))) key = key.slice(1, -1);
  key = key.replace(/\\\\n/g, '\n').replace(/\\n/g, '\n').replace(/\r/g, '');
  const m = /-----BEGIN ([A-Z ]+)-----([\s\S]*?)-----END \1-----/.exec(key);
  if (m) {
    const body = m[2].replace(/[^A-Za-z0-9+/=]/g, '');
    const lines = body.match(/.{1,64}/g) || [];
    key = `-----BEGIN ${m[1]}-----\n${lines.join('\n')}\n-----END ${m[1]}-----\n`;
  }
  return key;
}

function parseJsonLoose(raw: string): Record<string, unknown> {
  let t = raw.trim().replace(/[“”]/g, '"').replace(/[‘’]/g, "'");
  if (!t.startsWith('{')) {
    // có thể là base64
    try { const dec = Buffer.from(t, 'base64').toString('utf8'); if (dec.trim().startsWith('{')) t = dec.trim(); } catch { /* bỏ qua */ }
  }
  try { return JSON.parse(t); } catch { /* thử lại khi xuống dòng thật nằm trong chuỗi */ }
  return JSON.parse(t.replace(/\r?\n/g, '\\n'));
}

function getSA(): SA | null {
  const json = process.env.GOOGLE_SERVICE_ACCOUNT_JSON;
  if (json && json.trim()) {
    let o: Record<string, unknown>;
    try { o = parseJsonLoose(json); } catch { throw new Error('GOOGLE_SERVICE_ACCOUNT_JSON không phải JSON hợp lệ'); }
    return { client_email: String(o.client_email || ''), private_key: normalizeKey(String(o.private_key || '')) };
  }
  const email = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL;
  const key = process.env.GOOGLE_PRIVATE_KEY;
  if (email && key) return { client_email: email, private_key: normalizeKey(key) };
  return null;
}

/** Thông tin chẩn đoán cấu hình (không lộ khoá) */
export function credentialInfo() {
  const raw = process.env.GOOGLE_SERVICE_ACCOUNT_JSON || '';
  const info: Record<string, unknown> = { hasJsonVar: !!raw.trim(), jsonLength: raw.length, startsWithBrace: raw.trim().startsWith('{') };
  try {
    const sa = getSA();
    if (!sa) return { ...info, ok: true, mode: 'public-link', note: 'Đọc sheet qua link công khai (Bất kỳ ai có link đều xem được)' };
    const k = sa.private_key;
    info.clientEmail = sa.client_email;
    info.keyHasBegin = k.includes('-----BEGIN');
    info.keyHasEnd = k.includes('-----END');
    info.keyLines = k.split('\n').length;
    try { crypto.createPrivateKey(k); info.keyValid = true; } catch (e) { info.keyValid = false; info.keyError = (e as Error).message; }
    return { ...info, ok: !!info.keyValid && !!sa.client_email, mode: info.keyValid ? 'service-account' : 'public-link' };
  } catch (e) { return { ...info, ok: false, reason: (e as Error).message }; }
}

function keyUsable(k: string): boolean {
  try { crypto.createPrivateKey(k); return true; } catch { return false; }
}

export function hasCredentials(): boolean {
  try { return !!getSA(); } catch { return false; }
}

const b64url = (b: Buffer | string) =>
  Buffer.from(b).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');

let tokenCache: { token: string; exp: number } | null = null;

async function getToken(): Promise<string | null> {
  let sa: SA | null = null;
  try { sa = getSA(); } catch { return null; }
  if (!sa || !keyUsable(sa.private_key)) return null; // khoá thiếu/sai → đọc qua link công khai
  if (tokenCache && tokenCache.exp > Date.now() + 60000) return tokenCache.token;
  const now = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claim = b64url(JSON.stringify({
    iss: sa.client_email,
    scope: 'https://www.googleapis.com/auth/spreadsheets.readonly https://www.googleapis.com/auth/drive.readonly',
    aud: 'https://oauth2.googleapis.com/token',
    iat: now,
    exp: now + 3600,
  }));
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(`${header}.${claim}`);
  const sig = b64url(signer.sign(sa.private_key));
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: `${header}.${claim}.${sig}`,
    }),
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(`Không lấy được token Google: ${res.status} ${await res.text()}`);
  const j = await res.json();
  tokenCache = { token: j.access_token, exp: Date.now() + j.expires_in * 1000 };
  return tokenCache.token;
}

async function authHeaders(): Promise<Record<string, string>> {
  const t = await getToken();
  return t ? { Authorization: `Bearer ${t}` } : {};
}

/** Đọc nhiều vùng bằng Sheets API (giá trị thô: số là số, ngày là serial) */
export async function batchGet(spreadsheetId: string, ranges: string[], formatted = false): Promise<unknown[][][]> {
  return cached(`bg:${formatted ? 'f' : 'u'}:${spreadsheetId}:${ranges.join('|')}`, CACHE, async () => {
    const qs = new URLSearchParams(formatted
      ? { valueRenderOption: 'FORMATTED_VALUE' }
      : { valueRenderOption: 'UNFORMATTED_VALUE', dateTimeRenderOption: 'SERIAL_NUMBER' });
    ranges.forEach(r => qs.append('ranges', r));
    const headers = await authHeaders();
    if (!headers.Authorization) return Promise.all(ranges.map(r => publicRange(spreadsheetId, r)));
    const url = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values:batchGet?${qs}`;
    const res = await fetch(url, { headers, cache: 'no-store' });
    if (!res.ok) {
      const body = await res.text();
      if (res.status === 403 || res.status === 404)
        throw new Error(`Không có quyền đọc sheet ${spreadsheetId}. Hãy chia sẻ quyền Xem cho email service account. (${res.status})`);
      throw new Error(`Sheets API lỗi ${res.status}: ${body.slice(0, 300)}`);
    }
    const j = await res.json();
    return (j.valueRanges || []).map((vr: { values?: unknown[][] }) => vr.values || []);
  });
}

/**
 * Google Visualization Query: tổng hợp ngay trên Google (dùng cho tab hàng trăm nghìn dòng như TT Raw).
 * Ngày được trả về dạng 'yyyy-mm-dd'.
 */
export async function gviz(spreadsheetId: string, sheet: string, query: string): Promise<unknown[][]> {
  return cached(`gv:${spreadsheetId}:${sheet}:${query}`, CACHE, async () => {
    const qs = new URLSearchParams({ tqx: 'out:json', headers: '1', sheet, tq: query });
    const headers = await authHeaders();
    const url = `https://docs.google.com/spreadsheets/d/${spreadsheetId}/gviz/tq?${qs}`;
    const res = await fetch(url, { headers, cache: 'no-store', redirect: 'manual' });
    const text = await res.text();
    if (res.status >= 300 || !text.includes('setResponse')) {
      throw new Error(`Không truy vấn được tab "${sheet}" (${res.status}). Kiểm tra quyền chia sẻ cho service account.`);
    }
    const json = JSON.parse(text.substring(text.indexOf('(') + 1, text.lastIndexOf(')')));
    if (json.status === 'error') {
      const e = json.errors?.[0];
      throw new Error(`Query lỗi ở tab "${sheet}": ${e?.detailed_message || e?.message || 'unknown'}`);
    }
    const cols: { type: string }[] = json.table.cols;
    return (json.table.rows || []).map((r: { c: ({ v: unknown } | null)[] }) =>
      r.c.map((c, i) => {
        const v = c ? c.v : null;
        if (v !== null && (cols[i]?.type === 'date' || cols[i]?.type === 'datetime')) return toISO(v);
        return v;
      }),
    );
  });
}

// ---------- Đọc qua link công khai (không cần khoá) ----------
export function parseCSV(t: string): string[][] {
  const rows: string[][] = []; let row: string[] = [], f = '', q = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) { if (c === '"') { if (t[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(f); f = ''; }
    else if (c === '\n') { row.push(f); rows.push(row); row = []; f = ''; }
    else if (c !== '\r') f += c;
  }
  if (f || row.length) { row.push(f); rows.push(row); }
  return rows;
}

/** Đọc 1 vùng dạng 'Tên tab'!A2:J bằng link xuất CSV của Google Sheets */
async function publicRange(spreadsheetId: string, range: string): Promise<unknown[][]> {
  const m = /^'?(.+?)'?!([A-Z]+)(\d+)/.exec(range);
  const sheet = m ? m[1] : range;
  const startRow = m ? +m[3] : 1;
  const gid = SHEET_GIDS[spreadsheetId]?.[sheet];
  const url = gid !== undefined
    ? `https://docs.google.com/spreadsheets/d/${spreadsheetId}/export?format=csv&gid=${gid}`
    : `https://docs.google.com/spreadsheets/d/${spreadsheetId}/gviz/tq?tqx=out:csv&headers=0&sheet=${encodeURIComponent(sheet)}`;
  const res = await fetch(url, { cache: 'no-store', redirect: 'follow' });
  const text = await res.text();
  if (!res.ok || /^\s*<(!DOCTYPE|html)/i.test(text)) {
    throw new Error(`Không đọc được tab "${sheet}". Hãy bật Chia sẻ → "Bất kỳ ai có đường liên kết" → Người xem cho sheet này. (${res.status})`);
  }
  return parseCSV(text).slice(startRow - 1);
}
