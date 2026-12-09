import { NextRequest, NextResponse } from 'next/server';
import { BOOKING } from '@/lib/config';
import { BOOKING_RUN_THRESHOLD } from '@/lib/config';
import { loadBookingRaw, loadVideoAds, toVideo, bookingRange, loadAffiliate, buildKocs, RawBooking, VideoAds } from '@/lib/booking';
import { demoBooking, demoVideoAds, demoAffiliate } from '@/lib/demo';
import { isDemo } from '@/lib/mode';
import { safeDiv } from '@/lib/util';
import { AffVideo, BookingResponse } from '@/lib/types';
import { checkAuth } from '@/lib/auth';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function GET(req: NextRequest) {
  const denied = checkAuth(req); if (denied) return denied;
  const sp = req.nextUrl.searchParams;
  const brandParam = sp.get('brand') || 'all';
  const month = /^\d{1,2}$/.test(sp.get('month') || '') ? sp.get('month')! : 'all';
  const brands = BOOKING.map(b => b.brand).filter(b => brandParam === 'all' || b === brandParam);
  const demo = isDemo();
  const warnings: string[] = [];
  try {
    let list: RawBooking[];
    if (demo) list = demoBooking(brands);
    else { const r = await loadBookingRaw(brands); list = r.list; warnings.push(...r.warnings); }

    // Nối ads TikTok theo ID video (lũy kế)
    const adsMap = new Map<string, VideoAds>();
    if (demo) demoVideoAds(list).forEach((v, k) => adsMap.set(k, v));
    else await Promise.all(brands.map(async b => {
      const ids = [...new Set(list.filter(x => x.brand === b && x.videoId).map(x => x.videoId))];
      try { (await loadVideoAds(b, ids)).forEach((v, k) => adsMap.set(k, v)); }
      catch (e) { warnings.push(`${b} · Ads theo video: ${(e as Error).message} → dùng số trong Data Booking`); }
    }));

    const months = [...new Set(list.map(x => x.month))].sort((a, b) => a - b);
    const all = list.map(b => toVideo(b, b.videoId ? adsMap.get(b.videoId) : undefined))
      // video có trong TT Raw nhưng chưa phát sinh chi phí → vẫn tính là nguồn TT
      ;
    const videos = all.filter(v => month === 'all' || v.month === +month)
      .sort((a, b) => b.fee - a.fee);

    const { from, to } = bookingRange(month);
    const affiliate: AffVideo[] = [];
    await Promise.all(brands.map(async b => {
      const booked = new Map(list.filter(x => x.brand === b && x.videoId).map(x => [x.videoId, x.fee] as [string, number]));
      try {
        affiliate.push(...(demo ? demoAffiliate(b, booked, list) : await loadAffiliate(b, from, to, booked)));
      } catch (e) { warnings.push(`${b} · Video affiliate: ${(e as Error).message}`); }
    }));
    affiliate.sort((a, b) => b.revenue - a.revenue);

    const fee = videos.reduce((s, v) => s + v.fee, 0);
    const adsCost = videos.reduce((s, v) => s + v.adsCost, 0);
    const revenue = videos.reduce((s, v) => s + v.revenue, 0);
    const body: BookingResponse = {
      brand: brandParam, month, generatedAt: new Date().toISOString(), demo, warnings,
      rangeFrom: from, rangeTo: to, threshold: BOOKING_RUN_THRESHOLD, months,
      videos, affiliate, kocs: buildKocs(affiliate),
      summary: {
        total: videos.length, kocs: new Set(videos.map(v => `${v.brand}|${v.name.toLowerCase()}`)).size, fee,
        run: videos.filter(v => v.status === 'run').length,
        low: videos.filter(v => v.status === 'low').length,
        none: videos.filter(v => v.status === 'none').length,
        unusedFee: videos.filter(v => v.status === 'none').reduce((s, v) => s + v.fee, 0),
        adsCost, revenue, roi: safeDiv(revenue, fee + adsCost),
      },
    };
    return NextResponse.json(body, { headers: { 'Cache-Control': 's-maxage=120, stale-while-revalidate=600' } });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
