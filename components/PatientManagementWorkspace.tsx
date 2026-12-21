'use client';

import { FormEvent, useCallback, useContext, useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { AuthContext } from '@/components/AuthContext';
import PatientRegistrationForm, { type PatientRegistrationData } from '@/components/PatientRegistrationForm';
import PatientQueue from '@/components/PatientQueue';
import PatientPhotoViewer from '@/components/PatientPhotoViewer';
import MedicineInventorySearch from '@/components/MedicineInventorySearch';
import MedicineSourceSelect from '@/components/MedicineSourceSelect';
import {
  calculateQuantityToDispense,
  formatPrescriptionSchedule,
} from '@/lib/medicine-prescription';
import { fetchWithAuthRefresh } from '@/lib/client-session';
import { normalizePatientPhoneNumber } from '@/lib/patient-intake';
import {
  Filter, CheckCircle, Clock, ChevronDown, ChevronLeft, ChevronRight, Search, Loader2, Plus, X, Trash2,
  AlertTriangle, Pencil, Users, Eye, Pill, CalendarDays,
  PhoneCall, ReceiptText,
} from 'lucide-react';
import { DEPARTMENTS, SERVICE_CATALOG, getServiceByDepartment } from '@/lib/departments';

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
  status: 'Confirmed' | 'Completed' | 'Cancelled';
  queueStatus: 'reception' | 'waiting' | 'called' | 'attending';
  price: number;
  createdAt: string;
}

interface ReceptionistAddedPatient {
  _id: string;
  patientName: string;
  phoneNumber: string;
  patientCode: string;
  department: string;
  preferredDate: string;
  preferredTime: string;
  createdAt: string;
  queueStatus: 'reception' | 'waiting' | 'called' | 'attending';
  status: 'Confirmed' | 'Completed' | 'Cancelled';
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
  queueStatus: 'reception' | 'waiting' | 'called' | 'attending';
  createdAt: string;
  visitCount: number;
}

interface Medicine {
  _id: string;
  medicineName: string;
  dosage: number | string;
  frequency: number | string;
  duration: number | string;
  instructions: string;
  source: 'inventory' | 'other';
  inventoryItemId: string | null;
  quantityToDispense: number | null;
  inventoryUnit: string;
  unitPrice: number;
  lineTotal: number;
  discountPercent: number;
  createdAt: string;
}

interface PreviousMedicine extends Medicine {
  visitDate: string;
  department: string;
}

interface InventoryOption {
  id: string;
  name: string;
  quantity: number;
  unit: string;
  sellingPrice: number;
  expiryDate?: string;
  category: string;
}

interface MedicineFormData {
  medicineName: string;
  source: 'inventory' | 'other';
  inventoryItemId: string;
  quantityToDispense: string;
  discountPercent: string;
  dosage: string;
  frequency: string;
  duration: string;
  instructions: string;
}

const appointmentResultsCache = new Map<string, Patient[]>();
const receptionistRegistrationsCache = new Map<string, ReceptionistAddedPatient[]>();

function readClientCache<T>(cache: Map<string, T>, key: string | null) {
  return typeof window !== 'undefined' && key ? cache.get(key) : undefined;
}

const categories = ['All', ...DEPARTMENTS.map(department => department.label)];

function emptyMedicineForm(): MedicineFormData {
  return {
    medicineName: '',
    source: 'inventory',
    inventoryItemId: '',
    quantityToDispense: '',
    discountPercent: '0',
    dosage: '',
    frequency: '',
    duration: '',
    instructions: '',
  };
}

function isMedicine(value: unknown): value is Medicine {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const medicine = value as Record<string, unknown>;
  return ['_id', 'medicineName', 'instructions', 'createdAt']
    .every(field => typeof medicine[field] === 'string') &&
    ['dosage', 'frequency', 'duration']
      .every(field => typeof medicine[field] === 'number' || typeof medicine[field] === 'string') &&
    (medicine.source === 'inventory' || medicine.source === 'other') &&
    (typeof medicine.inventoryItemId === 'string' || medicine.inventoryItemId === null) &&
    (typeof medicine.quantityToDispense === 'number' || medicine.quantityToDispense === null) &&
    typeof medicine.inventoryUnit === 'string' &&
    typeof medicine.unitPrice === 'number' &&
    typeof medicine.lineTotal === 'number' &&
    typeof medicine.discountPercent === 'number';
}

function isPreviousMedicine(value: unknown): value is PreviousMedicine {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const medicine = value as Record<string, unknown>;
  return isMedicine(value) &&
    typeof medicine.visitDate === 'string' &&
    typeof medicine.department === 'string';
}

function isInventoryOption(value: unknown): value is InventoryOption {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const item = value as Record<string, unknown>;
  return typeof item.id === 'string' &&
    typeof item.name === 'string' &&
    typeof item.quantity === 'number' &&
    typeof item.unit === 'string' &&
    typeof item.sellingPrice === 'number' &&
    typeof item.category === 'string';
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
    queueStatus: a.queueStatus,
    createdAt: a.createdAt,
    visitCount: 1,
  };
}

function patientIdentity(patient: Pick<Patient, 'id' | 'phoneNumber' | 'patientCode'>) {
  const normalizedPhone = normalizePatientPhoneNumber(patient.phoneNumber);
  return normalizedPhone || patient.patientCode || patient.id;
}

function groupPatientRecords(records: Patient[]) {
  const sortedRecords = [...records].sort((first, second) =>
    Date.parse(second.createdAt) - Date.parse(first.createdAt)
  );
  const groupedRecords = new Map<string, Patient[]>();
  for (const record of sortedRecords) {
    const identity = patientIdentity(record);
    const visits = groupedRecords.get(identity) ?? [];
    visits.push(record);
    groupedRecords.set(identity, visits);
  }

  const profileFields = [
    'photoUrl',
    'patientCode',
    'history',
    'sex',
    'age',
    'knownCaseOf',
    'sensitiveTo',
    'pastPersonalHistory',
  ] as const;

  return Array.from(groupedRecords.values(), visits => {
    const patient = { ...visits[0] };
    patient.visitCount = visits.length;
    for (const field of profileFields) {
      if (!patient[field]?.trim()) {
        patient[field] = visits.find(visit => visit[field]?.trim())?.[field] ?? '';
      }
    }
    return patient;
  });
}

function isReceptionistAddedPatient(value: unknown): value is ReceptionistAddedPatient {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const patient = value as Record<string, unknown>;
  return ['_id', 'patientName', 'phoneNumber', 'patientCode', 'department', 'preferredDate', 'preferredTime', 'createdAt']
    .every(field => typeof patient[field] === 'string') &&
    ['reception', 'waiting', 'called', 'attending'].includes(String(patient.queueStatus)) &&
    ['Confirmed', 'Completed', 'Cancelled'].includes(String(patient.status));
}

