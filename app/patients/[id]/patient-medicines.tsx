'use client';

import { FormEvent, useEffect, useRef, useState } from 'react';
import { AlertTriangle, Eye, EyeOff, Loader2, Pencil, Pill, Plus, Trash2, X } from 'lucide-react';
import MedicineInventorySearch from '@/components/MedicineInventorySearch';
import MedicineSourceSelect from '@/components/MedicineSourceSelect';
import {
  calculateQuantityToDispense,
  formatPrescriptionSchedule,
} from '@/lib/medicine-prescription';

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

const emptyMedicineForm: MedicineFormData = {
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

export default function PatientMedicines({
  patientId,
  patientName,
  currentVisitDate,
  currentDepartment,
  readOnly = false,
}: {
  patientId: string;
  patientName: string;
  currentVisitDate: string;
  currentDepartment: string;
  readOnly?: boolean;
}) {
  const [medicines, setMedicines] = useState<Medicine[]>([]);
  const [previousMedicines, setPreviousMedicines] = useState<PreviousMedicine[]>([]);
  const [inventoryItems, setInventoryItems] = useState<InventoryOption[]>([]);
  const [isLoadingInventory, setIsLoadingInventory] = useState(false);
  const [visibleMedicineDetails, setVisibleMedicineDetails] = useState<Set<string>>(() => new Set());
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const [showAllMedicineHistory, setShowAllMedicineHistory] = useState(false);
  const [editingMedicine, setEditingMedicine] = useState<Medicine | null>(null);
  const [form, setForm] = useState(emptyMedicineForm);
  const [quantityCustomized, setQuantityCustomized] = useState(false);
  const [formError, setFormError] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [medicineToDelete, setMedicineToDelete] = useState<Medicine | null>(null);
  const [deleteError, setDeleteError] = useState('');
  const [deletingMedicineId, setDeletingMedicineId] = useState<string | null>(null);
  const medicineHistoryRef = useRef<HTMLElement>(null);

  useEffect(() => {
    let cancelled = false;

    async function loadMedicines() {
      try {
        const response = await fetch(`/api/appointments/${encodeURIComponent(patientId)}/medicines?includePrevious=true`, {
          cache: 'no-store',
        });
        const result: unknown = await response.json();
        if (!response.ok) {
          const message = result && typeof result === 'object' && 'error' in result
            ? result.error
            : 'Could not load medicines.';
          throw new Error(typeof message === 'string' ? message : 'Could not load medicines.');
        }
        if (!result || typeof result !== 'object' ||
          !('currentMedicines' in result) || !Array.isArray(result.currentMedicines) ||
          !result.currentMedicines.every(isMedicine) ||
          !('previousMedicines' in result) || !Array.isArray(result.previousMedicines) ||
          !result.previousMedicines.every(isPreviousMedicine)) {
          throw new Error('Received an invalid medicines response.');
        }
        if (!cancelled) {
          setMedicines(result.currentMedicines);
          setPreviousMedicines(result.previousMedicines);
        }
      } catch (error) {
        if (!cancelled) {
          setLoadError(error instanceof Error ? error.message : 'Could not load medicines.');
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }

    void loadMedicines();
    return () => {
      cancelled = true;
    };
  }, [patientId]);

  useEffect(() => {
    if (showAllMedicineHistory) {
      medicineHistoryRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [showAllMedicineHistory]);

  async function loadInventory() {
    setIsLoadingInventory(true);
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
      setInventoryItems(result.filter(item => item.category === 'Medications'));
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Could not load clinic inventory.');
    } finally {
      setIsLoadingInventory(false);
    }
  }

  function openAddForm() {
    setEditingMedicine(null);
    setForm(emptyMedicineForm);
    setQuantityCustomized(false);
    setFormError('');
    setShowAllMedicineHistory(false);
    setIsOpen(true);
    void loadInventory();
  }

  function toggleMedicineDetails(medicineId: string) {
    setVisibleMedicineDetails(current => {
      const next = new Set(current);
      if (next.has(medicineId)) next.delete(medicineId);
      else next.add(medicineId);
      return next;
    });
  }

  function openEditForm(medicine: Medicine) {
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
    setForm({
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
    setFormError('');
    setShowAllMedicineHistory(false);
    setIsOpen(true);
    void loadInventory();
  }

  function updatePrescriptionNumber(field: 'dosage' | 'frequency' | 'duration', value: string) {
    setForm(current => {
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

  async function saveMedicine(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError('');
    const selectedItem = inventoryItems.find(item => item.id === form.inventoryItemId);
    const quantity = Number(form.quantityToDispense);
    const alreadyDispensed = editingMedicine?.source === 'inventory' &&
      editingMedicine.inventoryItemId === selectedItem?.id
      ? editingMedicine.quantityToDispense ?? 0
      : 0;
    if (form.source === 'inventory' &&
      (!selectedItem || !Number.isInteger(quantity) || quantity < 1)) {
      setFormError('Select an inventory medicine and enter a whole-number quantity to dispense.');
      return;
    }
    if (form.source === 'inventory' && selectedItem && quantity > selectedItem.quantity + alreadyDispensed) {
      setFormError(`Only ${selectedItem.quantity + alreadyDispensed} ${selectedItem.unit} available for this prescription. Reduce the quantity or choose “Other”.`);
      return;
    }
    if (form.source === 'other' && !form.medicineName.trim()) {
      setFormError('Medicine name is required.');
      return;
    }
    setIsSaving(true);

    try {
      const medicineUrl = `/api/appointments/${encodeURIComponent(patientId)}/medicines`;
      const response = await fetch(
        editingMedicine
          ? `${medicineUrl}/${encodeURIComponent(editingMedicine._id)}`
          : medicineUrl,
        {
          method: editingMedicine ? 'PATCH' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...form,
            medicineName: form.source === 'inventory' ? selectedItem?.name : form.medicineName,
            inventoryItemId: form.source === 'inventory' ? form.inventoryItemId : '',
            quantityToDispense: form.source === 'inventory'
              ? quantityCustomized ? quantity : undefined
              : null,
            discountPercent: Number(form.discountPercent),
            dosage: Number(form.dosage),
            frequency: Number(form.frequency),
            duration: Number(form.duration),
          }),
        }
      );
      const result: unknown = await response.json();
      if (!response.ok) {
        const message = result && typeof result === 'object' && 'error' in result
          ? result.error
          : 'Could not save medicine changes.';
        throw new Error(typeof message === 'string' ? message : 'Could not save medicine changes.');
      }
      if (!isMedicine(result)) throw new Error('Received an invalid medicine response.');

      setMedicines(current => editingMedicine
        ? current.map(medicine => medicine._id === result._id ? result : medicine)
        : [result, ...current]);
      setForm(emptyMedicineForm);
      setQuantityCustomized(false);
      setEditingMedicine(null);
      setIsOpen(false);
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Could not save medicine changes.');
    } finally {
      setIsSaving(false);
    }
  }

  async function deleteMedicine() {
    if (!medicineToDelete) return;
    const medicine = medicineToDelete;
    setDeleteError('');
    setDeletingMedicineId(medicine._id);

    try {
      const response = await fetch(
        `/api/appointments/${encodeURIComponent(patientId)}/medicines/${encodeURIComponent(medicine._id)}`,
        { method: 'DELETE' }
      );
      const result: unknown = await response.json();
      if (!response.ok) {
        const message = result && typeof result === 'object' && 'error' in result
          ? result.error
          : 'Could not delete medicine.';
        throw new Error(typeof message === 'string' ? message : 'Could not delete medicine.');
      }

      setMedicines(current => current.filter(item => item._id !== medicine._id));
      setMedicineToDelete(null);
    } catch (error) {
      setDeleteError(error instanceof Error ? error.message : 'Could not delete medicine.');
    } finally {
      setDeletingMedicineId(null);
    }
  }

  return (
    <>
      <section className="rounded-xl bg-white p-3 shadow-sm ring-1 ring-slate-200/70">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 ring-1 ring-indigo-600/10">
              <Pill className="h-3.5 w-3.5" />
            </span>
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Medicine history</h2>
              <p className="text-[10px] text-slate-500">
                {previousMedicines.length + medicines.length} prescription(s)
              </p>
            </div>
          </div>
          {!readOnly && (
            <button
              type="button"
              onClick={openAddForm}
              aria-label="Add medicine"
              className="inline-flex items-center justify-center rounded-lg bg-indigo-600 p-1.5 text-white shadow-sm transition hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {isLoading ? (
          <div className="flex items-center justify-center gap-2 py-3 text-xs text-slate-500">
            <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading...
          </div>
        ) : loadError ? (
          <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
            {loadError}
          </div>
        ) : (
          <div className="space-y-3">
            <section>
              <h3 className="mb-1.5 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                Previous medicine ({previousMedicines.length})
              </h3>
              {previousMedicines.length ? (
                <div className="grid gap-1.5">
                  {previousMedicines.map(medicine => (
                    <article key={medicine._id} className="rounded-lg border border-slate-200 bg-slate-50/70 px-2 py-1.5">
                      <h4 className="truncate text-xs font-semibold text-slate-900">{medicine.medicineName}</h4>
                      <p className="text-[10px] text-slate-500">
                        {medicine.visitDate || 'Previous visit'}{medicine.department ? ` · ${medicine.department}` : ''}
                      </p>
                      <p className="text-[11px] leading-4 text-slate-600">
                        {formatPrescriptionSchedule(medicine.dosage, medicine.frequency, medicine.duration)}
                      </p>
                      {medicine.instructions && (
                        <p className="whitespace-pre-wrap text-[11px] leading-4 text-slate-500">
                          {medicine.instructions}
                        </p>
                      )}
                    </article>
                  ))}
                </div>
              ) : (
                <p className="rounded-lg border border-dashed border-slate-200 bg-slate-50 px-2 py-2 text-center text-[11px] text-slate-500">
                  No previous medicine recorded
                </p>
              )}
            </section>

            <section>
              <h3 className="mb-1.5 text-[10px] font-semibold uppercase tracking-wide text-indigo-700">
                Current medicine ({medicines.length})
              </h3>
              {medicines.length ? (
                <div className="grid gap-1.5">
                  {medicines.map(medicine => (
                    <article key={medicine._id} className="rounded-lg border border-slate-200 px-2 py-1.5">
                      <div className="flex min-w-0 items-center gap-1">
                        <h4 className="min-w-0 flex-1 truncate text-xs font-semibold text-slate-900">
                          {medicine.medicineName}
                        </h4>
                        {!readOnly && (
                          <>
                            <button
                              type="button"
                              onClick={() => toggleMedicineDetails(medicine._id)}
                              aria-label={`${visibleMedicineDetails.has(medicine._id) ? 'Hide' : 'Show'} details for ${medicine.medicineName}`}
                              aria-expanded={visibleMedicineDetails.has(medicine._id)}
                              className="inline-flex shrink-0 items-center justify-center rounded-md p-1 text-slate-500 transition hover:bg-indigo-50 hover:text-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                            >
                              {visibleMedicineDetails.has(medicine._id)
                                ? <EyeOff className="h-3.5 w-3.5" />
                                : <Eye className="h-3.5 w-3.5" />}
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditForm(medicine)}
                              aria-label={`Edit ${medicine.medicineName}`}
                              className="inline-flex shrink-0 items-center justify-center rounded-md p-1 text-indigo-600 transition hover:bg-indigo-50 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setMedicineToDelete(medicine);
                                setDeleteError('');
                              }}
                              disabled={deletingMedicineId === medicine._id}
                              aria-label={`Delete ${medicine.medicineName}`}
                              className="inline-flex shrink-0 items-center justify-center rounded-md p-1 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 focus:outline-none focus:ring-2 focus:ring-rose-500 disabled:opacity-50"
                            >
                              {deletingMedicineId === medicine._id
                                ? <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                : <Trash2 className="h-3.5 w-3.5" />}
                            </button>
                          </>
                        )}
                      </div>
                      {(readOnly || visibleMedicineDetails.has(medicine._id)) && (
                        <div className="mt-1 border-t border-slate-100 pt-1 text-[11px] leading-4 text-slate-600">
                          <p>{medicine.source === 'inventory' ? 'Our inventory' : 'Other'}</p>
                          <p>{formatPrescriptionSchedule(medicine.dosage, medicine.frequency, medicine.duration)}</p>
                          {medicine.source === 'inventory' && medicine.quantityToDispense != null && (
                            <p className="mt-0.5 font-medium text-indigo-700">
                              {medicine.quantityToDispense} {medicine.inventoryUnit} · ₹{medicine.lineTotal.toFixed(2)}
                              {medicine.discountPercent > 0 ? ` · ${medicine.discountPercent}% discount` : ''}
                            </p>
                          )}
                          {medicine.instructions && (
                            <p className="mt-0.5 whitespace-pre-wrap text-slate-500">{medicine.instructions}</p>
                          )}
                        </div>
                      )}
                    </article>
                  ))}
                </div>
              ) : (
                <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50 px-2 py-2 text-center">
                  <p className="text-[11px] text-slate-500">No medicine prescribed during this visit</p>
                </div>
              )}
            </section>
          </div>
        )}
      </section>

      {!readOnly && isOpen && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center overflow-y-auto bg-slate-950/40 p-2 backdrop-blur-sm sm:p-4"
          onMouseDown={event => {
            if (event.target === event.currentTarget && !isSaving) setIsOpen(false);
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="patient-medicine-dialog-title"
            className="flex max-h-[calc(100dvh-1rem)] w-full max-w-6xl flex-col overflow-hidden rounded-2xl bg-slate-50 shadow-2xl ring-1 ring-slate-200 sm:max-h-[calc(100dvh-2rem)]"
          >
            <header className="z-10 flex shrink-0 items-center justify-between border-b border-slate-200 bg-white/95 px-5 py-4 backdrop-blur sm:px-7">
              <div>
                <h2 id="patient-medicine-dialog-title" className="text-lg font-semibold text-slate-900">
                  Medicines for {patientName}
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  Add and review medicines recorded for this patient.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close medicines"
                disabled={isSaving}
                onClick={() => setIsOpen(false)}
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
                <form onSubmit={saveMedicine} className="space-y-4">
              {formError && (
                <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
                  {formError}
                </div>
              )}
              <div className="grid gap-4 sm:grid-cols-2">
                <MedicineSourceSelect
                  value={form.source}
                  onChange={source => {
                    setForm(current => ({
                      ...current,
                      source,
                      medicineName: '',
                      inventoryItemId: '',
                      quantityToDispense: '',
                    }));
                    setQuantityCustomized(false);
                    setFormError('');
                  }}
                />
                {form.source === 'inventory' ? (
                  <>
                    <MedicineInventorySearch
                      items={inventoryItems}
                      value={form.medicineName}
                      selectedItemId={form.inventoryItemId}
                      isLoading={isLoadingInventory}
                      onSearchChange={value => {
                        setForm(current => ({
                          ...current,
                          medicineName: value,
                          inventoryItemId: '',
                          quantityToDispense: '',
                        }));
                        setQuantityCustomized(false);
                        setFormError('');
                      }}
                      onSelectItem={item => {
                        setForm(current => ({
                          ...current,
                          medicineName: item.name,
                          inventoryItemId: item.id,
                        }));
                        setQuantityCustomized(false);
                        setFormError('');
                      }}
                    />
                    {form.inventoryItemId && (
                      <>
                        <label className="text-sm font-medium text-slate-700">
                          Quantity to dispense *
                          <input
                            required
                            type="number"
                            min={1}
                            step={1}
                            value={form.quantityToDispense}
                            onChange={event => {
                              setForm({ ...form, quantityToDispense: event.target.value });
                              setQuantityCustomized(true);
                            }}
                            className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm text-slate-800 shadow-sm outline-none transition placeholder:text-slate-400 hover:border-indigo-200 focus:border-indigo-400 focus:ring-4 focus:ring-indigo-500/10"
                          />
                          <span className="mt-1 block text-xs font-normal text-slate-500">
                            Suggested: {calculateQuantityToDispense(
                              Number(form.dosage),
                              Number(form.frequency),
                              Number(form.duration)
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
                            value={form.discountPercent}
                            onChange={event => setForm({ ...form, discountPercent: event.target.value })}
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
                      value={form.medicineName}
                      onChange={event => setForm({ ...form, medicineName: event.target.value })}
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
                    value={form.dosage}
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
                    value={form.frequency}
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
                    value={form.duration}
                    onChange={event => updatePrescriptionNumber('duration', event.target.value)}
                    placeholder="Number of days"
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-normal text-slate-800 outline-none transition focus:border-indigo-400 focus:ring-4 focus:ring-indigo-500/10"
                  />
                </label>
                <label className="text-sm font-medium text-slate-700 sm:col-span-2">
                  Instructions
                  <textarea
                    rows={3}
                    maxLength={1000}
                    value={form.instructions}
                    onChange={event => setForm({ ...form, instructions: event.target.value })}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-normal text-slate-800 outline-none transition focus:border-indigo-400 focus:ring-4 focus:ring-indigo-500/10"
                  />
                </label>
              </div>
              <div className="sticky bottom-0 z-10 -mx-5 -mb-5 flex justify-end gap-3 border-t border-slate-100 bg-white/95 px-5 py-4 backdrop-blur">
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => setIsOpen(false)}
                  className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                  {isSaving ? 'Saving...' : editingMedicine ? 'Save changes' : 'Save medicine'}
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
                  aria-controls="patient-all-medicine-history"
                  onClick={() => setShowAllMedicineHistory(current => !current)}
                  className="rounded-lg border border-indigo-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                >
                  {showAllMedicineHistory ? 'Hide history' : 'View history'}
                </button>
                {!isLoading && !loadError && (
                  <span className="rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700">
                    {medicines.length + previousMedicines.length}
                  </span>
                )}
              </div>
            </div>

            {isLoading ? (
              <div className="flex items-center justify-center gap-2 py-8 text-sm text-slate-500">
                <Loader2 className="h-4 w-4 animate-spin" /> Loading medicines...
              </div>
            ) : loadError ? (
              <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
                {loadError}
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
                                  ? `Our inventory · ${medicine.quantityToDispense ?? 0} ${medicine.inventoryUnit} · ₹${medicine.lineTotal.toFixed(2)}`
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
                              onClick={() => openEditForm(medicine)}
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
              id="patient-all-medicine-history"
              aria-labelledby="patient-all-medicine-history-title"
              className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200/70 sm:p-5 lg:col-span-2"
            >
              <div className="mb-4 flex items-start justify-between gap-3">
                <div>
                  <h3 id="patient-all-medicine-history-title" className="text-sm font-semibold text-slate-900">
                    Recent medicine history
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Latest prescriptions for {patientName} from current and previous visits.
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
              {isLoading ? (
                <div className="flex items-center justify-center gap-2 py-6 text-sm text-slate-500">
                  <Loader2 className="h-4 w-4 animate-spin" /> Loading medicine history...
                </div>
              ) : loadError ? (
                <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
                  {loadError}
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
                        {currentVisitDate || 'Current visit'}{currentDepartment ? ` · ${currentDepartment}` : ''}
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

      {!readOnly && medicineToDelete && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/40 p-4 backdrop-blur-sm"
          onMouseDown={event => {
            if (event.target === event.currentTarget && !deletingMedicineId) {
              setMedicineToDelete(null);
              setDeleteError('');
            }
          }}
        >
          <section
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="delete-medicine-title"
            className="w-full max-w-md overflow-hidden rounded-2xl bg-white shadow-2xl"
          >
            <div className="p-6">
              <span className="mb-4 flex h-11 w-11 items-center justify-center rounded-full bg-rose-50 text-rose-600 ring-1 ring-rose-600/10">
                <AlertTriangle className="h-5 w-5" />
              </span>
              <h2 id="delete-medicine-title" className="text-lg font-semibold text-slate-900">
                Delete this medicine?
              </h2>
              <p className="mt-2 text-sm leading-6 text-slate-600">
                This will permanently remove <span className="font-semibold text-slate-900">{medicineToDelete.medicineName}</span> from this patient&apos;s record.
              </p>
              {deleteError && (
                <div role="alert" className="mt-4 rounded-lg bg-rose-50 p-3 text-sm text-rose-700 ring-1 ring-rose-200">
                  {deleteError}
                </div>
              )}
            </div>
            <div className="flex flex-col-reverse gap-3 border-t border-slate-100 bg-slate-50 px-6 py-4 sm:flex-row sm:justify-end">
              <button
                type="button"
                disabled={!!deletingMedicineId}
                onClick={() => {
                  setMedicineToDelete(null);
                  setDeleteError('');
                }}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-100 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!!deletingMedicineId}
                onClick={deleteMedicine}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-rose-700 disabled:opacity-60"
              >
                {deletingMedicineId
                  ? <Loader2 className="h-4 w-4 animate-spin" />
                  : <Trash2 className="h-4 w-4" />}
                {deletingMedicineId ? 'Deleting...' : 'Delete medicine'}
              </button>
            </div>
          </section>
        </div>
      )}
    </>
  );
}
