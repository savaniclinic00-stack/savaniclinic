'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import { Loader2, Trash2, UserPlus, UsersRound } from 'lucide-react';

interface Receptionist {
  id: string;
  username: string;
  role: 'receptionist';
}

function isReceptionist(value: unknown): value is Receptionist {
  return Boolean(
    value &&
    typeof value === 'object' &&
    'id' in value && typeof value.id === 'string' &&
    'username' in value && typeof value.username === 'string' &&
    'role' in value && value.role === 'receptionist'
  );
}

export default function ReceptionistsPage() {
  const [receptionists, setReceptionists] = useState<Receptionist[]>([]);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isCreating, setIsCreating] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadReceptionists = useCallback(async () => {
    const response = await fetch('/api/receptionists', { cache: 'no-store' });
    const result: unknown = await response.json();
    if (!response.ok) {
      const message = result && typeof result === 'object' && 'error' in result
        ? result.error
        : 'Could not load receptionist accounts.';
      throw new Error(typeof message === 'string' ? message : 'Could not load receptionist accounts.');
    }
    if (!Array.isArray(result) || !result.every(isReceptionist)) {
      throw new Error('Received an invalid receptionist list.');
    }
    setReceptionists(result);
  }, []);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        await loadReceptionists();
      } catch (loadError) {
        if (active) setError(loadError instanceof Error ? loadError.message : 'Could not load receptionist accounts.');
      } finally {
        if (active) setIsLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [loadReceptionists]);

  async function createReceptionist(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setNotice('');
    setIsCreating(true);
    try {
      const response = await fetch('/api/receptionists', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });
      const result: unknown = await response.json();
      if (!response.ok) {
        const message = result && typeof result === 'object' && 'error' in result
          ? result.error
          : 'Could not create receptionist account.';
        throw new Error(typeof message === 'string' ? message : 'Could not create receptionist account.');
      }
      if (!isReceptionist(result)) throw new Error('Received an invalid receptionist account.');
      setReceptionists(current => [result, ...current]);
      setUsername('');
      setPassword('');
      setNotice(`Account for ${result.username} created.`);
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : 'Could not create receptionist account.');
    } finally {
      setIsCreating(false);
    }
  }

  async function deleteReceptionist(receptionist: Receptionist) {
    if (!window.confirm(`Delete the receptionist account "${receptionist.username}"?`)) return;
    setError('');
    setNotice('');
    setDeletingId(receptionist.id);
    try {
      const response = await fetch(`/api/receptionists/${encodeURIComponent(receptionist.id)}`, {
        method: 'DELETE',
      });
      const result: unknown = await response.json();
      if (!response.ok) {
        const message = result && typeof result === 'object' && 'error' in result
          ? result.error
          : 'Could not delete receptionist account.';
        throw new Error(typeof message === 'string' ? message : 'Could not delete receptionist account.');
      }
      setReceptionists(current => current.filter(item => item.id !== receptionist.id));
      setNotice(`Account for ${receptionist.username} deleted.`);
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : 'Could not delete receptionist account.');
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="mx-auto max-w-7xl p-4 sm:p-6 lg:p-8">
      <header className="mb-6">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-indigo-600">Doctor administration</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">Receptionist accounts</h1>
        <p className="mt-1 text-sm text-slate-500">
          Create or remove staff access to the receptionist workspace.
        </p>
      </header>

      {error && (
        <div role="alert" className="mb-5 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{error}</div>
      )}
      {notice && (
        <div role="status" className="mb-5 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700">{notice}</div>
      )}

      <div className="grid gap-5 lg:grid-cols-[0.9fr_1.1fr]">
        <section className="h-fit rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200/70">
          <div className="mb-4 flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
              <UserPlus className="h-5 w-5" />
            </span>
            <div>
              <h2 className="font-semibold text-slate-900">Add receptionist</h2>
              <p className="text-xs text-slate-500">Set their username and initial password</p>
            </div>
          </div>
          <form onSubmit={createReceptionist} className="space-y-4">
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium text-slate-700">Username</span>
              <input
                required
                minLength={3}
                maxLength={32}
                autoComplete="off"
                value={username}
                onChange={event => setUsername(event.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10"
              />
              <span className="mt-1 block text-xs text-slate-400">3–32 letters, numbers, dots, underscores, or hyphens</span>
            </label>
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium text-slate-700">Initial password</span>
              <input
                type="password"
                required
                minLength={8}
                maxLength={128}
                autoComplete="new-password"
                value={password}
                onChange={event => setPassword(event.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10"
              />
              <span className="mt-1 block text-xs text-slate-400">Use at least 8 characters</span>
            </label>
            <button
              type="submit"
              disabled={isCreating}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:opacity-60"
            >
              {isCreating ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserPlus className="h-4 w-4" />}
              Create account
            </button>
          </form>
        </section>

        <section className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-200/70">
          <header className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
            <div>
              <h2 className="font-semibold text-slate-900">Active receptionists</h2>
              <p className="mt-0.5 text-xs text-slate-500">{receptionists.length} account{receptionists.length === 1 ? '' : 's'}</p>
            </div>
            <UsersRound className="h-5 w-5 text-slate-400" />
          </header>
          {isLoading ? (
            <div className="flex items-center justify-center gap-2 p-12 text-sm text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin" /> Loading accounts…
            </div>
          ) : receptionists.length ? (
            <ul className="divide-y divide-slate-100">
              {receptionists.map(receptionist => (
                <li key={receptionist.id} className="flex items-center gap-3 px-5 py-4">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-50 text-sm font-semibold uppercase text-sky-700">
                    {receptionist.username.slice(0, 2)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-slate-900">{receptionist.username}</span>
                    <span className="text-xs text-slate-500">Receptionist access</span>
                  </span>
                  <button
                    type="button"
                    aria-label={`Delete ${receptionist.username}`}
                    title={`Delete ${receptionist.username}`}
                    disabled={deletingId === receptionist.id}
                    onClick={() => void deleteReceptionist(receptionist)}
                    className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50"
                  >
                    {deletingId === receptionist.id
                      ? <Loader2 className="h-4 w-4 animate-spin" />
                      : <Trash2 className="h-4 w-4" />}
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <div className="px-5 py-12 text-center">
              <UsersRound className="mx-auto h-7 w-7 text-slate-300" />
              <p className="mt-2 text-sm font-medium text-slate-700">No receptionist accounts yet</p>
              <p className="mt-1 text-xs text-slate-500">Create the first account using the form.</p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
