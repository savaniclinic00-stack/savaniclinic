import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import { getAuthenticatedUser } from '@/lib/auth';
import User from '@/models/User';

export async function GET() {
  try {
    const user = await getAuthenticatedUser();
    if (user) {
      return NextResponse.json({
        user,
        setupRequired: false,
      }, {
        headers: { 'Cache-Control': 'no-store' },
      });
    }

    await connectDB();
    const doctor = await User.exists({ role: 'doctor' });
    return NextResponse.json({
      user: null,
      setupRequired: !doctor,
    }, {
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (error) {
    console.error('GET /api/auth/session error:', error);
    return NextResponse.json({ error: 'Could not load session' }, { status: 500 });
  }
}
