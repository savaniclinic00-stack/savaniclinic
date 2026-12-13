export interface SessionUser {
  username: string;
  role: 'doctor' | 'receptionist';
}

export interface ClientSession {
  user: SessionUser | null;
  setupRequired: boolean;
}

let cached: ClientSession | null = null;
let pendingLoad: Promise<ClientSession> | null = null;
let pendingRefresh: Promise<SessionUser | null> | null = null;
let loadGeneration = 0;
let lastRefreshAt = 0;
const listeners = new Set<(session: ClientSession | null) => void>();

export function readClientSession() {
  return cached;
}

export function getLastSessionRefreshAt() {
  return lastRefreshAt;
}

export function subscribeClientSession(listener: (session: ClientSession | null) => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function publish(session: ClientSession | null) {
  cached = session;
  for (const listener of listeners) listener(session);
}

export function isSessionUser(value: unknown): value is SessionUser {
  if (!value || typeof value !== 'object') return false;
  const user = value as Record<string, unknown>;
  return typeof user.username === 'string' &&
    (user.role === 'doctor' || user.role === 'receptionist');
}

function parseSession(result: unknown): ClientSession {
  if (!result || typeof result !== 'object' || !('user' in result) || !('setupRequired' in result)) {
    throw new Error('Could not verify your session.');
  }
  const record = result as { user: unknown; setupRequired: unknown };
  if (typeof record.setupRequired !== 'boolean') {
    throw new Error('Could not verify your session.');
  }
  if (record.user !== null && !isSessionUser(record.user)) {
    throw new Error('Received an invalid session response.');
  }
  return {
    user: record.user === null ? null : { username: record.user.username, role: record.user.role },
    setupRequired: record.setupRequired,
  };
}

export function clearClientSession() {
  loadGeneration += 1;
  pendingLoad = null;
  pendingRefresh = null;
  lastRefreshAt = 0;
  publish(null);
}

export function rememberClientSession(user: SessionUser) {
  loadGeneration += 1;
  pendingLoad = null;
  lastRefreshAt = Date.now();
  publish({ user: { username: user.username, role: user.role }, setupRequired: false });
}

export function loadClientSession(force = false): Promise<ClientSession> {
  if (!force && cached) return Promise.resolve(cached);
  if (!force && pendingLoad) return pendingLoad;

  const generation = loadGeneration;
  const request = fetch('/api/auth/session', { cache: 'no-store' })
    .then(async response => {
      const result: unknown = await response.json();
      if (!response.ok) {
        const message = result && typeof result === 'object' &&
          'error' in result && typeof result.error === 'string'
          ? result.error
          : 'Could not verify your session.';
        throw new Error(message);
      }
      const session = parseSession(result);
      if (generation !== loadGeneration) return cached ?? session;
      if (session.user) lastRefreshAt = Date.now();
      publish(session);
      return session;
    })
    .finally(() => {
      if (pendingLoad === request) pendingLoad = null;
    });

  pendingLoad = request;
  return request;
}

export function refreshClientSession(options?: { confirmOnUnauthorized?: boolean }): Promise<SessionUser | null> {
  if (pendingRefresh) return pendingRefresh;

  const confirmOnUnauthorized = options?.confirmOnUnauthorized ?? true;
  const generation = loadGeneration;
  const request = (async () => {
    const response = await fetch('/api/auth/refresh', { method: 'POST' });
    if (generation !== loadGeneration) return cached?.user ?? null;

    if (response.status === 401) {
      if (!confirmOnUnauthorized) return null;
      const session = await loadClientSession(true);
      if (session.user) lastRefreshAt = Date.now();
      return session.user;
    }

    const result: unknown = await response.json();
    if (!response.ok || !result || typeof result !== 'object' ||
      !('user' in result) || !isSessionUser(result.user)) {
      throw new Error('Could not renew your session.');
    }
    if (generation !== loadGeneration) return cached?.user ?? null;

    const user = { username: result.user.username, role: result.user.role };
    lastRefreshAt = Date.now();
    publish({ user, setupRequired: false });
    return user;
  })().finally(() => {
    if (pendingRefresh === request) pendingRefresh = null;
  });

  pendingRefresh = request;
  return request;
}

export async function fetchWithAuthRefresh(url: string, init?: RequestInit): Promise<Response> {
  const requestInit = {
    ...init,
    credentials: init?.credentials ?? 'same-origin',
  };
  const response = await fetch(url, requestInit);
  if (response.status !== 401) return response;

  const user = await refreshClientSession({ confirmOnUnauthorized: false });
  if (!user) return response;
  return fetch(url, requestInit);
}

export async function restoreClientSession(): Promise<ClientSession> {
  const session = await loadClientSession();
  if (session.user) return session;

  const user = await refreshClientSession({ confirmOnUnauthorized: false });
  if (!user) return cached ?? session;
  return { user, setupRequired: false };
}
