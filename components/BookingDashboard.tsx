'use client';
import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Shell, Icon, MiniBar, Skeleton, Notices, KeyGate, useApi, usePaged, Pager, fmt, fmtDec, fmtDate, downloadCSV,
} from './ui';
import type { BookingResponse, BookingVideo, AffVideo, KocRow, BookingStatus } from '@/lib/types';

const COLORS = ['#4f7cff', '#10b981', '#f97316', '#8b5cf6', '#ec4899', '#0ea5e9', '#f59e0b', '#14b8a6', '#ef4444', '#6366f1'];
const colorOf = (s: string) => COLORS[[...s].reduce((a, c) => a + c.charCodeAt(0), 0) % COLORS.length];
const initials = (s: string) => {
  const w = s.replace(/[^\p{L}\p{N}\s._]/gu, '').replace(/^[._]+/, '').trim().split(/[\s._]+/).filter(Boolean);
  if (!w.length) return '?';
  return (w.length > 1 ? w[0][0] + w[w.length - 1][0] : w[0][0]).toUpperCase();
};
const shortId = (id: string) => (id.length > 12 ? `${id.slice(0, 7)}…${id.slice(-4)}` : id || '–');
const STATUS: Record<BookingStatus, { label: string; cls: string }> = {
  run: { label: 'Đã chạy', cls: 'b-good' }, low: { label: 'Dưới 100K', cls: 'b-warn' }, none: { label: 'Chưa chạy', cls: 'b-bad' },
};

function Avatar({ name }: { name: string }) {
  return <span className="avatar" style={{ background: colorOf(name) }}>{initials(name)}</span>;
}
function RoiTag({ v }: { v: number }) {
  const cls = v >= 1 ? 'good' : v > 0 ? 'bad' : '';
  return <span className={`roas ${cls}`}>{fmtDec(v)}</span>;
}

type Tab = 'booking' | 'aff' | 'koc';
const PAGE = 15;

