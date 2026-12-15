'use client';
import React, { useEffect, useState } from 'react';

// ---------- Định dạng số ----------
const nf = (d: number) => new Intl.NumberFormat('vi-VN', { maximumFractionDigits: d, minimumFractionDigits: 0 });

/** 1.832TR · 305,4TR · 58,8K · 410 */
export function fmt(v: number | null | undefined): string {
  if (v === null || v === undefined || !isFinite(v)) return '–';
  const a = Math.abs(v), sign = v < 0 ? '-' : '';
  if (a >= 1e6) return sign + nf(a >= 100e6 ? 0 : 1).format(a / 1e6) + 'TR';
  if (a >= 1e3) return sign + nf(a >= 100e3 ? 0 : 1).format(a / 1e3) + 'K';
  return sign + nf(0).format(a);
}
/** Tách số và đơn vị để hiển thị lớn: ["305,4", "TR"] */
export function fmtParts(v: number): [string, string] {
  const s = fmt(v);
  const m = /^(-?[\d.,]+)(\D*)$/.exec(s);
  return m ? [m[1], m[2]] : [s, ''];
}
export const fmtX = (v: number, d = 1) => (isFinite(v) && v ? new Intl.NumberFormat('vi-VN', { minimumFractionDigits: d, maximumFractionDigits: d }).format(v) : '0') + 'x';
export const fmtPct = (v: number, d = 2) => nf(d).format((v || 0) * 100) + '%';
export const fmtDec = (v: number, d = 2) => new Intl.NumberFormat('vi-VN', { minimumFractionDigits: d, maximumFractionDigits: d }).format(v || 0);
export const fmtFull = (v: number) => nf(0).format(Math.round(v || 0));
export const fmtDate = (iso: string) => iso ? iso.split('-').reverse().join('/') : '';

// ---------- Icons (stroke, 24px) ----------
const P: Record<string, string> = {
  wallet: 'M3 7h18v12H3zM3 7l2-3h14l2 3M16 13h2',
  card: 'M3 6h18v12H3zM3 10h18',
  cart: 'M3 4h2l2.4 11h10.2L20 8H7M9 20a1 1 0 1 0 0-.01M17 20a1 1 0 1 0 0-.01',
  users: 'M16 19v-1a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v1M9.5 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6M21 19v-1a4 4 0 0 0-3-3.8M15.5 4.2a3 3 0 0 1 0 5.6',
  receipt: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6',
  trend: 'M3 17l6-6 4 4 8-8M15 7h6v6',
  target: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8M12 12h.01',
  percent: 'M19 5L5 19M7 9a2 2 0 1 0 0-4 2 2 0 0 0 0 4M17 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4',
  grid: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',
  star: 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z',
  video: 'M3 7h12v10H3zM15 10l6-3v10l-6-3',
  check: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M8 12l3 3 5-6',
  alert: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M12 8v5M12 16h.01',
  list: 'M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14M21 21l-4.3-4.3',
  filter: 'M3 5h18l-7 8v6l-4-2v-4z',
  download: 'M12 4v11M7 10l5 5 5-5M5 20h14',
  ext: 'M7 17L17 7M9 7h8v8',
  menu: 'M4 6h16M4 12h16M4 18h16',
  refresh: 'M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7',
};
export function Icon({ name, size = 20, color = 'currentColor', sw = 1.9 }: { name: string; size?: number; color?: string; sw?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={P[name] || ''} />
    </svg>
  );
}

