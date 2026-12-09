// Dữ liệu minh hoạ (chỉ dùng khi DEMO_MODE=1 hoặc chưa cấu hình service account).
import { Loaded } from './ecom';
import { BudgetRaw } from './budget';
import { RawBooking, VideoAds } from './booking';
import { AffVideo } from './types';
import { addDays, daysBetween, safeDiv } from './util';

function rng(seed: number) {
  return () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
}

export function demoAds(brands: string[], pf: string, from: string, to: string): Loaded {
  const out: Loaded = { recs: [], skus: [], warnings: [] };
  const n = daysBetween(pf, to);
  const plan: [string, string, number, number, number, number][] = [
    // channel, placement, cost/ngày, roas, ctr, cr
    ['TikTok Ads', 'Video', 3.2e6, 5.7, 0.014, 0.033],
    ['TikTok Ads', 'Livestream', 1.4e6, 6.9, 0.018, 0.036],
    ['TikTok Ads', 'Product Card', 0.8e6, 4.8, 0.008, 0.024],
    ['Shopee Ads', 'Product', 1.7e6, 7.0, 0.015, 0.035],
    ['Shopee Ads', 'Shop', 0.6e6, 5.5, 0.012, 0.029],
    ['Shopee Ads', 'CPAS', 1.0e6, 6.2, 0, 0],
    ['Shopee Ads', 'Banner', 0.27e6, 3.0, 0, 0],
  ];
  for (const brand of brands.filter(b => b !== 'TinTin Live')) {
    const r = rng(brand.length * 17);
    const scale = brand === 'Forencos' ? 1 : 0.35;
    for (let i = 0; i < n; i++) {
      const date = addDays(pf, i);
      const trend = 0.85 + (i / n) * 0.3;
      for (const [channel, placement, c, roas, ctr, cr] of plan) {
        const cost = c * scale * trend * (0.7 + r() * 0.6);
        const revenue = cost * roas * (0.75 + r() * 0.5);
        const impr = ctr ? cost / 23 : 0;
        const click = impr * ctr;
        const m = { cost, revenue, impr, click, order: ctr ? click * cr : revenue / 290000 };
        out.recs.push({ date, brand, channel, placement, ...m });
        if (placement === 'Video') {
          const k = 0.45 + r() * 0.1;
          out.recs.push({ date, brand, channel, placement, sub: 'Vid Inhouse', cost: cost * k, revenue: revenue * k * 0.9, impr: impr * k, click: click * k, order: m.order * k * 0.9 });
        }
      }
    }
    const days = daysBetween(from, to);
    const skus = brand === 'Forencos'
      ? [['Tone Up Cream', 'TikTok'], ['Peptide Cream', 'Shopee'], ['Marula Cream', 'TikTok'], ['Suncream', 'Shopee'], ['Combo Day & Night', 'TikTok']]
      : [['Body Lotion Glutathione', 'Shopee'], ['Serum Tranexamic', 'TikTok'], ['Body Wash 300ml', 'Shopee']];
    skus.forEach(([name, channel], i) => {
      const cost = days * 1.5e6 * scale / (i + 1.2);
      const revenue = cost * (7.4 - i * 0.6);
      const click = cost / 1300;
      out.skus.push({ brand, channel, name, cost, revenue, impr: click * 70, click, order: click * 0.033 });
    });
  }
  return out;
}

export function demoBudget(): BudgetRaw {
  const months = ['2026-10', '2026-11', '2026-12'];
  const accounts = [
    ['TRUE', 'Forencos', 'TikTok', '7646722984417493012', '', 'Ngưỡng nợ', '', '', ''],
    ['TRUE', 'Forencos', 'Shopee', '340298454', '', 'Trả trước', '', '', ''],
    ['TRUE', 'APLB', 'TikTok', '7631425447628259346', '', 'Ngưỡng nợ', '', '', ''],
    ['TRUE', 'APLB', 'Shopee', '1482275685', '', 'Trả trước', '', '', ''],
    ['TRUE', 'TinTin Live', 'Shopee', '137468970', '', 'Trả trước', '', '', ''],
  ];
  const plans: unknown[][] = [];
  const monthly: unknown[][] = [];
  const txns: unknown[][] = [];
  const base: Record<string, number> = { '7646722984417493012': 170e6, '340298454': 165e6, '7631425447628259346': 30e6, '1482275685': 15e6, '137468970': 50e6 };
  for (const a of accounts) {
    for (const m of months) {
      plans.push([m, a[1], a[2], base[a[3]]]);
      const used = m === '2026-12' ? 0.24 : 0.92;
      monthly.push([m, a[3], a[2], base[a[3]] * used]);
      txns.push([`05/${m.slice(5)}/${m.slice(0, 4)}`, a[1], a[2], a[3], 'Nạp tiền', base[a[3]] * (m === '2026-12' ? 0.3 : 0.9), '', '', '', '', '']);
      txns.push([`12/${m.slice(5)}/${m.slice(0, 4)}`, a[1], a[2], a[3], 'Hoàn tiền', base[a[3]] * 0.025, '', '', '', '', '']);
    }
  }
  const stats = [
    ['7646722984417493012', 'TikTok', 'Forencos 02', '07/12/2026 15:28:12', 2176604, 7240389, 57106981, 54880623, 0, 13550731, 'Ngưỡng nợ', 'Ninh', 21673928],
    ['7631425447628259346', 'TikTok', 'APLB Vietnam', '07/12/2026 15:28:12', 611664, 1052263, 8229428, 7453973, 1969290, 5441221, 'Ngưỡng nợ', 'Ninh', 20000000],
    ['340298454', 'Shopee', 'Forencos Official Store', '07/12/2026 15:28:12', 3316327, 6279490, 41340140, 41039674, 21678174, 0, 'Trả trước', 'Ninh', 0],
    ['1482275685', 'Shopee', 'APLB Store Việt Nam', '07/12/2026 15:28:12', 235042, 368650, 2783868, 2699458, 380720, 0, 'Trả trước', 'Ninh', 0],
    ['137468970', 'Shopee', 'TinTin LIVE', '07/12/2026 15:28:12', 1161790, 1538854, 12543468, 12333430, 0, 0, 'Trả trước', 'Ninh', 0],
  ];
  const settings = [['VAT TikTok (%)', 10], ['VAT Shopee (%)', 8], ['VAT Facebook (%)', 10], ['Cảnh báo ví (ngày)', 2], ['Cảnh báo nợ (% ngưỡng)', 80], ['Gợi ý nạp đủ (ngày)', 3]];
  return { accounts, plans, txns, stats, monthly, settings };
}