export default function BookingDashboard() {
  const [brand, setBrand] = useState('all');
  const [month, setMonth] = useState('all');
  const [tab, setTab] = useState<Tab>('booking');
  const [q, setQ] = useState('');
  const [status, setStatus] = useState<'all' | BookingStatus>('all');
  const { data, error, loading, needKey, reload } = useApi<BookingResponse>(`/api/booking?brand=${encodeURIComponent(brand)}&month=${month}`);

  const s = data?.summary;
  const thrK = data ? fmt(data.threshold) : '100K';
  const ql = q.trim().toLowerCase();

  const videos = useMemo(() => (data?.videos || []).filter(v =>
    (status === 'all' || v.status === status) &&
    (!ql || v.name.toLowerCase().includes(ql) || v.videoId.includes(ql) || v.handle.toLowerCase().includes(ql))), [data, status, ql]);
  const aff = useMemo(() => (data?.affiliate || []).filter(v => !ql || v.account.toLowerCase().includes(ql) || v.videoId.includes(ql)), [data, ql]);
  const kocs = useMemo(() => (data?.kocs || []).filter(k => !ql || k.account.toLowerCase().includes(ql)), [data, ql]);

  if (needKey) return <KeyGate onDone={reload} />;

  const exportCSV = () => {
    if (!data) return;
    if (tab === 'booking') downloadCSV(`video-booking-${month}.csv`, [
      ['Brand', 'Tháng', 'KOC', 'Loại KOL', 'Link', 'ID video', 'Phí booking', 'Chi phí ads', 'Doanh thu', 'ROAS', 'ROI', 'Trạng thái ads'],
      ...videos.map(v => [v.brand, v.month, v.name, v.kolType, v.link, `'${v.videoId}`, Math.round(v.fee), Math.round(v.adsCost), Math.round(v.revenue), v.roas.toFixed(2), v.roi.toFixed(2), STATUS[v.status].label]),
    ]);
    else if (tab === 'aff') downloadCSV(`video-affiliate.csv`, [
      ['Brand', 'Tài khoản', 'ID video', 'Booking', 'Chi phí ads', 'Doanh thu', 'Order', 'ROAS'],
      ...aff.map(v => [v.brand, v.account, `'${v.videoId}`, v.booked ? 'Có' : '', Math.round(v.cost), Math.round(v.revenue), Math.round(v.orders), v.roas.toFixed(2)]),
    ]);
    else downloadCSV(`theo-koc.csv`, [
      ['Brand', 'KOC', 'Số video', 'Video booking', 'Phí booking', 'Chi phí ads', 'Doanh thu', 'Order', 'ROAS', 'ROI'],
      ...kocs.map(k => [k.brand, k.account, k.videos, k.bookedVideos, Math.round(k.fee), Math.round(k.cost), Math.round(k.revenue), Math.round(k.orders), k.roas.toFixed(2), k.roi.toFixed(2)]),
    ]);
  };

  const runPct = s && s.total ? s.run / s.total : 0;
  const lowPct = s && s.total ? s.low / s.total : 0;

  return (
    <Shell>
      <section className="hero">
        <div className="crumb"><Link href="/">Dashboard</Link> / <b>Booking &amp; Creator</b></div>
        <div className="hero-top">
          <div className="title-wrap">
            <div className="title-icon"><Icon name="users" size={24} /></div>
            <div>
              <h1>Booking &amp; Creator</h1>
              <div className="sub">Nguồn: Google Sheets KOL report · Data ads TikTok · TR = triệu · K = nghìn</div>
            </div>
          </div>
          <div className="controls">
            <div className="ctl inline"><label>Brand</label>
              <select value={brand} onChange={e => setBrand(e.target.value)}>
                <option value="all">Tất cả</option><option>Forencos</option><option>APLB</option>
              </select>
            </div>
            <div className="ctl inline"><label>Tháng</label>
              <select value={month} onChange={e => setMonth(e.target.value)}>
                <option value="all">Tất cả</option>
                {(data?.months || []).map(m => <option key={m} value={m}>{String(m).padStart(2, '0')}/{new Date().getFullYear() - (m > new Date().getMonth() + 1 ? 1 : 0)}</option>)}
              </select>
            </div>
            <button className="btn btn-primary" onClick={exportCSV} disabled={!data}><Icon name="download" size={18} />Xuất CSV</button>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
        <div className="tabs">
          <Link href="/">Digital × Ecom</Link>
          <Link href="/booking" className="on">Digital × Booking</Link>
        </div>
        <div className="tabs">
          {([['booking', 'Video booking'], ['aff', 'Video affiliate'], ['koc', 'Theo KOC']] as [Tab, string][]).map(([k, l]) => (
            <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>
          ))}
        </div>
        </div>

        <div className="grid4">
          <div className="kpi">
            <div className="kpi-head"><span className="kpi-ico" style={{ background: '#e8efff', color: '#2f6bff' }}><Icon name="video" /></span>
              {s && <span className="badge b-blue">{s.kocs} KOC</span>}</div>
            <div className="kpi-label">Video đã book</div>
            {s ? <div className="kpi-val">{s.total}<small>video</small></div> : <Skeleton w={110} h={34} />}
            <div className="kpi-foot">Phí booking <b>{s ? fmt(s.fee) : '–'}</b></div>
          </div>
          <div className="kpi">
            <div className="kpi-head"><span className="kpi-ico" style={{ background: '#e3f7ea', color: '#15803d' }}><Icon name="check" /></span>
              {s && <span className="badge b-good">{Math.round(runPct * 100)}%</span>}</div>
            <div className="kpi-label">Đã chạy ads</div>
            {s ? <div className="kpi-val" style={{ color: '#15803d' }}>{s.run}<small>/ {s.total}</small></div> : <Skeleton w={110} h={34} />}
            <div className="progress2"><i style={{ width: `${runPct * 100}%`, background: '#10b981' }} /><i style={{ width: `${lowPct * 100}%`, background: '#fbbf24' }} /></div>
            <div className="kpi-foot">Chi phí ads lũy kế ≥ {thrK}</div>
          </div>
          <div className="kpi">
            <div className="kpi-head"><span className="kpi-ico" style={{ background: '#fde8e8', color: '#dc2626' }}><Icon name="alert" /></span>
              {s && s.none > 0 && <span className="badge b-bad">Cần đẩy</span>}</div>
            <div className="kpi-label">Chưa chạy ads</div>
            {s ? <div className="kpi-val" style={{ color: '#dc2626' }}>{s.none}<small>video</small></div> : <Skeleton w={110} h={34} />}
            <div className="kpi-foot">Phí chưa dùng <b>{s ? fmt(s.unusedFee) : '–'}</b></div>
          </div>
          <div className="kpi">
            <div className="kpi-head"><span className="kpi-ico" style={{ background: '#fff1e6', color: '#f97316' }}><Icon name="trend" /></span>
              {s && <span className={`badge ${s.roi >= 1 ? 'b-good' : 'b-bad'}`}>{s.roi >= 1 ? '▲ ≥ 1' : '▼ < 1'}</span>}</div>
            <div className="kpi-label">ROI video booking</div>
            {s ? <div className="kpi-val" style={{ color: s.roi >= 1 ? '#15803d' : '#dc2626' }}>{fmtDec(s.roi)}</div> : <Skeleton w={110} h={34} />}
            <div className="kpi-foot">DT {s ? fmt(s.revenue) : '–'} ÷ (Phí booking + Chi phí ads)</div>
          </div>
        </div>
      </section>

      {error && <div className="notice warn"><b>Lỗi tải dữ liệu:</b> {error}</div>}
      <Notices demo={data?.demo} warnings={data?.warnings} />

      <div className="section">
        <div className="section-head">
          <h2><span className="sec-ico"><Icon name="list" size={18} /></span>
            {tab === 'booking' ? 'Danh sách video booking' : tab === 'aff' ? 'Video affiliate chạy ads' : 'Hiệu quả theo KOC'}</h2>
          <span className="badge b-blue" style={{ background: '#fff', border: '1px solid var(--line)', fontSize: 14, padding: '6px 14px' }}>
            {tab === 'booking' ? `${videos.length} video` : tab === 'aff' ? `${aff.length} video` : `${kocs.length} KOC`}
          </span>
        </div>
        <div className="toolbar">
          <div className="search"><Icon name="search" size={18} color="#8a97b3" />
            <input placeholder="Tìm KOC / video" value={q} onChange={e => setQ(e.target.value)} /></div>
          {tab === 'booking' && (
            <div className="ctl inline" style={{ background: '#fff' }}><label>Trạng thái:</label>
              <select value={status} onChange={e => setStatus(e.target.value as typeof status)}>
                <option value="all">Tất cả</option><option value="run">Đã chạy</option><option value="low">Dưới 100K</option><option value="none">Chưa chạy</option>
              </select>
            </div>
          )}
          {tab !== 'booking' && data && <span className="pill">Ads từ {fmtDate(data.rangeFrom)} đến {fmtDate(data.rangeTo)}</span>}
          {tab === 'booking' && s && (
            <div className="chips">
              <button className="badge b-good" onClick={() => setStatus(status === 'run' ? 'all' : 'run')}>Đã chạy {s.run}</button>
              <button className="badge b-warn" onClick={() => setStatus(status === 'low' ? 'all' : 'low')}>Dưới {thrK} {s.low}</button>
              <button className="badge b-bad" onClick={() => setStatus(status === 'none' ? 'all' : 'none')}>Chưa chạy {s.none}</button>
            </div>
          )}
        </div>
        <div className="section-body tbl-wrap" style={{ paddingTop: 10 }}>
          {!data ? (loading ? <div style={{ display: 'grid', gap: 12 }}>{[0, 1, 2, 3, 4].map(i => <Skeleton key={i} h={44} />)}</div> : <div className="empty">Không có dữ liệu</div>)
            : tab === 'booking' ? <BookingTable rows={videos} multi={brand === 'all'} />
              : tab === 'aff' ? <AffTable rows={aff} multi={brand === 'all'} />
                : <KocTable rows={kocs} multi={brand === 'all'} />}
        </div>
        <div className="foot-note">
          <b>ROI</b> = Doanh thu ÷ (Phí booking + Chi phí ads) &nbsp;·&nbsp; <b>Đã chạy</b> = chi phí ads lũy kế từ {thrK}
          &nbsp;·&nbsp; Chi phí ads, doanh thu lấy theo ID video trong TT Raw (lũy kế mọi ngày)
        </div>
      </div>
    </Shell>
  );
}

