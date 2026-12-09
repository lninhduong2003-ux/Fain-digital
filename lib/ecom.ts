// Tổng hợp dữ liệu Digital × Ecom: KPI, vị trí hiển thị, Top SKU.
import { ADS, BrandAdsConfig, ShopeeSource } from './config';
import { batchGet, gviz } from './google';
import { num, toISO, safeDiv, pctChange, addDays, daysBetween } from './util';
import { Metric, emptyMetric, addMetric, ChannelBlock, PlacementRow, SkuRow, KpiBlock } from './types';

export interface Rec extends Metric {
  date: string; brand: string; channel: string; placement: string; sub?: string;
}
export interface SkuRec extends Metric { brand: string; channel: string; name: string }

export interface Loaded { recs: Rec[]; skus: SkuRec[]; warnings: string[] }

// ---------- Chuẩn hoá tên vị trí ----------
export function tiktokPlacement(t: unknown): string {
  const s = String(t || '').toLowerCase();
  if (s.includes('live')) return 'Livestream';
  if (s.includes('video')) return 'Video';
  if (s.includes('product') || s.includes('thẻ')) return 'Product Card';
  return String(t || 'Khác');
}

export function shopeePlacement(t: unknown): string {
  const s = String(t || '').toLowerCase();
  if (!s) return 'Product';
  if (s.includes('sản phẩm') || s.includes('product')) return 'Product';
  if (s.includes('shop')) return 'Shop';
  if (s.includes('live')) return 'Livestream';
  if (s.includes('video')) return 'Video';
  if (s.includes('affiliate') || s.includes('aff')) return 'AFF';
  return String(t);
}

const cleanSku = (s: unknown) =>
  String(s || '').replace(/\s*\[\d+\]\s*$/, '').replace(/^\[[^\]]+\]\s*/, '').trim();

