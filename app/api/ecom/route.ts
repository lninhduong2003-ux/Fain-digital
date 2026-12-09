import { NextRequest, NextResponse } from 'next/server';
import { BRANDS } from '@/lib/config';
import { loadAds, buildChannels, buildKpis, buildSkus } from '@/lib/ecom';
import { loadBudgetRaw, computeBudget } from '@/lib/budget';
import { demoAds, demoBudget } from '@/lib/demo';
import { isDemo } from '@/lib/mode';
import { shiftMonth, todayISO, addDays } from '@/lib/util';
import { EcomResponse } from '@/lib/types';
import { checkAuth } from '@/lib/auth';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const isISO = (s: string | null) => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s);

export async function GET(req: NextRequest) {
  const denied = checkAuth(req); if (denied) return denied;
  const sp = req.nextUrl.searchParams;
  const today = todayISO();
  const from = isISO(sp.get('from')) ? sp.get('from')! : `${today.slice(0, 7)}-01`;
  let to = isISO(sp.get('to')) ? sp.get('to')! : addDays(today, -1);
  if (to < from) to = from;
  const brandParam = sp.get('brand') || 'all';
  const brands = brandParam === 'all' ? BRANDS : BRANDS.filter(b => b === brandParam);
  const prevFrom = shiftMonth(from, -1), prevTo = shiftMonth(to, -1);
  const demo = isDemo();

  try {
    const budgetWarn: string[] = [];
    const [ads, budgetRaw] = await Promise.all([
      demo ? Promise.resolve(demoAds(brands, prevFrom, from, to)) : loadAds(brands, prevFrom, from, to),
      (demo ? Promise.resolve(demoBudget()) : loadBudgetRaw()).catch(e => { budgetWarn.push('Ngân sách: ' + (e as Error).message); return null; }),
    ]);
    ads.warnings.push(...budgetWarn);
    const sku = buildSkus(ads.skus, 500);
    const body: EcomResponse = {
      brand: brandParam, from, to, prevFrom, prevTo, generatedAt: new Date().toISOString(), demo,
      warnings: ads.warnings,
      budget: budgetRaw ? computeBudget(budgetRaw, brands, from, to) : null,
      kpi: buildKpis(ads.recs, from, to, prevFrom, prevTo),
      channels: buildChannels(ads.recs, from, to, brands.length > 1),
      skus: sku.rows, skuTotal: sku.total,
    };
    return NextResponse.json(body, { headers: { 'Cache-Control': 's-maxage=120, stale-while-revalidate=600' } });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
