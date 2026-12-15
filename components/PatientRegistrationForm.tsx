'use client';

import { ChangeEvent, FormEvent, useEffect, useState } from 'react';
import Image from 'next/image';
import { ChevronDown, Loader2, X } from 'lucide-react';
import { DEPARTMENTS } from '@/lib/departments';

export interface PatientRegistrationData {
  patientName: string;
  phoneNumber: string;
  patientType: 'New Patient' | 'Returning Patient';
  department: string;
  preferredDate: string;
  preferredTime: string;
  symptoms: string;
  photoDataUrls: string[];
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
}

type PatientSuggestion = Pick<
  PatientRegistrationData,
  | 'patientName'
  | 'phoneNumber'
  | 'patientType'
  | 'department'
  | 'symptoms'
  | 'patientCode'
  | 'history'
  | 'sex'
  | 'age'
  | 'knownCaseOf'
  | 'sensitiveTo'
  | 'pastPersonalHistory'
  | 'remarks'
  | 'temperature'
  | 'bloodPressure'
  | 'weight'
  | 'rbs'
  | 'spo2'
  | 'investigationFindings'
> & { _id: string };

const photoMaxBytes = 2 * 1024 * 1024;
const allowedPhotoTypes = ['image/jpeg', 'image/png', 'image/webp'];
const inputClassName =
  'mt-1 w-full rounded-xl border border-slate-200 px-3 py-1.5 text-sm font-normal text-slate-800 focus:border-indigo-400 focus:outline-none focus:ring-4 focus:ring-indigo-500/10';
const textareaClassName = `${inputClassName} resize-y`;

function emptyPatientForm(): PatientRegistrationData {
  const now = new Date();
  return {
    patientName: '',
    phoneNumber: '',
    patientType: 'New Patient',
    department: DEPARTMENTS[0].label,
    preferredDate: `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`,
    preferredTime: `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`,
    symptoms: '',
    photoDataUrls: [],
    patientCode: '',
    history: '',
    sex: '',
    age: '',
    knownCaseOf: '',
    sensitiveTo: '',
    pastPersonalHistory: '',
    remarks: '',
    temperature: '',
    bloodPressure: '',
    weight: '',
    rbs: '',
    spo2: '',
    investigationFindings: '',
  };
}

function isPatientSuggestion(value: unknown): value is PatientSuggestion {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const patient = value as Record<string, unknown>;
  return typeof patient._id === 'string' &&
    typeof patient.patientName === 'string' &&
    typeof patient.phoneNumber === 'string' &&
    typeof patient.patientCode === 'string' &&
    typeof patient.department === 'string';
}

