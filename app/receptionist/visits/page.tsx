'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  CalendarDays,
  CheckCircle,
  CircleDot,
  Clock3,
  Loader2,
  Phone,
  Search,
  Stethoscope,
  XCircle,
} from 'lucide-react';

type AppointmentStatus = 'Confirmed' | 'Completed' | 'Cancelled';

interface Visit {
  _id: string;
  patientName: string;
  phoneNumber: string;
  department: string;
  preferredDate: string;
  preferredTime: string;
  status: AppointmentStatus;
}

function isVisit(value: unknown): value is Visit {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const visit = value as Record<string, unknown>;
  return (
    typeof visit._id === 'string' &&
    typeof visit.patientName === 'string' &&
    typeof visit.phoneNumber === 'string' &&
    typeof visit.department === 'string' &&
    typeof visit.preferredDate === 'string' &&
    typeof visit.preferredTime === 'string' &&
    ['Confirmed', 'Completed', 'Cancelled'].includes(String(visit.status))
  );
}

function statusStyle(status: AppointmentStatus) {
  if (status === 'Completed') return 'bg-emerald-50 text-emerald-700 ring-emerald-600/20';
  if (status === 'Cancelled') return 'bg-rose-50 text-rose-700 ring-rose-600/20';
  return 'bg-amber-50 text-amber-700 ring-amber-600/20';
}

