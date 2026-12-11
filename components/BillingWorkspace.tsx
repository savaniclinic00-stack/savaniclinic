'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BadgeIndianRupee,
  CalendarDays,
  CheckCircle2,
  Download,
  FileText,
  Loader2,
  Printer,
  Search,
  Trash2,
  X,
  UserRound,
  AlertTriangle,
} from 'lucide-react';
import type { BillRecord } from '@/lib/billing';

interface Appointment {
  _id: string;
  patientName: string;
  phoneNumber: string;
  patientType: string;
  department: string;
  assignedDoctor: string | null;
  preferredDate: string;
  preferredTime: string;
  symptoms: string;
  patientCode: string;
  sex: string;
  age: string;
  history: string;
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
  bookingSource: string;
  price: number;
}

function isAppointment(value: unknown): value is Appointment {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const appointment = value as Record<string, unknown>;
  return typeof appointment._id === 'string' &&
    typeof appointment.patientName === 'string' &&
    typeof appointment.phoneNumber === 'string' &&
    typeof appointment.department === 'string' &&
    typeof appointment.preferredDate === 'string' &&
    typeof appointment.preferredTime === 'string' &&
    typeof appointment.status === 'string' &&
    typeof appointment.price === 'number';
}

function isBill(value: unknown): value is BillRecord {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const bill = value as Record<string, unknown>;
  return typeof bill._id === 'string' &&
    typeof bill.appointmentId === 'string' &&
    typeof bill.invoiceNumber === 'string' &&
    typeof bill.issuedAt === 'string' &&
    typeof bill.amount === 'number' &&
    typeof bill.patient === 'object' &&
    bill.patient !== null &&
    Array.isArray(bill.medicines);
}

function formatAmount(amount: number) {
  return `INR ${amount.toFixed(2)}`;
}

function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

function Detail({ label, value }: { label: string; value: string | number | undefined }) {
  return (
    <div className="min-w-0 rounded-xl bg-slate-50 px-3 py-2.5">
      <dt className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">{label}</dt>
      <dd className="mt-1 break-words text-sm leading-5 text-slate-800">
        {value === '' || value === undefined ? '—' : value}
      </dd>
    </div>
  );
}

function errorMessage(result: unknown, fallback: string) {
  return result && typeof result === 'object' && 'error' in result &&
    typeof result.error === 'string'
    ? result.error
    : fallback;
}

type MedicineCharge =
  | { source: 'inventory'; lineTotal: number }
  | { source: 'other' };

function isMedicineCharge(value: unknown): value is MedicineCharge {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const medicine = value as Record<string, unknown>;
  return medicine.source === 'other' ||
    (medicine.source === 'inventory' &&
      typeof medicine.lineTotal === 'number' &&
      Number.isFinite(medicine.lineTotal) &&
      medicine.lineTotal >= 0);
}

