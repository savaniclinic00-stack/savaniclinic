'use client';

import { useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import Sidebar from '@/components/Sidebar';
import { AuthContext, type SessionUser } from '@/components/AuthContext';
import { getClientSession } from '@/lib/client-session';

export default function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<SessionUser | null>(null);
  const [hasCheckedSession, setHasCheckedSession] = useState(false);
  const [sessionError, setSessionError] = useState<string | null>(null);
  const lastRefreshAt = useRef(0);
  const refreshInFlight = useRef<Promise<void> | null>(null);
  const isLoginPage = pathname === '/login';

  useEffect(() => {
    if (isLoginPage || hasCheckedSession) return;

    let active = true;

    async function checkSession() {
      try {
        const { ok, result } = await getClientSession();
        if (!active) return;
        if (!ok || !result || typeof result !== 'object' || !('user' in result)) {
          throw new Error('Could not verify your session.');
        }

        let sessionUser = result.user as SessionUser | null;
        if (!sessionUser) {
          const refreshResponse = await fetch('/api/auth/refresh', { method: 'POST' });
          if (!active) return;
          if (refreshResponse.status === 401) {
            router.replace('/login');
            return;
          }
          const refreshed: unknown = await refreshResponse.json();
          if (!refreshResponse.ok || !refreshed || typeof refreshed !== 'object' ||
            !('user' in refreshed)) {
            throw new Error('Could not refresh your session.');
          }
          sessionUser = refreshed.user as SessionUser;
        }
        if (sessionUser && (
          typeof sessionUser.username !== 'string' ||
          (sessionUser.role !== 'doctor' && sessionUser.role !== 'receptionist')
        )) {
          throw new Error('Received an invalid session response.');
        }
        if (!active) return;
        if (!sessionUser) {
          router.replace('/login');
          return;
        }
        setUser(current => current &&
          current.username === sessionUser.username &&
          current.role === sessionUser.role
          ? current
          : sessionUser);
        setSessionError(null);
      } catch (error) {
        if (active) {
          setSessionError(error instanceof Error ? error.message : 'Could not verify your session.');
        }
      } finally {
        if (active) setHasCheckedSession(true);
      }
    }

    void checkSession();
    return () => {
      active = false;
    };
  }, [hasCheckedSession, isLoginPage, router]);

  useEffect(() => {
    if (user?.role === 'receptionist' &&
      pathname !== '/receptionist' && !pathname.startsWith('/receptionist/')) {
      router.replace('/receptionist');
    }
  }, [pathname, router, user]);

  useEffect(() => {
    if (!user || isLoginPage) return;

    let active = true;
    const refreshInterval = 10 * 60 * 1000;

    async function refreshSession() {
      if (refreshInFlight.current) return refreshInFlight.current;
      if (Date.now() - lastRefreshAt.current < refreshInterval) return;

      const request = (async () => {
        try {
          const response = await fetch('/api/auth/refresh', { method: 'POST' });
          if (response.ok) {
            lastRefreshAt.current = Date.now();
            return;
          }
          if (response.status === 401) {
            const { ok, result: session } = await getClientSession();
            if (ok && session && typeof session === 'object' &&
              'user' in session && session.user) {
              lastRefreshAt.current = Date.now();
              return;
            }
            if (active) router.replace('/login');
            return;
          }
          throw new Error('Could not renew your session.');
        } catch (error) {
          if (active) {
            setSessionError(error instanceof Error ? error.message : 'Could not renew your session.');
          }
        }
      })();
      refreshInFlight.current = request;
      try {
        await request;
      } finally {
        if (refreshInFlight.current === request) refreshInFlight.current = null;
      }
    }

    void refreshSession();
    const timer = window.setInterval(() => void refreshSession(), 5 * 60 * 1000);
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') void refreshSession();
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [isLoginPage, router, user]);

  if (pathname === '/login') {
    return <>{children}</>;
  }

  if (!hasCheckedSession || (!user && !sessionError)) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <div className="flex items-center gap-2 text-sm font-medium text-slate-500">
          <Loader2 className="h-5 w-5 animate-spin" />
          Verifying your account…
        </div>
      </div>
    );
  }

  if (sessionError) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
        <div className="max-w-md rounded-2xl bg-white p-6 text-center shadow-sm ring-1 ring-slate-200">
          <h1 className="font-semibold text-slate-900">Unable to verify your account</h1>
          <p role="alert" className="mt-2 text-sm text-rose-700">{sessionError}</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-4 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
          >
            Try again
          </button>
        </div>
      </main>
    );
  }

  if (
    user?.role === 'receptionist' &&
    pathname !== '/receptionist' &&
    !pathname.startsWith('/receptionist/')
  ) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <div className="flex items-center gap-2 text-sm font-medium text-slate-500">
          <Loader2 className="h-5 w-5 animate-spin" />
          Opening your dashboard…
        </div>
      </div>
    );
  }

  if (pathname === '/receptionist' || pathname.startsWith('/receptionist/')) {
    return <AuthContext.Provider value={user}>{children}</AuthContext.Provider>;
  }

  return (
    <div className="flex h-screen overflow-hidden">
      <Sidebar />
      <main className="min-w-0 flex-1 overflow-y-auto bg-gray-50 pt-14 lg:pt-0">
        <AuthContext.Provider value={user}>{children}</AuthContext.Provider>
      </main>
    </div>
  );
}
