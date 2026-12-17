'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import EditPatientButton, { type PatientValues } from '@/app/patients/[id]/edit-patient-button';
import PatientRegistrationForm, { type PatientRegistrationData } from '@/components/PatientRegistrationForm';
import PatientQueue from '@/components/PatientQueue';
import PatientPhotoViewer from '@/components/PatientPhotoViewer';
import { getServiceByDepartment } from '@/lib/departments';
import {
  ArrowRight,
  CalendarCheck,
  CalendarDays,
  CheckCircle,
  Clock3,
  Loader2,
  MessageCircle,
  Plus,
  Send,
  Trash2,
  UserRound,
  Users,
  X,
} from 'lucide-react';

interface Appointment {
  _id: string;
  patientName: string;
  phoneNumber: string;
  department: string;
  preferredDate: string;
  preferredTime: string;
  status: 'Confirmed' | 'Completed' | 'Cancelled';
  photoUrl?: string;
  createdAt?: string;
  patientType?: PatientValues['patientType'];
  assignedDoctor?: string | null;
  symptoms?: string;
  patientCode?: string;
  history?: string;
  sex?: string;
  age?: string;
  knownCaseOf?: string;
  sensitiveTo?: string;
  pastPersonalHistory?: string;
  remarks?: string;
  temperature?: string;
  bloodPressure?: string;
  weight?: string;
  rbs?: string;
  spo2?: string;
  investigationFindings?: string;
  price?: number;
  bookingSource?: 'WhatsApp' | 'Walk-in';
  queueStatus?: 'reception' | 'waiting' | 'called' | 'attending';
}

function isAppointment(value: unknown): value is Appointment {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const appointment = value as Record<string, unknown>;
  return (
    typeof appointment._id === 'string' &&
    typeof appointment.patientName === 'string' &&
    typeof appointment.phoneNumber === 'string' &&
    typeof appointment.department === 'string' &&
    typeof appointment.preferredDate === 'string' &&
    typeof appointment.preferredTime === 'string' &&
    ['Confirmed', 'Completed', 'Cancelled'].includes(String(appointment.status)) &&
    (appointment.bookingSource === undefined ||
      appointment.bookingSource === 'WhatsApp' || appointment.bookingSource === 'Walk-in') &&
    (appointment.queueStatus === undefined ||
      ['reception', 'waiting', 'called', 'attending'].includes(String(appointment.queueStatus))) &&
    (appointment.photoUrl === undefined || typeof appointment.photoUrl === 'string') &&
    (appointment.createdAt === undefined || typeof appointment.createdAt === 'string')
  );
}

function getLocalDate() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function getInitials(name: string) {
  return name.trim().split(/\s+/).map(part => part[0]).join('').slice(0, 2).toUpperCase();
}

function getEditValues(appointment: Appointment): PatientValues {
  return {
    patientName: appointment.patientName,
    phoneNumber: appointment.phoneNumber,
    patientType: appointment.patientType ?? 'New Patient',
    department: appointment.department,
    assignedDoctor: appointment.assignedDoctor ?? '',
    preferredDate: appointment.preferredDate,
    preferredTime: appointment.preferredTime,
    symptoms: appointment.symptoms ?? '',
    patientCode: appointment.patientCode ?? '',
    history: appointment.history ?? '',
    sex: appointment.sex ?? '',
    age: appointment.age ?? '',
    knownCaseOf: appointment.knownCaseOf ?? '',
    sensitiveTo: appointment.sensitiveTo ?? '',
    pastPersonalHistory: appointment.pastPersonalHistory ?? '',
    remarks: appointment.remarks ?? '',
    temperature: appointment.temperature ?? '',
    bloodPressure: appointment.bloodPressure ?? '',
    weight: appointment.weight ?? '',
    rbs: appointment.rbs ?? '',
    spo2: appointment.spo2 ?? '',
    investigationFindings: appointment.investigationFindings ?? '',
    status: appointment.status,
    price: String(appointment.price ?? 0),
  };
}

function statusStyle(status: Appointment['status']) {
  if (status === 'Completed') return 'bg-emerald-50 text-emerald-700 ring-emerald-600/20';
  if (status === 'Cancelled') return 'bg-rose-50 text-rose-700 ring-rose-600/20';
  return 'bg-amber-50 text-amber-700 ring-amber-600/20';
}