export default function BillingWorkspace() {
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [bills, setBills] = useState<BillRecord[]>([]);
  const [selectedAppointment, setSelectedAppointment] = useState<Appointment | null>(null);
  const [selectedBill, setSelectedBill] = useState<BillRecord | null>(null);
  const [billToDelete, setBillToDelete] = useState<BillRecord | null>(null);
  const [fee, setFee] = useState('');
  const [medicineSubtotal, setMedicineSubtotal] = useState(0);
  const [isLoadingMedicineSubtotal, setIsLoadingMedicineSubtotal] = useState(false);
  const [medicineSubtotalError, setMedicineSubtotalError] = useState('');
  const medicineChargeRequestId = useRef(0);
  const [search, setSearch] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isIssuing, setIsIssuing] = useState(false);
  const [isConfirmingIssue, setIsConfirmingIssue] = useState(false);
  const [deletingBillId, setDeletingBillId] = useState<string | null>(null);
  const [isDownloading, setIsDownloading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;

    async function loadBillingData() {
      try {
        const [appointmentResponse, billResponse] = await Promise.all([
          fetch('/api/appointments', { cache: 'no-store' }),
          fetch('/api/bills', { cache: 'no-store' }),
        ]);
        const [appointmentResult, billResult]: [unknown, unknown] = await Promise.all([
          appointmentResponse.json(),
          billResponse.json(),
        ]);
        if (!appointmentResponse.ok) {
          throw new Error(errorMessage(appointmentResult, 'Could not load completed visits.'));
        }
        if (!billResponse.ok) {
          throw new Error(errorMessage(billResult, 'Could not load issued bills.'));
        }
        if (!Array.isArray(appointmentResult) || !appointmentResult.every(isAppointment)) {
          throw new Error('Received an invalid appointments response.');
        }
        if (!Array.isArray(billResult) || !billResult.every(isBill)) {
          throw new Error('Received an invalid bills response.');
        }
        if (!cancelled) {
          setAppointments(appointmentResult);
          setBills(billResult);
          setError('');
        }
      } catch (loadError) {
        if (!cancelled) {
          setError(loadError instanceof Error ? loadError.message : 'Could not load billing data.');
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }

    void loadBillingData();
    return () => {
      cancelled = true;
    };
  }, []);

  const billedAppointmentIds = useMemo(
    () => new Set(bills.map(bill => bill.appointmentId)),
    [bills]
  );
  const billableAppointments = appointments.filter(appointment =>
    appointment.status === 'Completed' && !billedAppointmentIds.has(appointment._id)
  );
  const filteredAppointments = billableAppointments.filter(appointment => {
    const query = search.trim().toLowerCase();
    return appointment.patientName.toLowerCase().includes(query) ||
      appointment.phoneNumber.toLowerCase().includes(query) ||
      appointment.patientCode.toLowerCase().includes(query);
  });

  async function prepareBill(appointment: Appointment) {
    const requestId = ++medicineChargeRequestId.current;
    setSelectedAppointment(appointment);
    setSelectedBill(null);
    setFee(appointment.price.toFixed(2));
    setError('');
    setMedicineSubtotal(0);
    setMedicineSubtotalError('');
    setIsLoadingMedicineSubtotal(true);

    try {
      const response = await fetch(
        `/api/appointments/${encodeURIComponent(appointment._id)}/medicines`,
        { cache: 'no-store' }
      );
      const result: unknown = await response.json();
      if (!response.ok) throw new Error(errorMessage(result, 'Could not load prescribed medicines.'));
      if (!Array.isArray(result) || !result.every(isMedicineCharge)) {
        throw new Error('Received invalid prescribed medicine details.');
      }
      const subtotal = result.reduce((total, medicine) => {
        if (medicine.source !== 'inventory') return total;
        return total + medicine.lineTotal;
      }, 0);
      if (requestId === medicineChargeRequestId.current) setMedicineSubtotal(subtotal);
    } catch (loadError) {
      if (requestId === medicineChargeRequestId.current) {
        setMedicineSubtotalError(
          loadError instanceof Error ? loadError.message : 'Could not load prescribed medicines.'
        );
      }
    } finally {
      if (requestId === medicineChargeRequestId.current) setIsLoadingMedicineSubtotal(false);
    }
  }

  async function issueBill(): Promise<boolean> {
    if (!selectedAppointment) return false;
    if (isLoadingMedicineSubtotal || medicineSubtotalError) {
      setError(medicineSubtotalError || 'Wait for medicine charges to finish loading before issuing the bill.');
      return false;
    }
    const amount = Number(fee);
    if (!Number.isFinite(amount) || amount < 0 ||
      !/^\d+(?:\.\d{1,2})?$/.test(fee.trim())) {
      setError('Enter a valid fee with no more than two decimal places.');
      return false;
    }

    setIsIssuing(true);
    setError('');
    try {
      const response = await fetch('/api/bills', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ appointmentId: selectedAppointment._id, amount }),
      });
      const result: unknown = await response.json();
      if (!response.ok) throw new Error(errorMessage(result, 'Could not issue this bill.'));
      if (!isBill(result)) throw new Error('Received an invalid bill response.');

      setBills(current => [result, ...current]);
      setAppointments(current => current.map(appointment =>
        appointment._id === selectedAppointment._id
          ? { ...appointment, price: amount }
          : appointment
      ));
      setSelectedBill(result);
      setSelectedAppointment(null);
      return true;
    } catch (issueError) {
      setError(issueError instanceof Error ? issueError.message : 'Could not issue this bill.');
      return false;
    } finally {
      setIsIssuing(false);
    }
  }

  async function deleteBill() {
    if (!billToDelete || deletingBillId) return;
    setDeletingBillId(billToDelete._id);
    setError('');
    try {
      const response = await fetch(`/api/bills/${encodeURIComponent(billToDelete._id)}`, {
        method: 'DELETE',
      });
      const result: unknown = await response.json();
      if (!response.ok) throw new Error(errorMessage(result, 'Could not delete this bill.'));

      setBills(current => current.filter(bill => bill._id !== billToDelete._id));
      if (selectedBill?._id === billToDelete._id) setSelectedBill(null);
      setBillToDelete(null);
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : 'Could not delete this bill.');
    } finally {
      setDeletingBillId(null);
    }
  }

  async function downloadPdf(bill: BillRecord) {
    setIsDownloading(true);
    setError('');
    try {
      const { jsPDF } = await import('jspdf');
      const pdf = new jsPDF({ unit: 'mm', format: 'a4' });
      const left = 16;
      const width = 178;
      let y = 18;

      pdf.setTextColor(49, 46, 129);
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(20);
      pdf.text('Clinic CRM', left, y);
      pdf.setFontSize(15);
      pdf.text('PATIENT BILL', 194, y, { align: 'right' });
      y += 9;
      pdf.setTextColor(71, 85, 105);
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(9);
      pdf.text(`Invoice: ${bill.invoiceNumber}`, left, y);
      pdf.text(`Issued: ${formatDate(bill.issuedAt)}`, 194, y, { align: 'right' });
      y += 6;
      pdf.setDrawColor(199, 210, 254);
      pdf.line(left, y, 194, y);
      y += 8;

      function ensureSpace(height: number) {
        if (y + height > 278) {
          pdf.addPage();
          y = 18;
        }
      }

      function section(title: string) {
        ensureSpace(12);
        pdf.setTextColor(49, 46, 129);
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(11);
        pdf.text(title, left, y);
        y += 6;
      }

      function row(label: string, value: string | number | null | undefined) {
        const lines = pdf.splitTextToSize(`${label}: ${value === '' || value == null ? '—' : value}`, width);
        const height = lines.length * 4.5;
        ensureSpace(height);
        pdf.setTextColor(51, 65, 85);
        pdf.setFont('helvetica', 'normal');
        pdf.setFontSize(9);
        pdf.text(lines, left, y);
        y += height + 1.5;
      }

      section('Patient information');
      row('Name', bill.patient.patientName);
      row('Patient code', bill.patient.patientCode);
      row('Phone', bill.patient.phoneNumber);
      row('Patient type', bill.patient.patientType);
      row('Sex / age', [bill.patient.sex, bill.patient.age].filter(Boolean).join(' / '));

      section('Appointment');
      row('Department', bill.patient.department);
      row('Assigned doctor', bill.patient.assignedDoctor);
      row('Visit date and time', `${bill.patient.preferredDate} ${bill.patient.preferredTime}`.trim());
      row('Booking source', bill.patient.bookingSource);

      section('Visit details');
      row('Reason for visit / symptoms', bill.patient.symptoms);
      row('Known case of', bill.patient.knownCaseOf);
      row('Remarks', bill.patient.remarks);

      section('Examination');
      row('Weight', bill.patient.weight ? `${bill.patient.weight} kg` : '');

      section('Medicines');
      if (bill.medicines.length) {
        for (const medicine of bill.medicines) {
          const sourceDetails = medicine.source === 'inventory'
            ? `Our inventory · ${medicine.quantityToDispense ?? 0} ${medicine.inventoryUnit ?? ''} · ${formatAmount(medicine.unitPrice ?? 0)} each · ${formatAmount(medicine.lineTotal ?? 0)}`
            : 'Other · not billed';
          row(
            medicine.medicineName,
            `${sourceDetails} · ${medicine.dosage} · ${medicine.frequency} · ${medicine.duration}${medicine.instructions ? ` · ${medicine.instructions}` : ''}`
          );
        }
      } else {
        row('Prescribed medicines', 'None recorded');
      }

      ensureSpace(25);
      pdf.setDrawColor(199, 210, 254);
      pdf.line(left, y, 194, y);
      y += 9;
      pdf.setTextColor(49, 46, 129);
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(14);
      const consultationFee = bill.consultationFee ?? bill.amount;
      const medicineSubtotal = Math.max(0, bill.amount - consultationFee);
      pdf.text('Doctor consultation fee', left, y);
      pdf.text(formatAmount(consultationFee), 194, y, { align: 'right' });
      y += 8;
      pdf.setFontSize(9);
      pdf.setFont('helvetica', 'normal');
      pdf.text('Inventory medicine charges', left, y);
      pdf.text(formatAmount(medicineSubtotal), 194, y, { align: 'right' });
      y += 7;
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(11);
      pdf.text('TOTAL', left, y);
      pdf.text(formatAmount(bill.amount), 194, y, { align: 'right' });
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(8);
      pdf.setTextColor(100, 116, 139);
      pdf.text(`Issued by ${bill.issuedBy}`, left, 285);
      pdf.save(`bill-${bill.invoiceNumber}.pdf`);
    } catch (downloadError) {
      setError(downloadError instanceof Error ? downloadError.message : 'Could not download the PDF.');
    } finally {
      setIsDownloading(false);
    }
  }

  function printBill() {
    document.body.classList.add('billing-print-mode');
    window.addEventListener(
      'afterprint',
      () => document.body.classList.remove('billing-print-mode'),
      { once: true }
    );
    window.print();
  }

  const activeBill = selectedBill;

  return (
    <div className="mx-auto max-w-7xl p-4 sm:p-6 lg:p-8">
      <header className="billing-no-print mb-6">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-indigo-600">Clinic finances</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">Billing</h1>
        <p className="mt-1 text-sm text-slate-500">
          Issue clear, itemized bills after a completed examination.
        </p>
      </header>

      {error && (
        <div role="alert" className="billing-no-print mb-5 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      <div className="billing-no-print mb-5 grid gap-3 sm:grid-cols-2">
        <article className="flex items-center gap-3 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200/70">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 ring-1 ring-indigo-600/10">
            <CalendarDays className="h-5 w-5" />
          </span>
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Completed, not billed</p>
            <p className="text-2xl font-semibold text-slate-900">{isLoading ? '—' : billableAppointments.length}</p>
          </div>
        </article>
        <article className="flex items-center gap-3 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200/70">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 ring-1 ring-emerald-600/10">
            <CheckCircle2 className="h-5 w-5" />
          </span>
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Bills issued</p>
            <p className="text-2xl font-semibold text-slate-900">{isLoading ? '—' : bills.length}</p>
          </div>
        </article>
      </div>

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(300px,0.8fr)_minmax(0,1.4fr)]">
        <section className="billing-no-print overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-200/70">
          <header className="border-b border-slate-100 p-4">
            <h2 className="font-semibold text-slate-900">Completed visits</h2>
            <p className="mt-1 text-xs text-slate-500">Choose a visit to prepare its bill.</p>
            <label className="relative mt-3 block">
              <span className="sr-only">Search completed visits</span>
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={search}
                onChange={event => setSearch(event.target.value)}
                placeholder="Search patient, phone, or code"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-3 text-sm outline-none focus:border-indigo-400 focus:bg-white focus:ring-4 focus:ring-indigo-500/10"
              />
            </label>
          </header>
          {isLoading ? (
            <div className="flex items-center justify-center gap-2 p-8 text-sm text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin" /> Loading visits...
            </div>
          ) : (
            <div className="max-h-[34rem] divide-y divide-slate-100 overflow-y-auto">
              {filteredAppointments.map(appointment => (
                <button
                  type="button"
                  key={appointment._id}
                  onClick={() => prepareBill(appointment)}
                  className={`flex w-full items-start gap-3 p-4 text-left transition hover:bg-indigo-50/60 ${
                    selectedAppointment?._id === appointment._id ? 'bg-indigo-50' : ''
                  }`}
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                    <UserRound className="h-4 w-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-slate-900">{appointment.patientName}</span>
                    <span className="mt-0.5 block truncate text-xs text-slate-500">
                      {appointment.patientCode || appointment.phoneNumber} · {appointment.department}
                    </span>
                    <span className="mt-1 block text-xs font-medium text-emerald-700">
                      Saved fee: {formatAmount(appointment.price)}
                    </span>
                  </span>
                  <span className="mt-1 text-xs font-semibold text-indigo-600">Prepare</span>
                </button>
              ))}
              {filteredAppointments.length === 0 && (
                <p className="p-6 text-center text-sm text-slate-500">
                  {billableAppointments.length === 0
                    ? 'No completed visits are waiting for a bill.'
                    : 'No completed visits match your search.'}
                </p>
              )}
            </div>
          )}
        </section>

        <section className="min-w-0">
          {selectedAppointment && (
            <article className="billing-no-print rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200/70">
              <div className="flex items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                  <FileText className="h-5 w-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <h2 className="font-semibold text-slate-900">Prepare patient bill</h2>
                  <p className="mt-1 text-sm text-slate-500">
                    {selectedAppointment.patientName} · {selectedAppointment.department}
                  </p>
                </div>
              </div>
              <label className="mt-5 block text-sm font-medium text-slate-700">
                Doctor consultation fee (INR)
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={fee}
                  onChange={event => setFee(event.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-indigo-400 focus:ring-4 focus:ring-indigo-500/10"
                />
              </label>
              <div className="mt-4 flex items-center justify-between rounded-xl bg-indigo-50 px-4 py-3">
                <span className="text-sm font-semibold text-indigo-900">Consultation fee</span>
                <span className="text-lg font-bold text-indigo-900">{formatAmount(Number(fee) || 0)}</span>
              </div>
              <div className="mt-2 flex items-center justify-between gap-3 text-sm text-slate-600">
                <span>Inventory medicine charges</span>
                <span>
                  {isLoadingMedicineSubtotal ? 'Loading...' : formatAmount(medicineSubtotal)}
                </span>
              </div>
              <div className="mt-3 flex items-center justify-between rounded-xl border border-indigo-100 px-4 py-3">
                <span className="font-semibold text-slate-800">Estimated total due</span>
                <span className="text-lg font-bold text-slate-900">
                  {formatAmount((Number(fee) || 0) + medicineSubtotal)}
                </span>
              </div>
              {medicineSubtotalError && (
                <p role="alert" className="mt-3 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
                  {medicineSubtotalError}
                </p>
              )}
              <p className="mt-3 text-xs leading-5 text-slate-500">
                Inventory medicines are added to the bill at their saved selling price. Issuing locks the invoice and its medicine details.
              </p>
              <button
                type="button"
                onClick={() => {
                  setError('');
                  setIsConfirmingIssue(true);
                }}
                disabled={isIssuing || isLoadingMedicineSubtotal || !!medicineSubtotalError}
                className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:cursor-wait disabled:opacity-60"
              >
                <BadgeIndianRupee className="h-4 w-4" />
                Issue bill
              </button>
            </article>
          )}

          {activeBill && (
            <>
              <div className="billing-no-print mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-semibold text-slate-900">Issued bill</h2>
                  <p className="text-xs text-slate-500">{activeBill.invoiceNumber}</p>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => printBill()}
                    className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                  >
                    <Printer className="h-4 w-4" /> Print
                  </button>
                  <button
                    type="button"
                    onClick={() => void downloadPdf(activeBill)}
                    disabled={isDownloading}
                    className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-3 py-2 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:opacity-60"
                  >
                    {isDownloading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
                    Download PDF
                  </button>
                </div>
              </div>
              <article
                id="billing-print-document"
                className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200/70 sm:p-7"
              >
                <header className="flex flex-col justify-between gap-4 border-b border-indigo-100 pb-5 sm:flex-row sm:items-start">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.16em] text-indigo-600">Clinic CRM</p>
                    <h2 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">Patient bill</h2>
                  </div>
                  <dl className="text-sm sm:text-right">
                    <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Invoice number</dt>
                    <dd className="mt-1 font-semibold text-slate-900">{activeBill.invoiceNumber}</dd>
                    <dt className="mt-2 text-xs font-medium uppercase tracking-wide text-slate-500">Issued</dt>
                    <dd className="mt-1 text-slate-700">{formatDate(activeBill.issuedAt)}</dd>
                  </dl>
                </header>

                <section className="mt-5">
                  <h3 className="mb-3 text-sm font-semibold text-slate-900">Patient information</h3>
                  <dl className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    <Detail label="Patient name" value={activeBill.patient.patientName} />
                    <Detail label="Patient code" value={activeBill.patient.patientCode} />
                    <Detail label="Phone number" value={activeBill.patient.phoneNumber} />
                    <Detail label="Patient type" value={activeBill.patient.patientType} />
                    <Detail label="Sex" value={activeBill.patient.sex} />
                    <Detail label="Age" value={activeBill.patient.age} />
                  </dl>
                </section>

                <section className="mt-5">
                  <h3 className="mb-3 text-sm font-semibold text-slate-900">Appointment</h3>
                  <dl className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    <Detail label="Department" value={activeBill.patient.department} />
                    <Detail label="Assigned doctor" value={activeBill.patient.assignedDoctor} />
                    <Detail label="Visit date" value={activeBill.patient.preferredDate} />
                    <Detail label="Visit time" value={activeBill.patient.preferredTime} />
                    <Detail label="Booking source" value={activeBill.patient.bookingSource} />
                    <Detail label="Issued by" value={activeBill.issuedBy} />
                  </dl>
                </section>

                <section className="mt-5">
                  <h3 className="mb-3 text-sm font-semibold text-slate-900">Visit details</h3>
                  <dl className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    <Detail label="Reason for visit / symptoms" value={activeBill.patient.symptoms} />
                    <Detail label="Known case of" value={activeBill.patient.knownCaseOf} />
                    <Detail label="Remarks" value={activeBill.patient.remarks} />
                    <Detail label="Weight (kg)" value={activeBill.patient.weight} />
                  </dl>
                </section>

                <section className="mt-5">
                  <h3 className="mb-3 text-sm font-semibold text-slate-900">Medicines</h3>
                  {activeBill.medicines.length ? (
                    <div className="overflow-x-auto rounded-xl ring-1 ring-slate-200">
                      <table className="w-full min-w-[900px] text-sm">
                        <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                          <tr>
                            <th className="px-3 py-2.5">Medicine</th>
                            <th className="px-3 py-2.5">Source / quantity</th>
                            <th className="px-3 py-2.5">Dosage</th>
                            <th className="px-3 py-2.5">Frequency</th>
                            <th className="px-3 py-2.5">Duration</th>
                            <th className="px-3 py-2.5">Instructions</th>
                            <th className="px-3 py-2.5 text-right">Amount</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {activeBill.medicines.map((medicine, index) => (
                            <tr key={`${medicine.medicineName}-${index}`}>
                              <td className="px-3 py-2.5 font-medium text-slate-800">{medicine.medicineName}</td>
                              <td className="px-3 py-2.5 text-slate-600">
                                {medicine.source === 'inventory'
                                  ? `${medicine.quantityToDispense ?? 0} ${medicine.inventoryUnit ?? ''}`
                                  : 'Other'}
                              </td>
                              <td className="px-3 py-2.5 text-slate-600">{medicine.dosage || '—'}</td>
                              <td className="px-3 py-2.5 text-slate-600">{medicine.frequency || '—'}</td>
                              <td className="px-3 py-2.5 text-slate-600">{medicine.duration || '—'}</td>
                              <td className="px-3 py-2.5 text-slate-600">{medicine.instructions || '—'}</td>
                              <td className="px-3 py-2.5 text-right font-medium text-slate-800">
                                {medicine.source === 'inventory' ? formatAmount(medicine.lineTotal ?? 0) : '—'}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <p className="rounded-xl bg-slate-50 px-3 py-3 text-sm text-slate-500">No medicines recorded.</p>
                  )}
                </section>

                <section className="mt-6 border-t border-indigo-100 pt-4">
                  <div className="flex items-center justify-between gap-3 text-sm text-slate-600">
                    <span>Doctor consultation fee</span>
                    <span>{formatAmount(activeBill.consultationFee ?? activeBill.amount)}</span>
                  </div>
                  <div className="mt-2 flex items-center justify-between gap-3 text-sm text-slate-600">
                    <span>Inventory medicine charges</span>
                    <span>{formatAmount(Math.max(0, activeBill.amount - (activeBill.consultationFee ?? activeBill.amount)))}</span>
                  </div>
                  <div className="mt-3 flex items-center justify-between gap-3 rounded-xl bg-indigo-50 px-4 py-3 text-indigo-950">
                    <span className="font-semibold">Total due</span>
                    <span className="text-xl font-bold">{formatAmount(activeBill.amount)}</span>
                  </div>
                </section>
                <footer className="mt-5 border-t border-slate-100 pt-3 text-xs text-slate-500">
                  Invoice {activeBill.invoiceNumber} · Issued by {activeBill.issuedBy}
                </footer>
              </article>
            </>
          )}

          {!selectedAppointment && !activeBill && (
            <div className="billing-no-print flex min-h-64 flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white px-6 text-center">
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
                <BadgeIndianRupee className="h-6 w-6" />
              </span>
              <h2 className="mt-3 font-semibold text-slate-900">Select a completed visit</h2>
              <p className="mt-1 max-w-sm text-sm text-slate-500">
                Prepare a bill using the saved fee, review the patient record, then issue and download or print the invoice.
              </p>
            </div>
          )}
        </section>
      </div>

      {bills.length > 0 && (
        <section className="billing-no-print mt-6 overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-200/70">
          <header className="border-b border-slate-100 px-5 py-4">
            <h2 className="font-semibold text-slate-900">Previously issued bills</h2>
            <p className="mt-1 text-xs text-slate-500">Select any issued invoice to print or download it again.</p>
          </header>
          <div className="divide-y divide-slate-100">
            {bills.map(bill => (
              <div
                key={bill._id}
                className={`flex flex-wrap items-center gap-3 px-5 py-3 transition hover:bg-indigo-50/50 ${
                  selectedBill?._id === bill._id ? 'bg-indigo-50/70' : ''
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    setSelectedAppointment(null);
                    setSelectedBill(bill);
                  }}
                  className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-3 text-left"
                >
                  <span>
                    <span className="block text-sm font-semibold text-slate-900">{bill.patient.patientName}</span>
                    <span className="mt-0.5 block text-xs text-slate-500">
                      {bill.invoiceNumber} · {formatDate(bill.issuedAt)}
                    </span>
                  </span>
                  <span className="font-semibold text-slate-800">{formatAmount(bill.amount)}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setBillToDelete(bill);
                    setError('');
                  }}
                  aria-label={`Delete bill ${bill.invoiceNumber} for ${bill.patient.patientName}`}
                  disabled={deletingBillId === bill._id}
                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-rose-200 bg-white text-rose-600 transition hover:bg-rose-50 disabled:opacity-50"
                >
                  {deletingBillId === bill._id
                    ? <Loader2 className="h-4 w-4 animate-spin" />
                    : <Trash2 className="h-4 w-4" />}
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {isConfirmingIssue && selectedAppointment && (
        <div className="billing-no-print fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-sm">
          <section
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="confirm-issue-bill-title"
            aria-describedby="confirm-issue-bill-description"
            className="w-full max-w-md overflow-hidden rounded-2xl bg-white shadow-2xl ring-1 ring-slate-900/10"
          >
            <header className="flex items-start gap-4 p-5 sm:p-6">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600 ring-1 ring-amber-600/10">
                <AlertTriangle className="h-5 w-5" />
              </span>
              <div className="min-w-0 flex-1">
                <h2 id="confirm-issue-bill-title" className="text-lg font-semibold text-slate-900">
                  Confirm billing amount
                </h2>
                <p id="confirm-issue-bill-description" className="mt-2 text-sm leading-6 text-slate-600">
                  Are you sure you want to issue the bill for <span className="font-semibold text-slate-900">{selectedAppointment.patientName}</span>? The estimated total, including the <span className="font-semibold text-slate-900">{formatAmount(medicineSubtotal)}</span> inventory medicine charges, is <span className="font-semibold text-slate-900">{formatAmount((Number(fee) || 0) + medicineSubtotal)}</span>.
                </p>
                  {error && (
                    <p role="alert" className="mt-3 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
                      {error}
                    </p>
                  )}
              </div>
              <button
                type="button"
                aria-label="Close confirmation"
                disabled={isIssuing}
                onClick={() => setIsConfirmingIssue(false)}
                className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50"
              >
                <X className="h-5 w-5" />
              </button>
            </header>
            <footer className="flex flex-col-reverse gap-2 border-t border-slate-100 bg-slate-50/70 px-5 py-4 sm:flex-row sm:justify-end sm:px-6">
              <button
                type="button"
                disabled={isIssuing}
                onClick={() => setIsConfirmingIssue(false)}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
              >
                No, go back
              </button>
              <button
                type="button"
                onClick={() => void issueBill().then(issued => {
                  if (issued) setIsConfirmingIssue(false);
                })}
                disabled={isIssuing || isLoadingMedicineSubtotal || !!medicineSubtotalError}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 disabled:cursor-wait disabled:opacity-60"
              >
                {isIssuing && <Loader2 className="h-4 w-4 animate-spin" />}
                {isIssuing ? 'Issuing bill...' : 'Yes, issue bill'}
              </button>
            </footer>
          </section>
        </div>
      )}

      {billToDelete && (
        <div className="billing-no-print fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-sm">
          <section
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="delete-bill-title"
            aria-describedby="delete-bill-description"
            className="w-full max-w-md overflow-hidden rounded-2xl bg-white shadow-2xl ring-1 ring-slate-900/10"
          >
            <header className="flex items-start gap-4 p-5 sm:p-6">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-600 ring-1 ring-rose-600/10">
                <AlertTriangle className="h-5 w-5" />
              </span>
              <div className="min-w-0 flex-1">
                <h2 id="delete-bill-title" className="text-lg font-semibold text-slate-900">
                  Delete this bill?
                </h2>
                <p id="delete-bill-description" className="mt-2 text-sm leading-6 text-slate-600">
                  This will permanently delete invoice <span className="font-semibold text-slate-900">{billToDelete.invoiceNumber}</span> for <span className="font-semibold text-slate-900">{billToDelete.patient.patientName}</span>. The completed visit and saved fee will remain available to bill again.
                </p>
                {error && (
                  <p role="alert" className="mt-3 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
                    {error}
                  </p>
                )}
              </div>
              <button
                type="button"
                aria-label="Close delete confirmation"
                disabled={deletingBillId === billToDelete._id}
                onClick={() => setBillToDelete(null)}
                className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50"
              >
                <X className="h-5 w-5" />
              </button>
            </header>
            <footer className="flex flex-col-reverse gap-2 border-t border-slate-100 bg-slate-50/70 px-5 py-4 sm:flex-row sm:justify-end sm:px-6">
              <button
                type="button"
                disabled={deletingBillId === billToDelete._id}
                onClick={() => setBillToDelete(null)}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
              >
                No, keep bill
              </button>
              <button
                type="button"
                disabled={deletingBillId === billToDelete._id}
                onClick={() => void deleteBill()}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-rose-700 disabled:cursor-wait disabled:opacity-60"
              >
                {deletingBillId === billToDelete._id && <Loader2 className="h-4 w-4 animate-spin" />}
                {deletingBillId === billToDelete._id ? 'Deleting bill...' : 'Yes, delete bill'}
              </button>
            </footer>
          </section>
        </div>
      )}
    </div>
  );
}