function BookingTable({ rows, multi }: { rows: BookingVideo[]; multi: boolean }) {
  const maxRev = Math.max(...rows.map(r => r.revenue), 1);
  const pg = usePaged(rows, PAGE, rows);
  if (!rows.length) return <div className="empty">Không có video phù hợp.</div>;
  return (<>
    <table>
      <thead><tr><th className="l">KOC</th><th className="l">Video</th><th className="c">Tháng</th><th>Phí booking</th><th>Chi phí ads</th><th>Doanh thu</th><th className="c">ROI</th><th className="c">Trạng thái ads</th></tr></thead>
      <tbody>
        {pg.slice.map((v, i) => (
          <tr key={v.videoId + i}>
            <td className="l"><div className="koc"><Avatar name={v.name} /><div>{v.name}<div className="meta">{[multi && v.brand, v.kolType].filter(Boolean).join(' · ')}</div></div></div></td>
            <td className="l"><a className="vlink" href={v.link} target="_blank" rel="noreferrer">{shortId(v.videoId)} <Icon name="ext" size={14} /></a></td>
            <td className="c"><span className="month-tag">T{v.month}</span></td>
            <td className="strong">{fmt(v.fee)}</td>
            <td className="strong">{fmt(v.adsCost)}</td>
            <td><span className="barcell"><MiniBar v={v.revenue} max={maxRev} w={88} /><span className="strong">{fmt(v.revenue)}</span></span></td>
            <td className="c"><RoiTag v={v.roi} /></td>
            <td className="c"><span className={`badge ${STATUS[v.status].cls}`}><span className="dot" />{STATUS[v.status].label}</span></td>
          </tr>
        ))}
      </tbody>
    </table>
    <Pager {...pg} />
  </>);
}