// ---------- Sparkline ----------
export function Sparkline({ data, color, w = 130, h = 44 }: { data: number[]; color: string; w?: number; h?: number }) {
  const pts = data.filter(v => isFinite(v));
  if (pts.length < 2) return <svg width={w} height={h} />;
  const max = Math.max(...pts), min = Math.min(...pts);
  const rng = max - min || 1;
  const xy = pts.map((v, i) => [(i / (pts.length - 1)) * (w - 6) + 3, h - 4 - ((v - min) / rng) * (h - 10)]);
  const d = xy.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
  const id = 'g' + color.replace('#', '');
  const last = xy[xy.length - 1];
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} style={{ flex: 'none' }}>
      <defs>
        <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor={color} stopOpacity=".22" />
          <stop offset="1" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`${d} L${last[0]},${h} L3,${h} Z`} fill={`url(#${id})`} />
      <path d={d} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={last[0]} cy={last[1]} r="3" fill={color} />
    </svg>
  );
}

export function Ring({ pct, size = 82 }: { pct: number; size?: number }) {
  const r = size / 2 - 7, c = 2 * Math.PI * r;
  const p = Math.max(0, Math.min(1, pct || 0));
  return (
    <svg width={size} height={size} style={{ flex: 'none' }}>
      <defs>
        <linearGradient id="ringg" x1="0" x2="1"><stop offset="0" stopColor="#2f6bff" /><stop offset="1" stopColor="#6bc4ff" /></linearGradient>
      </defs>
      <circle cx={size / 2} cy={size / 2} r={r} stroke="#e8eefa" strokeWidth="8" fill="none" />
      <circle cx={size / 2} cy={size / 2} r={r} stroke="url(#ringg)" strokeWidth="8" fill="none" strokeLinecap="round"
        strokeDasharray={`${c * p} ${c}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
      <text x="50%" y="47%" textAnchor="middle" fontWeight="800" fontSize="17" fill="#0f1b3d">{Math.round(p * 100)}%</text>
      <text x="50%" y="66%" textAnchor="middle" fontSize="9.5" fill="#6b7a99">kế hoạch</text>
    </svg>
  );
}

export function Delta({ v, unit = '%', invert = false }: { v: number | null; unit?: '%' | 'điểm'; invert?: boolean }) {
  if (v === null || !isFinite(v)) return <span className="badge b-neutral">–</span>;
  const up = v >= 0;
  const good = invert ? !up : up;
  const val = unit === '%' ? fmtDec(Math.abs(v) * 100, 1) + '%' : fmtDec(Math.abs(v) * 100, 1) + ' điểm';
  return <span className={`badge ${good ? 'b-good' : 'b-bad'}`}>{up ? '▲' : '▼'} {val}</span>;
}

export function RoasTag({ v, good = 6.8, bad = 5.5 }: { v: number; good?: number; bad?: number }) {
  const cls = v >= good ? 'good' : v > 0 && v < bad ? 'bad' : '';
  return <span className={`roas ${cls}`}>{fmtX(v)}</span>;
}

export function MiniBar({ v, max, w = 92, tone = '' }: { v: number; max: number; w?: number; tone?: string }) {
  const p = max > 0 ? Math.max(0, Math.min(1, v / max)) : 0;
  return <span className={`bar ${tone}`} style={{ width: w }}><i style={{ width: `${p * 100}%` }} /></span>;
}

export function ChannelIcon({ name }: { name: string }) {
  const s = name.toLowerCase();
  const [cls, t] = s.includes('tiktok') ? ['ch-tt', 'T'] : s.includes('global') ? ['ch-gl', 'G'] : s.includes('shopee') ? ['ch-sp', 'S'] : s.includes('facebook') ? ['ch-fb', 'F'] : ['ch-tt', name[0]];
  return <span className={`ch-ico ${cls}`}>{t}</span>;
}

export function Skeleton({ h = 20, w = '100%' }: { h?: number; w?: number | string }) {
  return <div className="skeleton" style={{ height: h, width: w }} />;
}

// ---------- Khung trang (không sidebar) ----------
export function Shell({ children }: { children: React.ReactNode }) {
  return <main className="main">{children}</main>;
}

// ---------- Phân trang ----------
export function usePaged<T>(rows: T[], size: number, resetKey: unknown) {
  const [page, setPage] = useState(1);
  useEffect(() => { setPage(1); }, [resetKey]);
  const pages = Math.max(1, Math.ceil(rows.length / size));
  const cur = Math.min(page, pages);
  return { page: cur, pages, setPage, slice: rows.slice((cur - 1) * size, cur * size), offset: (cur - 1) * size, total: rows.length, size };
}

export function Pager({ page, pages, setPage, total, size }: { page: number; pages: number; setPage: (n: number) => void; total: number; size: number }) {
  if (total <= size) return null;
  const from = (page - 1) * size + 1, to = Math.min(total, page * size);
  const nums: (number | '…')[] = [];
  for (let i = 1; i <= pages; i++) {
    if (i === 1 || i === pages || Math.abs(i - page) <= 1) nums.push(i);
    else if (nums[nums.length - 1] !== '…') nums.push('…');
  }
  return (
    <div className="pager">
      <span className="pager-info">{from}–{to} / {total}</span>
      <div className="pager-btns">
        <button disabled={page <= 1} onClick={() => setPage(page - 1)}>‹ Trước</button>
        {nums.map((n, i) => n === '…' ? <span key={'e' + i} className="pager-gap">…</span>
          : <button key={n} className={n === page ? 'on' : ''} onClick={() => setPage(n)}>{n}</button>)}
        <button disabled={page >= pages} onClick={() => setPage(page + 1)}>Sau ›</button>
      </div>
    </div>
  );
}

// ---------- Fetch hook (có hỗ trợ mật khẩu) ----------
export function useApi<T>(url: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [needKey, setNeedKey] = useState(false);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!url) return;
    let alive = true;
    setLoading(true); setError(null); setData(null);
    const key = typeof window !== 'undefined' ? localStorage.getItem('fa-key') || '' : '';
    fetch(url, { headers: key ? { 'x-dashboard-key': key } : {} })
      .then(async r => {
        if (r.status === 401) { if (alive) setNeedKey(true); return null; }
        const j = await r.json();
        if (!r.ok) throw new Error(j.error || r.statusText);
        return j as T;
      })
      .then(j => { if (alive && j) { setData(j); setNeedKey(false); } })
      .catch(e => alive && setError(e.message))
      .finally(() => alive && setLoading(false));
    return () => { alive = false; };
  }, [url, tick]);
  return { data, error, loading, needKey, reload: () => setTick(t => t + 1) };
}

export function KeyGate({ onDone }: { onDone: () => void }) {
  const [v, setV] = useState('');
  return (
    <form className="login" onSubmit={e => { e.preventDefault(); localStorage.setItem('fa-key', v); onDone(); }}>
      <div className="brand" style={{ padding: 0 }}><span className="logo">FA</span>Fain Ads</div>
      <div className="sub">Nhập mật khẩu dashboard</div>
      <input type="password" value={v} onChange={e => setV(e.target.value)} autoFocus />
      <button className="btn btn-primary" type="submit">Vào dashboard</button>
    </form>
  );
}

export function Notices({ demo, warnings }: { demo?: boolean; warnings?: string[] }) {
  return (
    <>
      {demo && (
        <div className="notice info">
          <b>Đang hiển thị dữ liệu demo.</b> Chưa cấu hình Google Service Account (biến <code>GOOGLE_SERVICE_ACCOUNT_JSON</code>) hoặc đang bật <code>DEMO_MODE=1</code>.
        </div>
      )}
      {!!warnings?.length && (
        <div className="notice warn">
          <b>Một số nguồn chưa đọc được:</b>
          <ul>{warnings.map((w, i) => <li key={i}>{w}</li>)}</ul>
        </div>
      )}
    </>
  );
}

export function downloadCSV(filename: string, rows: (string | number)[][]) {
  const esc = (v: string | number) => {
    const s = String(v ?? '');
    return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const csv = '﻿' + rows.map(r => r.map(esc).join(',')).join('\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
