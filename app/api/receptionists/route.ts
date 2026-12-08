import { NextRequest, NextResponse } from 'next/server';
import {
  authorizeRoles,
  hashPassword,
  isValidPassword,
  isValidUsername,
  toPublicUser,
} from '@/lib/auth';
import { connectDB } from '@/lib/mongodb';
import User from '@/models/User';

export async function GET() {
  try {
    const auth = await authorizeRoles(['doctor']);
    if (auth.response) return auth.response;

    await connectDB();
    const receptionists = await User.find({ role: 'receptionist' })
      .select('_id username role createdAt')
      .sort({ createdAt: -1 })
      .lean();
    return NextResponse.json(receptionists.map(toPublicUser));
  } catch (error) {
    console.error('GET /api/receptionists error:', error);
    return NextResponse.json({ error: 'Could not load receptionists' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const auth = await authorizeRoles(['doctor']);
    if (auth.response) return auth.response;

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: 'Invalid account details' }, { status: 400 });
    }
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return NextResponse.json({ error: 'Invalid account details' }, { status: 400 });
    }

    const username = 'username' in body && typeof body.username === 'string'
      ? body.username.trim().toLowerCase()
      : '';
    const password = 'password' in body && typeof body.password === 'string'
      ? body.password
      : '';

    if (!isValidUsername(username)) {
      return NextResponse.json(
        { error: 'Username must be 3–32 characters using letters, numbers, dots, underscores, or hyphens' },
        { status: 400 }
      );
    }
    if (!isValidPassword(password)) {
      return NextResponse.json(
        { error: 'Password must be between 8 and 128 characters' },
        { status: 400 }
      );
    }

    await connectDB();
    const receptionist = await User.create({
      username,
      passwordHash: await hashPassword(password),
      role: 'receptionist',
    });
    return NextResponse.json(toPublicUser(receptionist), { status: 201 });
  } catch (error) {
    if (error && typeof error === 'object' && 'code' in error && error.code === 11000) {
      return NextResponse.json({ error: 'That username is already in use' }, { status: 409 });
    }
    console.error('POST /api/receptionists error:', error);
    return NextResponse.json({ error: 'Could not create receptionist account' }, { status: 500 });
  }
}
