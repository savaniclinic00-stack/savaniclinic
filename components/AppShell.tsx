'use client';

import { useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import Sidebar from '@/components/Sidebar';
import { AuthContext, type SessionUser } from '@/components/AuthContext';

export default function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<SessionUser | null>(null);
  const [checkedPath, setCheckedPath] = useState<string | null>(null);
  const [sessionError, setSessionError] = useState<{ path: string; message: string } | null>(null);
  const lastRefreshAt = useRef(0);

  useEffect(() => {
    if (pathname === '/login') {
      return;
    }

    let active = true;

    async function checkSession() {
      try {
        const response = await fetch('/api/auth/session', { cache: 'no-store' });
        const result: unknown = await response.json();
        if (!response.ok || !result || typeof result !== 'object' || !('user' in result)) {
          throw new Error('Could not verify your session.');
        }

        let sessionUser = result.user as SessionUser | null;
        if (!sessionUser) {
          const refreshResponse = await fetch('/api/auth/refresh', { method: 'POST' });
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
        if (sessionUser.role === 'receptionist' &&
          pathname !== '/receptionist' && !pathname.startsWith('/receptionist/')) {
          router.replace('/receptionist');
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
          setSessionError({
            path: pathname,
            message: error instanceof Error ? error.message : 'Could not verify your session.',
          });
        }
      } finally {
        if (active) setCheckedPath(pathname);
      }
    }

    void checkSession();
    return () => {
      active = false;
    };
  }, [pathname, router]);

  useEffect(() => {
    if (!user || pathname === '/login') return;

    let active = true;
    let isRefreshing = false;
    const refreshInterval = 10 * 60 * 1000;

    async function refreshSession() {
      if (isRefreshing || Date.now() - lastRefreshAt.current < refreshInterval) return;
      isRefreshing = true;
      try {
        const response = await fetch('/api/auth/refresh', { method: 'POST' });
        if (response.ok) {
          lastRefreshAt.current = Date.now();
          return;
        }
        if (response.status === 401) {
          const sessionResponse = await fetch('/api/auth/session', { cache: 'no-store' });
          const session: unknown = await sessionResponse.json();
          if (sessionResponse.ok && session && typeof session === 'object' &&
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
          setSessionError({
            path: pathname,
            message: error instanceof Error ? error.message : 'Could not renew your session.',
          });
        }
      } finally {
        isRefreshing = false;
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
  }, [pathname, router, user]);

  if (pathname === '/login') {
    return <>{children}</>;
  }

  if (checkedPath !== pathname || (!user && sessionError?.path !== pathname)) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <div className="flex items-center gap-2 text-sm font-medium text-slate-500">
          <Loader2 className="h-5 w-5 animate-spin" />
          Verifying your account…
        </div>
      </div>
    );
  }

  if (sessionError?.path === pathname) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
        <div className="max-w-md rounded-2xl bg-white p-6 text-center shadow-sm ring-1 ring-slate-200">
          <h1 className="font-semibold text-slate-900">Unable to verify your account</h1>
          <p role="alert" className="mt-2 text-sm text-rose-700">{sessionError.message}</p>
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
