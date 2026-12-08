import { NextResponse } from 'next/server';
import { rotateRefreshSession, setAuthCookies } from '@/lib/auth';

export async function POST() {
  try {
    const session = await rotateRefreshSession();
    if (!session) {
      return NextResponse.json({ error: 'Refresh session expired' }, { status: 401 });
    }

    const response = NextResponse.json({ user: session.user });
    setAuthCookies(response, session);
    return response;
  } catch (error) {
    console.error('POST /api/auth/refresh error:', error);
    return NextResponse.json({ error: 'Could not refresh session' }, { status: 500 });
  }
}
