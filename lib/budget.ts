// Tiến độ ngân sách từ file "Fain Ads – Dữ liệu ngân sách quảng cáo".
import { BUDGET_SHEET } from './config';
import { batchGet } from './google';
import { num, toISO, monthsIn, safeDiv, todayISO, daysBetween, daysInMonth } from './util';
import { BudgetData, BudgetRow, Tone } from './types';

export interface BudgetRaw {
  accounts: unknown[][]; plans: unknown[][]; txns: unknown[][]; stats: unknown[][]; monthly: unknown[][]; settings: unknown[][];
}

export async function loadBudgetRaw(): Promise<BudgetRaw> {
  const [accounts, plans, txns, stats, monthly, settings] = await batchGet(
    BUDGET_SHEET,
    ["'Tài khoản'!A2:I", "'Kế hoạch'!A2:E", "'Giao dịch'!A2:K", "'Số liệu'!A2:M", "'Chi theo tháng'!A2:E", "'Cài đặt'!A2:C"],
    true,
  );
  return { accounts, plans, txns, stats, monthly, settings };
}

const str = (v: unknown) => String(v ?? '').trim();
const idKey = (v: unknown) => str(v).replace(/[^\d]/g, '') || str(v);
const monthKey = (v: unknown): string | null => {
  const s = str(v);
  let m = /^(\d{4})-(\d{1,2})/.exec(s);
  if (m) return `${m[1]}-${m[2].padStart(2, '0')}`;
  m = /^(\d{1,2})\/(\d{4})$/.exec(s);
  if (m) return `${m[2]}-${m[1].padStart(2, '0')}`;
  const iso = toISO(v);
  return iso ? iso.slice(0, 7) : null;
};
const channelLabel = (p: string) => {
  const s = p.toLowerCase();
  if (s.includes('tiktok')) return 'TikTok Ads';
  if (s.includes('shopee')) return 'Shopee Ads';
  if (s.includes('facebook') || s.includes('meta')) return 'Facebook Ads';
  return p;
};

