'use client';

import { FormEvent, useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import PatientRegistrationForm, { type PatientRegistrationData } from '@/components/PatientRegistrationForm';
import PatientQueue from '@/components/PatientQueue';
import {
  Filter, CheckCircle, Clock, Search, Loader2, Plus, X, Trash2, AlertTriangle,
  Users, Eye, Pill,
} from 'lucide-react';
import { SERVICE_CATALOG, getServiceByDepartment } from '@/lib/departments';

interface Appointment {
  _id: string;
  patientName: string;
  phoneNumber: string;
  patientType: 'New Patient' | 'Returning Patient';
  department: string;
  preferredDate: string;
  preferredTime: string;
  symptoms: string;
  photoDataUrl: string;
  photoUrl?: string;
  patientCode: string;
  history: string;
  sex: string;
  age: string;
  knownCaseOf: string;
  sensitiveTo: string;
  pastPersonalHistory: string;
  remarks: string;
  temperature: string;
  bloodPressure: string;
  weight: string;
  rbs: string;
  spo2: string;
  investigationFindings: string;
  hasInsurance: 'Yes' | 'No';
  status: 'Confirmed' | 'Completed' | 'Cancelled';
  price: number;
}

interface Patient {
  id: string;
  name: string;
  photoUrl: string;
  patientCode: string;
  service: string;
  category: string;
  date: string;
  time: string;
  phoneNumber: string;
  history: string;
  sex: string;
  age: string;
  knownCaseOf: string;
  sensitiveTo: string;
  pastPersonalHistory: string;
  temperature: string;
  bloodPressure: string;
  weight: string;
  rbs: string;
  spo2: string;
  symptoms: string;
  investigationFindings: string;
  remarks: string;
  status: 'attended' | 'pending';
  price: number;
}

interface Medicine {
  _id: string;
  medicineName: string;
  dosage: string;
  frequency: string;
  duration: string;
  instructions: string;
  createdAt: string;
}

interface MedicineFormData {
  medicineName: string;
  dosage: string;
  frequency: string;
  duration: string;
  instructions: string;
}

const categories = ['All', ...SERVICE_CATALOG.map(s => s.category)];

function emptyMedicineForm(): MedicineFormData {
  return {
    medicineName: '',
    dosage: '',
    frequency: '',
    duration: '',
    instructions: '',
  };
}

function toPatient(a: Appointment): Patient {
  const service = SERVICE_CATALOG.find(s => s.category === a.department);
  return {
    id: a._id, name: a.patientName,
    photoUrl: a.photoUrl ?? '',
    patientCode: a.patientCode ?? '',
    service: service?.name ?? `${a.department} Consultation`,
    category: a.department, date: a.preferredDate, time: a.preferredTime,
    phoneNumber: a.phoneNumber ?? '',
    history: a.history ?? '',
    sex: a.sex ?? '',
    age: a.age ?? '',
    knownCaseOf: a.knownCaseOf ?? '',
    sensitiveTo: a.sensitiveTo ?? '',
    pastPersonalHistory: a.pastPersonalHistory ?? '',
    temperature: a.temperature ?? '',
    bloodPressure: a.bloodPressure ?? '',
    weight: a.weight ?? '',
    rbs: a.rbs ?? '',
    spo2: a.spo2 ?? '',
    symptoms: a.symptoms ?? '',
    investigationFindings: a.investigationFindings ?? '',
    remarks: a.remarks ?? '',
    status: a.status === 'Completed' ? 'attended' : 'pending',
    price: a.price ?? service?.price ?? 0,
  };
}

export default function PatientManagementPage() {
  const [activeCategory, setActiveCategory] = useState('All');
  const [patients, setPatients] = useState<Patient[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<'all' | 'attended' | 'pending'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [patientNumberQuery, setPatientNumberQuery] = useState('');
  const [showFilterDropdown, setShowFilterDropdown] = useState(false);
  const [showAddPatient, setShowAddPatient] = useState(false);
  const [deletingPatientId, setDeletingPatientId] = useState<string | null>(null);
  const [patientToDelete, setPatientToDelete] = useState<Patient | null>(null);
  const [deleteError, setDeleteError] = useState('');
  const [medicinePatient, setMedicinePatient] = useState<Patient | null>(null);
  const [medicines, setMedicines] = useState<Medicine[]>([]);
  const [medicineForm, setMedicineForm] = useState<MedicineFormData>(emptyMedicineForm);
  const [medicineLoadError, setMedicineLoadError] = useState('');
  const [medicineFormError, setMedicineFormError] = useState('');
  const [isLoadingMedicines, setIsLoadingMedicines] = useState(false);
  const [isSavingMedicine, setIsSavingMedicine] = useState(false);
  const medicineRequestId = useRef(0);

  useEffect(() => {
    let cancelled = false;
    async function loadPatients() {
      try {
        const res = await fetch('/api/appointments', { cache: 'no-store' });
        if (!res.ok) throw new Error('Failed to load patients');
        const data: Appointment[] = await res.json();
        if (!cancelled) {
          setPatients(data.map(toPatient));
          setError(null);
        }
      } catch (err) {
        if (!cancelled) setError('Could not load patients. Please try again.');
        console.error(err);
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }
    const initialLoadId = window.setTimeout(() => void loadPatients(), 0);
    const intervalId = window.setInterval(() => void loadPatients(), 6000);
    return () => {
      cancelled = true;
      window.clearTimeout(initialLoadId);
      window.clearInterval(intervalId);
    };
  }, []);

  async function createPatient(data: PatientRegistrationData) {
    const response = await fetch('/api/appointments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...data,
        price: getServiceByDepartment(data.department)?.price ?? 0,
      }),
    });
    const result: unknown = await response.json();
    if (!response.ok) {
      const message = result && typeof result === 'object' && 'error' in result
        ? result.error
        : 'Could not add patient. Please try again.';
      throw new Error(typeof message === 'string' ? message : 'Could not add patient. Please try again.');
    }
    if (!result || typeof result !== 'object' || !('_id' in result)) {
      throw new Error('Received an invalid patient response.');
    }
    setPatients(current => [toPatient(result as Appointment), ...current]);
  }

  async function confirmDeletePatient() {
    if (!patientToDelete) return;
    const patient = patientToDelete;
    setDeleteError(''); setDeletingPatientId(patient.id);
    try {
      const response = await fetch(`/api/appointments/${encodeURIComponent(patient.id)}`, { method: 'DELETE' });
      if (!response.ok) throw new Error('Could not delete this patient. Please try again.');
      setPatients(cur => cur.filter(e => e.id !== patient.id));
      setPatientToDelete(null);
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'Could not delete this patient. Please try again.');
    } finally { setDeletingPatientId(null); }
  }

  function openMedicineManager(patient: Patient) {
    const requestId = ++medicineRequestId.current;
    setMedicinePatient(patient);
    setMedicines([]);
    setMedicineForm(emptyMedicineForm());
    setMedicineLoadError('');
    setMedicineFormError('');
    setIsLoadingMedicines(true);

    async function loadMedicines() {
      try {
        const response = await fetch(`/api/appointments/${encodeURIComponent(patient.id)}/medicines`, {
          cache: 'no-store',
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error ?? 'Could not load medicines.');
        if (requestId === medicineRequestId.current) setMedicines(result as Medicine[]);
      } catch (loadError) {
        if (requestId === medicineRequestId.current) {
          setMedicineLoadError(loadError instanceof Error ? loadError.message : 'Could not load medicines.');
        }
      } finally {
        if (requestId === medicineRequestId.current) setIsLoadingMedicines(false);
      }
    }

    void loadMedicines();
  }

  function closeMedicineManager() {
    if (isSavingMedicine) return;
    medicineRequestId.current += 1;
    setMedicinePatient(null);
    setMedicineLoadError('');
    setMedicineFormError('');
  }

  async function handleAddMedicine(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!medicinePatient) return;

    setMedicineFormError('');
    setIsSavingMedicine(true);
    try {
      const response = await fetch(
        `/api/appointments/${encodeURIComponent(medicinePatient.id)}/medicines`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(medicineForm),
        }
      );
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? 'Could not save medicine.');

      setMedicines(current => [result as Medicine, ...current]);
      setMedicineForm(emptyMedicineForm());
    } catch (saveError) {
      setMedicineFormError(
        saveError instanceof Error ? saveError.message : 'Could not save medicine.'
      );
    } finally {
      setIsSavingMedicine(false);
    }
  }

  const filteredPatients = patients.filter(p => {
    const q = searchQuery.toLowerCase();
    const identifierQuery = patientNumberQuery.trim().toLowerCase();
    const numberQuery = identifierQuery.replace(/\D/g, '');
    const matchesStatus = statusFilter === 'all' || p.status === statusFilter;
    const matchesCategory = activeCategory === 'All' || p.category === activeCategory;
    const matchesSearch = p.name.toLowerCase().includes(q) || p.service.toLowerCase().includes(q) || p.category.toLowerCase().includes(q);
    const matchesPatientNumber = !identifierQuery ||
      p.patientCode.toLowerCase().includes(identifierQuery) ||
      (numberQuery.length > 0 && p.phoneNumber.replace(/\D/g, '').includes(numberQuery));
    return matchesStatus && matchesCategory && matchesSearch && matchesPatientNumber;
  });

  const totalPatients = patients.length;
  const attendedCount = patients.filter(p => p.status === 'attended').length;
  const pendingCount = patients.filter(p => p.status === 'pending').length;

  const kpis = [
    { label: 'Total Patients', value: totalPatients, icon: Users, tint: 'bg-indigo-50 text-indigo-600 ring-indigo-600/10' },
    { label: 'Attended', value: attendedCount, icon: CheckCircle, tint: 'bg-emerald-50 text-emerald-600 ring-emerald-600/10' },
    { label: 'Pending', value: pendingCount, icon: Clock, tint: 'bg-amber-50 text-amber-600 ring-amber-600/10' },
  ];

  return (
    <div className="mx-auto max-w-7xl p-4 sm:p-6 lg:p-8">
      {/* Header */}
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl lg:text-3xl font-semibold tracking-tight text-slate-900">Patient Management</h1>
          <p className="mt-1 text-sm text-slate-500">Track and manage patient appointments by department</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <PatientQueue role="doctor" />
          <button type="button" onClick={() => setShowAddPatient(true)}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2">
            <Plus className="h-4 w-4" /> Add Patient
          </button>
        </div>
      </div>

      {error && <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{error}</div>}

      {medicinePatient && (
        <div
          className="fixed inset-0 z-[55] flex items-center justify-center bg-slate-950/40 p-4 backdrop-blur-sm"
          onMouseDown={event => {
            if (event.target === event.currentTarget) closeMedicineManager();
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="medicine-dialog-title"
            className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-slate-50 shadow-2xl"
          >
            <header className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200 bg-white/95 px-5 py-4 backdrop-blur sm:px-7">
              <div>
                <h2 id="medicine-dialog-title" className="text-lg font-semibold text-slate-900">
                  Medicines for {medicinePatient.name}
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  Add and review medicines recorded for this patient.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close medicines"
                disabled={isSavingMedicine}
                onClick={closeMedicineManager}
                className="rounded-lg p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50"
              >
                <X className="h-5 w-5" />
              </button>
            </header>

            <div className="space-y-5 p-4 sm:p-6">
              <section className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200/70 sm:p-5">
                <div className="mb-4 flex items-center gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 ring-1 ring-indigo-600/10">
                    <Pill className="h-5 w-5" />
                  </span>
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">Add medicine</h3>
                    <p className="text-xs text-slate-500">Enter details as prescribed by the clinician.</p>
                  </div>
                </div>

                <form onSubmit={handleAddMedicine} className="space-y-4">
                  {medicineFormError && (
                    <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
                      {medicineFormError}
                    </div>
                  )}
                  <div className="grid gap-4 sm:grid-cols-2">
                    <label className="text-sm font-medium text-slate-700">
                      Medicine name *
                      <input
                        required
                        maxLength={120}
                        value={medicineForm.medicineName}
                        onChange={event => setMedicineForm({ ...medicineForm, medicineName: event.target.value })}
                        placeholder="Medicine name"
                        className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-normal text-slate-800 outline-none transition focus:border-indigo-400 focus:ring-4 focus:ring-indigo-500/10"
                      />
                    </label>
                    <label className="text-sm font-medium text-slate-700">
                      Dosage *
                      <input
                        required
                        maxLength={120}
                        value={medicineForm.dosage}
                        onChange={event => setMedicineForm({ ...medicineForm, dosage: event.target.value })}
                        placeholder="As prescribed"
                        className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-normal text-slate-800 outline-none transition focus:border-indigo-400 focus:ring-4 focus:ring-indigo-500/10"
                      />
                    </label>
                    <label className="text-sm font-medium text-slate-700">
                      Frequency *
                      <input
                        required
                        maxLength={120}
                        value={medicineForm.frequency}
                        onChange={event => setMedicineForm({ ...medicineForm, frequency: event.target.value })}
                        placeholder="As prescribed"
                        className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-normal text-slate-800 outline-none transition focus:border-indigo-400 focus:ring-4 focus:ring-indigo-500/10"
                      />
                    </label>
                    <label className="text-sm font-medium text-slate-700">
                      Duration *
                      <input
                        required
                        maxLength={120}
                        value={medicineForm.duration}
                        onChange={event => setMedicineForm({ ...medicineForm, duration: event.target.value })}
                        placeholder="As prescribed"
                        className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-normal text-slate-800 outline-none transition focus:border-indigo-400 focus:ring-4 focus:ring-indigo-500/10"
                      />
                    </label>
                    <label className="text-sm font-medium text-slate-700 sm:col-span-2">
                      Instructions
                      <textarea
                        rows={2}
                        maxLength={1000}
                        value={medicineForm.instructions}
                        onChange={event => setMedicineForm({ ...medicineForm, instructions: event.target.value })}
                        placeholder="Additional instructions"
                        className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-normal text-slate-800 outline-none transition focus:border-indigo-400 focus:ring-4 focus:ring-indigo-500/10"
                      />
                    </label>
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={isSavingMedicine}
                      className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {isSavingMedicine ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                      {isSavingMedicine ? 'Saving...' : 'Save medicine'}
                    </button>
                  </div>
                </form>
              </section>

              <section className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200/70 sm:p-5">
                <div className="mb-4 flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">Saved medicines</h3>
                    <p className="mt-0.5 text-xs text-slate-500">Linked to this patient record.</p>
                  </div>
                  {!isLoadingMedicines && !medicineLoadError && (
                    <span className="rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700">
                      {medicines.length}
                    </span>
                  )}
                </div>

                {isLoadingMedicines ? (
                  <div className="flex items-center justify-center gap-2 py-8 text-sm text-slate-500">
                    <Loader2 className="h-4 w-4 animate-spin" /> Loading medicines...
                  </div>
                ) : medicineLoadError ? (
                  <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
                    {medicineLoadError}
                  </div>
                ) : medicines.length ? (
                  <div className="space-y-3">
                    {medicines.map(medicine => (
                      <article key={medicine._id} className="rounded-xl border border-slate-200 p-4">
                        <div className="flex items-start gap-3">
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
                            <Pill className="h-4 w-4" />
                          </span>
                          <div className="min-w-0 flex-1">
                            <h4 className="font-semibold text-slate-900">{medicine.medicineName}</h4>
                            <p className="mt-1 text-sm text-slate-600">
                              {medicine.dosage} <span className="text-slate-300">·</span> {medicine.frequency}
                              <span className="text-slate-300"> · </span>{medicine.duration}
                            </p>
                            {medicine.instructions && (
                              <p className="mt-2 whitespace-pre-wrap text-sm leading-5 text-slate-500">
                                {medicine.instructions}
                              </p>
                            )}
                          </div>
                        </div>
                      </article>
                    ))}
                  </div>
                ) : (
                  <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-8 text-center">
                    <Pill className="mx-auto h-6 w-6 text-slate-300" />
                    <p className="mt-2 text-sm font-medium text-slate-700">No medicines recorded yet</p>
                    <p className="mt-1 text-xs text-slate-500">Add a medicine above to save it to this patient.</p>
                  </div>
                )}
              </section>
            </div>
          </section>
        </div>
      )}

      {/* Delete Confirm */}
      {patientToDelete && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/30 p-4 backdrop-blur-sm"
          onMouseDown={e => { if (e.target === e.currentTarget && !deletingPatientId) { setPatientToDelete(null); setDeleteError(''); } }}>
          <div role="alertdialog" aria-modal="true" className="w-full max-w-md overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="p-6 sm:p-7">
              <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-full bg-rose-50 text-rose-600 ring-1 ring-rose-600/10">
                <AlertTriangle className="h-6 w-6" />
              </div>
              <h2 className="text-lg font-semibold text-slate-900">Delete patient appointment?</h2>
              <p className="mt-2 text-sm leading-6 text-slate-600">
                This will permanently delete the appointment for <span className="font-semibold text-slate-900">{patientToDelete.name}</span>. This action cannot be undone.
              </p>
              {deleteError && <div role="alert" className="mt-4 rounded-lg bg-rose-50 p-3 text-sm text-rose-700 ring-1 ring-rose-200">{deleteError}</div>}
            </div>
            <div className="flex flex-col-reverse gap-3 border-t border-slate-100 bg-slate-50 px-6 py-4 sm:flex-row sm:justify-end sm:px-7">
              <button type="button" disabled={!!deletingPatientId}
                onClick={() => { setPatientToDelete(null); setDeleteError(''); }}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-100 disabled:opacity-50">Cancel</button>
              <button type="button" disabled={!!deletingPatientId} onClick={confirmDeletePatient}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-rose-700 disabled:opacity-60">
                {deletingPatientId ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                {deletingPatientId ? 'Deleting...' : 'Delete appointment'}
              </button>
            </div>
          </div>
        </div>
      )}

      {showAddPatient && (
        <PatientRegistrationForm
          onClose={() => setShowAddPatient(false)}
          onCreate={createPatient}
        />
      )}

      {/* KPI Cards */}
      <div className="mb-6 grid grid-cols-1 gap-4 md:grid-cols-3">
        {kpis.map(kpi => {
          const Icon = kpi.icon;
          return (
            <div key={kpi.label} className="rounded-2xl bg-white p-4 ring-1 ring-slate-200/70 shadow-sm">
              <div className="flex items-center gap-3">
                <div className={`flex h-10 w-10 items-center justify-center rounded-xl ring-1 ${kpi.tint}`}><Icon size={18} /></div>
                <div>
                  <p className="text-xs font-medium uppercase tracking-wider text-slate-500">{kpi.label}</p>
                  <p className="text-2xl font-semibold text-slate-900">{kpi.value}</p>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Category pills */}
      <div className="mb-6 flex flex-wrap gap-2">
        {categories.map(c => (
          <button key={c} onClick={() => setActiveCategory(c)}
            className={`rounded-full px-4 py-1.5 text-sm font-medium transition ${c === activeCategory
              ? 'bg-indigo-600 text-white shadow-sm'
              : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50'}`}>
            {c}
          </button>
        ))}
      </div>

      {/* Table section */}
      <div className="mt-2">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-lg font-semibold text-slate-900">Patient Appointments</h2>
          <div className="flex w-full flex-wrap items-center gap-3 sm:w-auto">
            <div className="relative w-full sm:w-auto">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input type="text" placeholder="Search patients..." value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-4 text-sm text-slate-700 placeholder:text-slate-400 shadow-sm focus:border-indigo-400 focus:outline-none focus:ring-4 focus:ring-indigo-500/10 sm:w-48 md:w-64" />
            </div>
            <input
              type="text"
              aria-label="Filter by phone number or patient code"
              placeholder="Phone / patient code"
              value={patientNumberQuery}
              onChange={e => setPatientNumberQuery(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 placeholder:text-slate-400 shadow-sm focus:border-indigo-400 focus:outline-none focus:ring-4 focus:ring-indigo-500/10 sm:w-44 md:w-52"
            />
            <div className="relative w-full sm:w-auto">
              <button onClick={() => setShowFilterDropdown(!showFilterDropdown)}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50 sm:w-auto">
                <Filter className="h-4 w-4" /> Filter
                {statusFilter !== 'all' && <span className="h-2 w-2 rounded-full bg-indigo-500" />}
              </button>
              {showFilterDropdown && (
                <div className="absolute right-0 z-10 mt-2 w-48 overflow-hidden rounded-xl border border-slate-200 bg-white py-1 shadow-lg">
                  {[
                    { key: 'all' as const, label: 'All Patients', icon: null },
                    { key: 'attended' as const, label: 'Attended', icon: <CheckCircle className="h-4 w-4 text-emerald-500" /> },
                    { key: 'pending' as const, label: 'Pending', icon: <Clock className="h-4 w-4 text-amber-500" /> },
                  ].map(opt => (
                    <button key={opt.key} onClick={() => { setStatusFilter(opt.key); setShowFilterDropdown(false); }}
                      className={`flex w-full items-center gap-2 px-4 py-2 text-left text-sm hover:bg-slate-50 ${statusFilter === opt.key ? 'bg-indigo-50 font-medium text-indigo-700' : 'text-slate-700'}`}>
                      {opt.icon}{opt.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="overflow-hidden rounded-2xl bg-white ring-1 ring-slate-200/70 shadow-sm">
          {isLoading ? (
            <div className="flex items-center justify-center gap-2 py-16 text-slate-500">
              <Loader2 className="h-5 w-5 animate-spin" /> Loading patients...
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[900px] text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/80">
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">Patient</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">Phone number</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">Patient code</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">Department</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">Visit date</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">Status</th>
                    <th className="px-4 py-3 text-center text-xs font-semibold uppercase tracking-wider text-slate-500">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredPatients.map(p => (
                    <tr key={p.id} className="transition hover:bg-slate-50/60">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          <div className="flex flex-shrink-0 items-center">
                            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-indigo-50 text-xs font-semibold text-indigo-600 ring-1 ring-indigo-600/10">
                              {p.photoUrl ? (
                                <Image
                                  src={p.photoUrl}
                                  alt={`${p.name} photo`}
                                  width={32}
                                  height={32}
                                  unoptimized
                                  className="h-8 w-8 rounded-full object-cover"
                                />
                              ) : (
                                p.name.split(' ').map(n => n[0]).join('').slice(0, 2)
                              )}
                            </div>
                          </div>
                          <span className="truncate font-medium text-slate-900">{p.name}</span>
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-slate-600">{p.phoneNumber || '—'}</td>
                      <td className="px-4 py-3 text-slate-600">{p.patientCode || '—'}</td>
                      <td className="px-4 py-3 text-slate-600">{p.category || '—'}</td>
                      <td className="whitespace-nowrap px-4 py-3 text-slate-600">{p.date}</td>
                      <td className="px-4 py-3">
                        {p.status === 'attended' ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700 ring-1 ring-emerald-600/20">
                            <CheckCircle className="h-3.5 w-3.5" /> Attended
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700 ring-1 ring-amber-600/20">
                            <Clock className="h-3.5 w-3.5" /> Pending
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-center">
                        <div className="inline-flex items-center gap-1">
                          <Link href={`/patients/${encodeURIComponent(p.id)}`}
                            aria-label={`View ${p.name} details`}
                            className="group relative inline-flex items-center justify-center rounded-lg p-2 text-slate-400 transition hover:bg-indigo-50 hover:text-indigo-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500">
                            <Eye className="h-4 w-4" />
                            <span role="tooltip" className="pointer-events-none absolute bottom-full left-1/2 z-20 mb-2 -translate-x-1/2 translate-y-1 whitespace-nowrap rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-white opacity-0 shadow-lg transition duration-150 ease-out group-hover:translate-y-0 group-hover:opacity-100 group-focus-visible:translate-y-0 group-focus-visible:opacity-100">
                              View patient
                            </span>
                          </Link>
                          <button type="button" aria-label={`Add medicine for ${p.name}`}
                            onClick={() => openMedicineManager(p)}
                            className="group relative inline-flex items-center justify-center rounded-lg p-2 text-slate-400 transition hover:bg-indigo-50 hover:text-indigo-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500">
                            <Pill className="h-4 w-4" />
                            <span role="tooltip" className="pointer-events-none absolute bottom-full left-1/2 z-20 mb-2 -translate-x-1/2 translate-y-1 whitespace-nowrap rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-white opacity-0 shadow-lg transition duration-150 ease-out group-hover:translate-y-0 group-hover:opacity-100 group-focus-visible:translate-y-0 group-focus-visible:opacity-100">
                              Add medicine
                            </span>
                          </button>
                          <button type="button" aria-label={`Delete ${p.name}`}
                            disabled={deletingPatientId === p.id}
                            onClick={() => { setDeleteError(''); setPatientToDelete(p); }}
                            className="group relative inline-flex items-center justify-center rounded-lg p-2 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 disabled:opacity-50">
                            {deletingPatientId === p.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                            <span role="tooltip" className="pointer-events-none absolute bottom-full left-1/2 z-20 mb-2 -translate-x-1/2 translate-y-1 whitespace-nowrap rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-white opacity-0 shadow-lg transition duration-150 ease-out group-hover:translate-y-0 group-hover:opacity-100 group-focus-visible:translate-y-0 group-focus-visible:opacity-100">
                              Delete appointment
                            </span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {filteredPatients.length === 0 && (
                <div className="py-12 text-center text-slate-500">No patients found with the current filters.</div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}