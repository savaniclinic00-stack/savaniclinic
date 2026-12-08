import { NextRequest, NextResponse } from 'next/server';
import {
  assertAuthConfiguration,
  createAuthSession,
  hashPassword,
  isValidPassword,
  isValidUsername,
  setAuthCookies,
  toPublicUser,
} from '@/lib/auth';
import { connectDB } from '@/lib/mongodb';
import User from '@/models/User';

export async function POST(request: NextRequest) {
  try {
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

    assertAuthConfiguration();
    await connectDB();
    await User.init();
    if (await User.exists({ role: 'doctor' })) {
      return NextResponse.json({ error: 'Doctor account setup is already complete' }, { status: 409 });
    }

    const user = await User.create({
      username,
      passwordHash: await hashPassword(password),
      role: 'doctor',
    });
    const publicUser = toPublicUser(user);
    const response = NextResponse.json({ user: publicUser }, { status: 201 });
    setAuthCookies(response, await createAuthSession(publicUser));
    return response;
  } catch (error) {
    if (error && typeof error === 'object' && 'code' in error && error.code === 11000) {
      return NextResponse.json({ error: 'Doctor account setup is already complete' }, { status: 409 });
    }
    console.error('POST /api/auth/setup error:', error);
    return NextResponse.json({ error: 'Could not create doctor account' }, { status: 500 });
  }
}