export function demoBooking(brands: string[]): RawBooking[] {
  const names = ['Thu Phương', 'Thịnh Da Dẻ', '_nqa.06', 'eugene.no1', 'pambbiboo', 'gasotdaulotteria', 'Ngọc Anh Review', 'Mai Lee', 'Hương Uyên', 'Lê Trinh'];
  const out: RawBooking[] = [];
  const r = rng(7);
  for (const brand of brands.filter(b => b !== 'TinTin Live')) {
    names.forEach((name, i) => {
      const id = String(7680000000000000000 + Math.floor(r() * 1e15) * 1000 + i);
      const fee = [22.2e6, 7.2e6, 1.4e6, 1.2e6, 1e6, 1e6, 6.5e6, 3e6, 2.4e6, 13.3e6][i] * (brand === 'APLB' ? 0.6 : 1);
      out.push({
        brand, month: 9 + (i % 4), name, handle: name.toLowerCase().replace(/\s/g, ''), videoId: id,
        link: `https://www.tiktok.com/@${name.toLowerCase().replace(/\s/g, '')}/video/${id}`,
        kolType: fee > 20e6 ? 'KOL>20M' : fee > 2e6 ? 'KOL 2M-20M' : 'KOL 0-2M', fee, sheetGmv: 0, sheetAds: 0,
      });
    });
  }
  return out;
}

export function demoVideoAds(list: RawBooking[]): Map<string, VideoAds> {
  const map = new Map<string, VideoAds>();
  const pattern = [[448e3, 689e3], [33e3, 0], [0, 0], [2.1e6, 18.4e6], [3.4e6, 31e6], [0, 0], [4.8e6, 52.3e6], [1.2e6, 9.6e6], [150e3, 420e3], [900e3, 6.1e6]];
  list.forEach((b, i) => {
    const [cost, revenue] = pattern[i % pattern.length];
    if (cost || revenue) map.set(b.videoId, { cost, revenue, orders: Math.round(revenue / 290000), account: b.name });
  });
  return map;
}

export function demoAffiliate(brand: string, booked: Map<string, number>, list: RawBooking[]): AffVideo[] {
  const r = rng(brand.length * 3);
  const out: AffVideo[] = [];
  const accounts = ['NGÂN REVIEW', 'thuongxinhh 🎀', 'QUÝ CÔ YÊU DA', 'Như Daily', 'Hồng Lụa 🌸', 'Tiệm Hà Nhi', 'Chanh Riviu🍋', 'Kiều Kiều', 'myanh', 'Diệu Cần'];
  for (let i = 0; i < 24; i++) {
    const cost = (0.2 + r() * 4) * 1e6;
    const revenue = cost * (1 + r() * 8);
    out.push({ brand, videoId: String(7700000000000000000 + i * 99991), account: accounts[i % accounts.length], cost, revenue, orders: Math.round(revenue / 290000), roas: safeDiv(revenue, cost), booked: false, fee: 0 });
  }
  for (const b of list.filter(x => x.brand === brand)) {
    const cost = r() > 0.4 ? r() * 3e6 : 0;
    if (!cost) continue;
    const revenue = cost * r() * 9;
    out.push({ brand, videoId: b.videoId, account: b.name, cost, revenue, orders: Math.round(revenue / 290000), roas: safeDiv(revenue, cost), booked: true, fee: booked.get(b.videoId) || 0 });
  }
  return out.sort((a, b) => b.revenue - a.revenue);
}
