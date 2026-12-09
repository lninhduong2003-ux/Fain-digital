import { NextResponse } from 'next/server';
import { credentialInfo } from '@/lib/google';

export const dynamic = 'force-dynamic';

/** Kiểm tra cấu hình service account (không hiển thị khoá) */
export async function GET() {
  return NextResponse.json(credentialInfo());
}
