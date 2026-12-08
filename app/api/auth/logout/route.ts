import { NextResponse } from 'next/server';
import { clearAuthCookies, revokeCurrentSession } from '@/lib/auth';

export async function POST() {
  let revokeError = false;
  try {
    await revokeCurrentSession();
  } catch (error) {
    console.error('POST /api/auth/logout error:', error);
    revokeError = true;
  }

  const response = revokeError
    ? NextResponse.json({ error: 'Cookies were cleared, but the session could not be revoked' }, { status: 500 })
    : NextResponse.json({ status: 'signed out' });
  clearAuthCookies(response);
  return response;
}