const esc = (s: string) => s.replace(/'/g, "\\'");

// ---------- TikTok (gviz, tổng hợp trên Google) ----------
async function loadTikTok(cfg: BrandAdsConfig, pf: string, from: string, to: string, out: Loaded) {
  if (!cfg.tiktok) return;
  const sheet = cfg.tiktok.rawSheet;
  const where = `A >= date '${pf}' and A <= date '${to}'`;
  const sums = 'sum(H), sum(I), sum(J), sum(K), sum(L)';
  const kw = cfg.inhouseKeywords.map(k => `lower(G) contains '${esc(k.toLowerCase())}'`).join(' or ');

  const [byType, inhouse, bySku] = await Promise.all([
    gviz(cfg.sheetId, sheet, `select A, E, ${sums} where ${where} group by A, E`),
    gviz(cfg.sheetId, sheet, `select A, ${sums} where ${where} and lower(E) contains 'video' and (${kw}) group by A`),
    gviz(cfg.sheetId, sheet, `select M, ${sums} where A >= date '${from}' and A <= date '${to}' group by M`),
  ]);
  const m = (r: unknown[], o: number): Metric => ({
    cost: num(r[o]), order: num(r[o + 1]), revenue: num(r[o + 2]), impr: num(r[o + 3]), click: num(r[o + 4]),
  });
  for (const r of byType) {
    const date = r[0] as string; if (!date) continue;
    out.recs.push({ date, brand: cfg.brand, channel: 'TikTok Ads', placement: tiktokPlacement(r[1]), ...m(r, 2) });
  }
  for (const r of inhouse) {
    const date = r[0] as string; if (!date) continue;
    out.recs.push({ date, brand: cfg.brand, channel: 'TikTok Ads', placement: 'Video', sub: 'Vid Inhouse', ...m(r, 1) });
  }
  for (const r of bySku) {
    const name = cleanSku(r[0]) || 'Chưa gắn SKU';
    out.skus.push({ brand: cfg.brand, channel: 'TikTok', name, ...m(r, 1) });
  }

  if (cfg.tiktok.liveSheet) {
    const [rows] = await batchGet(cfg.sheetId, [`'${cfg.tiktok.liveSheet}'!A2:H`]);
    for (const r of rows) {
      const date = toISO(r[0]);
      if (!date || date < pf || date > to) continue;
      const cost = num(r[4]), revenue = num(r[5]);
      if (!cost && !revenue) continue;
      out.recs.push({ date, brand: cfg.brand, channel: 'TikTok Ads', placement: 'Livestream', cost, revenue, impr: 0, click: 0, order: 0 });
    }
  }
}

// ---------- Shopee (Sheets API, vài nghìn dòng) ----------
async function loadShopee(cfg: BrandAdsConfig, src: ShopeeSource, pf: string, from: string, to: string, out: Loaded) {
  const ranges = [src.layout === 'local' ? `'${src.rawSheet}'!A2:AJ` : `'${src.rawSheet}'!A2:AB`];
  if (src.cpasSheet) ranges.push(`'${src.cpasSheet}'!A2:J`);
  const [raw, cpas = []] = await batchGet(cfg.sheetId, ranges);
  // Vị trí cột (index 0)
  const c = src.layout === 'local'
    ? { type: 35, type2: 3, impr: 11, click: 12, order: 14, rev: 22, cost: 24, sku: 34 }
    : { type: 3, type2: 3, impr: 10, click: 11, order: 13, rev: 21, cost: 23, sku: 27 };
  const skuMap = new Map<string, SkuRec>();
  for (const r of raw) {
    const date = toISO(r[0]);
    if (!date || date < pf || date > to) continue;
    const m: Metric = { cost: num(r[c.cost]), revenue: num(r[c.rev]), impr: num(r[c.impr]), click: num(r[c.click]), order: num(r[c.order]) };
    if (!m.cost && !m.revenue && !m.impr) continue;
    const placement = shopeePlacement(r[c.type] || r[c.type2]);
    out.recs.push({ date, brand: cfg.brand, channel: src.label, placement, ...m });
    if (date >= from) {
      const name = cleanSku(r[c.sku]) || cleanSku(r[1]) || 'Khác';
      const key = name.toLowerCase();
      const cur = skuMap.get(key) || { brand: cfg.brand, channel: src.label.includes('Global') ? 'Shopee Global' : 'Shopee', name, ...emptyMetric() };
      addMetric(cur, m);
      skuMap.set(key, cur);
    }
  }
  out.skus.push(...skuMap.values());
  for (const r of cpas) {
    const date = toISO(r[0]);
    if (!date || date < pf || date > to) continue;
    const bCost = num(r[4]), bRev = num(r[5]), cCost = num(r[6]), cRev = num(r[7]);
    if (cCost || cRev) out.recs.push({ date, brand: cfg.brand, channel: src.label, placement: 'CPAS', cost: cCost, revenue: cRev, impr: 0, click: 0, order: 0 });
    if (bCost || bRev) out.recs.push({ date, brand: cfg.brand, channel: src.label, placement: 'Banner', cost: bCost, revenue: bRev, impr: 0, click: 0, order: 0 });
  }
}

export async function loadAds(brands: string[], pf: string, from: string, to: string): Promise<Loaded> {
  const out: Loaded = { recs: [], skus: [], warnings: [] };
  const jobs: Promise<void>[] = [];
  for (const cfg of ADS.filter(a => brands.includes(a.brand))) {
    const wrap = (label: string, p: Promise<void>) =>
      p.catch(e => { out.warnings.push(`${cfg.brand} · ${label}: ${(e as Error).message}`); });
    jobs.push(wrap('TikTok', loadTikTok(cfg, pf, from, to, out)));
    for (const s of cfg.shopee) jobs.push(wrap(s.label, loadShopee(cfg, s, pf, from, to, out)));
  }
  await Promise.all(jobs);
  return out;
}

// ---------- Tổng hợp ----------
const CH_ORDER = ['TikTok Ads', 'Shopee Ads', 'Shopee Global'];
const PL_ORDER: Record<string, string[]> = {
  'TikTok Ads': ['Video', 'Livestream', 'Product Card'],
  'Shopee Ads': ['Product', 'Shop', 'CPAS', 'AFF', 'Banner'],
  'Shopee Global': ['Product', 'Shop', 'CPAS', 'AFF', 'Banner'],
};

export function buildChannels(recs: Rec[], from: string, to: string, multiBrand: boolean): ChannelBlock[] {
  const cur = recs.filter(r => r.date >= from && r.date <= to);
  const groups = new Map<string, Rec[]>();
  for (const r of cur) {
    const k = r.channel;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k)!.push(r);
  }
  const blocks: ChannelBlock[] = [];
  for (const [channel, list] of groups) {
    const main = new Map<string, Metric>();
    const inhouse = new Map<string, Metric>();
    for (const r of list) {
      const target = r.sub ? inhouse : main;
      if (!target.has(r.placement)) target.set(r.placement, emptyMetric());
      addMetric(target.get(r.placement)!, r);
    }
    const order = PL_ORDER[channel] || [];
    const names = [...main.keys()].sort((a, b) => {
      const ia = order.indexOf(a), ib = order.indexOf(b);
      return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || main.get(b)!.cost - main.get(a)!.cost;
    });
    const rows: PlacementRow[] = names.map(name => {
      const m = main.get(name)!;
      const row: PlacementRow = { name, m };
      const ih = inhouse.get(name);
      if (ih) {
        const aff: Metric = {
          cost: m.cost - ih.cost, revenue: m.revenue - ih.revenue, impr: m.impr - ih.impr,
          click: m.click - ih.click, order: m.order - ih.order,
        };
        row.children = [{ name: 'Video AFF', m: aff }, { name: 'Vid Inhouse', m: ih }];
      }
      return row;
    });
    const total = rows.reduce((a, r) => addMetric(a, r.m), emptyMetric());
    blocks.push({ channel, brand: multiBrand ? 'Tất cả' : (list[0]?.brand || ''), rows, total, hasTraffic: total.impr > 0 });
  }
  return blocks.sort((a, b) => CH_ORDER.indexOf(a.channel) - CH_ORDER.indexOf(b.channel));
}

