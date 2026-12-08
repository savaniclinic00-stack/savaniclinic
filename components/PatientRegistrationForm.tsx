'use client';

import { ChangeEvent, FormEvent, useState } from 'react';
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
  photoDataUrl: string;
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
}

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
    photoDataUrl: '',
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
    hasInsurance: 'No',
  };
}

export default function PatientRegistrationForm({
  onClose,
  onCreate,
}: {
  onClose: () => void;
  onCreate: (data: PatientRegistrationData) => Promise<void>;
}) {
  const [formData, setFormData] = useState<PatientRegistrationData>(emptyPatientForm);
  const [formError, setFormError] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [isReadingPhoto, setIsReadingPhoto] = useState(false);

  function handlePhotoChange(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;

    if (!allowedPhotoTypes.includes(file.type)) {
      setFormError('Choose a JPG, PNG, or WebP photo.');
      input.value = '';
      return;
    }
    if (file.size > photoMaxBytes) {
      setFormError('Photo must be 2 MB or smaller.');
      input.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const photoDataUrl = reader.result;
      if (typeof photoDataUrl === 'string') {
        setFormData(current => ({ ...current, photoDataUrl }));
        setFormError('');
      } else {
        setFormError('Could not read the selected photo. Please try another file.');
      }
      setIsReadingPhoto(false);
    };
    reader.onerror = () => {
      setFormError('Could not read the selected photo. Please try another file.');
      setIsReadingPhoto(false);
    };
    setIsReadingPhoto(true);
    reader.readAsDataURL(file);
  }

  async function submitForm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError('');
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
              Add Patient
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
              Patient photo
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handlePhotoChange}
                className="mt-1 block w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-normal text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-indigo-50 file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-indigo-700"
              />
              <span className="mt-1 block text-xs font-normal text-slate-500">JPG, PNG, or WebP; maximum 2 MB.</span>
              {formData.photoDataUrl && (
                <Image
                  src={formData.photoDataUrl}
                  alt="Patient photo preview"
                  width={80}
                  height={80}
                  unoptimized
                  className="mt-3 h-20 w-20 rounded-xl object-cover ring-1 ring-slate-200"
                />
              )}
            </label>
            <label className="text-sm font-medium text-slate-700">
              Patient name *
              <input
                required
                maxLength={120}
                autoComplete="name"
                value={formData.patientName}
                onChange={event => setFormData({ ...formData, patientName: event.target.value })}
                className={inputClassName}
              />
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
            <label className="text-sm font-medium text-slate-700">
              Patient type *
              <select
                required
                value={formData.patientType}
                onChange={event => setFormData({
                  ...formData,
                  patientType: event.target.value as PatientRegistrationData['patientType'],
                })}
                className={`${inputClassName} bg-white`}
              >
                <option>New Patient</option><option>Returning Patient</option>
              </select>
            </label>
            <label className="text-sm font-medium text-slate-700">
              Insurance *
              <select
                required
                value={formData.hasInsurance}
                onChange={event => setFormData({
                  ...formData,
                  hasInsurance: event.target.value as PatientRegistrationData['hasInsurance'],
                })}
                className={`${inputClassName} bg-white`}
              >
                <option value="No">No insurance</option><option value="Yes">Insured</option>
              </select>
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
