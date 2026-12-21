'use client';

import { FormEvent, useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { Loader2, LockKeyhole } from 'lucide-react';
import {
  isSessionUser,
  rememberClientSession,
  restoreClientSession,
  type SessionUser,
} from '@/lib/client-session';

interface LoginResponse {
  user?: SessionUser;
  error?: string;
}

export default function LoginPage() {
  const router = useRouter();
  const routerRef = useRef(router);
  routerRef.current = router;
  const [setupRequired, setSetupRequired] = useState<boolean | null>(null);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    restoreClientSession()
      .then(session => {
        if (!active) return;
        if (session.user) {
          routerRef.current.replace(session.user.role === 'doctor' ? '/' : '/receptionist');
          return;
        }
        setSetupRequired(session.setupRequired);
      })
      .catch(sessionError => {
        if (active) {
          setError(sessionError instanceof Error ? sessionError.message : 'Could not load sign-in status.');
        }
      });

    return () => {
      active = false;
    };
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    if (setupRequired && password !== confirmation) {
      setError('The passwords do not match.');
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await fetch(setupRequired ? '/api/auth/setup' : '/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });
      const result = await response.json() as LoginResponse;
      if (!response.ok || !isSessionUser(result.user)) {
        throw new Error(result.error ?? 'Could not sign in.');
      }
      rememberClientSession(result.user);
      router.replace(result.user.role === 'doctor' ? '/' : '/receptionist');
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Could not sign in.');
      setIsSubmitting(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-10">
      <section className="w-full max-w-md rounded-3xl bg-white p-7 shadow-sm ring-1 ring-slate-200 sm:p-9">
        <div className="mb-7 flex items-center gap-3">
          <span className="h-12 w-12 shrink-0 overflow-hidden rounded-2xl ring-1 ring-indigo-600/10">
            <Image
              src="/savaniogo.jpeg"
              alt="Savani Clinic logo"
              width={48}
              height={48}
              className="h-full w-full object-cover"
              priority
            />
          </span>
          <div>
            <p className="text-sm font-semibold text-slate-900">Clinic CRM</p>
            <p className="text-xs text-slate-500">Secure staff sign-in</p>
          </div>
        </div>

        <div className="mb-6">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            {setupRequired ? 'Create doctor account' : 'Welcome back'}
          </h1>
          <p className="mt-1 text-sm leading-6 text-slate-500">
            {setupRequired
              ? 'Set up the first doctor account to secure this clinic workspace.'
              : 'Sign in with your clinic account to continue.'}
          </p>
        </div>

        {error && setupRequired === null && (
          <p role="alert" className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-sm text-rose-700">
            {error}
          </p>
        )}

        {setupRequired === null ? (
          <div className="flex items-center gap-2 py-6 text-sm text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin" /> Checking account setup…
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-4">
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium text-slate-700">Username</span>
              <input
                autoComplete="username"
                required
                minLength={3}
                maxLength={32}
                value={username}
                onChange={event => setUsername(event.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-3 text-sm text-slate-900 outline-none transition focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10"
                placeholder="doctor"
              />
              <span className="mt-1 block text-xs text-slate-400">
                3–32 letters, numbers, dots, underscores, or hyphens
              </span>
            </label>

            <label className="block">
              <span className="mb-1.5 block text-sm font-medium text-slate-700">Password</span>
              <input
                type="password"
                autoComplete={setupRequired ? 'new-password' : 'current-password'}
                required
                minLength={setupRequired ? 8 : 1}
                maxLength={128}
                value={password}
                onChange={event => setPassword(event.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-3 text-sm text-slate-900 outline-none transition focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10"
                placeholder={setupRequired ? 'At least 8 characters' : 'Your password'}
              />
            </label>

            {setupRequired && (
              <label className="block">
                <span className="mb-1.5 block text-sm font-medium text-slate-700">Confirm password</span>
                <input
                  type="password"
                  autoComplete="new-password"
                  required
                  minLength={8}
                  maxLength={128}
                  value={confirmation}
                  onChange={event => setConfirmation(event.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-3 text-sm text-slate-900 outline-none transition focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10"
                  placeholder="Re-enter password"
                />
              </label>
            )}

            {error && (
              <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-sm text-rose-700">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <LockKeyhole className="h-4 w-4" />}
              {isSubmitting ? 'Please wait…' : setupRequired ? 'Create doctor account' : 'Sign in'}
            </button>
          </form>
        )}

        <p className="mt-6 text-xs leading-5 text-slate-400">
          Passwords are stored as salted hashes. Staff accounts and session signing settings are kept in the clinic database.
        </p>
      </section>
    </main>
  );
}