export function computeBudget(raw: BudgetRaw, brands: string[], from: string, to: string): BudgetData {
  const months = monthsIn(from, to);
  const setting = (name: string, d: number) => {
    const r = raw.settings.find(x => str(x[0]).toLowerCase().startsWith(name.toLowerCase()));
    return r ? num(r[1]) : d;
  };
  const vatOf = (platform: string) => setting(`VAT ${platform}`, platform.toLowerCase() === 'shopee' ? 8 : 10) / 100;
  const warnDays = setting('Cảnh báo ví', 2);
  const warnDebt = setting('Cảnh báo nợ', 80) / 100;
  const fillDays = setting('Gợi ý nạp đủ', 3);

  const statsById = new Map(raw.stats.map(r => [idKey(r[0]), r]));
  // Bỏ giao dịch trùng: đồng bộ Shopee ghi cùng 1 giao dịch nhiều lần (mã khác số thứ tự, cùng mốc thời gian sau dấu "_").
  const seenTx = new Set<string>();
  const txns = raw.txns.filter(t => {
    const code = str(t[9]);
    if (!code) return true;
    const stamp = code.includes('_') ? code.slice(code.lastIndexOf('_') + 1) : code;
    const k = [idKey(t[3]), str(t[4]).toLowerCase(), num(t[5]), stamp].join('|');
    if (seenTx.has(k)) return false;
    seenTx.add(k); return true;
  });
  const rows: BudgetRow[] = [];

  for (const a of raw.accounts) {
    const tracked = str(a[0]).toUpperCase();
    if (tracked !== 'TRUE' && tracked !== '1' && tracked !== 'X') continue;
    const brand = str(a[1]), platform = str(a[2]), id = idKey(a[3]);
    if (!brand || !id || !brands.includes(brand)) continue;
    const vat = vatOf(platform);
    const plan = raw.plans
      .filter(p => str(p[1]) === brand && str(p[2]).toLowerCase() === platform.toLowerCase() && months.includes(monthKey(p[0]) || ''))
      .reduce((s, p) => s + num(p[3]), 0) * (1 + vat);
    const spent = raw.monthly
      .filter(m => idKey(m[1]) === id && months.includes(monthKey(m[0]) || ''))
      .reduce((s, m) => s + num(m[3]), 0) * (1 + vat);
    let deposited = 0, refund = 0;
    for (const t of txns) {
      const mk = monthKey(t[0]) || monthKey(t[10]);
      if (!mk || !months.includes(mk)) continue;
      const tid = idKey(t[3]);
      if (tid ? tid !== id : !(str(t[1]) === brand && str(t[2]).toLowerCase() === platform.toLowerCase())) continue;
      const type = str(t[4]).toLowerCase();
      if (type.includes('hoàn')) refund += num(t[5]);
      else if (type.includes('nạp') || type.includes('thanh toán')) deposited += num(t[5]);
    }
    const st = statsById.get(id) || [];
    const balance = num(st[8]), debt = num(st[9]);
    const debtLimit = num(st[12]) || num(a[6]);
    const avg7 = num(st[6]) / 7;
    const payType = str(st[10]) || str(a[5]) || (platform.toLowerCase() === 'tiktok' ? 'Ngưỡng nợ' : 'Trả trước');
    const isThreshold = payType.toLowerCase().includes('ngưỡng');

    let needTopup = 0;
    let status: { label: string; tone: Tone } = { label: 'Ổn định', tone: 'good' };
    if (isThreshold) {
      if (debtLimit > 0 && debt / debtLimit >= warnDebt) status = { label: `Nợ ${Math.round((debt / debtLimit) * 100)}% ngưỡng`, tone: 'bad' };
    } else {
      needTopup = Math.max(0, (avg7 * fillDays - balance) * (1 + vat));
      if (balance <= 0 && avg7 > 0) status = { label: 'Hết số dư', tone: 'bad' };
      else if (avg7 > 0 && balance < avg7 * warnDays) status = { label: 'Cần nạp', tone: 'warn' };
    }
    rows.push({
      brand, channel: channelLabel(platform), accountId: id, accountName: str(st[2]) || str(a[4]) || id, payType,
      plan, spent, spentPct: safeDiv(spent, plan), deposited, refund, remaining: plan - deposited - refund,
      balance, debt, debtLimit, needTopup, avg7, status, updatedAt: str(st[3]),
    });
  }

  const sum = (k: keyof BudgetRow) => rows.reduce((s, r) => s + (r[k] as number), 0);
  const plan = sum('plan'), deposited = sum('deposited'), refund = sum('refund');
  const remaining = plan - deposited - refund;
  const totalDays = months.reduce((s, m) => s + daysInMonth(+m.slice(0, 4), +m.slice(5, 7)), 0);
  const lastMonth = months[months.length - 1];
  const end = `${lastMonth}-${String(daysInMonth(+lastMonth.slice(0, 4), +lastMonth.slice(5, 7))).padStart(2, '0')}`;
  const today = todayISO();
  const startLeft = today > `${months[0]}-01` ? today : `${months[0]}-01`;
  const daysLeft = startLeft <= end ? daysBetween(startLeft, end) : 0;

  return {
    months, plan, deposited, refund, remaining, spent: sum('spent'),
    balance: sum('balance'), debt: sum('debt'), needTopup: sum('needTopup'),
    avgDailyPlan: safeDiv(plan, totalDays), avgDailyRemaining: safeDiv(Math.max(remaining, 0), daysLeft), daysLeft,
    depositedPct: safeDiv(deposited, plan),
    rows: rows.sort((a, b) => a.channel.localeCompare(b.channel) || a.brand.localeCompare(b.brand)),
    updatedAt: rows.map(r => r.updatedAt).filter(Boolean).sort().pop() || '',
  };
}