export default function ReceptionistVisitsPage() {
  const [visits, setVisits] = useState<Visit[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | AppointmentStatus>('All');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function loadVisits() {
      try {
        const response = await fetch('/api/appointments', { cache: 'no-store' });
        const result: unknown = await response.json();
        if (!response.ok) {
          const message = result && typeof result === 'object' && 'error' in result
            ? result.error
            : 'Could not load appointments.';
          throw new Error(typeof message === 'string' ? message : 'Could not load appointments.');
        }
        if (!Array.isArray(result) || !result.every(isVisit)) {
          throw new Error('Received an invalid appointments response.');
        }
        if (!cancelled) setVisits(result);
      } catch (loadError) {
        if (!cancelled) {
          setError(loadError instanceof Error ? loadError.message : 'Could not load appointments.');
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }

    void loadVisits();
    return () => {
      cancelled = true;
    };
  }, []);

  async function updateStatus(visitId: string, status: AppointmentStatus) {
    setError('');
    setUpdatingId(visitId);
    try {
      const response = await fetch(`/api/appointments/${encodeURIComponent(visitId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      const result: unknown = await response.json();
      if (!response.ok) {
        const message = result && typeof result === 'object' && 'error' in result
          ? result.error
          : 'Could not update appointment status.';
        throw new Error(typeof message === 'string' ? message : 'Could not update appointment status.');
      }

      setVisits(current => current.map(visit => visit._id === visitId ? { ...visit, status } : visit));
    } catch (updateError) {
      setError(updateError instanceof Error ? updateError.message : 'Could not update appointment status.');
    } finally {
      setUpdatingId(null);
    }
  }

  const query = search.trim().toLowerCase();
  const filteredVisits = visits.filter(visit => {
    const matchesSearch = visit.patientName.toLowerCase().includes(query) ||
      visit.phoneNumber.includes(search.trim()) ||
      visit.department.toLowerCase().includes(query);
    return matchesSearch && (statusFilter === 'All' || visit.status === statusFilter);
  });
  const statusStats = [
    { label: 'Waiting', value: visits.filter(visit => visit.status === 'Confirmed').length, icon: Clock3, tone: 'text-amber-600 bg-amber-50' },
    { label: 'Completed', value: visits.filter(visit => visit.status === 'Completed').length, icon: CheckCircle, tone: 'text-emerald-600 bg-emerald-50' },
    { label: 'Cancelled', value: visits.filter(visit => visit.status === 'Cancelled').length, icon: XCircle, tone: 'text-rose-600 bg-rose-50' },
  ];

  return (
    <div className="mx-auto max-w-7xl p-4 sm:p-6 lg:p-8">
      <header className="mb-6">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-sky-700">Reception</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">Appointment schedule</h1>
        <p className="mt-1 text-sm text-slate-500">Review visits and update their status at the front desk.</p>
      </header>

      {error && (
        <div role="alert" className="mb-5 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      <section aria-label="Appointment status summary" className="mb-5 grid gap-3 sm:grid-cols-3">
        {statusStats.map(stat => {
          const Icon = stat.icon;
          return (
            <article key={stat.label} className="flex items-center justify-between rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200/70">
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{stat.label}</p>
                <p className="mt-1 text-2xl font-semibold text-slate-900">{isLoading ? '—' : stat.value}</p>
              </div>
              <span className={`flex h-10 w-10 items-center justify-center rounded-xl ${stat.tone}`}>
                <Icon className="h-5 w-5" />
              </span>
            </article>
          );
        })}
      </section>

      <div className="mb-4 flex flex-col gap-3 sm:flex-row">
        <label className="relative min-w-0 flex-1">
          <span className="sr-only">Search appointments</span>
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={event => setSearch(event.target.value)}
            placeholder="Search patient, phone, or department"
            className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-sm text-slate-700 outline-none focus:border-sky-500 focus:ring-4 focus:ring-sky-500/10"
          />
        </label>
        <select
          aria-label="Filter appointments by status"
          value={statusFilter}
          onChange={event => setStatusFilter(event.target.value as 'All' | AppointmentStatus)}
          className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 outline-none focus:border-sky-500 focus:ring-4 focus:ring-sky-500/10"
        >
          <option value="All">All statuses</option>
          <option value="Confirmed">Waiting</option>
          <option value="Completed">Completed</option>
          <option value="Cancelled">Cancelled</option>
        </select>
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center gap-2 rounded-2xl bg-white py-16 text-sm text-slate-500 ring-1 ring-slate-200/70">
          <Loader2 className="h-5 w-5 animate-spin" /> Loading appointments...
        </div>
      ) : filteredVisits.length ? (
        <div className="space-y-3">
          {filteredVisits.map(visit => (
            <article key={visit._id} className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200/70 sm:p-5">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-700">
                    <CalendarDays className="h-5 w-5" />
                  </span>
                  <div className="min-w-0">
                    <Link
                      href={`/receptionist/patients/${encodeURIComponent(visit._id)}`}
                      className="truncate font-semibold text-slate-900 hover:text-sky-700"
                    >
                      {visit.patientName}
                    </Link>
                    <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-500">
                      <span className="inline-flex items-center gap-1"><Phone className="h-3 w-3" />{visit.phoneNumber}</span>
                      <span className="inline-flex items-center gap-1"><Stethoscope className="h-3 w-3" />{visit.department}</span>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 sm:justify-end">
                  <div className="text-sm text-slate-600">
                    <p className="font-medium text-slate-800">{visit.preferredDate}</p>
                    <p className="text-xs text-slate-500">{visit.preferredTime}</p>
                  </div>
                  <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ${statusStyle(visit.status)}`}>
                    <CircleDot className="h-3 w-3" />
                    {visit.status}
                  </span>
                  <select
                    aria-label={`Update status for ${visit.patientName}`}
                    value={visit.status}
                    disabled={updatingId === visit._id}
                    onChange={event => updateStatus(visit._id, event.target.value as AppointmentStatus)}
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-700 outline-none focus:border-sky-500 disabled:opacity-50"
                  >
                    <option value="Confirmed">Waiting</option>
                    <option value="Completed">Completed</option>
                    <option value="Cancelled">Cancelled</option>
                  </select>
                  {updatingId === visit._id && <Loader2 className="h-4 w-4 animate-spin text-slate-400" />}
                </div>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-5 py-14 text-center">
          <CalendarDays className="mx-auto h-8 w-8 text-slate-300" />
          <p className="mt-3 text-sm font-semibold text-slate-800">
            {visits.length ? 'No matching appointments' : 'No appointments yet'}
          </p>
          <p className="mt-1 text-sm text-slate-500">Appointments in the shared clinic database will appear here.</p>
        </div>
      )}
    </div>
  );
}
