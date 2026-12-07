# Fain Ads Dashboard

Dashboard Next.js đọc trực tiếp Google Sheets, gồm 2 trang:

| Trang | Nội dung |
|---|---|
| `/` – **Digital × Ecom** | Đã nạp / Ngân sách / Còn lại / Hoàn tiền · Chi tiêu, Doanh thu, ROAS, Tỷ lệ chuyển đổi (so cùng kỳ tháng trước) · Tiến độ ngân sách · Vị trí hiển thị · Top SKU |
| `/booking` – **Booking & Creator** | Video booking (Data Booking) · Video affiliate · Theo KOC · Xuất CSV |

## 1. Nguồn dữ liệu

| Sheet | Tab dùng | Dùng cho |
|---|---|---|
| FORENCOS / APLB (ads) | `TT Raw` | TikTok: Video (tách Video AFF / Vid Inhouse), Product Card, SKU, ads theo ID video |
| | `TT Live` | TikTok Livestream (cột E chi phí, F doanh thu) |
| | `Shopee raw` | Shopee Product / Shop (cột Y chi phí, W doanh số, L hiển thị, M click, O chuyển đổi, AI SKU, AJ loại) |
| | `Shp Cpas` | CPAS (cột G/H) và Banner (cột E/F) |
| APLB | `Global`, `Cpas global` | Kênh Shopee Global |
| Fain Ads – ngân sách | `Tài khoản`, `Kế hoạch`, `Giao dịch`, `Số liệu`, `Chi theo tháng`, `Cài đặt` | Tiến độ ngân sách |
| Data Booking | tab `Forencos`, `APLB` (cột *Month · Name · Final Price · Link Air · KOL type · ID video*) | Booking |

`TT Raw` có hàng trăm nghìn dòng nên được **tổng hợp ngay trên Google** bằng Google Query (gviz) – Vercel chỉ nhận kết quả đã gộp.
Đổi tên tab / cột: sửa `lib/config.ts` (tab) và `lib/ecom.ts` (vị trí cột).

### Công thức
- Ngân sách = Kế hoạch (chưa VAT) × (1 + VAT kênh) – VAT lấy từ tab `Cài đặt`
- Đã dùng = Chi theo tháng × (1 + VAT) · Đã nạp = Nạp tiền + Thanh toán ngưỡng · Còn lại = Ngân sách − Đã nạp − Hoàn tiền
- Cần nạp (ví trả trước) = (Chi TB 7 ngày × số ngày nạp đủ − Số dư) × (1 + VAT)
- Tình trạng: *Hết số dư* / *Cần nạp* (số dư < N ngày chi) / *Nợ x% ngưỡng* (≥ % ở `Cài đặt`) / *Ổn định*
- Vid Inhouse = video của tài khoản có chứa tên brand (`inhouseKeywords` trong `lib/config.ts`); Video AFF = Video − Inhouse
- Tỷ lệ chuyển đổi = Order ÷ Click (chỉ nguồn có click)
- Booking: Chi phí ads & doanh thu = tổng lũy kế theo ID video trong `TT Raw`; *Đã chạy* ≥ 100K, *Dưới 100K* > 0, *Chưa chạy* = 0; ROI = DT ÷ (Phí booking + Chi phí ads)

## 2. Tạo Service Account (1 lần)
1. https://console.cloud.google.com → tạo project → **APIs & Services → Enable APIs**: bật **Google Sheets API** và **Google Drive API**.
2. **IAM & Admin → Service Accounts → Create** → vào tab **Keys → Add key → JSON** → tải file JSON.
3. Mở 5 Google Sheet → **Chia sẻ** → dán email service account (dạng `xxx@xxx.iam.gserviceaccount.com`) → quyền **Người xem**.

## 3. Đưa lên GitHub
```bash
cd fain-ads-dashboard
git init && git add . && git commit -m "Fain Ads dashboard"
git branch -M main
git remote add origin https://github.com/<tài-khoản>/fain-ads-dashboard.git
git push -u origin main
```

## 4. Deploy Vercel
1. vercel.com → **Add New → Project** → chọn repo → Framework: Next.js (tự nhận).
2. **Environment Variables**:
   - `GOOGLE_SERVICE_ACCOUNT_JSON` = toàn bộ nội dung file JSON (dán nguyên)
   - (tuỳ chọn) `DASHBOARD_PASSWORD` = mật khẩu xem dashboard
   - (tuỳ chọn) `CACHE_SECONDS` = 300
3. **Deploy**. Nếu một nguồn chưa chia sẻ quyền, dashboard vẫn chạy và hiện cảnh báo vàng ghi rõ tab nào lỗi.

## 5. Chạy thử trên máy
```bash
npm install
cp .env.example .env.local   # điền GOOGLE_SERVICE_ACCOUNT_JSON, hoặc DEMO_MODE=1 để xem dữ liệu mẫu
npm run dev                  # http://localhost:3000
```

## Lưu ý
- Không có credentials → tự chuyển sang **dữ liệu demo** (có banner xanh báo).
- `TT Live` và các dòng loại "Live" trong `TT Raw` (nếu có) đều cộng vào Livestream – nếu `TT Raw` đã chứa dữ liệu live thì bỏ `liveSheet` trong `lib/config.ts` để tránh cộng trùng.
- Cột Month trong Data Booking không có năm: tháng lớn hơn tháng hiện tại được hiểu là năm trước.
