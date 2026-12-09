// Booking & Creator: danh sách video booking (sheet "Data Booking", mỗi brand 1 tab) nối với dữ liệu ads TikTok theo ID video.
import { ADS, BOOKING, BOOKING_RUN_THRESHOLD } from './config';
import { batchGet, gviz } from './google';
import { num, safeDiv, todayISO, addDays, daysInMonth } from './util';
import { AffVideo, BookingStatus, BookingVideo, KocRow } from './types';

export interface RawBooking {
  brand: string; month: number; name: string; handle: string; link: string; videoId: string;
  kolType: string; fee: number; sheetGmv: number; sheetAds: number;
}

const s = (v: unknown) => String(v ?? '').replace(/[\r\t]/g, '').trim();

export function parseKolReport(brand: string, rows: unknown[][]): RawBooking[] {
  let h = -1;
  for (let i = 0; i < rows.length; i++) {
    if (rows[i].some(c => s(c).toLowerCase() === 'link air')) { h = i; break; }
  }
  if (h < 0) return [];
  const head = rows[h].map(c => s(c).toLowerCase());
  const col = (name: string, d: number) => { const i = head.indexOf(name); return i >= 0 ? i : d; };
  const ci = {
    month: col('month', 0), name: col('name', 1), fee: col('final price', 2), link: col('link air', 3),
    type: col('kol type', 4), vid: col('id video', 5), gmv: col('gmv', 6), ads: col('ads spend', 7),
  };
  const out: RawBooking[] = [];
  let blanks = 0;
  for (let i = h + 1; i < rows.length; i++) {
    const r = rows[i];
    const monthRaw = s(r[ci.month]);
    const link = s(r[ci.link]);
    if (!monthRaw && !link) { if (++blanks >= 5) break; continue; }
    blanks = 0;
    if (!/^\d{1,2}$/.test(monthRaw)) { if (monthRaw) break; else continue; }
    if (!/tiktok\.com/i.test(link)) continue; // chỉ video TikTok (bỏ reel Facebook)
    const vid = (s(r[ci.vid]).match(/\d{15,}/) || link.match(/video\/(\d{15,})/) || [])[0] || '';
    const handle = (link.match(/@([^/?]+)/) || [])[1] || '';
    out.push({
      brand, month: +monthRaw, name: s(r[ci.name]) || (handle && handle !== 'undefined' ? handle : 'Không tên'),
      handle: handle === 'undefined' ? '' : handle, link, videoId: vid, kolType: s(r[ci.type]),
      fee: num(r[ci.fee]), sheetGmv: num(r[ci.gmv]), sheetAds: num(r[ci.ads]),
    });
  }
  return out;
}

export async function loadBookingRaw(brands: string[]): Promise<{ list: RawBooking[]; warnings: string[] }> {
  const warnings: string[] = [];
  const list: RawBooking[] = [];
  await Promise.all(BOOKING.filter(b => brands.includes(b.brand)).map(async b => {
    try {
      const [rows] = await batchGet(b.sheetId, [`'${b.tab}'!A1:L1200`], true);
      list.push(...parseKolReport(b.brand, rows));
    } catch (e) { warnings.push(`${b.brand} · Data Booking: ${(e as Error).message}`); }
  }));
  return { list, warnings };
}

export interface VideoAds { cost: number; revenue: number; orders: number; account: string }

/** Chi phí ads + doanh thu lũy kế theo ID video từ TT Raw */
export async function loadVideoAds(brand: string, ids: string[]): Promise<Map<string, VideoAds>> {
  const cfg = ADS.find(a => a.brand === brand);
  const map = new Map<string, VideoAds>();
  if (!cfg?.tiktok || !ids.length) return map;
  for (let i = 0; i < ids.length; i += 120) {
    const chunk = ids.slice(i, i + 120);
    const rows = await gviz(cfg.sheetId, cfg.tiktok.rawSheet,
      `select F, G, sum(H), sum(J), sum(I) where F matches '(${chunk.join('|')})' group by F, G`);
    for (const r of rows) {
      const id = s(r[0]);
      const cur = map.get(id) || { cost: 0, revenue: 0, orders: 0, account: '' };
      const cost = num(r[2]);
      if (!cur.account || cost > 0) cur.account = cur.account || s(r[1]);
      cur.cost += cost; cur.revenue += num(r[3]); cur.orders += num(r[4]);
      map.set(id, cur);
    }
  }
  return map;
}

