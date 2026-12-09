// Kết nối Google Sheets bằng Service Account (không cần thư viện ngoài).
import crypto from 'crypto';
import { CACHE_SECONDS as CACHE } from './config';
import { cached, toISO } from './util';

interface SA { client_email: string; private_key: string }

function getSA(): SA | null {
  const json = process.env.GOOGLE_SERVICE_ACCOUNT_JSON;
  if (json && json.trim()) {
    try {
      const o = JSON.parse(json);
      return { client_email: o.client_email, private_key: String(o.private_key).replace(/\\n/g, '\n') };
    } catch {
      throw new Error('GOOGLE_SERVICE_ACCOUNT_JSON không phải JSON hợp lệ');
    }
  }
  const email = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL;
  const key = process.env.GOOGLE_PRIVATE_KEY;
  if (email && key) return { client_email: email, private_key: key.replace(/\\n/g, '\n') };
  return null;
}

export function hasCredentials(): boolean {
  try { return !!getSA(); } catch { return false; }
}

const b64url = (b: Buffer | string) =>
  Buffer.from(b).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');

let tokenCache: { token: string; exp: number } | null = null;

async function getToken(): Promise<string | null> {
  const sa = getSA();
  if (!sa) return null;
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
