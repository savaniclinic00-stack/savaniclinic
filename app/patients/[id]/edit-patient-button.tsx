'use client';

import { FormEvent, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2, Pencil, X } from 'lucide-react';

export interface PatientValues {
  patientName: string;
  phoneNumber: string;
  patientType: 'New Patient' | 'Returning Patient';
  department: string;
  assignedDoctor: string;
  preferredDate: string;
  preferredTime: string;
  symptoms: string;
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
  hasInsurance: string;
  status: 'Confirmed' | 'Completed' | 'Cancelled';
  price: string;
}

const inputClassName =
  'mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-indigo-400 focus:ring-4 focus:ring-indigo-500/10';

function SectionTitle({ children }: { children: React.ReactNode }) {
  return <h3 className="mb-4 text-sm font-semibold text-slate-900">{children}</h3>;
}

function Field({
  label,
  children,
  className = '',
}: {
  label: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <label className={`block text-sm font-medium text-slate-700 ${className}`}>
      {label}
      {children}
    </label>
  );
}

export default function EditPatientButton({
  patientId,
  initialValues,
  onSaved,
}: {
  patientId: string;
  initialValues: PatientValues;
  onSaved?: (values: PatientValues) => void;
}) {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [values, setValues] = useState(initialValues);
  const [error, setError] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  async function savePatient(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setIsSaving(true);

    try {
      const response = await fetch(`/api/appointments/${encodeURIComponent(patientId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...values,
          assignedDoctor: values.assignedDoctor || null,
          price: Number(values.price || 0),
        }),
      });
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.error ?? 'Could not save patient changes. Please try again.');
      }

      setIsOpen(false);
      onSaved?.(values);
      router.refresh();
    } catch (saveError) {
      setError(
        saveError instanceof Error
          ? saveError.message
          : 'Could not save patient changes. Please try again.'
      );
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <>
      <button
        type="button"
        title="Edit patient"
        aria-label="Edit patient"
        onClick={() => {
          setValues(initialValues);
          setError('');
          setIsOpen(true);
        }}
        className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 shadow-sm transition hover:border-indigo-200 hover:bg-indigo-50 hover:text-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2"
      >
        <Pencil className="h-4 w-4" />
      </button>

      {isOpen && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/40 p-4 backdrop-blur-sm"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !isSaving) setIsOpen(false);
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-patient-title"
            className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-slate-50 shadow-2xl ring-1 ring-white/60"
          >
            <header className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200 bg-white/95 px-5 py-4 backdrop-blur sm:px-7">
              <div>
                <h2 id="edit-patient-title" className="text-lg font-semibold text-slate-900">
                  Edit patient record
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  Update patient, appointment, and clinical details.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close edit form"
                disabled={isSaving}
                onClick={() => setIsOpen(false)}
                className="rounded-lg p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50"
              >
                <X className="h-5 w-5" />
              </button>
            </header>

            <form onSubmit={savePatient} className="space-y-4 p-4 sm:p-6">
              {error && (
                <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
                  {error}
                </div>
              )}

              <section className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200/70 sm:p-5">
                <SectionTitle>Patient information</SectionTitle>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Phone number *">
                    <input required type="tel" className={inputClassName} value={values.phoneNumber}
                      onChange={(event) => setValues({ ...values, phoneNumber: event.target.value })} />
                  </Field>
                  <Field label="Patient name *">
                    <input required maxLength={120} className={inputClassName} value={values.patientName}
                      onChange={(event) => setValues({ ...values, patientName: event.target.value })} />
                  </Field>
                  <Field label="Patient code">
                    <input maxLength={60} className={inputClassName} value={values.patientCode}
                      onChange={(event) => setValues({ ...values, patientCode: event.target.value })} />
                  </Field>
                  <Field label="Patient type">
                    <select className={inputClassName} value={values.patientType}
                      onChange={(event) => {
                        if (event.target.value === 'New Patient' || event.target.value === 'Returning Patient') {
                          setValues({ ...values, patientType: event.target.value });
                        }
                      }}>
                      <option>New Patient</option><option>Returning Patient</option>
                    </select>
                  </Field>
                  <Field label="Sex">
                    <select className={inputClassName} value={values.sex}
                      onChange={(event) => setValues({ ...values, sex: event.target.value })}>
                      <option value="">Not specified</option>
                      <option>Female</option><option>Male</option><option>Other</option><option>Prefer not to say</option>
                    </select>
                  </Field>
                  <Field label="Age">
                    <input type="number" min="0" max="130" step="1" className={inputClassName} value={values.age}
                      onChange={(event) => setValues({ ...values, age: event.target.value })} />
                  </Field>
                </div>
              </section>

              <section className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200/70 sm:p-5">
                <SectionTitle>Appointment</SectionTitle>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Department *">
                    <input required maxLength={120} className={inputClassName} value={values.department}
                      onChange={(event) => setValues({ ...values, department: event.target.value })} />
                  </Field>
                  <Field label="Assigned doctor">
                    <input className={inputClassName} value={values.assignedDoctor}
                      onChange={(event) => setValues({ ...values, assignedDoctor: event.target.value })} />
                  </Field>
                  <Field label="Visit date *">
                    <input required className={inputClassName} value={values.preferredDate}
                      onChange={(event) => setValues({ ...values, preferredDate: event.target.value })} />
                  </Field>
                  <Field label="Visit time *">
                    <input required className={inputClassName} value={values.preferredTime}
                      onChange={(event) => setValues({ ...values, preferredTime: event.target.value })} />
                  </Field>
                  <Field label="Status">
                    <select className={inputClassName} value={values.status}
                      onChange={(event) => {
                        if (event.target.value === 'Confirmed' || event.target.value === 'Completed' || event.target.value === 'Cancelled') {
                          setValues({ ...values, status: event.target.value });
                        }
                      }}>
                      <option>Confirmed</option><option>Completed</option><option>Cancelled</option>
                    </select>
                  </Field>
                  <Field label="Insurance">
                    <select className={inputClassName} value={values.hasInsurance}
                      onChange={(event) => setValues({ ...values, hasInsurance: event.target.value })}>
                      <option value="Yes">Insured</option><option value="No">No insurance</option>
                    </select>
                  </Field>
                  <Field label="Price">
                    <input type="number" min="0" step="0.01" className={inputClassName} value={values.price}
                      onChange={(event) => setValues({ ...values, price: event.target.value })} />
                  </Field>
                </div>
              </section>

              <section className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200/70 sm:p-5">
                <SectionTitle>Medical history</SectionTitle>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="History">
                    <textarea rows={2} maxLength={2000} className={inputClassName} value={values.history}
                      onChange={(event) => setValues({ ...values, history: event.target.value })} />
                  </Field>
                  <Field label="Known case of">
                    <textarea rows={2} maxLength={2000} className={inputClassName} value={values.knownCaseOf}
                      onChange={(event) => setValues({ ...values, knownCaseOf: event.target.value })} />
                  </Field>
                  <Field label="Sensitive to">
                    <textarea rows={2} maxLength={2000} className={inputClassName} value={values.sensitiveTo}
                      onChange={(event) => setValues({ ...values, sensitiveTo: event.target.value })} />
                  </Field>
                  <Field label="Past / personal history">
                    <textarea rows={2} maxLength={2000} className={inputClassName} value={values.pastPersonalHistory}
                      onChange={(event) => setValues({ ...values, pastPersonalHistory: event.target.value })} />
                  </Field>
                </div>
              </section>

              <section className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200/70 sm:p-5">
                <SectionTitle>Examination & notes</SectionTitle>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Temperature (°C)">
                    <input type="number" step="0.1" className={inputClassName} value={values.temperature}
                      onChange={(event) => setValues({ ...values, temperature: event.target.value })} />
                  </Field>
                  <Field label="Blood pressure (mmHg)">
                    <input maxLength={20} placeholder="e.g. 120/80" className={inputClassName} value={values.bloodPressure}
                      onChange={(event) => setValues({ ...values, bloodPressure: event.target.value })} />
                  </Field>
                  <Field label="Weight (kg)">
                    <input type="number" min="0" step="0.1" className={inputClassName} value={values.weight}
                      onChange={(event) => setValues({ ...values, weight: event.target.value })} />
                  </Field>
                  <Field label="RBS (mg/dL)">
                    <input type="number" min="0" step="1" className={inputClassName} value={values.rbs}
                      onChange={(event) => setValues({ ...values, rbs: event.target.value })} />
                  </Field>
                  <Field label="SpO2 (%)">
                    <input type="number" min="0" max="100" step="1" className={inputClassName} value={values.spo2}
                      onChange={(event) => setValues({ ...values, spo2: event.target.value })} />
                  </Field>
                  <Field label="Complaint & examination" className="sm:col-span-2">
                    <textarea required rows={3} maxLength={1000} className={inputClassName} value={values.symptoms}
                      onChange={(event) => setValues({ ...values, symptoms: event.target.value })} />
                  </Field>
                  <Field label="Investigation findings" className="sm:col-span-2">
                    <textarea rows={3} maxLength={3000} className={inputClassName} value={values.investigationFindings}
                      onChange={(event) => setValues({ ...values, investigationFindings: event.target.value })} />
                  </Field>
                  <Field label="Remarks" className="sm:col-span-2">
                    <textarea rows={2} maxLength={2000} className={inputClassName} value={values.remarks}
                      onChange={(event) => setValues({ ...values, remarks: event.target.value })} />
                  </Field>
                </div>
              </section>

              <div className="sticky bottom-0 flex justify-end gap-3 border-t border-slate-200 bg-slate-50/95 py-4 backdrop-blur">
                <button type="button" disabled={isSaving} onClick={() => setIsOpen(false)}
                  className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50">
                  Cancel
                </button>
                <button type="submit" disabled={isSaving}
                  className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 disabled:opacity-60">
                  {isSaving && <Loader2 className="h-4 w-4 animate-spin" />}
                  {isSaving ? 'Saving...' : 'Save changes'}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </>
  );
}
