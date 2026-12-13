'use client';

import { useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import Sidebar from '@/components/Sidebar';
import { AuthContext, type SessionUser } from '@/components/AuthContext';
import {
  clearClientSession,
  getLastSessionRefreshAt,
  readClientSession,
  refreshClientSession,
  restoreClientSession,
  subscribeClientSession,
} from '@/lib/client-session';

const REFRESH_INTERVAL_MS = 10 * 60 * 1000;

function keepUser(current: SessionUser | null, next: SessionUser | null) {
  if (current?.username === next?.username && current?.role === next?.role) return current;
  return next;
}

export default function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const routerRef = useRef(router);
  routerRef.current = router;
  const initialSession = readClientSession();
  const [user, setUser] = useState<SessionUser | null>(initialSession?.user ?? null);
  const [hasCheckedSession, setHasCheckedSession] = useState(Boolean(initialSession?.user));
  const [sessionError, setSessionError] = useState<string | null>(null);
  const isLoginPage = pathname === '/login';
  const username = user?.username ?? null;
  const role = user?.role ?? null;

  useEffect(() => subscribeClientSession(session => {
    const nextUser = session?.user ?? null;
    setUser(current => keepUser(current, nextUser));
    if (!session) {
      setHasCheckedSession(false);
      return;
    }
    if (nextUser) {
      setSessionError(null);
      setHasCheckedSession(true);
    }
  }), []);

  useEffect(() => {
    if (isLoginPage) return;

    let active = true;
    restoreClientSession()
      .then(session => {
        if (!active) return;
        if (!session.user) {
          routerRef.current.replace('/login');
          return;
        }
        setUser(current => keepUser(current, session.user));
        setSessionError(null);
        setHasCheckedSession(true);
      })
      .catch(error => {
        if (!active) return;
        setSessionError(error instanceof Error ? error.message : 'Could not verify your session.');
        setHasCheckedSession(true);
      });

    return () => {
      active = false;
    };
  }, [isLoginPage]);

  useEffect(() => {
    if (isLoginPage || role !== 'receptionist') return;
    if (pathname === '/receptionist' || pathname.startsWith('/receptionist/')) return;
    routerRef.current.replace('/receptionist');
  }, [isLoginPage, pathname, role]);

  useEffect(() => {
    if (!username || isLoginPage) return;

    let active = true;

    async function refreshIfDue() {
      if (Date.now() - getLastSessionRefreshAt() < REFRESH_INTERVAL_MS) return;
      try {
        const renewed = await refreshClientSession();
        if (!active) return;
        if (!renewed) {
          clearClientSession();
          routerRef.current.replace('/login');
        }
      } catch (error) {
        if (active) {
          setSessionError(error instanceof Error ? error.message : 'Could not renew your session.');
        }
      }
    }

    const timer = window.setInterval(() => void refreshIfDue(), REFRESH_INTERVAL_MS);
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') void refreshIfDue();
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [isLoginPage, username]);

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