export default function PatientRegistrationForm({
  title = 'Add Patient',
  onClose,
  onCreate,
}: {
  title?: string;
  onClose: () => void;
  onCreate: (data: PatientRegistrationData) => Promise<void>;
}) {
  const [formData, setFormData] = useState<PatientRegistrationData>(emptyPatientForm);
  const [formError, setFormError] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [isReadingPhoto, setIsReadingPhoto] = useState(false);
  const [patientSuggestions, setPatientSuggestions] = useState<PatientSuggestion[]>([]);
  const [selectedPatientId, setSelectedPatientId] = useState('');
  const [isSearchingPatients, setIsSearchingPatients] = useState(false);
  const [lookupError, setLookupError] = useState('');

  useEffect(() => {
    if (formData.patientType !== 'Returning Patient' || selectedPatientId ||
      formData.patientName.trim().length < 2) {
      return;
    }

    const controller = new AbortController();
    const timeoutId = window.setTimeout(async () => {
      setIsSearchingPatients(true);
      setLookupError('');
      try {
        const response = await fetch(
          `/api/patients/search?q=${encodeURIComponent(formData.patientName.trim())}`,
          { cache: 'no-store', signal: controller.signal }
        );
        const result: unknown = await response.json();
        if (!response.ok) {
          const message = result && typeof result === 'object' && 'error' in result
            ? result.error
            : 'Could not search patient records.';
          throw new Error(typeof message === 'string' ? message : 'Could not search patient records.');
        }
        if (!Array.isArray(result) || !result.every(isPatientSuggestion)) {
          throw new Error('Received an invalid patient search response.');
        }
        setPatientSuggestions(result);
      } catch (error) {
        if (!controller.signal.aborted) {
          setLookupError(error instanceof Error ? error.message : 'Could not search patient records.');
        }
      } finally {
        if (!controller.signal.aborted) setIsSearchingPatients(false);
      }
    }, 250);

    return () => {
      window.clearTimeout(timeoutId);
      controller.abort();
    };
  }, [formData.patientName, formData.patientType, selectedPatientId]);

  function selectPatient(patient: PatientSuggestion) {
    setFormData(current => ({
      ...current,
      patientName: patient.patientName,
      phoneNumber: patient.phoneNumber,
      patientType: 'Returning Patient',
      department: patient.department || current.department,
      symptoms: patient.symptoms ?? '',
      photoDataUrls: [],
      patientCode: patient.patientCode ?? '',
      history: patient.history ?? '',
      sex: patient.sex ?? '',
      age: patient.age ?? '',
      knownCaseOf: patient.knownCaseOf ?? '',
      sensitiveTo: patient.sensitiveTo ?? '',
      pastPersonalHistory: patient.pastPersonalHistory ?? '',
      remarks: patient.remarks ?? '',
      temperature: patient.temperature ?? '',
      bloodPressure: patient.bloodPressure ?? '',
      weight: patient.weight ?? '',
      rbs: patient.rbs ?? '',
      spo2: patient.spo2 ?? '',
      investigationFindings: patient.investigationFindings ?? '',
    }));
    setSelectedPatientId(patient._id);
    setPatientSuggestions([]);
    setIsSearchingPatients(false);
    setLookupError('');
  }

  async function handlePhotoChange(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const files = Array.from(input.files ?? []);
    input.value = '';
    if (!files.length) return;
    if (files.length > 3) {
      setFormError('Choose up to 3 photos for one visit.');
      return;
    }
    if (files.some(file => !allowedPhotoTypes.includes(file.type))) {
      setFormError('Choose JPG, PNG, or WebP photos.');
      return;
    }
    if (files.some(file => file.size > photoMaxBytes)) {
      setFormError('Each photo must be 2 MB or smaller.');
      return;
    }

    setIsReadingPhoto(true);
    try {
      const photoDataUrls = await Promise.all(files.map(file => new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          if (typeof reader.result === 'string') resolve(reader.result);
          else reject(new Error('Could not read the selected photo. Please try another file.'));
        };
        reader.onerror = () => reject(new Error('Could not read the selected photo. Please try another file.'));
        reader.readAsDataURL(file);
      })));
      setFormData(current => ({ ...current, photoDataUrls }));
      setFormError('');
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Could not read the selected photos.');
    } finally {
      setIsReadingPhoto(false);
    }
  }

  async function submitForm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError('');
    if (formData.patientType === 'Returning Patient' && !selectedPatientId) {
      setFormError('Select the returning patient from the suggestions before saving.');
      return;
    }
    setIsSaving(true);
    try {
      await onCreate(formData);
      onClose();
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Could not add patient. Please try again.');
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/30 p-4 backdrop-blur-sm"
      onMouseDown={event => {
        if (event.target === event.currentTarget && !isSaving) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="patient-registration-title"
        className="max-h-[95vh] w-full max-w-6xl overflow-y-auto rounded-2xl bg-white shadow-2xl"
      >
        <header className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-100 bg-white/95 px-5 py-4 backdrop-blur">
          <div>
            <h2 id="patient-registration-title" className="text-lg font-semibold text-slate-900">
              {title}
            </h2>
            <p className="mt-0.5 text-sm text-slate-500">Enter patient and appointment details.</p>
          </div>
          <button
            type="button"
            aria-label="Close patient form"
            disabled={isSaving}
            onClick={onClose}
            className="rounded-lg p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600 disabled:opacity-50"
          >
            <X className="h-5 w-5" />
          </button>
        </header>

        <form
          onSubmit={submitForm}
          className="space-y-3 p-4 sm:p-5 [&_input]:py-1.5 [&_select]:py-1.5 [&_textarea]:py-1.5"
        >
          {formError && (
            <div role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700 ring-1 ring-rose-200">
              {formError}
            </div>
          )}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <label className="text-sm font-medium text-slate-700 sm:col-span-2 xl:col-span-4">
              Is this a returning or new patient? *
              <select
                required
                value={formData.patientType}
                onChange={event => {
                  const patientType = event.target.value as PatientRegistrationData['patientType'];
                  setFormData(current => patientType === 'New Patient'
                    ? {
                        ...emptyPatientForm(),
                        preferredDate: current.preferredDate,
                        preferredTime: current.preferredTime,
                        department: current.department,
                      }
                    : { ...current, patientType });
                  setSelectedPatientId('');
                  setPatientSuggestions([]);
                  setIsSearchingPatients(
                    patientType === 'Returning Patient' && formData.patientName.trim().length >= 2
                  );
                  setLookupError('');
                }}
                className={`${inputClassName} bg-white`}
              >
                <option>New Patient</option><option>Returning Patient</option>
              </select>
            </label>
            <div className="relative text-sm font-medium text-slate-700">
              <label htmlFor="patient-name">Patient name *</label>
              <input
                id="patient-name"
                required
                maxLength={120}
                autoComplete="name"
                value={formData.patientName}
                onChange={event => {
                  setFormData(current => ({
                    ...current,
                    patientName: event.target.value,
                    patientCode: selectedPatientId ? '' : current.patientCode,
                  }));
                  setSelectedPatientId('');
                  setPatientSuggestions([]);
                  setIsSearchingPatients(
                    formData.patientType === 'Returning Patient' && event.target.value.trim().length >= 2
                  );
                  setLookupError('');
                }}
                className={inputClassName}
              />
              {formData.patientType === 'Returning Patient' && !selectedPatientId && (
                <div className="absolute left-0 right-0 top-full z-30 mt-1 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg">
                  {isSearchingPatients ? (
                    <p className="px-3 py-2 text-xs font-normal text-slate-500">Searching patient records...</p>
                  ) : patientSuggestions.length ? (
                    <ul role="listbox" aria-label="Matching patients" className="max-h-56 overflow-y-auto py-1">
                      {patientSuggestions.map(patient => (
                        <li key={patient._id}>
                          <button
                            type="button"
                            role="option"
                            aria-selected="false"
                            onClick={() => selectPatient(patient)}
                            className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left transition hover:bg-indigo-50"
                          >
                            <span className="truncate font-medium text-slate-800">{patient.patientName}</span>
                            <span className="shrink-0 text-xs font-normal text-slate-500">
                              {patient.patientCode || 'No patient code'}
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  ) : formData.patientName.trim().length >= 2 && !lookupError ? (
                    <p className="px-3 py-2 text-xs font-normal text-slate-500">No matching patients found.</p>
                  ) : null}
                </div>
              )}
              {selectedPatientId && (
                <p className="mt-1 text-xs font-normal text-emerald-700">Returning patient selected</p>
              )}
              {lookupError && <p role="alert" className="mt-1 text-xs font-normal text-rose-700">{lookupError}</p>}
            </div>
            <label className="text-sm font-medium text-slate-700">
              Phone number *
              <input
                required
                type="tel"
                inputMode="numeric"
                pattern="[0-9]{10}"
                minLength={10}
                maxLength={10}
                autoComplete="tel"
                placeholder="10-digit number"
                value={formData.phoneNumber}
                onChange={event => setFormData({ ...formData, phoneNumber: event.target.value.replace(/\D/g, '') })}
                className={inputClassName}
              />
            </label>
            <label className="text-sm font-medium text-slate-700 sm:col-span-2 xl:col-span-4">
              Visit photo
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                multiple
                onChange={handlePhotoChange}
                className="mt-1 block w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-normal text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-indigo-50 file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-indigo-700"
              />
              <span className="mt-1 block text-xs font-normal text-slate-500">Add up to 3 dated progress photos for this visit. JPG, PNG, or WebP; maximum 2 MB each.</span>
              {formData.photoDataUrls.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {formData.photoDataUrls.map((photoDataUrl, index) => (
                    <Image
                      key={photoDataUrl.slice(-40)}
                      src={photoDataUrl}
                      alt={`Patient progress photo ${index + 1} preview`}
                      width={80}
                      height={80}
                      unoptimized
                      className="h-20 w-20 rounded-xl object-cover ring-1 ring-slate-200"
                    />
                  ))}
                </div>
              )}
            </label>
            <label className="text-sm font-medium text-slate-700">
              Weight (kg)
              <input
                type="number"
                min="0"
                step="0.1"
                value={formData.weight}
                onChange={event => setFormData({ ...formData, weight: event.target.value })}
                className={inputClassName}
              />
            </label>
            <label className="text-sm font-medium text-slate-700">
              Patient code (auto)
              <input
                readOnly
                value={formData.patientCode}
                placeholder={formData.patientName.trim() ? 'Assigned when saved' : 'Enter patient name'}
                className={`${inputClassName} bg-slate-50 text-slate-500`}
              />
            </label>
            <label className="text-sm font-medium text-slate-700">
              Age
              <input
                type="number"
                min="0"
                max="130"
                step="1"
                value={formData.age}
                onChange={event => setFormData({ ...formData, age: event.target.value })}
                className={inputClassName}
              />
            </label>
            <label className="text-sm font-medium text-slate-700">
              Sex
              <select
                value={formData.sex}
                onChange={event => setFormData({ ...formData, sex: event.target.value })}
                className={`${inputClassName} bg-white`}
              >
                <option value="">Select sex</option>
                <option>Female</option><option>Male</option><option>Other</option><option>Prefer not to say</option>
              </select>
            </label>
            <label className="text-sm font-medium text-slate-700">
              Department name *
              <select
                required
                value={formData.department}
                onChange={event => setFormData({ ...formData, department: event.target.value })}
                className={`${inputClassName} bg-white`}
              >
                {DEPARTMENTS.map(department => (
                  <option key={department.id} value={department.label}>{department.label}</option>
                ))}
              </select>
            </label>
            <label className="text-sm font-medium text-slate-700">
              Visit date *
              <input
                required
                type="date"
                value={formData.preferredDate}
                onChange={event => setFormData({ ...formData, preferredDate: event.target.value })}
                className={inputClassName}
              />
            </label>
            <label className="text-sm font-medium text-slate-700">
              Visit time *
              <input
                required
                type="time"
                value={formData.preferredTime}
                onChange={event => setFormData({ ...formData, preferredTime: event.target.value })}
                className={inputClassName}
              />
            </label>
            <label className="text-sm font-medium text-slate-700 sm:col-span-2 xl:col-span-4">
              Complaint &amp; on examination
              <textarea
                maxLength={1000}
                rows={2}
                value={formData.symptoms}
                onChange={event => setFormData({ ...formData, symptoms: event.target.value })}
                className={textareaClassName}
              />
            </label>
          </div>
          <details className="group rounded-xl border border-slate-200 bg-slate-50/50">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-sm font-semibold text-slate-700 [&::-webkit-details-marker]:hidden">
              <span>
                Additional patient details{' '}
                <span className="font-normal text-slate-500">(optional)</span>
              </span>
              <ChevronDown
                aria-hidden="true"
                className="h-4 w-4 flex-shrink-0 text-slate-400 transition-transform group-open:rotate-180"
              />
            </summary>
            <div className="grid grid-cols-1 gap-3 border-t border-slate-200 p-4 sm:grid-cols-2 xl:grid-cols-4">
              <label className="text-sm font-medium text-slate-700">
                History
                <textarea
                  maxLength={2000}
                  rows={2}
                  value={formData.history}
                  onChange={event => setFormData({ ...formData, history: event.target.value })}
                  className={textareaClassName}
                />
              </label>
              <label className="text-sm font-medium text-slate-700 sm:col-span-2 xl:col-span-2">
                Known case of
                <textarea
                  maxLength={2000}
                  rows={1}
                  value={formData.knownCaseOf}
                  onChange={event => setFormData({ ...formData, knownCaseOf: event.target.value })}
                  className={textareaClassName}
                />
              </label>
              <label className="text-sm font-medium text-slate-700 sm:col-span-2 xl:col-span-2">
                Sensitive to
                <textarea
                  maxLength={2000}
                  rows={1}
                  value={formData.sensitiveTo}
                  onChange={event => setFormData({ ...formData, sensitiveTo: event.target.value })}
                  className={textareaClassName}
                />
              </label>
              <label className="text-sm font-medium text-slate-700 sm:col-span-2 xl:col-span-2">
                Past/personal history
                <textarea
                  maxLength={2000}
                  rows={1}
                  value={formData.pastPersonalHistory}
                  onChange={event => setFormData({ ...formData, pastPersonalHistory: event.target.value })}
                  className={textareaClassName}
                />
              </label>
              <div className="sm:col-span-2 xl:col-span-4">
                <h3 className="text-sm font-semibold text-slate-800">Examination &amp; appearance</h3>
                <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
                  <label className="text-sm font-medium text-slate-700">
                    Temperature (°C)
                    <input type="number" step="0.1" value={formData.temperature}
                      onChange={event => setFormData({ ...formData, temperature: event.target.value })}
                      className={inputClassName} />
                  </label>
                  <label className="text-sm font-medium text-slate-700">
                    BP (mmHg)
                    <input maxLength={20} placeholder="e.g. 120/80" value={formData.bloodPressure}
                      onChange={event => setFormData({ ...formData, bloodPressure: event.target.value })}
                      className={inputClassName} />
                  </label>
                  <label className="text-sm font-medium text-slate-700">
                    RBS (mg/dL)
                    <input type="number" min="0" step="1" value={formData.rbs}
                      onChange={event => setFormData({ ...formData, rbs: event.target.value })}
                      className={inputClassName} />
                  </label>
                  <label className="text-sm font-medium text-slate-700">
                    SpO2 (%)
                    <input type="number" min="0" max="100" step="1" value={formData.spo2}
                      onChange={event => setFormData({ ...formData, spo2: event.target.value })}
                      className={inputClassName} />
                  </label>
                </div>
              </div>
              <label className="text-sm font-medium text-slate-700 sm:col-span-2 xl:col-span-2">
                Investigation findings
                <textarea
                  maxLength={3000}
                  rows={2}
                  value={formData.investigationFindings}
                  onChange={event => setFormData({ ...formData, investigationFindings: event.target.value })}
                  className={textareaClassName}
                />
              </label>
              <label className="text-sm font-medium text-slate-700 sm:col-span-2 xl:col-span-2">
                Remarks
                <textarea
                  maxLength={2000}
                  rows={1}
                  value={formData.remarks}
                  onChange={event => setFormData({ ...formData, remarks: event.target.value })}
                  className={textareaClassName}
                />
              </label>
            </div>
          </details>
          <div className="sticky bottom-0 flex justify-end gap-3 border-t border-slate-100 bg-white/95 py-3 backdrop-blur">
            <button
              type="button"
              disabled={isSaving}
              onClick={onClose}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving || isReadingPhoto}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 disabled:opacity-60"
            >
              {(isSaving || isReadingPhoto) && <Loader2 className="h-4 w-4 animate-spin" />}
              {isReadingPhoto ? 'Reading photo...' : isSaving ? 'Saving...' : 'Save Patient'}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
