import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import { getAuthenticatedUser } from '@/lib/auth';
import User from '@/models/User';

export async function GET() {
  try {
    await connectDB();
    const [user, doctor] = await Promise.all([
      getAuthenticatedUser(),
      User.exists({ role: 'doctor' }),
    ]);

    return NextResponse.json({
      user,
      setupRequired: !doctor,
    }, {
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (error) {
    console.error('GET /api/auth/session error:', error);
    return NextResponse.json({ error: 'Could not load session' }, { status: 500 });
  }
}