export function buildKpis(recs: Rec[], from: string, to: string, pf: string, pt: string) {
  const main = recs.filter(r => !r.sub);
  const sum = (a: string, b: string) => main.filter(r => r.date >= a && r.date <= b).reduce((m, r) => addMetric(m, r), emptyMetric());
  // CR chỉ tính trên nguồn có click
  const sumTraffic = (a: string, b: string) =>
    main.filter(r => r.date >= a && r.date <= b && r.click > 0).reduce((m, r) => addMetric(m, r), emptyMetric());
  const cur = sum(from, to), prev = sum(pf, pt);
  const curT = sumTraffic(from, to), prevT = sumTraffic(pf, pt);

  const n = Math.min(daysBetween(from, to), 62);
  const days = Array.from({ length: n }, (_, i) => addDays(from, i));
  const byDay = new Map<string, Metric>();
  const byDayT = new Map<string, Metric>();
  for (const r of main) {
    if (r.date < from || r.date > to) continue;
    if (!byDay.has(r.date)) byDay.set(r.date, emptyMetric());
    addMetric(byDay.get(r.date)!, r);
    if (r.click > 0) {
      if (!byDayT.has(r.date)) byDayT.set(r.date, emptyMetric());
      addMetric(byDayT.get(r.date)!, r);
    }
  }
  const s = (f: (m: Metric, t: Metric) => number) => days.map(d => f(byDay.get(d) || emptyMetric(), byDayT.get(d) || emptyMetric()));
  const blk = (c: number, p: number, series: number[]): KpiBlock => ({ cur: c, prev: p, change: pctChange(c, p), series });
  const crCur = safeDiv(curT.order, curT.click), crPrev = safeDiv(prevT.order, prevT.click);
  return {
    cost: blk(cur.cost, prev.cost, s(m => m.cost)),
    revenue: blk(cur.revenue, prev.revenue, s(m => m.revenue)),
    roas: blk(safeDiv(cur.revenue, cur.cost), safeDiv(prev.revenue, prev.cost), s(m => safeDiv(m.revenue, m.cost))),
    cr: { ...blk(crCur, crPrev, s((_, t) => safeDiv(t.order, t.click))), change: crPrev ? crCur - crPrev : null },
  };
}

export function buildSkus(skus: SkuRec[], limit = 10): { rows: SkuRow[]; total: Metric } {
  const map = new Map<string, SkuRow>();
  for (const s of skus) {
    const k = `${s.brand}|${s.channel}|${s.name.toLowerCase()}`;
    const cur = map.get(k) || { name: s.name, channel: s.channel, brand: s.brand, m: emptyMetric() };
    addMetric(cur.m, s);
    map.set(k, cur);
  }
  const all = [...map.values()].filter(r => r.m.revenue > 0 || r.m.cost > 0).sort((a, b) => b.m.revenue - a.m.revenue);
  const total = all.reduce((a, r) => addMetric(a, r.m), emptyMetric());
  return { rows: all.slice(0, limit), total };
}