function AffTable({ rows, multi }: { rows: AffVideo[]; multi: boolean }) {
  const maxRev = Math.max(...rows.map(r => r.revenue), 1);
  const pg = usePaged(rows, PAGE, rows);
  if (!rows.length) return <div className="empty">Không có video affiliate chạy ads trong kỳ.</div>;
  return (<>
    <table>
      <thead><tr><th className="l">Tài khoản</th><th className="l">Video</th><th className="c">Loại</th><th>Chi phí ads</th><th>Doanh thu</th><th>Order</th><th className="c">ROAS</th></tr></thead>
      <tbody>
        {pg.slice.map((v, i) => (
          <tr key={v.videoId + i}>
            <td className="l"><div className="koc"><Avatar name={v.account} /><div>{v.account}{multi && <div className="meta">{v.brand}</div>}</div></div></td>
            <td className="l"><a className="vlink" href={`https://www.tiktok.com/@_/video/${v.videoId}`} target="_blank" rel="noreferrer">{shortId(v.videoId)} <Icon name="ext" size={14} /></a></td>
            <td className="c">{v.booked ? <span className="badge b-blue">Booking</span> : <span className="badge b-neutral">Affiliate</span>}</td>
            <td className="strong">{fmt(v.cost)}</td>
            <td><span className="barcell"><MiniBar v={v.revenue} max={maxRev} w={88} /><span className="strong">{fmt(v.revenue)}</span></span></td>
            <td>{fmt(v.orders)}</td>
            <td className="c"><span className={`roas ${v.roas >= 6.8 ? 'good' : v.roas < 5.5 ? 'bad' : ''}`}>{fmtDec(v.roas, 1)}x</span></td>
          </tr>
        ))}
      </tbody>
    </table>
    <Pager {...pg} />
  </>);
}

function KocTable({ rows, multi }: { rows: KocRow[]; multi: boolean }) {
  const maxRev = Math.max(...rows.map(r => r.revenue), 1);
  const pg = usePaged(rows, PAGE, rows);
  if (!rows.length) return <div className="empty">Không có dữ liệu KOC trong kỳ.</div>;
  return (<>
    <table>
      <thead><tr><th className="l">KOC</th><th className="c">Video</th><th>Phí booking</th><th>Chi phí ads</th><th>Doanh thu</th><th>Order</th><th className="c">ROAS</th><th className="c">ROI</th></tr></thead>
      <tbody>
        {pg.slice.map((k, i) => (
          <tr key={k.account + i}>
            <td className="l"><div className="koc"><Avatar name={k.account} /><div>{k.account}<div className="meta">{[multi && k.brand, k.bookedVideos ? `${k.bookedVideos} video booking` : 'Affiliate'].filter(Boolean).join(' · ')}</div></div></div></td>
            <td className="c">{k.videos}</td>
            <td>{k.fee ? fmt(k.fee) : '–'}</td>
            <td className="strong">{fmt(k.cost)}</td>
            <td><span className="barcell"><MiniBar v={k.revenue} max={maxRev} w={88} /><span className="strong">{fmt(k.revenue)}</span></span></td>
            <td>{fmt(k.orders)}</td>
            <td className="c"><span className={`roas ${k.roas >= 6.8 ? 'good' : k.roas < 5.5 ? 'bad' : ''}`}>{fmtDec(k.roas, 1)}x</span></td>
            <td className="c"><RoiTag v={k.roi} /></td>
          </tr>
        ))}
      </tbody>
    </table>
    <Pager {...pg} />
  </>);
}
