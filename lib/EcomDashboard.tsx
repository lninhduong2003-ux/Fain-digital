'use client';
import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Shell, Icon, Sparkline, Ring, Delta, RoasTag, MiniBar, ChannelIcon, Skeleton, Notices, KeyGate,
  useApi, usePaged, Pager, fmt, fmtParts, fmtX, fmtPct, fmtDate, downloadCSV,
} from './ui';
import type { EcomResponse, ChannelBlock, Metric, BudgetRow } from '@/lib/types';

const vnToday = () => new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10);
const addD = (iso: string, n: number) => { const d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const ratio = (a: number, b: number) => (b ? a / b : 0);

function Big({ v, unit }: { v: number; unit?: string }) {
  const [n, u] = fmtParts(v);
  return <div className="kpi-val">{n}<small>{unit ?? u}</small></div>;
}

export default function EcomDashboard() {
  const today = vnToday();
  const [from, setFrom] = useState(`${today.slice(0, 7)}-01`);
  const [to, setTo] = useState(today.slice(8) === '01' ? today : addD(today, -1));
  const [brand, setBrand] = useState('all');
  const url = `/api/ecom?from=${from}&to=${to}&brand=${encodeURIComponent(brand)}`;
  const { data, error, loading, needKey, reload } = useApi<EcomResponse>(url);

  if (needKey) return <KeyGate onDone={reload} />;
  const d = data;
  const b = d?.budget;

  return (
    <Shell>
      <section className="hero">
        <div className="hero-top">
          <div className="title-wrap">
            <div className="title-icon">{brand === 'all' ? 'FA' : brand[0]}</div>
            <div>
              <h1>Performance Dashboard</h1>
              <div className="sub">Digital Ads · Google Sheets · TR = triệu · K = nghìn{d ? ` · so với ${fmtDate(d.prevFrom)}–${fmtDate(d.prevTo)}` : ''}</div>
            </div>
          </div>
          <div className="controls">
            <div className="ctl"><label>Từ ngày</label><input type="date" value={from} max={to} onChange={e => e.target.value && setFrom(e.target.value)} /></div>
            <div className="ctl"><label>Đến ngày</label><input type="date" value={to} min={from} onChange={e => e.target.value && setTo(e.target.value)} /></div>
            <div className="ctl"><label>Brand</label>
              <select value={brand} onChange={e => setBrand(e.target.value)}>
                <option value="all">Tất cả</option><option>Forencos</option><option>APLB</option><option>TinTin Live</option>
              </select>
            </div>
            <button className="btn btn-ghost" onClick={reload} disabled={loading} title="Tải lại"><Icon name="refresh" size={18} /></button>
          </div>
        </div>
        <div className="tabs">
          <Link href="/" className="on">Digital × Ecom</Link>
          <Link href="/booking">Digital × Booking</Link>
        </div>

        {/* Hàng 1: Ngân sách */}
        <div className="grid4" id="budget">
          <div className="kpi">
            {b ? (
              <div className="ring-wrap" style={{ flex: 1 }}>
                <Ring pct={b.depositedPct} />
                <div>
                  <div className="kpi-label"><span className="dot" style={{ background: '#2f6bff' }} />Đã nạp</div>
                  <Big v={b.deposited} />
                  <div className="kpi-foot">trên ngân sách <b>{fmt(b.plan)}</b></div>
                </div>
              </div>
            ) : <KpiSkeleton loading={loading} />}
          </div>
          <div className="kpi">
            {b ? (<>
              <div className="kpi-label"><span className="dot" style={{ background: '#2f6bff' }} />Ngân sách</div>
              <Big v={b.plan} />
              <div className="kpi-foot">TB ngày <b>{fmt(b.avgDailyPlan)}</b> · {b.months.map(m => m.slice(5) + '/' + m.slice(0, 4)).join(', ')}</div>
            </>) : <KpiSkeleton loading={loading} />}
          </div>
          <div className="kpi">
            {b ? (<>
              <div className="kpi-label"><span className="dot" style={{ background: '#22c3d6' }} />Còn lại</div>
              <Big v={b.remaining} />
              <div className="kpi-foot">TB ngày còn lại <b>{fmt(b.avgDailyRemaining)}</b> · {b.daysLeft} ngày</div>
            </>) : <KpiSkeleton loading={loading} />}
          </div>
          <div className="kpi">
            {b ? (<>
              <div className="kpi-label"><span className="dot" style={{ background: '#f59e0b' }} />Hoàn tiền</div>
              <Big v={b.refund} />
              <div className="kpi-foot"><b>{fmtPct(ratio(b.refund, b.plan), 1)}</b> ngân sách</div>
            </>) : <KpiSkeleton loading={loading} />}
          </div>
        </div>

        {/* Hàng 2: Hiệu suất */}
        <div className="grid4">
          <PerfCard loading={loading} title="Chi tiêu" icon="receipt" color="#f97316" bg="#fff1e6" k={d?.kpi.cost} value={v => <Big v={v} />} invert />
          <PerfCard loading={loading} title="Doanh thu" icon="trend" color="#10b981" bg="#e3f7ef" k={d?.kpi.revenue} value={v => <Big v={v} />} />
          <PerfCard loading={loading} title="ROAS" icon="target" color="#7c5cff" bg="#efeaff" k={d?.kpi.roas} value={v => <div className="kpi-val">{fmtX(v).replace('x', '')}<small>x</small></div>} />
          <PerfCard loading={loading} title="Tỷ lệ chuyển đổi" icon="percent" color="#ec4899" bg="#fde8f3" k={d?.kpi.cr} unit="điểm"
            value={v => <div className="kpi-val">{fmtPct(v, 1).replace('%', '')}<small>%</small></div>} />
        </div>
      </section>

      {error && <div className="notice warn"><b>Lỗi tải dữ liệu:</b> {error}</div>}
      <Notices demo={d?.demo} warnings={d?.warnings} />

      {/* Tiến độ ngân sách */}
      <div className="section">
        <div className="section-head">
          <h2><span className="sec-ico"><Icon name="wallet" size={18} /></span>Tiến độ ngân sách</h2>
          <div style={{ display: 'flex', gap: 8 }}>
            {b?.updatedAt && <span className="pill">Số dư cập nhật {b.updatedAt}</span>}
            {b && <button className="pill" style={{ cursor: 'pointer' }} onClick={() => exportBudget(b.rows)}><Icon name="download" size={14} /> CSV</button>}
          </div>
        </div>
        <div className="section-body tbl-wrap">
          {b ? <BudgetTable rows={b.rows} /> : <TableSkeleton loading={loading} />}
        </div>
      </div>

      {/* Vị trí hiển thị */}
      <Placements d={d} loading={loading} />

      {/* Top SKU */}
      <div className="section">
        <div className="section-head">
          <h2><span className="sec-ico"><Icon name="star" size={18} /></span>Top SKU</h2>
          <span className="pill">Xếp theo doanh thu{d ? ` · ${d.skus.length} SKU` : ''}</span>
        </div>
        <div className="section-body tbl-wrap">
          {d ? <SkuTable d={d} /> : <TableSkeleton loading={loading} />}
        </div>
      </div>
    </Shell>
  );
}

function KpiSkeleton({ loading }: { loading: boolean }) {
  return loading ? <div style={{ display: 'grid', gap: 10 }}><Skeleton w={90} h={14} /><Skeleton w={100} h={34} /><Skeleton w={170} h={12} /></div>
    : <div className="kpi-foot">Chưa có dữ liệu ngân sách</div>;
}
function TableSkeleton({ loading }: { loading: boolean }) {
  return loading ? <div style={{ display: 'grid', gap: 12 }}>{[0, 1, 2, 3].map(i => <Skeleton key={i} h={34} />)}</div> : <div className="empty">Không có dữ liệu</div>;
}

function PerfCard({ title, icon, color, bg, k, value, invert, unit, loading }: {
  title: string; icon: string; color: string; bg: string; loading: boolean; invert?: boolean; unit?: '%' | 'điểm';
  k?: { cur: number; prev: number; change: number | null; series: number[] }; value: (v: number) => React.ReactNode;
}) {
  return (
    <div className="kpi">
      <div className="kpi-head">
        <span className="kpi-ico" style={{ background: bg, color }}><Icon name={icon} size={19} /></span>
        {k && <Delta v={k.change} unit={unit} invert={false} />}
      </div>
      <div className="kpi-label">{title}</div>
      {k ? (
        <div className="kpi-row">
          {value(k.cur)}
          <Sparkline data={k.series} color={color} />
        </div>
      ) : loading ? <Skeleton w={100} h={34} /> : null}
      <div className="kpi-foot">so với cùng kỳ tháng trước{k && invert !== undefined ? '' : ''}</div>
    </div>
  );
}

function BudgetTable({ rows }: { rows: BudgetRow[] }) {
  if (!rows.length) return <div className="empty">Chưa có tài khoản nào được theo dõi cho brand này.</div>;
  const multi = new Set(rows.map(r => r.brand)).size > 1;
  const t = rows.reduce((a, r) => ({
    plan: a.plan + r.plan, spent: a.spent + r.spent, remaining: a.remaining + r.remaining, refund: a.refund + r.refund,
    balance: a.balance + r.balance, debt: a.debt + r.debt, need: a.need + r.needTopup, dep: a.dep + r.deposited,
  }), { plan: 0, spent: 0, remaining: 0, refund: 0, balance: 0, debt: 0, need: 0, dep: 0 });
  return (
    <table>
      <thead><tr>
        <th className="l">Kênh</th><th>Ngân sách</th><th className="l">Đã dùng</th><th>Đã nạp</th><th>Còn lại</th><th>Hoàn tiền</th>
        <th>Số dư</th><th>Nợ</th><th>Cần nạp</th><th className="c">Tình trạng</th>
      </tr></thead>
      <tbody>
        {rows.map(r => (
          <tr key={r.accountId}>
            <td className="l"><div className="ch-name"><ChannelIcon name={r.channel} /><div>{r.channel}{multi && <div className="sub" style={{ margin: 0, fontWeight: 500 }}>{r.brand} · {r.accountName}</div>}</div></div></td>
            <td className="strong">{fmt(r.plan)}</td>
            <td className="l"><span className="barcell" style={{ justifyContent: 'flex-start' }}>
              <MiniBar v={r.spent} max={r.plan} w={100} tone={r.spentPct > 1 ? 'red' : ''} />
              <span style={{ color: 'var(--muted)', fontSize: 13 }}>{fmt(r.spent)} · {fmtPct(r.spentPct, 0)}</span></span></td>
            <td>{fmt(r.deposited)}</td>
            <td className={r.remaining < 0 ? 'neg' : ''}>{fmt(r.remaining)}</td>
            <td>{fmt(r.refund)}</td>
            <td>{fmt(r.balance)}</td>
            <td className={r.debt > 0 ? 'neg' : ''} title={r.debtLimit ? `Ngưỡng ${fmt(r.debtLimit)}` : ''}>{fmt(r.debt)}</td>
            <td className="strong">{r.needTopup > 0 ? fmt(r.needTopup) : '0'}</td>
            <td className="c"><span className={`badge b-${r.status.tone}`}><span className="dot" />{r.status.label}</span></td>
          </tr>
        ))}
        <tr className="total">
          <td className="l">Total</td><td>{fmt(t.plan)}</td>
          <td className="l"><span className="barcell" style={{ justifyContent: 'flex-start' }}><MiniBar v={t.spent} max={t.plan} w={100} />
            <span style={{ fontSize: 13 }}>{fmt(t.spent)} · {fmtPct(ratio(t.spent, t.plan), 0)}</span></span></td>
          <td>{fmt(t.dep)}</td><td>{fmt(t.remaining)}</td><td>{fmt(t.refund)}</td><td>{fmt(t.balance)}</td>
          <td style={{ color: t.debt ? 'var(--bad)' : undefined }}>{fmt(t.debt)}</td><td>{fmt(t.need)}</td><td className="c">–</td>
        </tr>
      </tbody>
    </table>
  );
}

function MetricCells({ m, maxRev, sub }: { m: Metric; maxRev: number; sub?: boolean }) {
  const roas = ratio(m.revenue, m.cost);
  return (<>
    <td className={sub ? '' : 'strong'}>{fmt(m.cost)}</td>
    <td>{sub ? fmt(m.revenue) : <span className="barcell"><MiniBar v={m.revenue} max={maxRev} w={92} /><span className="strong">{fmt(m.revenue)}</span></span>}</td>
    <td className="c">{sub ? fmtX(roas) : <RoasTag v={roas} />}</td>
    <td>{m.impr ? fmt(m.impr) : '–'}</td>
    <td>{m.click ? fmt(m.click) : '–'}</td>
    <td className={sub ? '' : 'strong'}>{m.order ? fmt(m.order) : '–'}</td>
    <td>{m.impr ? fmtPct(ratio(m.click, m.impr)) : '–'}</td>
    <td>{m.click ? fmtPct(ratio(m.order, m.click)) : '–'}</td>
  </>);
}

function Placements({ d, loading }: { d: EcomResponse | null; loading: boolean }) {
  const [sel, setSel] = useState<string | null>(null);
  const chans = d?.channels || [];
  const cur = chans.find(c => c.channel === sel) || chans[0];
  return (
    <div className="section">
      <div className="section-head">
        <h2><span className="sec-ico"><Icon name="grid" size={18} /></span>Vị trí hiển thị</h2>
        {chans.length > 0 && (
          <div className="seg">
            {chans.map(c => (
              <button key={c.channel} className={cur?.channel === c.channel ? 'on' : ''} onClick={() => setSel(c.channel)}>
                <ChannelIcon name={c.channel} />{c.channel}
                <span className="seg-sub">{fmt(c.total.cost)} · {fmtX(ratio(c.total.revenue, c.total.cost))}</span>
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="section-body">
        {d ? (cur ? <ChannelTable c={cur} /> : <div className="empty">Không có dữ liệu ads trong khoảng ngày này.</div>)
          : <TableSkeleton loading={loading} />}
        {cur && (
          <div className="legend">
            <span><i style={{ background: '#15803d' }} />ROAS ≥ 6,8x</span>
            <span><i style={{ background: '#a3acbd' }} />5,5–6,8x</span>
            <span><i style={{ background: '#dc2626' }} />&lt; 5,5x</span>
          </div>
        )}
      </div>
    </div>
  );
}

function ChannelTable({ c }: { c: ChannelBlock }) {
  const maxRev = Math.max(...c.rows.map(r => r.m.revenue), 1);
  return (
    <div className="tbl-wrap">
      <table>
        <thead><tr><th className="l">Vị trí</th><th>Chi phí</th><th>Doanh thu</th><th className="c">ROAS</th><th>Impression</th><th>Click</th><th>Order</th><th>CTR</th><th>CR</th></tr></thead>
        <tbody>
          {c.rows.map(r => (
            <React.Fragment key={r.name}>
              <tr><td className="l strong">{r.name}</td><MetricCells m={r.m} maxRev={maxRev} /></tr>
              {r.children?.map(ch => <tr className="sub" key={ch.name}><td className="l">{ch.name}</td><MetricCells m={ch.m} maxRev={maxRev} sub /></tr>)}
            </React.Fragment>
          ))}
          <tr className="total"><td className="l">Total</td>
            <td>{fmt(c.total.cost)}</td><td>{fmt(c.total.revenue)}</td><td className="c">{fmtX(ratio(c.total.revenue, c.total.cost))}</td>
            <td>{c.total.impr ? fmt(c.total.impr) : '–'}</td><td>{c.total.click ? fmt(c.total.click) : '–'}</td><td>{fmt(c.total.order)}</td>
            <td>{c.total.impr ? fmtPct(ratio(c.total.click, c.total.impr)) : '–'}</td><td>{c.total.click ? fmtPct(ratio(c.total.order, c.total.click)) : '–'}</td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

function SkuTable({ d }: { d: EcomResponse }) {
  const maxRev = Math.max(...d.skus.map(s => s.m.revenue), 1);
  const multi = useMemo(() => new Set(d.skus.map(s => s.brand)).size > 1, [d.skus]);
  const pg = usePaged(d.skus, 5, d);
  if (!d.skus.length) return <div className="empty">Không có dữ liệu SKU.</div>;
  const t = d.skuTotal;
  return (<>
    <table>
      <thead><tr><th className="l">Tên SKU</th><th>Chi phí</th><th>Doanh thu</th><th className="c">ROAS</th><th>Impression</th><th>Click</th><th>Order</th><th>CR</th><th className="c">Kênh</th></tr></thead>
      <tbody>
        {pg.slice.map((s, j) => { const i = pg.offset + j; return (
          <tr key={i}>
            <td className="l"><div className="sku-name"><span className={`rank r${i + 1}`}>{i + 1}</span>
              <div><div className="n" title={s.name}>{s.name}</div><div className="s">{multi ? s.brand : `SKU ${i + 1}`}</div></div></div></td>
            <td className="strong">{fmt(s.m.cost)}</td>
            <td><span className="barcell"><MiniBar v={s.m.revenue} max={maxRev} w={92} /><span className="strong">{fmt(s.m.revenue)}</span></span></td>
            <td className="c"><RoasTag v={ratio(s.m.revenue, s.m.cost)} /></td>
            <td>{s.m.impr ? fmt(s.m.impr) : '–'}</td><td>{s.m.click ? fmt(s.m.click) : '–'}</td><td>{fmt(s.m.order)}</td>
            <td>{s.m.click ? fmtPct(ratio(s.m.order, s.m.click)) : '–'}</td>
            <td className="c"><span className="ch-name" style={{ justifyContent: 'center', fontWeight: 600 }}><ChannelIcon name={s.channel} />{s.channel}</span></td>
          </tr>
        ); })}
        <tr className="total"><td className="l">Total (tất cả SKU)</td><td>{fmt(t.cost)}</td><td>{fmt(t.revenue)}</td><td className="c">{fmtX(ratio(t.revenue, t.cost))}</td>
          <td>{fmt(t.impr)}</td><td>{fmt(t.click)}</td><td>{fmt(t.order)}</td><td>{fmtPct(ratio(t.order, t.click))}</td><td className="c">–</td></tr>
      </tbody>
    </table>
    <Pager {...pg} />
  </>);
}

function exportBudget(rows: BudgetRow[]) {
  downloadCSV('tien-do-ngan-sach.csv', [
    ['Brand', 'Kênh', 'Tài khoản', 'ID', 'Hình thức', 'Ngân sách', 'Đã dùng', '% dùng', 'Đã nạp', 'Còn lại', 'Hoàn tiền', 'Số dư', 'Nợ', 'Cần nạp', 'Tình trạng'],
    ...rows.map(r => [r.brand, r.channel, r.accountName, r.accountId, r.payType, Math.round(r.plan), Math.round(r.spent), (r.spentPct * 100).toFixed(1),
      Math.round(r.deposited), Math.round(r.remaining), Math.round(r.refund), Math.round(r.balance), Math.round(r.debt), Math.round(r.needTopup), r.status.label]),
  ]);
}
