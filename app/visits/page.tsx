'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Calendar,
  Clock,
  CheckCircle2,
  XCircle,
  Search,
  ChevronLeft,
  ChevronRight,
  Phone,
  Stethoscope,
  Loader2,
  CalendarX2,
  X,
  type LucideIcon,
} from 'lucide-react';

interface Appointment {
  _id: string;
  patientName: string;
  phoneNumber: string;
  patientType: 'New Patient' | 'Returning Patient';
  department: string;
  assignedDoctor: string | null;
  preferredDate: string;
  preferredTime: string;
  symptoms: string;
  status: 'Confirmed' | 'Completed' | 'Cancelled';
}

const statusActions: {
  label: string;
  status: Exclude<Appointment['status'], 'Confirmed'>;
}[] = [
  { label: 'Complete', status: 'Completed' },
  { label: 'Cancel', status: 'Cancelled' },
];

function statusIcon(status: Exclude<Appointment['status'], 'Confirmed'>) {
  return status === 'Completed'
    ? <CheckCircle2 size={13} />
    : <XCircle size={13} />;
}

function statusButtonStyle(
  status: Exclude<Appointment['status'], 'Confirmed'>,
  isActive: boolean
) {
  if (status === 'Completed') {
    return isActive
      ? 'bg-emerald-600 text-white shadow-sm'
      : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100';
  }
  return isActive
    ? 'bg-rose-600 text-white shadow-sm'
    : 'bg-rose-50 text-rose-700 hover:bg-rose-100';
}

