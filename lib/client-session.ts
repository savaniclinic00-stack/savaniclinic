interface SessionResponse {
  ok: boolean;
  status: number;
  result: unknown;
}

let pendingSessionRequest: Promise<SessionResponse> | null = null;

export function getClientSession(): Promise<SessionResponse> {
  if (!pendingSessionRequest) {
    pendingSessionRequest = fetch('/api/auth/session', { cache: 'no-store' })
      .then(async response => ({
        ok: response.ok,
        status: response.status,
        result: await response.json() as unknown,
      }))
      .finally(() => {
        pendingSessionRequest = null;
      });
  }

  return pendingSessionRequest;
}
