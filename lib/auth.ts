import bcrypt from 'bcryptjs';
import { createHash, hkdfSync, randomUUID, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { Types } from 'mongoose';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { cache } from 'react';
import { SignJWT, jwtVerify, type JWTPayload } from 'jose';
import { connectDB } from '@/lib/mongodb';
import RefreshSession from '@/models/RefreshSession';
import User, { type UserRole } from '@/models/User';

const scrypt = promisify(scryptCallback);
const ACCESS_COOKIE = 'clinic_access';
const REFRESH_COOKIE = 'clinic_refresh';
const LEGACY_COOKIE = 'clinic_session';
const TOKEN_ISSUER = 'clinic-crm';
const ACCESS_AUDIENCE = 'clinic-crm-api';
const REFRESH_AUDIENCE = 'clinic-crm-refresh';
const ACCESS_LIFETIME_SECONDS = 15 * 60;
const REFRESH_LIFETIME_SECONDS = 7 * 24 * 60 * 60;
const PASSWORD_HASH_BYTES = 64;
const BCRYPT_ROUNDS = 12;

export interface AuthenticatedUser {
  id: string;
  username: string;
  role: UserRole;
}

interface TokenPair {
  accessToken: string;
  refreshToken: string;
}

interface VerifiedToken extends JWTPayload {
  sid: string;
  tokenUse: 'access' | 'refresh';
}

export function isValidUsername(username: string) {
  return /^[a-zA-Z0-9._-]{3,32}$/.test(username);
}

export function isValidPassword(password: string) {
  return password.length >= 8 && password.length <= 128;
}

export async function hashPassword(password: string) {
  const passwordDigest = createHash('sha256').update(password, 'utf8').digest('base64');
  return bcrypt.hash(passwordDigest, BCRYPT_ROUNDS);
}

export async function verifyPassword(password: string, passwordHash: string, legacySalt?: string) {
  if (/^\$2[aby]\$/.test(passwordHash)) {
    const passwordDigest = createHash('sha256').update(password, 'utf8').digest('base64');
    return bcrypt.compare(passwordDigest, passwordHash);
  }
  if (!legacySalt || !/^[a-f0-9]{128}$/i.test(passwordHash) ||
    !/^[a-f0-9]{32}$/i.test(legacySalt)) {
    return false;
  }

  const computed = (await scrypt(password, legacySalt, PASSWORD_HASH_BYTES)) as Buffer;
  const stored = Buffer.from(passwordHash, 'hex');
  return stored.length === computed.length && timingSafeEqual(stored, computed);
}

function getSigningKey(tokenUse: VerifiedToken['tokenUse']) {
  const configuredSecret = process.env.JWT_SECRET;
  if (!configuredSecret) {
    throw new Error('Missing JWT_SECRET. Configure it in .env.local before starting the app.');
  }

  const masterKey = Buffer.from(configuredSecret, 'base64url');
  if (masterKey.length < 32) {
    throw new Error('JWT_SECRET must be a base64url-encoded value containing at least 32 random bytes.');
  }

  const purpose = Buffer.from(`clinic-crm:${tokenUse}:v1`);
  const key = hkdfSync(
    'sha256',
    masterKey,
    Buffer.from('clinic-crm-auth'),
    purpose,
    32
  );
  return new Uint8Array(key);
}

export function assertAuthConfiguration() {
  getSigningKey('access');
  getSigningKey('refresh');
}

function getAudience(tokenUse: VerifiedToken['tokenUse']) {
  return tokenUse === 'access' ? ACCESS_AUDIENCE : REFRESH_AUDIENCE;
}

async function signToken(
  user: AuthenticatedUser,
  sessionId: string,
  tokenUse: VerifiedToken['tokenUse']
) {
  const lifetime = tokenUse === 'access' ? ACCESS_LIFETIME_SECONDS : REFRESH_LIFETIME_SECONDS;
  const token = new SignJWT({ role: user.role, sid: sessionId, tokenUse })
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
    .setIssuer(TOKEN_ISSUER)
    .setAudience(getAudience(tokenUse))
    .setSubject(user.id)
    .setIssuedAt()
    .setExpirationTime(`${lifetime}s`);

  if (tokenUse === 'refresh') token.setJti(randomUUID());
  return token.sign(getSigningKey(tokenUse));
}

async function verifyToken(
  token: string,
  tokenUse: VerifiedToken['tokenUse']
): Promise<VerifiedToken | null> {
  const key = getSigningKey(tokenUse);
  try {
    const { payload } = await jwtVerify(token, key, {
      algorithms: ['HS256'],
      audience: getAudience(tokenUse),
      issuer: TOKEN_ISSUER,
    });
    if (
      typeof payload.sub !== 'string' ||
      !Types.ObjectId.isValid(payload.sub) ||
      typeof payload.sid !== 'string' ||
      !Types.ObjectId.isValid(payload.sid) ||
      payload.tokenUse !== tokenUse
    ) {
      return null;
    }
    return payload as VerifiedToken;
  } catch {
    return null;
  }
}

function hashToken(token: string) {
  return createHash('sha256').update(token).digest('hex');
}

function refreshExpiry() {
  return new Date(Date.now() + REFRESH_LIFETIME_SECONDS * 1000);
}

export function toPublicUser(user: { _id: unknown; username: string; role: UserRole }): AuthenticatedUser {
  return { id: String(user._id), username: user.username, role: user.role };
}

export async function createAuthSession(user: AuthenticatedUser): Promise<TokenPair> {
  await connectDB();
  assertAuthConfiguration();
  const sessionId = new Types.ObjectId().toString();
  const refreshToken = await signToken(user, sessionId, 'refresh');
  await RefreshSession.create({
    _id: sessionId,
    userId: user.id,
    tokenHash: hashToken(refreshToken),
    expiresAt: refreshExpiry(),
  });

  return {
    accessToken: await signToken(user, sessionId, 'access'),
    refreshToken,
  };
}

export function setAuthCookies(response: NextResponse, tokens: TokenPair) {
  const cookieDefaults = {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax' as const,
    path: '/',
  };
  response.cookies.set(ACCESS_COOKIE, tokens.accessToken, {
    ...cookieDefaults,
    maxAge: ACCESS_LIFETIME_SECONDS,
  });
  response.cookies.set(REFRESH_COOKIE, tokens.refreshToken, {
    ...cookieDefaults,
    maxAge: REFRESH_LIFETIME_SECONDS,
  });
}

export function clearAuthCookies(response: NextResponse) {
  const cookieDefaults = {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax' as const,
    path: '/',
    maxAge: 0,
  };
  response.cookies.set(ACCESS_COOKIE, '', cookieDefaults);
  response.cookies.set(REFRESH_COOKIE, '', cookieDefaults);
  response.cookies.set(LEGACY_COOKIE, '', cookieDefaults);
}

export const getAuthenticatedUser = cache(async (): Promise<AuthenticatedUser | null> => {
  const token = (await cookies()).get(ACCESS_COOKIE)?.value;
  if (!token) return null;

  const claims = await verifyToken(token, 'access');
  if (!claims || !claims.sub) return null;

  await connectDB();
  const [user, session] = await Promise.all([
    User.findById(claims.sub).select('_id username role active').lean(),
    RefreshSession.exists({
      _id: claims.sid,
      userId: claims.sub,
      expiresAt: { $gt: new Date() },
    }),
  ]);
  if (!user || user.active === false || !session) return null;

  return {
    id: String(user._id),
    username: user.username,
    role: user.role,
  };
});

export async function rotateRefreshSession() {
  const oldRefreshToken = (await cookies()).get(REFRESH_COOKIE)?.value;
  if (!oldRefreshToken) return null;

  const claims = await verifyToken(oldRefreshToken, 'refresh');
  if (!claims || !claims.sub) return null;

  await connectDB();
  const existingHash = hashToken(oldRefreshToken);
  const [session, user] = await Promise.all([
    RefreshSession.findOne({
      _id: claims.sid,
      userId: claims.sub,
      tokenHash: existingHash,
      expiresAt: { $gt: new Date() },
    }).lean(),
    User.findById(claims.sub).select('_id username role active').lean(),
  ]);
  if (!session || !user || user.active === false) return null;

  const publicUser = toPublicUser(user);
  const refreshToken = await signToken(publicUser, claims.sid, 'refresh');
  const rotatedSession = await RefreshSession.findOneAndUpdate(
    {
      _id: claims.sid,
      userId: claims.sub,
      tokenHash: existingHash,
      expiresAt: { $gt: new Date() },
    },
    {
      $set: {
        tokenHash: hashToken(refreshToken),
        expiresAt: refreshExpiry(),
      },
    },
    { returnDocument: 'after' }
  );
  if (!rotatedSession) return null;

  return {
    user: publicUser,
    accessToken: await signToken(publicUser, claims.sid, 'access'),
    refreshToken,
  };
}

export async function revokeCurrentSession() {
  const cookieStore = await cookies();
  const refreshToken = cookieStore.get(REFRESH_COOKIE)?.value;
  const accessToken = cookieStore.get(ACCESS_COOKIE)?.value;
  const refreshClaims = refreshToken ? await verifyToken(refreshToken, 'refresh') : null;
  const accessClaims = accessToken ? await verifyToken(accessToken, 'access') : null;
  const claims = refreshClaims ?? accessClaims;
  if (!claims?.sub) return;

  await connectDB();
  await RefreshSession.deleteOne({ _id: claims.sid, userId: claims.sub });
}

export async function authorizeRoles(roles: UserRole[]) {
  const user = await getAuthenticatedUser();
  if (!user) {
    return {
      user: null,
      response: NextResponse.json({ error: 'Authentication required' }, { status: 401 }),
    } as const;
  }
  if (!roles.includes(user.role)) {
    return {
      user: null,
      response: NextResponse.json({ error: 'You do not have permission to do this' }, { status: 403 }),
    } as const;
  }
  return { user, response: null } as const;
}