function initials(name: string) {
  return name
    .split(' ')
    .map((n) => n[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

export default function VisitsPage() {
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<
    'all' | Exclude<Appointment['status'], 'Confirmed'>
  >('all');
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 5;

  async function loadAppointments() {
    try {
      setIsLoading(true);
      const res = await fetch('/api/appointments', { cache: 'no-store' });
      if (!res.ok) throw new Error('Failed to load appointments');
      const data: Appointment[] = await res.json();
      setAppointments(data);
    } catch (err) {
      setError('Could not load appointments. Please try again.');
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    loadAppointments();
  }, []);

  async function updateStatus(id: string, status: Appointment['status']) {
    const appointment = appointments.find((item) => item._id === id);
    if (!appointment || appointment.status === status || updatingId) return;

    const previousStatus = appointment.status;
    setUpdatingId(id);
    setStatusError(null);
    setAppointments((prev) =>
      prev.map((a) => (a._id === id ? { ...a, status } : a))
    );
    try {
      const response = await fetch(`/api/appointments/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      if (!response.ok) throw new Error('Failed to update appointment status');
    } catch (err) {
      console.error(err);
      setAppointments((prev) =>
        prev.map((a) => (a._id === id ? { ...a, status: previousStatus } : a))
      );
      setStatusError('Could not update this appointment. Please try again.');
    } finally {
      setUpdatingId(null);
    }
  }

  const statusCards: {
    label: string;
    status: 'all' | Exclude<Appointment['status'], 'Confirmed'>;
    icon: LucideIcon;
    tint: string;
  }[] = [
    { label: 'All visits', status: 'all', icon: Calendar, tint: 'bg-indigo-50 text-indigo-600' },
    { label: 'Completed', status: 'Completed', icon: CheckCircle2, tint: 'bg-emerald-50 text-emerald-600' },
    { label: 'Cancelled', status: 'Cancelled', icon: XCircle, tint: 'bg-rose-50 text-rose-600' },
  ];

  const filteredAppointments = appointments.filter((appt) => {
    const matchesSearch =
      appt.patientName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      appt.phoneNumber.replace(/\s/g, '').includes(searchTerm.replace(/\s/g, ''));
    const matchesStatus = statusFilter === 'all' || appt.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const totalPages = Math.max(1, Math.ceil(filteredAppointments.length / itemsPerPage));
  const startIndex = (currentPage - 1) * itemsPerPage;
  const paginatedAppointments = filteredAppointments.slice(
    startIndex,
    startIndex + itemsPerPage
  );
  return (
    <div className="mx-auto max-w-7xl p-4 sm:p-6 lg:p-8">
      {error && (
        <div role="alert" className="mb-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {statusCards.map((card) => {
          const Icon = card.icon;
          const count = card.status === 'all'
            ? appointments.length
            : appointments.filter((appointment) => appointment.status === card.status).length;
          const isActive = statusFilter === card.status;

          return (
            <button
              key={card.status}
              type="button"
              onClick={() => {
                setStatusFilter(card.status);
                setCurrentPage(1);
              }}
              aria-pressed={isActive}
              className={`rounded-2xl border p-3 text-left shadow-sm transition duration-200 hover:-translate-y-0.5 hover:shadow-md ${
                isActive
                  ? 'border-indigo-300 bg-indigo-50/70 ring-4 ring-indigo-500/5'
                  : 'border-slate-200/80 bg-white hover:border-indigo-200'
              }`}
            >
              <div className="flex items-center gap-3">
                <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${card.tint}`}>
                  <Icon size={17} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-slate-500">{card.label}</p>
                  <p className="text-xl font-semibold tracking-tight text-slate-900">{count}</p>
                </div>
                {isActive && <span className="h-2 w-2 shrink-0 rounded-full bg-indigo-500" aria-hidden="true" />}
              </div>
            </button>
          );
        })}
      </div>

      <div className="mb-5 flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-white p-3 shadow-sm sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search
            className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
            size={17}
          />
          <input
            type="text"
            placeholder="Search by patient name or phone..."
            value={searchTerm}
            onChange={(e) => {
              setSearchTerm(e.target.value);
              setCurrentPage(1);
            }}
            className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-4 text-sm text-slate-700 placeholder:text-slate-400 transition focus:border-indigo-400 focus:bg-white focus:outline-none focus:ring-4 focus:ring-indigo-500/10"
            aria-label="Search appointments by patient name or phone"
          />
        </div>
        <div className="flex items-center justify-between gap-3 px-1 sm:justify-end">
          <p className="text-sm text-slate-500">
            <span className="font-semibold text-slate-800">{filteredAppointments.length}</span>{' '}
            {filteredAppointments.length === 1 ? 'visit' : 'visits'} found
          </p>
          {(searchTerm || statusFilter !== 'all') && (
            <button
              type="button"
              onClick={() => {
                setSearchTerm('');
                setStatusFilter('all');
                setCurrentPage(1);
              }}
              className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-sm font-medium text-indigo-600 transition hover:bg-indigo-50"
            >
              <X size={15} />
              Clear
            </button>
          )}
        </div>
      </div>

      {statusError && (
        <div role="alert" className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {statusError}
        </div>
      )}

      {isLoading ? (
        <div className="flex items-center justify-center gap-2 rounded-2xl bg-white py-16 text-slate-500 ring-1 ring-slate-200/70">
          <Loader2 className="h-5 w-5 animate-spin" />
          Loading appointments...
        </div>
      ) : (
        <div className="space-y-4">
          {paginatedAppointments.map((appt) => (
            <div
              key={appt._id}
              className="group relative rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm transition duration-200 hover:-translate-y-0.5 hover:border-indigo-200 hover:shadow-lg"
            >
              <Link
                href={`/patients/${encodeURIComponent(appt._id)}`}
                aria-label={`View patient details for ${appt.patientName}`}
                className="absolute inset-0 z-0 rounded-2xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
              />
              <div className="relative z-10 flex flex-col gap-3 md:flex-row md:items-center md:justify-between pointer-events-none">
                {/* Left: patient info */}
                <div className="flex min-w-0 items-start gap-3">
                  <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-50 to-sky-100 text-sm font-semibold text-indigo-700 ring-1 ring-indigo-600/10">
                    {initials(appt.patientName)}
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-semibold text-slate-900">
                        {appt.patientName}
                      </h3>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ${
                          appt.patientType === 'New Patient'
                            ? 'bg-sky-50 text-sky-700 ring-sky-600/20'
                            : 'bg-slate-100 text-slate-600 ring-slate-500/20'
                        }`}
                      >
                        {appt.patientType}
                      </span>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-slate-500">
                      <span className="flex items-center gap-1">
                        <Phone size={12} /> {appt.phoneNumber}
                      </span>
                      <span className="h-1 w-1 rounded-full bg-slate-300" />
                      <span className="flex items-center gap-1 font-medium text-indigo-600">
                        <Stethoscope size={12} /> {appt.department}
                      </span>
                    </div>
                    {appt.assignedDoctor && (
                      <p className="mt-1 text-sm text-slate-500">
                        Assigned to{' '}
                        <span className="font-medium text-slate-700">
                          {appt.assignedDoctor}
                        </span>
                      </p>
                    )}
                    <p className={`${appt.assignedDoctor ? 'mt-2' : 'mt-1'} max-w-md text-sm text-slate-600`}>
                      <span className="text-slate-400">Reason for visit:</span>{' '}
                      {appt.symptoms}
                    </p>
                  </div>
                </div>

                {/* Right: meta + status */}
                <div className="flex flex-col items-start gap-2 md:items-end">
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex items-center gap-1.5 rounded-lg bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-600 ring-1 ring-slate-200/70">
                      <Calendar size={13} className="text-slate-400" />
                      {appt.preferredDate}
                    </div>
                    <div className="flex items-center gap-1.5 rounded-lg bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-600 ring-1 ring-slate-200/70">
                      <Clock size={13} className="text-slate-400" />
                      {appt.preferredTime}
                    </div>
                  </div>
                  <div className="pointer-events-auto flex flex-wrap items-center gap-1.5 md:justify-end">
                    {statusActions.map((action) => {
                      const isActive = appt.status === action.status;
                      const isUpdating = updatingId === appt._id && isActive;

                      return (
                        <button
                          key={action.status}
                          type="button"
                          onClick={() => void updateStatus(appt._id, action.status)}
                          disabled={isActive || updatingId !== null}
                          aria-pressed={isActive}
                          aria-label={`${action.label} appointment for ${appt.patientName}`}
                          className={`inline-flex items-center justify-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-semibold transition duration-150 disabled:cursor-not-allowed disabled:opacity-70 ${statusButtonStyle(
                            action.status,
                            isActive
                          )}`}
                        >
                          {isUpdating ? (
                            <Loader2 size={12} className="animate-spin" />
                          ) : (
                            statusIcon(action.status)
                          )}
                          {isUpdating ? 'Updating' : action.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          ))}

          {paginatedAppointments.length === 0 && (
            <div className="rounded-2xl bg-white py-16 text-center ring-1 ring-slate-200/70">
              <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-slate-100 text-slate-400">
                <CalendarX2 size={26} />
              </div>
              <p className="font-medium text-slate-700">No appointments found</p>
              <p className="text-sm text-slate-500">
                Try adjusting your search or filters.
              </p>
            </div>
          )}
        </div>
      )}

      {/* Pagination */}
      {filteredAppointments.length > itemsPerPage && (
        <div className="mt-6 flex flex-col items-center justify-between gap-3 rounded-2xl bg-white px-4 py-3 ring-1 ring-slate-200/70 sm:flex-row">
          <p className="text-sm text-slate-500">
            Showing{' '}
            <span className="font-medium text-slate-700">
              {startIndex + 1}–
              {Math.min(startIndex + itemsPerPage, filteredAppointments.length)}
            </span>{' '}
            of{' '}
            <span className="font-medium text-slate-700">
              {filteredAppointments.length}
            </span>{' '}
            appointments
          </p>
          <div className="flex gap-1.5">
            <button
              onClick={() => setCurrentPage(Math.max(1, currentPage - 1))}
              disabled={currentPage === 1}
              className="rounded-lg border border-slate-200 p-2 text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
              aria-label="Previous page"
            >
              <ChevronLeft size={16} />
            </button>
            {Array.from({ length: totalPages }, (_, i) => (
              <button
                key={i}
                onClick={() => setCurrentPage(i + 1)}
                className={`min-w-[34px] rounded-lg px-3 py-1.5 text-sm font-medium transition ${
                  currentPage === i + 1
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'border border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                {i + 1}
              </button>
            ))}
            <button
              onClick={() => setCurrentPage(Math.min(totalPages, currentPage + 1))}
              disabled={currentPage === totalPages}
              className="rounded-lg border border-slate-200 p-2 text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
              aria-label="Next page"
            >
              <ChevronRight size={16} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}