export default function ReceptionistDashboard() {
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [isAddPatientOpen, setIsAddPatientOpen] = useState(false);
  const [deletingAppointmentId, setDeletingAppointmentId] = useState<string | null>(null);
  const [sendingAppointmentId, setSendingAppointmentId] = useState<string | null>(null);
  const [appointmentToDelete, setAppointmentToDelete] = useState<Appointment | null>(null);
  const [deleteError, setDeleteError] = useState('');
  const today = getLocalDate();
  const [selectedAppointmentDate, setSelectedAppointmentDate] = useState(today);

  useEffect(() => {
    let cancelled = false;

    async function loadAppointments() {
      try {
        const response = await fetch('/api/appointments', { cache: 'no-store' });
        const result: unknown = await response.json();
        if (!response.ok) {
          const message = result && typeof result === 'object' && 'error' in result
            ? result.error
            : 'Could not load appointments.';
          throw new Error(typeof message === 'string' ? message : 'Could not load appointments.');
        }
        if (!Array.isArray(result) || !result.every(isAppointment)) {
          throw new Error('Received an invalid appointments response.');
        }
        if (!cancelled) setAppointments(result);
      } catch (loadError) {
        if (!cancelled) {
          setError(loadError instanceof Error ? loadError.message : 'Could not load appointments.');
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }

    void loadAppointments();
    const refreshInterval = window.setInterval(() => {
      if (document.visibilityState === 'visible') void loadAppointments();
    }, 10000);
    return () => {
      cancelled = true;
      window.clearInterval(refreshInterval);
    };
  }, []);

  async function addPatient(data: PatientRegistrationData) {
    const response = await fetch('/api/appointments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...data,
        symptoms: data.symptoms.trim() || 'Not provided',
        price: getServiceByDepartment(data.department)?.price ?? 0,
      }),
    });
    const result: unknown = await response.json();
    if (!response.ok) {
      const message = result && typeof result === 'object' && 'error' in result
        ? result.error
        : 'Could not add patient.';
      throw new Error(typeof message === 'string' ? message : 'Could not add patient.');
    }
    if (!isAppointment(result)) throw new Error('Received an invalid patient response.');
    setAppointments(current => [result, ...current]);
  }

  async function sendWhatsAppAppointmentToDoctor(appointment: Appointment) {
    if (sendingAppointmentId) return;

    setSendingAppointmentId(appointment._id);
    setError('');
    try {
      const response = await fetch('/api/appointments/queue', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'send-whatsapp',
          patientId: appointment._id,
        }),
      });
      const result: unknown = await response.json();
      if (!response.ok) {
        const message = result && typeof result === 'object' && 'error' in result
          ? result.error
          : 'Could not send this appointment to the doctor.';
        throw new Error(typeof message === 'string' ? message : 'Could not send this appointment to the doctor.');
      }
      if (!isAppointment(result) || result._id !== appointment._id) {
        throw new Error('Received an invalid appointment response.');
      }
      setAppointments(current => current.map(item =>
        item._id === appointment._id ? result : item
      ));
    } catch (sendError) {
      setError(sendError instanceof Error
        ? sendError.message
        : 'Could not send this appointment to the doctor.');
    } finally {
      setSendingAppointmentId(null);
    }
  }

  async function deletePatient(appointment: Appointment) {
    setDeleteError('');
    setDeletingAppointmentId(appointment._id);
    try {
      const response = await fetch(`/api/appointments/${encodeURIComponent(appointment._id)}`, {
        method: 'DELETE',
      });
      const result: unknown = await response.json();
      if (!response.ok) {
        const message = result && typeof result === 'object' && 'error' in result
          ? result.error
          : 'Could not delete patient.';
        throw new Error(typeof message === 'string' ? message : 'Could not delete patient.');
      }
      setAppointments(current => current.filter(item => item._id !== appointment._id));
      setAppointmentToDelete(null);
    } catch (deleteError) {
      setDeleteError(deleteError instanceof Error ? deleteError.message : 'Could not delete patient.');
    } finally {
      setDeletingAppointmentId(null);
    }
  }

  const selectedDayAppointments = appointments
    .filter(appointment => appointment.preferredDate === selectedAppointmentDate)
    .sort((first, second) => first.preferredTime.localeCompare(second.preferredTime));
  const todayAppointments = appointments.filter(appointment => appointment.preferredDate === today);
  const waitingToday = todayAppointments.filter(appointment => appointment.status === 'Confirmed').length;
  const completedToday = todayAppointments.filter(appointment => appointment.status === 'Completed').length;
  const stats = [
    {
      label: 'Registered patients',
      value: appointments.length,
      icon: Users,
      tint: 'bg-indigo-50 text-indigo-600 ring-indigo-600/10',
    },
    {
      label: "Today's appointments",
      value: todayAppointments.length,
      icon: CalendarDays,
      tint: 'bg-sky-50 text-sky-600 ring-sky-600/10',
    },
    {
      label: 'Waiting today',
      value: waitingToday,
      icon: Clock3,
      tint: 'bg-amber-50 text-amber-600 ring-amber-600/10',
    },
    {
      label: 'Completed today',
      value: completedToday,
      icon: CheckCircle,
      tint: 'bg-emerald-50 text-emerald-600 ring-emerald-600/10',
    },
  ];

  return (
    <div className="mx-auto max-w-7xl p-4 sm:p-6 lg:p-8">
      <header className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-indigo-600">
            Front desk
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
            Receptionist dashboard
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Today&apos;s schedule and patient records at a glance.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/receptionist/visits"
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50"
          >
            <CalendarCheck className="h-4 w-4" />
            Scheduled visits
          </Link>
          <button
            type="button"
            onClick={() => setIsAddPatientOpen(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700"
          >
            <Plus className="h-4 w-4" />
            Add patient
          </button>
          <PatientQueue role="receptionist" />
        </div>
      </header>

      {isAddPatientOpen && (
        <PatientRegistrationForm
          onClose={() => setIsAddPatientOpen(false)}
          onCreate={addPatient}
        />
      )}

      {appointmentToDelete && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-sm"
          onMouseDown={event => {
            if (event.target === event.currentTarget && !deletingAppointmentId) {
              setAppointmentToDelete(null);
              setDeleteError('');
            }
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-patient-title"
            aria-describedby="delete-patient-description"
            className="w-full max-w-md overflow-hidden rounded-2xl bg-white shadow-2xl ring-1 ring-slate-900/10"
          >
            <header className="flex items-start gap-4 p-5 sm:p-6">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-600 ring-1 ring-rose-600/10">
                <Trash2 className="h-5 w-5" />
              </span>
              <div className="min-w-0 flex-1">
                <h2 id="delete-patient-title" className="text-lg font-semibold text-slate-900">
                  Delete patient?
                </h2>
                <p id="delete-patient-description" className="mt-1 text-sm leading-6 text-slate-600">
                  You are about to permanently delete <span className="font-semibold text-slate-800">{appointmentToDelete.patientName}</span> and their associated records. This action cannot be undone.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close confirmation"
                disabled={deletingAppointmentId === appointmentToDelete._id}
                onClick={() => {
                  setAppointmentToDelete(null);
                  setDeleteError('');
                }}
                className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50"
              >
                <X className="h-5 w-5" />
              </button>
            </header>
            {deleteError && (
              <div role="alert" className="mx-5 mb-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700 sm:mx-6">
                {deleteError}
              </div>
            )}
            <footer className="flex flex-col-reverse gap-2 border-t border-slate-100 bg-slate-50/70 px-5 py-4 sm:flex-row sm:justify-end sm:px-6">
              <button
                type="button"
                disabled={deletingAppointmentId === appointmentToDelete._id}
                onClick={() => {
                  setAppointmentToDelete(null);
                  setDeleteError('');
                }}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deletingAppointmentId === appointmentToDelete._id}
                onClick={() => void deletePatient(appointmentToDelete)}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-rose-700 disabled:cursor-wait disabled:opacity-60"
              >
                {deletingAppointmentId === appointmentToDelete._id && <Loader2 className="h-4 w-4 animate-spin" />}
                {deletingAppointmentId === appointmentToDelete._id ? 'Deleting...' : 'Delete patient'}
              </button>
            </footer>
          </section>
        </div>
      )}

      {error && (
        <div role="alert" className="mb-5 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      <section aria-label="Clinic reception statistics" className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map(stat => {
          const Icon = stat.icon;
          return (
            <article key={stat.label} className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200/70">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{stat.label}</p>
                  <p className="mt-1 text-2xl font-semibold text-slate-900">
                    {isLoading ? '—' : stat.value}
                  </p>
                </div>
                <span className={`flex h-10 w-10 items-center justify-center rounded-xl ring-1 ${stat.tint}`}>
                  <Icon className="h-5 w-5" />
                </span>
              </div>
            </article>
          );
        })}
      </section>

      <div className="grid gap-5 lg:grid-cols-[1.35fr_0.9fr]">
        <section className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-200/70">
          <header className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
            <div>
              <h2 className="font-semibold text-slate-900">
                {selectedAppointmentDate === today ? "Today's appointments" : 'Appointments'}
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">Sorted by scheduled time</p>
            </div>
            <div className="flex items-center gap-2">
              <label className="relative flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 shadow-sm focus-within:border-indigo-400 focus-within:ring-4 focus-within:ring-indigo-500/10">
                <CalendarDays className="h-4 w-4 shrink-0 text-indigo-600" aria-hidden="true" />
                <span className="sr-only">Choose appointment date</span>
                <input
                  type="date"
                  aria-label="Choose appointment date"
                  value={selectedAppointmentDate}
                  onChange={event => setSelectedAppointmentDate(event.target.value)}
                  className="w-[130px] border-0 bg-transparent p-0 text-xs text-slate-700 outline-none"
                />
              </label>
              <Link href="/receptionist/visits" className="inline-flex items-center gap-1 text-sm font-semibold text-indigo-600 hover:text-indigo-700">
                View all <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </header>

          {isLoading ? (
            <div className="flex items-center justify-center gap-2 py-14 text-sm text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin" /> Loading appointments...
            </div>
          ) : selectedDayAppointments.length ? (
            <div className="divide-y divide-slate-100">
              {selectedDayAppointments.map(appointment => (
                <div key={appointment._id} className="flex items-center gap-2 px-3 py-3.5 transition hover:bg-slate-50 sm:gap-3 sm:px-5">
                  {appointment.bookingSource === 'WhatsApp' && (
                    <button
                      type="button"
                      disabled={
                        appointment.queueStatus !== 'reception' ||
                        appointment.status !== 'Confirmed' ||
                        !!sendingAppointmentId
                      }
                      onClick={() => void sendWhatsAppAppointmentToDoctor(appointment)}
                      title={
                        appointment.queueStatus === 'attending'
                          ? 'Patient is with the doctor'
                          : appointment.queueStatus === 'waiting'
                            ? 'The doctor has already requested this patient'
                            : appointment.queueStatus === 'reception'
                              ? 'Send this patient to the doctor'
                              : 'This appointment is not waiting at reception'
                      }
                      aria-label={`Send ${appointment.patientName} to the doctor`}
                      className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-sky-200 bg-sky-50 px-2.5 text-sky-700 shadow-sm transition hover:bg-sky-100 focus:outline-none focus:ring-2 focus:ring-sky-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 sm:px-3"
                    >
                      {sendingAppointmentId === appointment._id
                        ? <Loader2 className="h-4 w-4 animate-spin" />
                        : <Send className="h-4 w-4" />}
                      <span className="hidden text-xs font-semibold sm:inline">
                        {sendingAppointmentId === appointment._id
                          ? 'Sending'
                          : appointment.queueStatus === 'attending'
                            ? 'With doctor'
                            : appointment.queueStatus === 'waiting'
                              ? 'Requested'
                              : appointment.queueStatus === 'reception'
                                ? 'Send'
                                : appointment.status === 'Cancelled'
                                  ? 'Cancelled'
                                  : appointment.status === 'Completed'
                                    ? 'Completed'
                                    : 'Sent'}
                      </span>
                    </button>
                  )}
                  <PatientPhotoViewer
                    patientId={appointment._id}
                    patientName={appointment.patientName}
                    className="rounded-xl"
                  >
                    {appointment.photoUrl ? (
                      <Image
                        src={appointment.photoUrl}
                        alt=""
                        width={40}
                        height={40}
                        unoptimized
                        className="h-10 w-10 rounded-xl object-cover"
                      />
                    ) : (
                      <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-xs font-semibold text-indigo-600">
                        {getInitials(appointment.patientName)}
                      </span>
                    )}
                  </PatientPhotoViewer>
                  <Link
                    href={`/receptionist/patients/${encodeURIComponent(appointment._id)}`}
                    className="flex min-w-0 flex-1 items-center gap-3 rounded-lg px-2 py-1 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <p className="truncate text-sm font-semibold text-slate-900">{appointment.patientName}</p>
                        {appointment.bookingSource === 'WhatsApp' && (
                          <span
                            title="Booked through WhatsApp"
                            aria-label="Booked through WhatsApp"
                            className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 ring-1 ring-emerald-600/20"
                          >
                            <MessageCircle className="h-3 w-3" aria-hidden="true" />
                            WhatsApp
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 truncate text-xs text-slate-500">
                        {appointment.department} <span className="px-1 text-slate-300">·</span> {appointment.phoneNumber}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="text-sm font-semibold text-slate-700">{appointment.preferredTime}</p>
                      <span className={`mt-1 inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ${statusStyle(appointment.status)}`}>
                        {appointment.status}
                      </span>
                    </div>
                  </Link>
                  <div className="flex shrink-0 items-center gap-1">
                    <EditPatientButton
                      patientId={appointment._id}
                      initialValues={getEditValues(appointment)}
                      onSaved={values => {
                        setAppointments(current => current.map(item => item._id === appointment._id
                          ? {
                              ...item,
                              patientName: values.patientName,
                              phoneNumber: values.phoneNumber,
                              department: values.department,
                              preferredDate: values.preferredDate,
                              preferredTime: values.preferredTime,
                              status: values.status,
                            }
                          : item));
                      }}
                    />
                    <button
                      type="button"
                      title={`Delete ${appointment.patientName}`}
                      aria-label={`Delete ${appointment.patientName}`}
                      onClick={() => {
                        setDeleteError('');
                        setAppointmentToDelete(appointment);
                      }}
                      className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 shadow-sm transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 focus:outline-none focus:ring-2 focus:ring-rose-500 focus:ring-offset-2 disabled:cursor-wait disabled:opacity-50"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="px-5 py-12 text-center">
              <CalendarDays className="mx-auto h-7 w-7 text-slate-300" />
              <p className="mt-2 text-sm font-medium text-slate-700">
                No appointments scheduled for {selectedAppointmentDate === today ? 'today' : selectedAppointmentDate}
              </p>
              <p className="mt-1 text-xs text-slate-500">Choose another date to view its schedule.</p>
            </div>
          )}
        </section>

        <section className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-200/70">
          <header className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
            <div>
              <h2 className="font-semibold text-slate-900">Recently registered</h2>
              <p className="mt-0.5 text-xs text-slate-500">Latest patient records</p>
            </div>
            <Link href="/receptionist/patients" className="inline-flex items-center gap-1 text-sm font-semibold text-indigo-600 hover:text-indigo-700">
              All patients <ArrowRight className="h-4 w-4" />
            </Link>
          </header>

          {isLoading ? (
            <div className="flex items-center justify-center gap-2 py-14 text-sm text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin" /> Loading patients...
            </div>
          ) : appointments.length ? (
            <div className="divide-y divide-slate-100">
              {appointments.slice(0, 6).map(appointment => (
                <div
                  key={appointment._id}
                  className="flex items-center gap-3 px-5 py-3.5 transition hover:bg-slate-50"
                >
                  <PatientPhotoViewer
                    patientId={appointment._id}
                    patientName={appointment.patientName}
                    className="rounded-xl"
                  >
                  {appointment.photoUrl ? (
                    <Image
                      src={appointment.photoUrl}
                      alt=""
                      width={36}
                      height={36}
                      unoptimized
                      className="h-9 w-9 shrink-0 rounded-xl object-cover"
                    />
                  ) : (
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-500">
                      <UserRound className="h-4 w-4" />
                    </span>
                  )}
                  </PatientPhotoViewer>
                  <Link
                    href={`/receptionist/patients/${encodeURIComponent(appointment._id)}`}
                    className="flex min-w-0 flex-1 items-center gap-3"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-slate-900">{appointment.patientName}</span>
                      <span className="mt-0.5 block truncate text-xs text-slate-500">
                        {appointment.phoneNumber} <span className="px-1 text-slate-300">·</span> {appointment.department}
                      </span>
                    </span>
                    <ArrowRight className="h-4 w-4 shrink-0 text-slate-300" />
                  </Link>
                </div>
              ))}
            </div>
          ) : (
            <div className="px-5 py-12 text-center">
              <Users className="mx-auto h-7 w-7 text-slate-300" />
              <p className="mt-2 text-sm font-medium text-slate-700">No patient records yet</p>
              <Link href="/receptionist/patients" className="mt-2 inline-flex text-sm font-semibold text-indigo-600 hover:text-indigo-700">
                Register a patient
              </Link>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