function getLocalDate(date: Date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

interface PatientAppointmentRowsProps {
  patients: Patient[];
  updatingPatientId: string | null;
  deletingPatientId: string | null;
  showProcessingStatus?: boolean;
  showBillingAction?: boolean;
  deleteAction?: 'appointment' | 'patient';
  onUpdateProcessingStatus: (patientId: string, status: 'pending' | 'attended') => void;
  onOpenMedicineManager: (patient: Patient) => void;
  onRequestDelete: (patient: Patient, action: 'appointment' | 'patient') => void;
}

function PatientAppointmentRows({
  patients,
  updatingPatientId,
  deletingPatientId,
  showProcessingStatus = true,
  showBillingAction = false,
  deleteAction = 'appointment',
  onUpdateProcessingStatus,
  onOpenMedicineManager,
  onRequestDelete,
}: PatientAppointmentRowsProps) {
  return (
    <tbody className="divide-y divide-slate-100">
      {patients.map(p => (
        <tr key={p.id} className="transition hover:bg-slate-50/60">
          <td className="px-4 py-3">
            <div className="flex items-center gap-2.5">
              <PatientPhotoViewer patientId={p.id} patientName={p.name} className="rounded-full">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-indigo-50 text-xs font-semibold text-indigo-600 ring-1 ring-indigo-600/10">
                  {p.photoUrl ? (
                    <Image
                      src={p.photoUrl}
                      alt=""
                      width={32}
                      height={32}
                      unoptimized
                      className="h-8 w-8 rounded-full object-cover"
                    />
                  ) : (
                    p.name.split(' ').map(n => n[0]).join('').slice(0, 2)
                  )}
                </span>
              </PatientPhotoViewer>
              <span className="min-w-0">
                <span className="block truncate font-medium text-slate-900">{p.name}</span>
                {p.visitCount > 1 && (
                  <span className="block text-[10px] text-slate-500">{p.visitCount} visits</span>
                )}
              </span>
            </div>
          </td>
          <td className="whitespace-nowrap px-4 py-3 text-slate-600">{p.phoneNumber || '—'}</td>
          <td className="px-4 py-3 text-slate-600">{p.patientCode || '—'}</td>
          <td className="px-4 py-3 text-slate-600">{p.category || '—'}</td>
          {showProcessingStatus && <td className="px-4 py-3">
            <div className="relative inline-flex">
              <select
                aria-label={`Processing status for ${p.name}`}
                value={p.status}
                disabled={!!updatingPatientId}
                onChange={event => {
                  if (event.target.value === 'pending' || event.target.value === 'attended') {
                    onUpdateProcessingStatus(p.id, event.target.value);
                  }
                }}
                className={`w-28 appearance-none rounded-full border py-2.5 pl-3 pr-7 text-sm font-semibold shadow-sm outline-none transition focus:ring-4 disabled:cursor-wait disabled:opacity-70 ${
                  p.status === 'attended'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800 focus:border-emerald-400 focus:ring-emerald-500/10'
                    : 'border-amber-200 bg-amber-50 text-amber-800 focus:border-amber-400 focus:ring-amber-500/10'
                }`}
              >
                <option value="pending">Pending</option>
                <option value="attended">Attended</option>
              </select>
              {updatingPatientId === p.id ? (
                <Loader2 className="pointer-events-none absolute right-2 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-slate-500" />
              ) : (
                <ChevronDown className="pointer-events-none absolute right-2 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
              )}
            </div>
          </td>}
          <td className="px-4 py-3 text-center">
            <div className="inline-flex items-center gap-1">
              {showBillingAction && (p.status === 'attended' ? (
                <Link
                  href={`/billing?appointmentId=${encodeURIComponent(p.id)}`}
                  aria-label={`Prepare bill for ${p.name}`}
                  title="Prepare bill"
                  className="group relative inline-flex items-center justify-center rounded-lg p-2 text-slate-400 transition hover:bg-emerald-50 hover:text-emerald-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                >
                  <ReceiptText className="h-4 w-4" />
                </Link>
              ) : (
                <button
                  type="button"
                  aria-label={`Billing available after ${p.name}'s appointment is completed`}
                  title="Available after appointment completion"
                  disabled
                  className="inline-flex items-center justify-center rounded-lg p-2 text-slate-300"
                >
                  <ReceiptText className="h-4 w-4" />
                </button>
              ))}
              <Link href={`/patients/${encodeURIComponent(p.id)}`}
                aria-label={`View ${p.name} details`}
                className="group relative inline-flex items-center justify-center rounded-lg p-2 text-slate-400 transition hover:bg-indigo-50 hover:text-indigo-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500">
                <Eye className="h-4 w-4" />
                <span role="tooltip" className="pointer-events-none absolute bottom-full left-1/2 z-20 mb-2 -translate-x-1/2 translate-y-1 whitespace-nowrap rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-white opacity-0 shadow-lg transition duration-150 ease-out group-hover:translate-y-0 group-hover:opacity-100 group-focus-visible:translate-y-0 group-focus-visible:opacity-100">
                  View patient
                </span>
              </Link>
              <button type="button" aria-label={`Add medicine for ${p.name}`}
                disabled={p.queueStatus === 'reception' || p.queueStatus === 'waiting'}
                onClick={() => onOpenMedicineManager(p)}
                className="group relative inline-flex items-center justify-center rounded-lg p-2 text-slate-400 transition hover:bg-indigo-50 hover:text-indigo-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 disabled:cursor-not-allowed disabled:opacity-40">
                <Pill className="h-4 w-4" />
                <span role="tooltip" className="pointer-events-none absolute bottom-full left-1/2 z-20 mb-2 -translate-x-1/2 translate-y-1 whitespace-nowrap rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-white opacity-0 shadow-lg transition duration-150 ease-out group-hover:translate-y-0 group-hover:opacity-100 group-focus-visible:translate-y-0 group-focus-visible:opacity-100">
                  {p.queueStatus === 'reception' || p.queueStatus === 'waiting'
                    ? 'Available after reception sends the patient to the doctor'
                    : 'Add medicine'}
                </span>
              </button>
              <button type="button" aria-label={`Delete ${deleteAction} ${p.name}`}
                disabled={deletingPatientId === p.id}
                onClick={() => onRequestDelete(p, deleteAction)}
                className="group relative inline-flex items-center justify-center rounded-lg p-2 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 disabled:opacity-50">
                {deletingPatientId === p.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                <span role="tooltip" className="pointer-events-none absolute bottom-full left-1/2 z-20 mb-2 -translate-x-1/2 translate-y-1 whitespace-nowrap rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-white opacity-0 shadow-lg transition duration-150 ease-out group-hover:translate-y-0 group-hover:opacity-100 group-focus-visible:translate-y-0 group-focus-visible:opacity-100">
                  {deleteAction === 'appointment' ? 'Delete appointment' : 'Delete patient'}
                </span>
              </button>
            </div>
          </td>
        </tr>
      ))}
    </tbody>
  );
}

export default function PatientManagementPage({
  view,
}: {
  view: 'appointments' | 'patients';
}) {
  const user = useContext(AuthContext);
  const cacheKey = user ? `${user.role}:${user.username}:${view}` : null;
  const receptionistCacheKey = user && view === 'appointments'
    ? `${user.role}:${user.username}:${getLocalDate()}`
    : null;
  const [activeCategory, setActiveCategory] = useState('All');
  const [patients, setPatients] = useState<Patient[]>([]);
  const [receptionistAddedPatients, setReceptionistAddedPatients] = useState<ReceptionistAddedPatient[]>([]);
  const [isClientCacheReady, setIsClientCacheReady] = useState(false);
  const [isLoadingReceptionistAddedPatients, setIsLoadingReceptionistAddedPatients] = useState(true);
  const [receptionistAddedPatientsError, setReceptionistAddedPatientsError] = useState('');
  const [requestingPatientId, setRequestingPatientId] = useState<string | null>(null);
  const [callPatientError, setCallPatientError] = useState('');
  const [patientRefreshKey, setPatientRefreshKey] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<'all' | 'attended' | 'pending'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [patientNumberQuery, setPatientNumberQuery] = useState('');
  const [selectedAppointmentDate, setSelectedAppointmentDate] = useState(() => getLocalDate());
  const [appointmentDateFilter, setAppointmentDateFilter] = useState('');
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [calendarMonth, setCalendarMonth] = useState(() => {
    const today = new Date();
    return new Date(today.getFullYear(), today.getMonth(), 1);
  });
  const [showFilterDropdown, setShowFilterDropdown] = useState(false);
  const [showAddPatient, setShowAddPatient] = useState(false);
  const [updatingPatientId, setUpdatingPatientId] = useState<string | null>(null);
  const [processingError, setProcessingError] = useState<string | null>(null);
  const [deletingPatientId, setDeletingPatientId] = useState<string | null>(null);
  const [patientToDelete, setPatientToDelete] = useState<Patient | null>(null);
  const [deleteAction, setDeleteAction] = useState<'appointment' | 'patient'>('appointment');
  const [deleteError, setDeleteError] = useState('');
  const [deletePassword, setDeletePassword] = useState('');
  const [medicinePatient, setMedicinePatient] = useState<Patient | null>(null);
  const [medicines, setMedicines] = useState<Medicine[]>([]);
  const [previousMedicines, setPreviousMedicines] = useState<PreviousMedicine[]>([]);
  const [editingMedicine, setEditingMedicine] = useState<Medicine | null>(null);
  const [inventoryItems, setInventoryItems] = useState<InventoryOption[]>([]);
  const [medicineForm, setMedicineForm] = useState<MedicineFormData>(emptyMedicineForm);
  const [quantityCustomized, setQuantityCustomized] = useState(false);
  const [medicineLoadError, setMedicineLoadError] = useState('');
  const [medicineFormError, setMedicineFormError] = useState('');
  const [showAllMedicineHistory, setShowAllMedicineHistory] = useState(false);
  const [isLoadingMedicines, setIsLoadingMedicines] = useState(false);
  const [isLoadingInventory, setIsLoadingInventory] = useState(false);
  const [isSavingMedicine, setIsSavingMedicine] = useState(false);
  const medicineRequestId = useRef(0);
  const datePickerRef = useRef<HTMLDivElement>(null);
  const medicineHistoryRef = useRef<HTMLElement>(null);
  const refreshPatientsAfterRelease = useCallback(() => {
    setPatientRefreshKey(current => current + 1);
  }, []);

  useEffect(() => {
    const cachedPatients = readClientCache(appointmentResultsCache, cacheKey);
    const cachedReceptionistRegistrations = readClientCache(
      receptionistRegistrationsCache,
      receptionistCacheKey
    );
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      if (cachedPatients !== undefined) {
        setPatients(cachedPatients);
        setIsLoading(false);
      }
      if (cachedReceptionistRegistrations !== undefined) {
        setReceptionistAddedPatients(cachedReceptionistRegistrations);
        setIsLoadingReceptionistAddedPatients(false);
      }
      setIsClientCacheReady(true);
    });
    return () => {
      active = false;
    };
  }, [cacheKey, receptionistCacheKey]);

  useEffect(() => {
    if (isClientCacheReady && cacheKey) appointmentResultsCache.set(cacheKey, patients);
  }, [cacheKey, isClientCacheReady, patients]);

  useEffect(() => {
    if (isClientCacheReady && receptionistCacheKey) {
      receptionistRegistrationsCache.set(receptionistCacheKey, receptionistAddedPatients);
    }
  }, [isClientCacheReady, receptionistCacheKey, receptionistAddedPatients]);

  useEffect(() => {
    if (!showDatePicker) return;

    const handlePointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && !datePickerRef.current?.contains(event.target)) {
        setShowDatePicker(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setShowDatePicker(false);
    };

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [showDatePicker]);

  useEffect(() => {
    if (showAllMedicineHistory) {
      medicineHistoryRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [showAllMedicineHistory]);

  useEffect(() => {
    let cancelled = false;
    let retryTimer: number | undefined;
    let requestTimeout: number | undefined;
    let controller: AbortController | null = null;
    let consecutiveFailures = 0;

    async function loadPatients() {
      controller = new AbortController();
      let shouldRetry = false;
      let timedOut = false;
      try {
        requestTimeout = window.setTimeout(() => {
          timedOut = true;
          controller?.abort();
        }, 15000);
        const appointmentsUrl = view === 'patients'
          ? '/api/appointments?includeArchived=true'
          : '/api/appointments';
        const res = await fetchWithAuthRefresh(appointmentsUrl, {
          cache: 'no-store',
          signal: controller.signal,
        });
        if (res.status === 401 || res.status === 403) {
          if (!cancelled) setError('Your session has expired. Please sign in again.');
          return;
        }
        if (!res.ok) {
          throw new Error(`Could not load patients (server returned ${res.status}).`);
        }
        const data: Appointment[] = await res.json();
        if (!cancelled) {
          setPatients(data.map(toPatient));
          setError(null);
        }
        consecutiveFailures = 0;
      } catch (err) {
        if (cancelled || (err instanceof DOMException && err.name === 'AbortError' && !timedOut)) return;
        consecutiveFailures += 1;
        shouldRetry = true;
        setError(
          timedOut
            ? 'Loading appointments timed out. Retrying...'
            : err instanceof TypeError
            ? 'Could not reach the clinic server. Check that the app is running and your connection is available.'
            : err instanceof Error
              ? err.message
              : 'Could not load patients. Please try again.'
        );
      } finally {
        if (requestTimeout !== undefined) window.clearTimeout(requestTimeout);
        if (!cancelled) setIsLoading(false);
        if (!cancelled && shouldRetry) {
          const retryDelay = Math.min(6000 * 2 ** Math.min(consecutiveFailures - 1, 4), 60000);
          retryTimer = window.setTimeout(() => void loadPatients(), retryDelay);
        }
      }
    }

    void loadPatients();
    return () => {
      cancelled = true;
      if (retryTimer !== undefined) window.clearTimeout(retryTimer);
      if (requestTimeout !== undefined) window.clearTimeout(requestTimeout);
      controller?.abort();
    };
  }, [patientRefreshKey, view]);

  useEffect(() => {
    if (view !== 'appointments') return;

    let active = true;
    let controller: AbortController | null = null;

    async function loadReceptionistAddedPatients() {
      controller?.abort();
      const requestController = new AbortController();
      controller = requestController;
      const now = new Date();
      const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
      const params = new URLSearchParams({
        receptionistAddedFrom: start.toISOString(),
        receptionistAddedUntil: end.toISOString(),
      });

      let timedOut = false;
      const requestTimeout = window.setTimeout(() => {
        timedOut = true;
        requestController.abort();
      }, 15000);
      try {
        const response = await fetchWithAuthRefresh(`/api/appointments?${params}`, {
          cache: 'no-store',
          signal: requestController.signal,
        });
        const result: unknown = await response.json();
        if (!response.ok) {
          const message = result && typeof result === 'object' && 'error' in result
            ? result.error
            : 'Could not load receptionist registrations.';
          throw new Error(typeof message === 'string' ? message : 'Could not load receptionist registrations.');
        }
        if (!Array.isArray(result) || !result.every(isReceptionistAddedPatient)) {
          throw new Error('Received an invalid receptionist registrations response.');
        }
        if (active) {
          setReceptionistAddedPatients(result);
          setReceptionistAddedPatientsError('');
        }
      } catch (loadError) {
        if (!active || (
          loadError instanceof DOMException &&
          loadError.name === 'AbortError' &&
          !timedOut
        )) return;
        console.error(loadError);
        setReceptionistAddedPatientsError(
          timedOut
            ? 'Loading today’s registrations timed out. They will be retried shortly.'
            : loadError instanceof Error
              ? loadError.message
              : 'Could not load receptionist registrations.'
        );
      } finally {
        window.clearTimeout(requestTimeout);
        if (active && controller === requestController) {
          setIsLoadingReceptionistAddedPatients(false);
        }
      }
    }

    void loadReceptionistAddedPatients();
    const refreshInterval = window.setInterval(() => void loadReceptionistAddedPatients(), 30000);
    return () => {
      active = false;
      window.clearInterval(refreshInterval);
      controller?.abort();
    };
  }, [patientRefreshKey, view]);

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

  async function updateProcessingStatus(patientId: string, status: Patient['status']) {
    const patient = patients.find(item => item.id === patientId);
    if (!patient || patient.status === status || updatingPatientId) return;

    setUpdatingPatientId(patientId);
    setProcessingError(null);
    try {
      const response = await fetch(`/api/appointments/${encodeURIComponent(patientId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: status === 'attended' ? 'Completed' : 'Confirmed' }),
      });
      const result: unknown = await response.json();
      if (!response.ok) {
        const message = result && typeof result === 'object' &&
          'error' in result && typeof result.error === 'string'
          ? result.error
          : 'Could not update processing status. Please try again.';
        throw new Error(message);
      }

      setPatients(current => current.map(item =>
        item.id === patientId ? { ...item, status } : item
      ));
    } catch (updateError) {
      setProcessingError(
        updateError instanceof Error
          ? updateError.message
          : 'Could not update processing status. Please try again.'
      );
    } finally {
      setUpdatingPatientId(null);
    }
  }

  async function requestReceptionistPatient(patientId: string) {
    if (requestingPatientId) return;

    setRequestingPatientId(patientId);
    setCallPatientError('');
    try {
      const response = await fetchWithAuthRefresh('/api/appointments/queue', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'call-next', patientId }),
      });
      const result: unknown = await response.json();
      if (!response.ok) {
        const message = result && typeof result === 'object' && 'error' in result
          ? result.error
          : 'Could not request this patient.';
        throw new Error(typeof message === 'string' ? message : 'Could not request this patient.');
      }
      setReceptionistAddedPatients(current => current.map(patient =>
        patient._id === patientId ? { ...patient, queueStatus: 'waiting' } : patient
      ));
    } catch (requestError) {
      setCallPatientError(
        requestError instanceof Error ? requestError.message : 'Could not request this patient.'
      );
    } finally {
      setRequestingPatientId(null);
    }
  }

  async function confirmDeletePatient() {
    if (!patientToDelete) return;
    if (deleteAction === 'patient' && !deletePassword) {
      setDeleteError('Enter your password to permanently delete this patient.');
      return;
    }
    const patient = patientToDelete;
    setDeleteError(''); setDeletingPatientId(patient.id);
    try {
      const deleteEndpoint = deleteAction === 'appointment'
        ? `/api/appointments/${encodeURIComponent(patient.id)}?preservePatient=true`
        : `/api/appointments/${encodeURIComponent(patient.id)}?permanent=true`;
      const response = await fetchWithAuthRefresh(deleteEndpoint, {
        method: 'DELETE',
        ...(deleteAction === 'patient'
          ? {
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ password: deletePassword }),
            }
          : {}),
      });
      if (!response.ok) {
        const result: unknown = await response.json();
        const message = result && typeof result === 'object' && 'error' in result
          ? result.error
          : 'Could not complete this deletion. Please try again.';
        throw new Error(typeof message === 'string' ? message : 'Could not complete this deletion. Please try again.');
      }
      setPatients(cur => cur.filter(e => deleteAction === 'patient'
        ? patientIdentity(e) !== patientIdentity(patient)
        : e.id !== patient.id
      ));
      setReceptionistAddedPatients(current => current.filter(e => e._id !== patient.id));
      setPatientToDelete(null);
      setDeletePassword('');
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'Could not delete this patient. Please try again.');
    } finally { setDeletingPatientId(null); }
  }

  function openMedicineManager(patient: Patient) {
    const requestId = ++medicineRequestId.current;
    setMedicinePatient(patient);
    setMedicines([]);
    setPreviousMedicines([]);
    setShowAllMedicineHistory(false);
    setEditingMedicine(null);
    setMedicineForm(emptyMedicineForm());
    setQuantityCustomized(false);
    setMedicineLoadError('');
    setMedicineFormError('');
    setIsLoadingMedicines(true);
    setIsLoadingInventory(true);
    setInventoryItems([]);

    async function loadMedicines() {
      try {
        const response = await fetch(`/api/appointments/${encodeURIComponent(patient.id)}/medicines?includePrevious=true`, {
          cache: 'no-store',
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error ?? 'Could not load medicines.');
        if (!result || typeof result !== 'object' ||
          !('currentMedicines' in result) || !Array.isArray(result.currentMedicines) ||
          !result.currentMedicines.every(isMedicine) ||
          !('previousMedicines' in result) || !Array.isArray(result.previousMedicines) ||
          !result.previousMedicines.every(isPreviousMedicine)) {
          throw new Error('Received an invalid medicines response.');
        }
        if (requestId === medicineRequestId.current) {
          setMedicines(result.currentMedicines);
          setPreviousMedicines(result.previousMedicines);
        }
      } catch (loadError) {
        if (requestId === medicineRequestId.current) {
          setMedicineLoadError(loadError instanceof Error ? loadError.message : 'Could not load medicines.');
        }
      } finally {
        if (requestId === medicineRequestId.current) setIsLoadingMedicines(false);
      }
    }

    async function loadInventory() {
      try {
        const response = await fetch('/api/inventory', { cache: 'no-store' });
        const result: unknown = await response.json();
        if (!response.ok) {
          const message = result && typeof result === 'object' && 'error' in result
            ? result.error
            : 'Could not load clinic inventory.';
          throw new Error(typeof message === 'string' ? message : 'Could not load clinic inventory.');
        }
        if (!Array.isArray(result) || !result.every(isInventoryOption)) {
          throw new Error('Received an invalid inventory response.');
        }
        if (requestId === medicineRequestId.current) {
          setInventoryItems(result.filter(item => item.category === 'Medications'));
        }
      } catch (loadError) {
        if (requestId === medicineRequestId.current) {
          setMedicineFormError(loadError instanceof Error ? loadError.message : 'Could not load clinic inventory.');
        }
      } finally {
        if (requestId === medicineRequestId.current) setIsLoadingInventory(false);
      }
    }

    void loadMedicines();
    void loadInventory();
  }

  function closeMedicineManager() {
    if (isSavingMedicine) return;
    medicineRequestId.current += 1;
    setMedicinePatient(null);
    setEditingMedicine(null);
    setShowAllMedicineHistory(false);
    setMedicineLoadError('');
    setMedicineFormError('');
  }

  function editSavedMedicine(medicine: Medicine) {
    setEditingMedicine(medicine);
    const suggestedQuantity = calculateQuantityToDispense(
      Number(medicine.dosage),
      Number(medicine.frequency),
      Number(medicine.duration)
    );
    setQuantityCustomized(
      medicine.source === 'inventory' &&
      medicine.quantityToDispense !== suggestedQuantity
    );
    setMedicineForm({
      medicineName: medicine.medicineName,
      source: medicine.source,
      inventoryItemId: medicine.inventoryItemId ?? '',
      quantityToDispense: medicine.quantityToDispense?.toString() ?? '',
      discountPercent: String(medicine.discountPercent ?? 0),
      dosage: Number.isFinite(Number(medicine.dosage)) ? String(medicine.dosage) : '',
      frequency: Number.isFinite(Number(medicine.frequency)) ? String(medicine.frequency) : '',
      duration: Number.isFinite(Number(medicine.duration)) ? String(medicine.duration) : '',
      instructions: medicine.instructions,
    });
    setMedicineFormError('');
  }

  function cancelMedicineEdit() {
    setEditingMedicine(null);
    setMedicineForm(emptyMedicineForm());
    setQuantityCustomized(false);
    setMedicineFormError('');
  }

  function updatePrescriptionNumber(field: 'dosage' | 'frequency' | 'duration', value: string) {
    setMedicineForm(current => {
      const updated = { ...current, [field]: value };
      if (!quantityCustomized) {
        updated.quantityToDispense = calculateQuantityToDispense(
          Number(updated.dosage),
          Number(updated.frequency),
          Number(updated.duration)
        )?.toString() ?? '';
      }
      return updated;
    });
  }

  async function handleAddMedicine(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!medicinePatient) return;

    setMedicineFormError('');
    const selectedItem = inventoryItems.find(item => item.id === medicineForm.inventoryItemId);
    const quantity = Number(medicineForm.quantityToDispense);
    const alreadyDispensed = editingMedicine?.source === 'inventory' &&
      editingMedicine.inventoryItemId === selectedItem?.id
      ? editingMedicine.quantityToDispense ?? 0
      : 0;
    if (medicineForm.source === 'inventory' &&
      (!selectedItem || !Number.isInteger(quantity) || quantity < 1)) {
      setMedicineFormError('Select an inventory medicine and enter a whole-number quantity to dispense.');
      return;
    }
    if (medicineForm.source === 'inventory' && selectedItem && quantity > selectedItem.quantity + alreadyDispensed) {
      setMedicineFormError(`Only ${selectedItem.quantity + alreadyDispensed} ${selectedItem.unit} available for this prescription. Reduce the quantity or choose “Other”.`);
      return;
    }
    if (medicineForm.source === 'other' && !medicineForm.medicineName.trim()) {
      setMedicineFormError('Medicine name is required.');
      return;
    }
    setIsSavingMedicine(true);
    try {
      const medicineUrl = `/api/appointments/${encodeURIComponent(medicinePatient.id)}/medicines`;
      const response = await fetch(
        editingMedicine
          ? `${medicineUrl}/${encodeURIComponent(editingMedicine._id)}`
          : medicineUrl,
        {
          method: editingMedicine ? 'PATCH' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...medicineForm,
            medicineName: medicineForm.source === 'inventory' ? selectedItem?.name : medicineForm.medicineName,
            inventoryItemId: medicineForm.source === 'inventory' ? medicineForm.inventoryItemId : '',
            quantityToDispense: medicineForm.source === 'inventory'
              ? quantityCustomized ? quantity : undefined
              : null,
            discountPercent: Number(medicineForm.discountPercent),
            dosage: Number(medicineForm.dosage),
            frequency: Number(medicineForm.frequency),
            duration: Number(medicineForm.duration),
          }),
        }
      );
      const result: unknown = await response.json();
      if (!response.ok) {
        const message = result && typeof result === 'object' && 'error' in result
          ? result.error
          : 'Could not save medicine.';
        throw new Error(typeof message === 'string' ? message : 'Could not save medicine.');
      }
      if (!isMedicine(result)) throw new Error('Received an invalid medicine response.');

      setMedicines(current => editingMedicine
        ? current.map(medicine => medicine._id === result._id ? result : medicine)
        : [result, ...current]);
      if (medicineForm.source === 'inventory' && selectedItem) {
        setInventoryItems(current => current.map(item => {
          let stockChange = 0;
          if (editingMedicine?.source === 'inventory' && editingMedicine.inventoryItemId === item.id) {
            stockChange += editingMedicine.quantityToDispense ?? 0;
          }
          if (selectedItem.id === item.id) stockChange -= quantity;
          return stockChange === 0 ? item : { ...item, quantity: item.quantity + stockChange };
        }));
      } else if (editingMedicine?.source === 'inventory' && editingMedicine.inventoryItemId) {
        setInventoryItems(current => current.map(item => item.id === editingMedicine.inventoryItemId
          ? { ...item, quantity: item.quantity + (editingMedicine.quantityToDispense ?? 0) }
          : item));
      }
      setEditingMedicine(null);
      setMedicineForm(emptyMedicineForm());
      setQuantityCustomized(false);
    } catch (saveError) {
      setMedicineFormError(
        saveError instanceof Error ? saveError.message : 'Could not save medicine.'
      );
    } finally {
      setIsSavingMedicine(false);
    }
  }

  const patientCards = groupPatientRecords(patients);
  const filteredPatients = patientCards.filter(p => {
    const q = searchQuery.toLowerCase();
    const identifierQuery = patientNumberQuery.trim().toLowerCase();
    const numberQuery = identifierQuery.replace(/\D/g, '');
    const matchesStatus = statusFilter === 'all' || p.status === statusFilter;
    const matchesCategory = activeCategory === 'All' || p.category === activeCategory;
    const matchesSearch = p.name.toLowerCase().includes(q) || p.service.toLowerCase().includes(q) || p.category.toLowerCase().includes(q);
    const matchesDate = !appointmentDateFilter || p.date === appointmentDateFilter;
    const matchesPatientNumber = !identifierQuery ||
      p.patientCode.toLowerCase().includes(identifierQuery) ||
      (numberQuery.length > 0 && p.phoneNumber.replace(/\D/g, '').includes(numberQuery));
    return matchesStatus && matchesCategory && matchesSearch && matchesPatientNumber && matchesDate;
  });

  const selectedDayPatients = patients
    .filter(p => p.date === selectedAppointmentDate && (activeCategory === 'All' || p.category === activeCategory))
    .sort((first, second) => first.time.localeCompare(second.time));
  const isSelectedDayToday = selectedAppointmentDate === getLocalDate();

  const calendarYear = calendarMonth.getFullYear();
  const calendarMonthIndex = calendarMonth.getMonth();
  const calendarMonthStartDay = new Date(calendarYear, calendarMonthIndex, 1).getDay();
  const daysInCalendarMonth = new Date(calendarYear, calendarMonthIndex + 1, 0).getDate();
  const calendarDays = Array.from({ length: 42 }, (_, index) => {
    const day = index - calendarMonthStartDay + 1;
    return day > 0 && day <= daysInCalendarMonth ? day : null;
  });
  const formattedAppointmentDate = appointmentDateFilter
    ? new Date(`${appointmentDateFilter}T00:00:00`).toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      })
    : 'No date selected';

  function toggleDatePicker() {
    if (showDatePicker) {
      setShowDatePicker(false);
      return;
    }

    const selectedDate = appointmentDateFilter
      ? new Date(`${appointmentDateFilter}T00:00:00`)
      : new Date();
    setCalendarMonth(new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1));
    setShowDatePicker(true);
  }

  const totalAppointments = patients.length;
  const totalPatients = patientCards.length;
  const statusRecords = view === 'appointments' ? patients : patientCards;
  const attendedCount = statusRecords.filter(p => p.status === 'attended').length;
  const pendingCount = statusRecords.filter(p => p.status === 'pending').length;

  const kpis = [
    { label: view === 'appointments' ? 'Total Appointments' : 'Total Patients', value: view === 'appointments' ? totalAppointments : totalPatients, icon: Users, tint: 'bg-indigo-50 text-indigo-600 ring-indigo-600/10' },
    { label: 'Attended', value: attendedCount, icon: CheckCircle, tint: 'bg-emerald-50 text-emerald-600 ring-emerald-600/10' },
    { label: 'Pending', value: pendingCount, icon: Clock, tint: 'bg-amber-50 text-amber-600 ring-amber-600/10' },
  ];

  return (
    <div className="mx-auto max-w-7xl p-4 sm:p-6 lg:p-8">
      {/* Header */}
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl lg:text-3xl font-semibold tracking-tight text-slate-900">
            {view === 'appointments' ? 'Appointments' : 'Patients'}
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            {view === 'appointments'
              ? 'Manage today’s appointments and the patient queue'
              : 'Search and manage patient records'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {view === 'appointments' && (
            <PatientQueue
              role="doctor"
              onPatientReleased={refreshPatientsAfterRelease}
            />
          )}
          <button type="button" onClick={() => setShowAddPatient(true)}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2">
            <Plus className="h-4 w-4" /> {view === 'appointments' ? 'Add Appointment' : 'Add Patient'}
          </button>
        </div>
      </div>

      {error && <div role="alert" className="mb-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{error}</div>}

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
            className="flex max-h-[calc(100dvh-2rem)] w-full max-w-6xl flex-col overflow-hidden rounded-2xl bg-slate-50 shadow-2xl"
          >
            <header className="z-10 flex shrink-0 items-center justify-between border-b border-slate-200 bg-white/95 px-5 py-4 backdrop-blur sm:px-7">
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

            <div className="grid min-h-0 flex-1 grid-cols-1 items-start gap-5 overflow-y-auto p-4 sm:p-6 lg:grid-cols-2 lg:grid-rows-[minmax(0,1fr)] lg:items-stretch">
              <section className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200/70 sm:p-5 lg:min-h-0 lg:overflow-y-auto">
                <div className="mb-4 flex items-center gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 ring-1 ring-indigo-600/10">
                    <Pill className="h-5 w-5" />
                  </span>
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">
                      {editingMedicine ? 'Edit medicine' : 'Add medicine'}
                    </h3>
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
                    <MedicineSourceSelect
                      value={medicineForm.source}
                      onChange={source => {
                        setMedicineForm(current => ({
                          ...current,
                          source,
                          medicineName: '',
                          inventoryItemId: '',
                          quantityToDispense: '',
                        }));
                        setQuantityCustomized(false);
                        setMedicineFormError('');
                      }}
                    />
                    {medicineForm.source === 'inventory' ? (
                      <>
                        <MedicineInventorySearch
                          items={inventoryItems}
                          value={medicineForm.medicineName}
                          selectedItemId={medicineForm.inventoryItemId}
                          isLoading={isLoadingInventory}
                          onSearchChange={value => {
                            setMedicineForm(current => ({
                              ...current,
                              medicineName: value,
                              inventoryItemId: '',
                              quantityToDispense: '',
                            }));
                            setQuantityCustomized(false);
                            setMedicineFormError('');
                          }}
                          onSelectItem={item => {
                            setMedicineForm(current => ({
                              ...current,
                              medicineName: item.name,
                              inventoryItemId: item.id,
                            }));
                            setQuantityCustomized(false);
                            setMedicineFormError('');
                          }}
                        />
                        {medicineForm.inventoryItemId && (
                          <>
                            <label className="text-sm font-medium text-slate-700">
                              Quantity to dispense *
                              <input
                                required
                                type="number"
                                min={1}
                                step={1}
                                value={medicineForm.quantityToDispense}
                                onChange={event => {
                                  setMedicineForm({ ...medicineForm, quantityToDispense: event.target.value });
                                  setQuantityCustomized(true);
                                }}
                                className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm text-slate-800 shadow-sm outline-none transition placeholder:text-slate-400 hover:border-indigo-200 focus:border-indigo-400 focus:ring-4 focus:ring-indigo-500/10"
                              />
                              <span className="mt-1 block text-xs font-normal text-slate-500">
                                Suggested: {calculateQuantityToDispense(
                                  Number(medicineForm.dosage),
                                  Number(medicineForm.frequency),
                                  Number(medicineForm.duration)
                                ) ?? 'Enter dosage, frequency, and duration'} (dosage × frequency × duration, rounded up)
                              </span>
                            </label>
                            <label className="text-sm font-medium text-slate-700">
                              Medicine discount (%)
                              <input
                                type="number"
                                min={0}
                                max={100}
                                step="0.01"
                                value={medicineForm.discountPercent}
                                onChange={event => setMedicineForm({ ...medicineForm, discountPercent: event.target.value })}
                                className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm text-slate-800 shadow-sm outline-none focus:border-indigo-400 focus:ring-4 focus:ring-indigo-500/10"
                              />
                            </label>
                          </>
                        )}
                      </>
                    ) : (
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
                    )}
                    <label className="text-sm font-medium text-slate-700">
                      Dosage *
                      <input
                        required
                        type="number"
                        min="0.01"
                        step="any"
                        value={medicineForm.dosage}
                        onChange={event => updatePrescriptionNumber('dosage', event.target.value)}
                        placeholder="Amount per dose"
                        className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-normal text-slate-800 outline-none transition focus:border-indigo-400 focus:ring-4 focus:ring-indigo-500/10"
                      />
                    </label>
                    <label className="text-sm font-medium text-slate-700">
                      Frequency *
                      <input
                        required
                        type="number"
                        min="0.01"
                        step="any"
                        value={medicineForm.frequency}
                        onChange={event => updatePrescriptionNumber('frequency', event.target.value)}
                        placeholder="Doses per day"
                        className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-normal text-slate-800 outline-none transition focus:border-indigo-400 focus:ring-4 focus:ring-indigo-500/10"
                      />
                    </label>
                    <label className="text-sm font-medium text-slate-700">
                      Duration (in days) *
                      <input
                        required
                        type="number"
                        min="0.01"
                        step="any"
                        value={medicineForm.duration}
                        onChange={event => updatePrescriptionNumber('duration', event.target.value)}
                        placeholder="Number of days"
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
                  <div className="sticky bottom-0 z-10 -mx-4 -mb-4 flex justify-end gap-2 border-t border-slate-200 bg-white/95 px-4 py-3 backdrop-blur sm:-mx-5 sm:-mb-5 sm:px-5">
                    {editingMedicine && (
                      <button
                        type="button"
                        disabled={isSavingMedicine}
                        onClick={cancelMedicineEdit}
                        className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60"
                      >
                        Cancel edit
                      </button>
                    )}
                    <button
                      type="submit"
                      disabled={isSavingMedicine}
                      className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {isSavingMedicine ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                      {isSavingMedicine ? 'Saving...' : editingMedicine ? 'Save changes' : 'Save medicine'}
                    </button>
                  </div>
                </form>
              </section>

              <section className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200/70 sm:p-5 lg:min-h-0 lg:overflow-y-auto">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">Medicine history</h3>
                    <p className="mt-0.5 text-xs text-slate-500">Prescriptions from this and earlier visits.</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      aria-expanded={showAllMedicineHistory}
                      aria-controls="all-medicine-history"
                      onClick={() => setShowAllMedicineHistory(current => !current)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      {showAllMedicineHistory ? 'Hide history' : 'View history'}
                    </button>
                    {!isLoadingMedicines && !medicineLoadError && (
                      <span className="rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700">
                        {medicines.length + previousMedicines.length}
                      </span>
                    )}
                  </div>
                </div>

                {isLoadingMedicines ? (
                  <div className="flex items-center justify-center gap-2 py-8 text-sm text-slate-500">
                    <Loader2 className="h-4 w-4 animate-spin" /> Loading medicines...
                  </div>
                ) : medicineLoadError ? (
                  <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
                    {medicineLoadError}
                  </div>
                ) : (
                  <div className="space-y-5">
                    <section>
                      <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-indigo-700">
                        Current medicine ({medicines.length})
                      </h4>
                      {medicines.length ? (
                        <div className="space-y-3">
                          {medicines.map(medicine => (
                            <article key={medicine._id} className="rounded-xl border border-slate-200 p-4">
                              <div className="flex items-start gap-3">
                                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
                                  <Pill className="h-4 w-4" />
                                </span>
                                <div className="min-w-0 flex-1">
                                  <h5 className="font-semibold text-slate-900">{medicine.medicineName}</h5>
                                  <p className="mt-0.5 text-xs font-medium text-indigo-700">
                                    {medicine.source === 'inventory'
                                      ? `Our inventory · ${medicine.quantityToDispense ?? 0} ${medicine.inventoryUnit} · ₹${medicine.lineTotal.toFixed(2)}${medicine.discountPercent > 0 ? ` · ${medicine.discountPercent}% discount` : ''}`
                                      : 'Other · not billed'}
                                  </p>
                                  <p className="mt-1 text-sm text-slate-600">
                                    {formatPrescriptionSchedule(medicine.dosage, medicine.frequency, medicine.duration)}
                                  </p>
                                  {medicine.instructions && (
                                    <p className="mt-2 whitespace-pre-wrap text-sm leading-5 text-slate-500">
                                      {medicine.instructions}
                                    </p>
                                  )}
                                </div>
                                <button
                                  type="button"
                                  onClick={() => editSavedMedicine(medicine)}
                                  aria-label={`Edit ${medicine.medicineName}`}
                                  className="inline-flex shrink-0 items-center justify-center rounded-lg p-2 text-indigo-600 transition hover:bg-indigo-50 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                                >
                                  <Pencil className="h-4 w-4" />
                                </button>
                              </div>
                            </article>
                          ))}
                        </div>
                      ) : (
                        <p className="rounded-xl border border-dashed border-indigo-100 bg-indigo-50/40 px-4 py-5 text-center text-xs text-slate-500">
                          No medicine has been prescribed during this visit yet.
                        </p>
                      )}
                    </section>

                    <section>
                      <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                        Previous medicine ({previousMedicines.length})
                      </h4>
                      {previousMedicines.length ? (
                        <div className="space-y-3">
                          {previousMedicines.map(medicine => (
                            <article key={medicine._id} className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                              <div className="flex items-start gap-3">
                                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-500">
                                  <Pill className="h-4 w-4" />
                                </span>
                                <div className="min-w-0 flex-1">
                                  <h5 className="font-semibold text-slate-900">{medicine.medicineName}</h5>
                                  <p className="mt-0.5 text-xs text-slate-500">
                                    {medicine.visitDate || 'Previous visit'}{medicine.department ? ` · ${medicine.department}` : ''}
                                  </p>
                                  <p className="mt-1 text-sm text-slate-600">
                                    {formatPrescriptionSchedule(medicine.dosage, medicine.frequency, medicine.duration)}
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
                        <p className="rounded-xl border border-dashed border-slate-200 px-4 py-5 text-center text-xs text-slate-500">
                          No previous medicine recorded.
                        </p>
                      )}
                    </section>
                  </div>
                )}
              </section>

              {showAllMedicineHistory && (
                <section
                  ref={medicineHistoryRef}
                  id="all-medicine-history"
                  aria-labelledby="all-medicine-history-title"
                  className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200/70 sm:p-5 lg:col-span-2"
                >
                  <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h3 id="all-medicine-history-title" className="text-sm font-semibold text-slate-900">
                        Recent medicine history
                      </h3>
                      <p className="mt-0.5 text-xs text-slate-500">
                        Latest prescriptions for {medicinePatient.name} from current and previous visits.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowAllMedicineHistory(false)}
                      className="rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                    >
                      Close history
                    </button>
                  </div>

                  {isLoadingMedicines ? (
                    <div className="flex items-center justify-center gap-2 py-6 text-sm text-slate-500">
                      <Loader2 className="h-4 w-4 animate-spin" /> Loading medicine history...
                    </div>
                  ) : medicineLoadError ? (
                    <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
                      {medicineLoadError}
                    </div>
                  ) : medicines.length || previousMedicines.length ? (
                    <div className="grid gap-3 md:grid-cols-2">
                      {medicines.map(medicine => (
                        <article key={`current-${medicine._id}`} className="rounded-xl border border-indigo-100 bg-indigo-50/40 p-4">
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <h4 className="font-semibold text-slate-900">{medicine.medicineName}</h4>
                            <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-semibold text-indigo-700">
                              Current visit
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-slate-500">
                            {medicinePatient.date || 'Current visit'}{medicinePatient.category ? ` · ${medicinePatient.category}` : ''}
                          </p>
                          <p className="mt-2 text-sm text-slate-700">
                            {formatPrescriptionSchedule(medicine.dosage, medicine.frequency, medicine.duration)}
                          </p>
                          <p className="mt-1 text-xs text-slate-500">
                            {medicine.source === 'inventory'
                              ? `Inventory · ${medicine.quantityToDispense ?? 0} ${medicine.inventoryUnit} · ₹${medicine.lineTotal.toFixed(2)}`
                              : 'Other · not billed'}
                          </p>
                          {medicine.instructions && (
                            <p className="mt-2 whitespace-pre-wrap text-xs leading-5 text-slate-600">
                              {medicine.instructions}
                            </p>
                          )}
                        </article>
                      ))}
                      {previousMedicines.map(medicine => (
                        <article key={`previous-${medicine._id}`} className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <h4 className="font-semibold text-slate-900">{medicine.medicineName}</h4>
                            <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                              Previous visit
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-slate-500">
                            {medicine.visitDate || 'Previous visit'}{medicine.department ? ` · ${medicine.department}` : ''}
                          </p>
                          <p className="mt-2 text-sm text-slate-700">
                            {formatPrescriptionSchedule(medicine.dosage, medicine.frequency, medicine.duration)}
                          </p>
                          <p className="mt-1 text-xs text-slate-500">
                            {medicine.source === 'inventory'
                              ? `Inventory · ${medicine.quantityToDispense ?? 0} ${medicine.inventoryUnit} · ₹${medicine.lineTotal.toFixed(2)}`
                              : 'Other · not billed'}
                          </p>
                          {medicine.instructions && (
                            <p className="mt-2 whitespace-pre-wrap text-xs leading-5 text-slate-600">
                              {medicine.instructions}
                            </p>
                          )}
                        </article>
                      ))}
                    </div>
                  ) : (
                    <p className="rounded-xl border border-dashed border-slate-200 px-4 py-6 text-center text-sm text-slate-500">
                      No medicine history recorded for this patient.
                    </p>
                  )}
                </section>
              )}
            </div>
          </section>
        </div>
      )}

      {/* Delete Confirm */}
      {patientToDelete && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/30 p-4 backdrop-blur-sm"
          onMouseDown={e => { if (e.target === e.currentTarget && !deletingPatientId) { setPatientToDelete(null); setDeleteError(''); setDeletePassword(''); } }}>
          <div role="alertdialog" aria-modal="true" className="w-full max-w-md overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="p-6 sm:p-7">
              <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-full bg-rose-50 text-rose-600 ring-1 ring-rose-600/10">
                <AlertTriangle className="h-6 w-6" />
              </div>
              <h2 className="text-lg font-semibold text-slate-900">
                {deleteAction === 'appointment' ? 'Remove appointment?' : 'Delete patient record?'}
              </h2>
              <p className="mt-2 text-sm leading-6 text-slate-600">
                {deleteAction === 'appointment'
                  ? <>This will remove the appointment for <span className="font-semibold text-slate-900">{patientToDelete.name}</span> from the schedule. The patient record will remain in Patients.</>
                  : <>This will permanently delete <span className="font-semibold text-slate-900">{patientToDelete.name}</span> and the medicines linked to this record. This action cannot be undone.</>}
              </p>
              {deleteAction === 'patient' && (
                <div className="mt-4">
                  <label htmlFor="delete-patient-password" className="mb-1.5 block text-sm font-medium text-slate-700">
                    Confirm with your password
                  </label>
                  <input
                    id="delete-patient-password"
                    type="password"
                    autoComplete="current-password"
                    value={deletePassword}
                    onChange={event => setDeletePassword(event.target.value)}
                    disabled={!!deletingPatientId}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm text-slate-900 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 disabled:bg-slate-100"
                    placeholder="Enter your password"
                  />
                </div>
              )}
              {deleteError && <div role="alert" className="mt-4 rounded-lg bg-rose-50 p-3 text-sm text-rose-700 ring-1 ring-rose-200">{deleteError}</div>}
            </div>
            <div className="flex flex-col-reverse gap-3 border-t border-slate-100 bg-slate-50 px-6 py-4 sm:flex-row sm:justify-end sm:px-7">
              <button type="button" disabled={!!deletingPatientId}
                onClick={() => { setPatientToDelete(null); setDeleteError(''); setDeletePassword(''); }}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-100 disabled:opacity-50">Cancel</button>
              <button type="button" disabled={!!deletingPatientId} onClick={confirmDeletePatient}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-rose-700 disabled:opacity-60">
                {deletingPatientId ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                {deletingPatientId
                  ? deleteAction === 'appointment' ? 'Removing...' : 'Deleting...'
                  : deleteAction === 'appointment' ? 'Remove appointment' : 'Delete patient'}
              </button>
            </div>
          </div>
        </div>
      )}

      {showAddPatient && (
        <PatientRegistrationForm
          title={view === 'appointments' ? 'Add Appointment' : 'Add Patient'}
          onClose={() => setShowAddPatient(false)}
          onCreate={createPatient}
        />
      )}

      {view === 'appointments' && (
        <>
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

      <div className="mb-6">
        <label htmlFor="patient-department-filter" className="mb-1.5 block text-sm font-medium text-slate-700">
          Department
        </label>
        <select
          id="patient-department-filter"
          value={activeCategory}
          onChange={event => setActiveCategory(event.target.value)}
          className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 shadow-sm focus:border-indigo-400 focus:outline-none focus:ring-4 focus:ring-indigo-500/10 sm:w-72"
        >
          <option value="All">All departments</option>
          {categories.slice(1).map(category => (
            <option key={category} value={category}>{category}</option>
          ))}
        </select>
      </div>

      <section className="mb-8">
        <div className="mb-4 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              {isSelectedDayToday ? "Today's Appointments" : 'Appointments'}
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              {selectedDayPatients.length} appointment{selectedDayPatients.length === 1 ? '' : 's'} scheduled for{' '}
              {isSelectedDayToday ? 'today' : selectedAppointmentDate}
            </p>
          </div>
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
        </div>
        <div className="overflow-hidden rounded-2xl bg-white ring-1 ring-slate-200/70 shadow-sm">
          {isLoading ? (
            <div className="flex items-center justify-center gap-2 py-16 text-slate-500">
              <Loader2 className="h-5 w-5 animate-spin" /> Loading appointments...
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[800px] text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/80">
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">Patient</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">Phone number</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">Patient code</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">Department</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">Processings</th>
                    <th className="px-4 py-3 text-center text-xs font-semibold uppercase tracking-wider text-slate-500">Actions</th>
                  </tr>
                </thead>
                <PatientAppointmentRows
                  patients={selectedDayPatients}
                  updatingPatientId={updatingPatientId}
                  deletingPatientId={deletingPatientId}
                  showBillingAction
                  onUpdateProcessingStatus={updateProcessingStatus}
                  onOpenMedicineManager={openMedicineManager}
                  onRequestDelete={(patient, action) => {
                    setDeleteError('');
                    setDeletePassword('');
                    setDeleteAction(action);
                    setPatientToDelete(patient);
                  }}
                />
              </table>
              {selectedDayPatients.length === 0 && (
                <div className="py-12 text-center text-slate-500">
                  No appointments scheduled for {isSelectedDayToday ? 'today' : selectedAppointmentDate}.
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      <section className="mb-8">
        <div className="mb-4">
          <h2 className="text-lg font-semibold text-slate-900">Patients added by receptionist today</h2>
          <p className="mt-1 text-sm text-slate-500">
            {receptionistAddedPatients.length} patient{receptionistAddedPatients.length === 1 ? '' : 's'} registered today
          </p>
        </div>
        {callPatientError && (
          <div role="alert" className="mb-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {callPatientError}
          </div>
        )}
        <div className="overflow-hidden rounded-2xl bg-white ring-1 ring-slate-200/70 shadow-sm">
          {receptionistAddedPatientsError ? (
            <div role="alert" className="p-4 text-sm text-rose-700">{receptionistAddedPatientsError}</div>
          ) : isLoadingReceptionistAddedPatients ? (
            <div className="flex items-center justify-center gap-2 py-12 text-slate-500">
              <Loader2 className="h-5 w-5 animate-spin" /> Loading today&apos;s registrations...
            </div>
          ) : receptionistAddedPatients.length === 0 ? (
            <div className="py-12 text-center text-slate-500">No patients were added by reception today.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[900px] text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/80">
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">Patient</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">Phone number</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">Patient code</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">Department</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">Appointment date</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">Time</th>
                    <th className="px-4 py-3 text-center text-xs font-semibold uppercase tracking-wider text-slate-500">Call</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {receptionistAddedPatients.map(appointment => (
                    <tr key={appointment._id} className="transition hover:bg-slate-50/60">
                      <td className="px-4 py-3 font-medium text-slate-900">{appointment.patientName}</td>
                      <td className="px-4 py-3 text-slate-600">{appointment.phoneNumber || '—'}</td>
                      <td className="px-4 py-3 text-slate-600">{appointment.patientCode || '—'}</td>
                      <td className="px-4 py-3 text-slate-600">{appointment.department || '—'}</td>
                      <td className="px-4 py-3 text-slate-600">{appointment.preferredDate || '—'}</td>
                      <td className="px-4 py-3 text-slate-600">{appointment.preferredTime || '—'}</td>
                      <td className="px-4 py-3 text-center">
                        <button
                          type="button"
                          disabled={appointment.queueStatus !== 'reception' || !!requestingPatientId}
                          onClick={() => void requestReceptionistPatient(appointment._id)}
                          aria-label={`Call ${appointment.patientName}`}
                          className="inline-flex min-w-24 items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500"
                        >
                          {requestingPatientId === appointment._id
                            ? <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            : appointment.queueStatus === 'reception'
                              ? <PhoneCall className="h-3.5 w-3.5" />
                              : null}
                          {requestingPatientId === appointment._id
                            ? 'Calling...'
                            : appointment.queueStatus === 'reception'
                              ? 'Call'
                              : appointment.queueStatus === 'waiting'
                                ? 'Requested'
                                : appointment.queueStatus === 'attending'
                                  ? 'With doctor'
                                  : appointment.status === 'Cancelled'
                                    ? 'Cancelled'
                                    : 'Completed'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>
        </>
      )}

      {/* Table section */}
      {view === 'patients' && <div className="mt-2">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-lg font-semibold text-slate-900">All Patients ({totalPatients})</h2>
          <div className="flex w-full flex-wrap items-center gap-3 sm:w-auto">
            <div className="relative w-full sm:w-auto">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input type="text" aria-label="Search patients by name, service, or department" placeholder="Name / service / department" value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-4 text-sm text-slate-700 placeholder:text-slate-400 shadow-sm focus:border-indigo-400 focus:outline-none focus:ring-4 focus:ring-indigo-500/10 sm:w-48 md:w-64" />
            </div>
            <input
              type="text"
              aria-label="Search by patient code or phone number"
              placeholder="Patient code / phone"
              value={patientNumberQuery}
              onChange={e => setPatientNumberQuery(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 placeholder:text-slate-400 shadow-sm focus:border-indigo-400 focus:outline-none focus:ring-4 focus:ring-indigo-500/10 sm:w-44 md:w-52"
            />
            <div ref={datePickerRef} className="relative flex items-center gap-1.5">
              <button
                type="button"
                aria-label="Filter patients by appointment date"
                aria-haspopup="dialog"
                aria-expanded={showDatePicker}
                title={appointmentDateFilter
                  ? `Filter by appointment date: ${appointmentDateFilter}`
                  : 'Filter by appointment date'}
                onClick={toggleDatePicker}
                className={`relative inline-flex h-10 w-10 items-center justify-center rounded-xl border transition focus-visible:outline-none focus-visible:ring-4 ${
                  appointmentDateFilter
                    ? 'border-indigo-600 bg-indigo-600 text-white shadow-sm hover:bg-indigo-700 focus-visible:ring-indigo-500/20'
                    : 'border-slate-200 bg-white text-indigo-600 shadow-sm hover:border-indigo-200 hover:bg-indigo-50 focus-visible:ring-indigo-500/10'
                }`}
              >
                <CalendarDays className="h-4 w-4" aria-hidden="true" />
                {appointmentDateFilter && (
                  <span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-amber-300 ring-2 ring-indigo-600" />
                )}
              </button>
              {showDatePicker && (
                <div
                  role="dialog"
                  aria-label="Select appointment date"
                  className="absolute right-0 top-full z-50 mt-2 w-[296px] max-w-[calc(100vw-2rem)] rounded-2xl border border-slate-200 bg-white p-4 text-slate-900 shadow-xl shadow-slate-900/10 ring-1 ring-black/5"
                >
                  <div className="mb-4 flex items-center justify-between">
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-indigo-500">
                        Appointment date
                      </p>
                      <p className="mt-0.5 text-base font-semibold text-slate-900">
                        {calendarMonth.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}
                      </p>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        aria-label="Previous month"
                        onClick={() => setCalendarMonth(current =>
                          new Date(current.getFullYear(), current.getMonth() - 1, 1)
                        )}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-indigo-50 hover:text-indigo-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        aria-label="Next month"
                        onClick={() => setCalendarMonth(current =>
                          new Date(current.getFullYear(), current.getMonth() + 1, 1)
                        )}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-indigo-50 hover:text-indigo-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                      >
                        <ChevronRight className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-7 gap-1 text-center">
                    {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map(day => (
                      <span key={day} className="py-1 text-[11px] font-semibold uppercase text-slate-400">
                        {day}
                      </span>
                    ))}
                    {calendarDays.map((day, index) => {
                      if (day === null) {
                        return <span key={`empty-${index}`} className="h-9" />;
                      }

                      const date = new Date(calendarYear, calendarMonthIndex, day);
                      const dateValue = getLocalDate(date);
                      const isSelected = dateValue === appointmentDateFilter;
                      const isToday = dateValue === getLocalDate();

                      return (
                        <button
                          key={dateValue}
                          type="button"
                          aria-label={date.toLocaleDateString(undefined, {
                            weekday: 'long',
                            month: 'long',
                            day: 'numeric',
                            year: 'numeric',
                          })}
                          aria-pressed={isSelected}
                          onClick={() => {
                            setAppointmentDateFilter(dateValue);
                            setShowDatePicker(false);
                          }}
                          className={`mx-auto inline-flex h-9 w-9 items-center justify-center rounded-xl text-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                            isSelected
                              ? 'bg-indigo-600 font-semibold text-white shadow-sm shadow-indigo-200 hover:bg-indigo-700'
                              : isToday
                                ? 'bg-indigo-50 font-semibold text-indigo-700 ring-1 ring-indigo-200 hover:bg-indigo-100'
                                : 'text-slate-600 hover:bg-slate-100'
                          }`}
                        >
                          {day}
                        </button>
                      );
                    })}
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
                    <p className="text-xs text-slate-500">{formattedAppointmentDate}</p>
                    <button
                      type="button"
                      onClick={() => {
                        const today = new Date();
                        setAppointmentDateFilter(getLocalDate(today));
                        setCalendarMonth(new Date(today.getFullYear(), today.getMonth(), 1));
                        setShowDatePicker(false);
                      }}
                      className="rounded-lg bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                    >
                      Today
                    </button>
                  </div>
                </div>
              )}
              {appointmentDateFilter && (
                <button
                  type="button"
                  aria-label="Clear appointment date filter"
                  title="Clear date filter"
                  onClick={() => setAppointmentDateFilter('')}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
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

        {processingError && (
          <div role="alert" className="mb-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {processingError}
          </div>
        )}
        <div className="overflow-hidden rounded-2xl bg-white ring-1 ring-slate-200/70 shadow-sm">
          {isLoading ? (
            <div className="flex items-center justify-center gap-2 py-16 text-slate-500">
              <Loader2 className="h-5 w-5 animate-spin" /> Loading patients...
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[700px] text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/80">
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">Patient</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">Phone number</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">Patient code</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">Department</th>
                    <th className="px-4 py-3 text-center text-xs font-semibold uppercase tracking-wider text-slate-500">Actions</th>
                  </tr>
                </thead>
                <PatientAppointmentRows
                  patients={filteredPatients}
                  updatingPatientId={updatingPatientId}
                  deletingPatientId={deletingPatientId}
                  showProcessingStatus={false}
                  deleteAction="patient"
                  onUpdateProcessingStatus={updateProcessingStatus}
                  onOpenMedicineManager={openMedicineManager}
                  onRequestDelete={(patient, action) => {
                    setDeleteError('');
                    setDeletePassword('');
                    setDeleteAction(action);
                    setPatientToDelete(patient);
                  }}
                />
              </table>
              {filteredPatients.length === 0 && (
                <div className="py-12 text-center text-slate-500">No patients found with the current filters.</div>
              )}
            </div>
          )}
        </div>
      </div>}
    </div>
  );
}