export function statusOf(cost: number): BookingStatus {
  if (cost >= BOOKING_RUN_THRESHOLD) return 'run';
  if (cost > 0) return 'low';
  return 'none';
}

export function toVideo(b: RawBooking, ads?: VideoAds): BookingVideo {
  const fromTT = !!ads;
  const cost = fromTT ? ads!.cost : b.sheetAds;
  const revenue = fromTT ? ads!.revenue : b.sheetGmv;
  return {
    brand: b.brand, month: b.month, name: b.name, handle: b.handle, link: b.link, videoId: b.videoId,
    kolType: b.kolType, fee: b.fee, adsCost: cost, revenue, orders: ads?.orders || 0,
    roas: safeDiv(revenue, cost), roi: safeDiv(revenue, b.fee + cost), status: statusOf(cost),
    account: ads?.account || b.handle, source: fromTT ? 'tt' : 'sheet',
  };
}

/** Khoảng ngày cho tab Affiliate / Theo KOC */
export function bookingRange(month: string): { from: string; to: string } {
  const today = todayISO();
  if (month === 'all') return { from: addDays(today, -89), to: today };
  const m = +month;
  const cy = +today.slice(0, 4), cm = +today.slice(5, 7);
  const y = m > cm ? cy - 1 : cy;
  const mm = String(m).padStart(2, '0');
  const end = `${y}-${mm}-${String(daysInMonth(y, m)).padStart(2, '0')}`;
  return { from: `${y}-${mm}-01`, to: end < today ? end : today };
}

export async function loadAffiliate(brand: string, from: string, to: string, booked: Map<string, number>): Promise<AffVideo[]> {
  const cfg = ADS.find(a => a.brand === brand);
  if (!cfg?.tiktok) return [];
  const rows = await gviz(cfg.sheetId, cfg.tiktok.rawSheet,
    `select F, G, sum(H), sum(J), sum(I) where lower(E) contains 'video' and A >= date '${from}' and A <= date '${to}' group by F, G order by sum(J) desc limit 400`);
  const out: AffVideo[] = [];
  for (const r of rows) {
    const id = s(r[0]), account = s(r[1]);
    if (!id || id === 'N/A' || id === '-') continue;
    const low = account.toLowerCase();
    if (cfg.inhouseKeywords.some(k => low.includes(k))) continue;
    const cost = num(r[2]), revenue = num(r[3]);
    out.push({
      brand, videoId: id, account: account || '(không rõ)', cost, revenue, orders: num(r[4]),
      roas: safeDiv(revenue, cost), booked: booked.has(id), fee: booked.get(id) || 0,
    });
  }
  return out;
}

export function buildKocs(aff: AffVideo[]): KocRow[] {
  const map = new Map<string, KocRow>();
  for (const v of aff) {
    const k = `${v.brand}|${v.account}`;
    const cur = map.get(k) || { brand: v.brand, account: v.account, videos: 0, bookedVideos: 0, fee: 0, cost: 0, revenue: 0, orders: 0, roas: 0, roi: 0 };
    cur.videos++; if (v.booked) { cur.bookedVideos++; cur.fee += v.fee; }
    cur.cost += v.cost; cur.revenue += v.revenue; cur.orders += v.orders;
    map.set(k, cur);
  }
  return [...map.values()].map(k => ({ ...k, roas: safeDiv(k.revenue, k.cost), roi: safeDiv(k.revenue, k.cost + k.fee) }))
    .sort((a, b) => b.revenue - a.revenue);
}
