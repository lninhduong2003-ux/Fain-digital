export interface Metric { cost: number; revenue: number; impr: number; click: number; order: number }

export const emptyMetric = (): Metric => ({ cost: 0, revenue: 0, impr: 0, click: 0, order: 0 });

export function addMetric(a: Metric, b: Partial<Metric>): Metric {
  a.cost += b.cost || 0; a.revenue += b.revenue || 0; a.impr += b.impr || 0;
  a.click += b.click || 0; a.order += b.order || 0;
  return a;
}

export type Tone = 'good' | 'warn' | 'bad' | 'neutral';

export interface KpiBlock { cur: number; prev: number; change: number | null; series: number[] }

export interface PlacementRow { name: string; m: Metric; children?: { name: string; m: Metric }[] }
export interface ChannelBlock { channel: string; brand: string; rows: PlacementRow[]; total: Metric; hasTraffic: boolean }

export interface SkuRow { name: string; channel: string; brand: string; m: Metric }

export interface BudgetRow {
  brand: string; channel: string; accountId: string; accountName: string; payType: string;
  plan: number; spent: number; spentPct: number; deposited: number; refund: number; remaining: number;
  balance: number; debt: number; debtLimit: number; needTopup: number; avg7: number;
  status: { label: string; tone: Tone }; updatedAt: string;
}

export interface BudgetData {
  months: string[];
  plan: number; deposited: number; refund: number; remaining: number; spent: number;
  balance: number; debt: number; needTopup: number;
  avgDailyPlan: number; avgDailyRemaining: number; daysLeft: number; depositedPct: number;
  rows: BudgetRow[];
  updatedAt: string;
}

export interface EcomResponse {
  brand: string; from: string; to: string; prevFrom: string; prevTo: string;
  generatedAt: string; demo: boolean; warnings: string[];
  budget: BudgetData | null;
  kpi: { cost: KpiBlock; revenue: KpiBlock; roas: KpiBlock; cr: KpiBlock };
  channels: ChannelBlock[];
  skus: SkuRow[]; skuTotal: Metric;
}

export type BookingStatus = 'run' | 'low' | 'none';

export interface BookingVideo {
  brand: string; month: number; name: string; handle: string; link: string; videoId: string;
  kolType: string; fee: number; adsCost: number; revenue: number; orders: number;
  roas: number; roi: number; status: BookingStatus; account: string; source: 'tt' | 'sheet';
}

export interface AffVideo {
  brand: string; videoId: string; account: string; cost: number; revenue: number; orders: number;
  roas: number; booked: boolean; fee: number;
}

export interface KocRow {
  brand: string; account: string; videos: number; bookedVideos: number; fee: number;
  cost: number; revenue: number; orders: number; roas: number; roi: number;
}

export interface BookingResponse {
  brand: string; month: string; generatedAt: string; demo: boolean; warnings: string[];
  rangeFrom: string; rangeTo: string; threshold: number;
  months: number[];
  videos: BookingVideo[];
  affiliate: AffVideo[];
  kocs: KocRow[];
  summary: {
    total: number; kocs: number; fee: number; run: number; low: number; none: number;
    unusedFee: number; adsCost: number; revenue: number; roi: number;
  };
}
