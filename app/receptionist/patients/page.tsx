'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight, Loader2, Plus, Search, Users } from 'lucide-react';
import PatientPhotoViewer from '@/components/PatientPhotoViewer';

interface PatientRecord {
  _id: string;
  patientName: string;
  phoneNumber: string;
  patientCode: string;
  department: string;
  preferredDate: string;
  status: 'Confirmed' | 'Completed' | 'Cancelled';
  photoUrl?: string;
}

function isPatientRecord(value: unknown): value is PatientRecord {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const patient = value as Record<string, unknown>;
  return (
    typeof patient._id === 'string' &&
    typeof patient.patientName === 'string' &&
    typeof patient.phoneNumber === 'string' &&
    typeof patient.patientCode === 'string' &&
    typeof patient.department === 'string' &&
    typeof patient.preferredDate === 'string' &&
    ['Confirmed', 'Completed', 'Cancelled'].includes(String(patient.status)) &&
    (patient.photoUrl === undefined || typeof patient.photoUrl === 'string')
  );
}

function initials(name: string) {
  return name.trim().split(/\s+/).map(part => part[0]).join('').slice(0, 2).toUpperCase();
}

export default function ReceptionistPatientsPage() {
  const [patients, setPatients] = useState<PatientRecord[]>([]);
  const [search, setSearch] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;

    async function loadPatients() {
      try {
        const response = await fetch('/api/appointments', { cache: 'no-store' });
        const result: unknown = await response.json();
        if (!response.ok) {
          const message = result && typeof result === 'object' && 'error' in result
            ? result.error
            : 'Could not load patient records.';
          throw new Error(typeof message === 'string' ? message : 'Could not load patient records.');
        }
        if (!Array.isArray(result) || !result.every(isPatientRecord)) {
          throw new Error('Received an invalid patient records response.');
        }
        if (!cancelled) setPatients(result);
      } catch (loadError) {
        if (!cancelled) {
          setError(loadError instanceof Error ? loadError.message : 'Could not load patient records.');
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }

    void loadPatients();
    return () => {
      cancelled = true;
    };
  }, []);

  const query = search.trim().toLowerCase();
  const filteredPatients = patients.filter(patient =>
    patient.patientName.toLowerCase().includes(query) ||
    patient.phoneNumber.includes(search.trim()) ||
    patient.patientCode.toLowerCase().includes(query)
  );

  return (
    <div className="mx-auto max-w-7xl p-4 sm:p-6 lg:p-8">
      <header className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-indigo-600">Reception</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
            Patient records
          </h1>
          <p className="mt-1 text-sm text-slate-500">Search and open patient records from the shared clinic database.</p>
        </div>
        <Link
          href="/receptionist"
          className="inline-flex items-center gap-2 self-start rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 sm:self-auto"
        >
          <Plus className="h-4 w-4" />
          Register patient
        </Link>
      </header>

      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-md">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={event => setSearch(event.target.value)}
            placeholder="Search name, phone, or patient code"
            className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-sm text-slate-700 outline-none focus:border-indigo-400 focus:ring-4 focus:ring-indigo-500/10"
          />
        </div>
        {!isLoading && (
          <p className="text-sm text-slate-500">
            {filteredPatients.length} of {patients.length} records
          </p>
        )}
      </div>

      {error && (
        <div role="alert" className="mb-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {isLoading ? (
        <div className="flex items-center justify-center gap-2 rounded-2xl bg-white py-16 text-sm text-slate-500 ring-1 ring-slate-200/70">
          <Loader2 className="h-5 w-5 animate-spin" /> Loading patient records...
        </div>
      ) : filteredPatients.length ? (
        <div className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-200/70">
          <div className="divide-y divide-slate-100">
            {filteredPatients.map(patient => (
              <div
                key={patient._id}
                className="flex items-center gap-3 px-4 py-4 transition hover:bg-slate-50 sm:px-5"
              >
                <div className="flex shrink-0 flex-col items-center gap-1">
                  <PatientPhotoViewer
                    patientId={patient._id}
                    patientName={patient.patientName}
                    className="rounded-xl"
                  >
                  {patient.photoUrl ? (
                    <Image
                      src={patient.photoUrl}
                      alt=""
                      width={44}
                      height={44}
                      unoptimized
                      className="h-11 w-11 rounded-xl object-cover"
                    />
                  ) : (
                    <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-50 text-sm font-semibold text-indigo-700">
                      {initials(patient.patientName)}
                    </span>
                  )}
                  </PatientPhotoViewer>
                  <span className="whitespace-nowrap text-[10px] leading-3 text-slate-500">
                    {patient.phoneNumber}
                  </span>
                </div>
                <Link
                  href={`/receptionist/patients/${encodeURIComponent(patient._id)}`}
                  className="flex min-w-0 flex-1 items-center gap-3"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold text-slate-900">{patient.patientName}</span>
                    <span className="mt-1 flex flex-wrap gap-x-2 gap-y-0.5 text-xs text-slate-500">
                      <span>{patient.patientCode || 'No patient code'}</span>
                      <span className="text-slate-300">·</span>
                      <span>{patient.department}</span>
                    </span>
                  </span>
                  <span className="hidden text-right text-xs text-slate-500 sm:block">
                    <span className="block font-medium text-slate-700">{patient.preferredDate}</span>
                    {patient.status}
                  </span>
                  <ArrowRight className="h-4 w-4 shrink-0 text-slate-300" />
                </Link>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-5 py-14 text-center">
          <Users className="mx-auto h-8 w-8 text-slate-300" />
          <h2 className="mt-3 text-sm font-semibold text-slate-800">
            {patients.length ? 'No matching patients' : 'No patient records yet'}
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            {patients.length ? 'Try another name, phone number, or patient code.' : 'Register a patient from your front desk dashboard.'}
          </p>
        </div>
      )}
    </div>
  );
}
