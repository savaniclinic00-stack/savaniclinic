import { NextRequest, NextResponse } from 'next/server';
import {
  createAuthSession,
  hashPassword,
  isValidUsername,
  setAuthCookies,
  toPublicUser,
  verifyPassword,
} from '@/lib/auth';
import { connectDB } from '@/lib/mongodb';
import User from '@/models/User';

export async function POST(request: NextRequest) {
  try {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: 'Invalid login details' }, { status: 400 });
    }
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return NextResponse.json({ error: 'Invalid login details' }, { status: 400 });
    }

    const username = 'username' in body && typeof body.username === 'string'
      ? body.username.trim().toLowerCase()
      : '';
    const password = 'password' in body && typeof body.password === 'string'
      ? body.password
      : '';
    if (!isValidUsername(username) || password.length === 0 || password.length > 128) {
      return NextResponse.json({ error: 'Invalid username or password' }, { status: 401 });
    }

    await connectDB();
    const user = await User.findOne({ username }).select('+passwordHash +passwordSalt');
    const legacySalt = user?.passwordSalt;
    const passwordMatches = user
      ? await verifyPassword(password, user.passwordHash, legacySalt)
      : (await hashPassword(password), false);
    if (!user || user.active === false || !passwordMatches) {
      return NextResponse.json({ error: 'Invalid username or password' }, { status: 401 });
    }

    const publicUser = toPublicUser(user);
    const tokens = await createAuthSession(publicUser);

    if (legacySalt) {
      await User.updateOne(
        { _id: user._id },
        {
          $set: { passwordHash: await hashPassword(password), active: true },
          $unset: { passwordSalt: 1 },
        }
      );
    }

    const response = NextResponse.json({ user: publicUser });
    setAuthCookies(response, tokens);
    return response;
  } catch (error) {
    console.error('POST /api/auth/login error:', error);
    return NextResponse.json({ error: 'Could not sign in' }, { status: 500 });
  }
}
