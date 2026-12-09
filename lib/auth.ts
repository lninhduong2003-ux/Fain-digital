import { NextRequest, NextResponse } from 'next/server';
/** Khoá đơn giản bằng mật khẩu (DASHBOARD_PASSWORD). Client gửi qua header x-dashboard-key. */
export function checkAuth(req: NextRequest): NextResponse | null {
  const pw = process.env.DASHBOARD_PASSWORD;
  if (!pw) return null;
  if (req.headers.get('x-dashboard-key') === pw) return null;
  return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
}
