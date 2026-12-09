// Cấu hình nguồn dữ liệu. Đổi tên tab / cột tại đây nếu file Google Sheet thay đổi.

const env = (k: string, d: string) => (process.env[k] && process.env[k]!.trim()) || d;

export type BrandKey = 'Forencos' | 'APLB' | 'TinTin Live';

export interface ShopeeSource {
  label: string;          // Tên kênh hiển thị
  rawSheet: string;       // Tab dữ liệu quảng cáo Shopee (mỗi dòng 1 chiến dịch / ngày)
  layout: 'local' | 'global';
  cpasSheet?: string;     // Tab CPAS + Banner
}

export interface BrandAdsConfig {
  brand: BrandKey;
  sheetId: string;
  tiktok?: { rawSheet: string; liveSheet?: string };
  shopee: ShopeeSource[];
  /** Tài khoản TikTok chứa các từ khoá này = video in-house (của shop) */
  inhouseKeywords: string[];
}

export const ADS: BrandAdsConfig[] = [
  {
    brand: 'Forencos',
    sheetId: env('SHEET_FORENCOS_ADS', '1XQTf8EH3kxzS4bggoJ13WfZ3I5uQy5Y4Dggca--Cids'),
    tiktok: { rawSheet: 'TT Raw', liveSheet: 'TT Live' },
    shopee: [{ label: 'Shopee Ads', rawSheet: 'Shopee raw', layout: 'local', cpasSheet: 'Shp Cpas' }],
    inhouseKeywords: ['forencos'],
  },
  {
    brand: 'APLB',
    sheetId: env('SHEET_APLB_ADS', '1BHYtyXMGag9qFz5Bq4LLetwe8Mtbr8Z5t_Is2wcCKE0'),
    tiktok: { rawSheet: 'TT Raw', liveSheet: 'TT Live' },
    shopee: [
      { label: 'Shopee Ads', rawSheet: 'Shopee raw', layout: 'local', cpasSheet: 'Shp Cpas' },
      { label: 'Shopee Global', rawSheet: 'Global', layout: 'global', cpasSheet: 'Cpas global' },
    ],
    inhouseKeywords: ['aplb'],
  },
];

export const BUDGET_SHEET = env('SHEET_BUDGET', '13Hw1eeTLX2nLAN7529VYrHb3MWa2M27pfjPDgcCVySI');

// Sheet "Data Booking": mỗi brand 1 tab, dòng 1 là tiêu đề (Month, Name, Final Price, Link Air, KOL type, ID video, GMV, Ads spend...)
const BOOKING_SHEET = env('SHEET_BOOKING', '1iH8Lofe1bvvaiIIXhd_Ey9O4O9B9avz1XcVuEysXqM4');
export const BOOKING: { brand: BrandKey; sheetId: string; tab: string; adsBrand: BrandKey }[] = [
  { brand: 'Forencos', sheetId: BOOKING_SHEET, tab: env('BOOKING_TAB_FORENCOS', 'Forencos'), adsBrand: 'Forencos' },
  { brand: 'APLB', sheetId: BOOKING_SHEET, tab: env('BOOKING_TAB_APLB', 'APLB'), adsBrand: 'APLB' },
];

/**
 * gid của từng tab (số sau "gid=" trên link). Dùng khi đọc sheet qua link công khai (không cần khoá).
 * Thêm tab mới thì bổ sung vào đây.
 */
export const SHEET_GIDS: Record<string, Record<string, string>> = {
  '1XQTf8EH3kxzS4bggoJ13WfZ3I5uQy5Y4Dggca--Cids': { 'Shopee raw': '0', 'Shp Cpas': '2083829133', 'TT Raw': '1704288756', 'TT Live': '1726554615', 'SKU': '1529162570' },
  '1BHYtyXMGag9qFz5Bq4LLetwe8Mtbr8Z5t_Is2wcCKE0': { 'Shopee raw': '0', 'Shp Cpas': '2083829133', 'Cpas global': '2009114710', 'TT Raw': '1704288756', 'TT Live': '1726554615', 'SKU': '1529162570', 'Global': '1650339157' },
  '13Hw1eeTLX2nLAN7529VYrHb3MWa2M27pfjPDgcCVySI': { 'Tài khoản': '0', 'Kế hoạch': '1', 'Giao dịch': '2', 'Số liệu': '3', 'Chi theo tháng': '4', 'Cài đặt': '5' },
  '1iH8Lofe1bvvaiIIXhd_Ey9O4O9B9avz1XcVuEysXqM4': { 'APLB': '0', 'Forencos': '1247154701' },
};

export const BRANDS: BrandKey[] = ['Forencos', 'APLB', 'TinTin Live'];

/** Ngưỡng chi phí ads lũy kế để coi video booking là "Đã chạy" */
export const BOOKING_RUN_THRESHOLD = Number(env('BOOKING_RUN_THRESHOLD', '100000'));

export const CACHE_SECONDS = Number(env('CACHE_SECONDS', '300'));
export const TZ = 'Asia/Ho_Chi_Minh';
