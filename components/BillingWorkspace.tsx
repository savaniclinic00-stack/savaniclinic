'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BadgeIndianRupee,
  CalendarDays,
  CheckCircle2,
  Download,
  FileText,
  Loader2,
  MessageCircle,
  Printer,
  Search,
  Trash2,
  X,
  UserRound,
  AlertTriangle,
} from 'lucide-react';
import {
  getBillDueAmount,
  getPatientPreviousDueAmount,
  type BillRecord,
} from '@/lib/billing';
import {
  formatDosage,
  formatFrequency,
  formatDuration,
} from '@/lib/medicine-prescription';
import {
  isValidPatientPhoneNumber,
  normalizePatientPhoneNumber,
} from '@/lib/patient-intake';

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
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

function formatPdfAmount(amount: number) {
  const formattedAmount = new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
  return `INR ${formattedAmount}`;
}

function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

function formatVisitDate(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return value;
  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
    .toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

function billValue(value: string | undefined, fallback = 'Not specified') {
  return value?.trim() || fallback;
}

function Detail({ label, value }: { label: string; value: string | number | undefined }) {
  return (
    <div className="min-w-0 rounded-lg bg-slate-50 px-2.5 py-1.5">
      <dt className="text-[9px] font-semibold uppercase tracking-wide text-slate-500">{label}</dt>
      <dd className="mt-0.5 break-words text-xs leading-4 text-slate-800">
        {value === '' || value === undefined ? 'Not specified' : value}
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

export default function BillingWorkspace({
  initialAppointmentId,
}: {
  initialAppointmentId?: string;
}) {
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [bills, setBills] = useState<BillRecord[]>([]);
  const [selectedAppointment, setSelectedAppointment] = useState<Appointment | null>(null);
  const [selectedBill, setSelectedBill] = useState<BillRecord | null>(null);
  const [billToDelete, setBillToDelete] = useState<BillRecord | null>(null);
  const [fee, setFee] = useState('');
  const [consultationDiscountPercent, setConsultationDiscountPercent] = useState('0');
  const [paidAmount, setPaidAmount] = useState('0');
  const [medicineSubtotal, setMedicineSubtotal] = useState(0);
  const [isLoadingMedicineSubtotal, setIsLoadingMedicineSubtotal] = useState(false);
  const [medicineSubtotalError, setMedicineSubtotalError] = useState('');
  const medicineChargeRequestId = useRef(0);
  const [search, setSearch] = useState('');
  const [billSearch, setBillSearch] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isIssuing, setIsIssuing] = useState(false);
  const [isConfirmingIssue, setIsConfirmingIssue] = useState(false);
  const [deletingBillId, setDeletingBillId] = useState<string | null>(null);
  const [paymentAmounts, setPaymentAmounts] = useState<Record<string, string>>({});
  const [recordingPaymentId, setRecordingPaymentId] = useState<string | null>(null);
  const [isDownloading, setIsDownloading] = useState(false);
  const [isConfirmingWhatsAppSend, setIsConfirmingWhatsAppSend] = useState(false);
  const [whatsAppRecipient, setWhatsAppRecipient] = useState('');
  const [isSendingWhatsApp, setIsSendingWhatsApp] = useState(false);
  const [whatsAppSendError, setWhatsAppSendError] = useState('');
  const [whatsAppSendSuccess, setWhatsAppSendSuccess] = useState('');
  const [error, setError] = useState('');

  const prepareBill = useCallback(async (appointment: Appointment) => {
    const requestId = ++medicineChargeRequestId.current;
    setSelectedAppointment(appointment);
    setSelectedBill(null);
    setWhatsAppSendSuccess('');
    setFee(appointment.price.toFixed(2));
    setConsultationDiscountPercent('0');
    setPaidAmount('0');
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
  }, []);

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
          if (initialAppointmentId) {
            const existingBill = billResult.find(
              bill => bill.appointmentId === initialAppointmentId
            );
            if (existingBill) {
              setSelectedAppointment(null);
              setSelectedBill(existingBill);
            } else {
              const appointment = appointmentResult.find(
                item => item._id === initialAppointmentId
              );
              if (!appointment) {
                setError('This appointment is not available for billing.');
              } else if (appointment.status !== 'Completed') {
                setError('Mark this appointment as completed before preparing its bill.');
              } else {
                void prepareBill(appointment);
              }
            }
          }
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
  }, [initialAppointmentId, prepareBill]);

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
  const filteredBills = useMemo(() => {
    const query = billSearch.trim().toLowerCase();
    return query
      ? bills.filter(bill =>
          bill.patient.patientName.toLowerCase().includes(query) ||
          bill.patient.patientCode.toLowerCase().includes(query)
        )
      : bills;
  }, [billSearch, bills]);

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
    const feeDiscountPercent = Number(consultationDiscountPercent);
    if (!Number.isFinite(feeDiscountPercent) || feeDiscountPercent < 0 || feeDiscountPercent > 100 ||
      !/^\d+(?:\.\d{1,2})?$/.test(consultationDiscountPercent.trim())) {
      setError('Enter a consultation fee discount from 0 to 100 with up to two decimal places.');
      return false;
    }
    const subtotal = Number((amount + medicineSubtotal).toFixed(2));
    const consultationFeeDiscountAmount = Number((amount * feeDiscountPercent / 100).toFixed(2));
    const total = Number((subtotal - consultationFeeDiscountAmount).toFixed(2));
    const paid = Number(paidAmount);
    if (!Number.isFinite(paid) || paid < 0 || paid > total ||
      !/^\d+(?:\.\d{1,2})?$/.test(paidAmount.trim())) {
      setError('Enter an amount paid between zero and the discounted total, with up to two decimal places.');
      return false;
    }

    setIsIssuing(true);
    setError('');
    try {
      const response = await fetch('/api/bills', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          appointmentId: selectedAppointment._id,
          amount,
          consultationDiscountPercent: feeDiscountPercent,
          paidAmount: paid,
        }),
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
      setWhatsAppSendSuccess('');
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

  async function recordPayment(bill: BillRecord) {
    const paymentAmount = Number(paymentAmounts[bill._id]);
    if (!Number.isFinite(paymentAmount) || paymentAmount <= 0 ||
      !/^\d+(?:\.\d{1,2})?$/.test(paymentAmounts[bill._id]?.trim() ?? '')) {
      setError('Enter a payment greater than zero with up to two decimal places.');
      return;
    }
    setRecordingPaymentId(bill._id);
    setError('');
    try {
      const response = await fetch(`/api/bills/${encodeURIComponent(bill._id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ paymentAmount }),
      });
      const result: unknown = await response.json();
      if (!response.ok) throw new Error(errorMessage(result, 'Could not record this payment.'));
      if (!isBill(result)) throw new Error('Received an invalid bill response.');
      setBills(current => current.map(existing => existing._id === result._id ? result : existing));
      if (selectedBill?._id === result._id) setSelectedBill(result);
      setPaymentAmounts(current => ({ ...current, [bill._id]: '' }));
    } catch (paymentError) {
      setError(paymentError instanceof Error ? paymentError.message : 'Could not record this payment.');
    } finally {
      setRecordingPaymentId(null);
    }
  }

  async function createBillPdf(bill: BillRecord) {
    try {
      const { jsPDF } = await import('jspdf');
      const pdf = new jsPDF({ unit: 'mm', format: 'a4' });
      const left = 14;
      const width = 182;
      const right = left + width;
      const pageBottom = 276;
      const primary = [79, 107, 237] as const;
      const dark = [15, 23, 42] as const;
      const muted = [100, 116, 139] as const;
      const border = [226, 232, 240] as const;
      const soft = [238, 242, 255] as const;
      let y = 14;

      function drawPageHeader() {
        pdf.setTextColor(...primary);
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(10);
        pdf.text('SAVANI CLINIC', left, 16);
        pdf.setTextColor(...dark);
        pdf.setFontSize(9);
        pdf.text('PATIENT BILL', right, 16, { align: 'right' });

        pdf.setTextColor(...dark);
        pdf.setFontSize(14);
        pdf.text('MEDICAL BILL & MEDICINE', left, 27);
        pdf.text('SUMMARY', left, 34);
        pdf.setTextColor(...muted);
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(7.5);
        pdf.text('INVOICE', right, 24, { align: 'right' });
        pdf.setFont('helvetica', 'normal');
        pdf.setFontSize(8.5);
        pdf.text(bill.invoiceNumber, right, 29, { align: 'right' });
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(7.5);
        pdf.text('ISSUED', right, 34, { align: 'right' });
        pdf.setFont('helvetica', 'normal');
        pdf.setFontSize(8.5);
        pdf.text(formatDate(bill.issuedAt), right, 39, { align: 'right' });
        pdf.setDrawColor(...primary);
        pdf.setLineWidth(0.5);
        pdf.line(left, 43, right, 43);
        y = 50;
      }

      function ensureSpace(height: number) {
        if (y + height <= pageBottom) return false;
        pdf.addPage();
        drawPageHeader();
        return true;
      }

      function drawSectionHeading(title: string) {
        ensureSpace(11);
        pdf.setFillColor(...soft);
        pdf.roundedRect(left, y - 3.5, width, 7, 1.5, 1.5, 'F');
        pdf.setTextColor(...dark);
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(8);
        pdf.text(title.toUpperCase(), left + 3, y + 0.8);
        y += 9;
      }

      function drawDetailSection(title: string, fields: Array<[string, string]>) {
        drawSectionHeading(title);
        const cellWidth = width / 2;

        for (let index = 0; index < fields.length; index += 2) {
          const first = fields[index];
          const second = fields[index + 1];
          const firstLines = pdf.splitTextToSize(first[1], cellWidth - 8);
          const secondLines = second ? pdf.splitTextToSize(second[1], cellWidth - 8) : [];
          const rowHeight = Math.max(13, 8 + Math.max(firstLines.length, secondLines.length) * 3.2);
          if (ensureSpace(rowHeight)) drawSectionHeading(`${title} (continued)`);

          pdf.setFillColor(248, 250, 252);
          pdf.setDrawColor(...border);
          pdf.roundedRect(left, y, width, rowHeight, 1.5, 1.5, 'FD');
          pdf.line(left + cellWidth, y, left + cellWidth, y + rowHeight);

          for (const [cellIndex, field] of [first, second].entries()) {
            if (!field) continue;
            const x = left + cellIndex * cellWidth + 4;
            const lines = cellIndex === 0 ? firstLines : secondLines;
            pdf.setTextColor(...muted);
            pdf.setFont('helvetica', 'normal');
            pdf.setFontSize(7);
            pdf.text(field[0], x, y + 4.2);
            pdf.setTextColor(...dark);
            pdf.setFont('helvetica', 'bold');
            pdf.setFontSize(8);
            pdf.text(lines, x, y + 8.5);
          }
          y += rowHeight + 1;
        }
        y += 1;
      }

      drawPageHeader();
      const sexAge = `${billValue(bill.patient.sex)} / ${billValue(bill.patient.age, 'Not stated')}`;
      const visitDateTime = `${formatVisitDate(bill.patient.preferredDate)}${bill.patient.preferredTime ? ` at ${bill.patient.preferredTime}` : ''}`;
      drawDetailSection('Patient information', [
        ['Patient name', billValue(bill.patient.patientName)],
        ['Patient code', billValue(bill.patient.patientCode)],
        ['Phone', billValue(bill.patient.phoneNumber)],
        ['Patient type', billValue(bill.patient.patientType)],
        ['Sex / age', sexAge],
        ['Department', billValue(bill.patient.department)],
      ]);
      drawDetailSection('Appointment & visit details', [
        ['Visit date & time', visitDateTime],
        ['Booking source', billValue(bill.patient.bookingSource)],
        ['Assigned doctor', billValue(bill.patient.assignedDoctor)],
        ['Reason for visit', billValue(bill.patient.symptoms, 'Not provided')],
        ['Known case / remarks', [bill.patient.knownCaseOf, bill.patient.remarks].filter(Boolean).join(' / ') || 'Not specified'],
        ['Weight', bill.patient.weight ? `${bill.patient.weight} kg` : 'Not recorded'],
      ]);

      const allClinicalDetails: Array<[string, string]> = [
        ['Medical history', bill.patient.history],
        ['Sensitivity', bill.patient.sensitiveTo],
        ['Past personal history', bill.patient.pastPersonalHistory],
        ['Temperature', bill.patient.temperature],
        ['Blood pressure', bill.patient.bloodPressure],
        ['RBS', bill.patient.rbs],
        ['SpO2', bill.patient.spo2],
        ['Investigation findings', bill.patient.investigationFindings],
      ];
      const clinicalDetails = allClinicalDetails.filter(([, value]) => Boolean(value.trim()));
      if (clinicalDetails.length) drawDetailSection('Clinical observations', clinicalDetails);

      drawSectionHeading('Medicine & dosage schedule');
      if (bill.medicines.length) {
        const columnWidths = [52, 22, 28, 21, 17, 21, 21];
        const columnTitles = ['MEDICINE', 'DOSE', 'FREQUENCY', 'DURATION', 'QTY', 'UNIT PRICE', 'AMOUNT'];
        const drawMedicineHeader = () => {
          pdf.setFillColor(...soft);
          pdf.setDrawColor(...border);
          pdf.rect(left, y, width, 7.5, 'FD');
          let x = left;
          columnTitles.forEach((title, index) => {
            pdf.setTextColor(...dark);
            pdf.setFont('helvetica', 'bold');
            pdf.setFontSize(6);
            pdf.text(title, x + 2, y + 5);
            x += columnWidths[index];
            if (index < columnTitles.length - 1) pdf.line(x, y, x, y + 7.5);
          });
          y += 7.5;
        };
        drawMedicineHeader();

        bill.medicines.forEach((medicine, index) => {
          const source = medicine.source === 'inventory' ? 'Clinic inventory' : 'Other';
          const medicineDescription = [
            billValue(medicine.medicineName),
            source,
            medicine.discountPercent ? `${medicine.discountPercent}% medicine discount` : '',
            medicine.instructions ? `Instructions: ${medicine.instructions}` : '',
          ].filter(Boolean).join('\n');
          const values = [
            medicineDescription,
            formatDosage(medicine.dosage),
            formatFrequency(medicine.frequency),
            formatDuration(medicine.duration),
            medicine.source === 'inventory'
              ? `${medicine.quantityToDispense ?? 0} ${medicine.inventoryUnit ?? ''}`.trim()
              : '-',
            medicine.source === 'inventory' ? formatPdfAmount(medicine.unitPrice ?? 0) : '-',
            medicine.source === 'inventory' ? formatPdfAmount(medicine.lineTotal ?? 0) : '-',
          ];
          const wrappedValues = values.map((value, valueIndex) =>
            pdf.splitTextToSize(value, columnWidths[valueIndex] - 4)
          );
          const rowHeight = Math.max(10, 4 + Math.max(...wrappedValues.map(lines => lines.length)) * 3);
          if (ensureSpace(rowHeight + 9)) {
            drawSectionHeading('Medicine & dosage schedule (continued)');
            drawMedicineHeader();
          }

          const rowFill = index % 2 === 0 ? [255, 255, 255] : [248, 250, 252];
          pdf.setFillColor(rowFill[0], rowFill[1], rowFill[2]);
          pdf.setDrawColor(...border);
          pdf.rect(left, y, width, rowHeight, 'FD');
          let x = left;
          wrappedValues.forEach((lines, valueIndex) => {
            pdf.setTextColor(valueIndex === 0 ? dark[0] : muted[0], valueIndex === 0 ? dark[1] : muted[1], valueIndex === 0 ? dark[2] : muted[2]);
            pdf.setFont('helvetica', valueIndex === 0 ? 'bold' : 'normal');
            pdf.setFontSize(7);
            const isAmount = valueIndex >= 5;
            pdf.text(lines, isAmount ? x + columnWidths[valueIndex] - 2 : x + 2, y + 4.5, {
              align: isAmount ? 'right' : 'left',
            });
            x += columnWidths[valueIndex];
            if (valueIndex < wrappedValues.length - 1) pdf.line(x, y, x, y + rowHeight);
          });
          y += rowHeight;
        });
      } else {
        pdf.setTextColor(...muted);
        pdf.setFont('helvetica', 'normal');
        pdf.setFontSize(8.5);
        pdf.text('No medicines recorded.', left, y);
        y += 7;
      }

      const consultationFee = bill.consultationFee ?? bill.amount;
      const medicineSubtotal = bill.medicines.reduce((total, medicine) =>
        total + (medicine.source === 'inventory' ? medicine.lineTotal ?? 0 : 0), 0);
      const subtotal = Number((consultationFee + medicineSubtotal).toFixed(2));
      const consultationDiscountAmount = bill.consultationDiscountAmount ?? 0;
      const previousDueAmount = bill.previousDueAmount ?? 0;
      ensureSpace(84);
      drawSectionHeading('Bill summary');
      pdf.setTextColor(...dark);
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(8.5);
      pdf.text('Doctor consultation fee', left + 3, y + 2);
      pdf.text(formatPdfAmount(consultationFee), right - 3, y + 2, { align: 'right' });
      y += 7;
      pdf.setTextColor(...muted);
      pdf.text('Inventory medicine charges', left + 3, y + 2);
      pdf.text(formatPdfAmount(medicineSubtotal), right - 3, y + 2, { align: 'right' });
      y += 7;
      pdf.setTextColor(...dark);
      pdf.text('Subtotal', left + 3, y + 2);
      pdf.text(formatPdfAmount(subtotal), right - 3, y + 2, { align: 'right' });
      y += 7;
      pdf.setTextColor(...muted);
      pdf.text(`Consultation fee discount (${bill.consultationDiscountPercent ?? 0}%)`, left + 3, y + 2);
      pdf.text(`-${formatPdfAmount(consultationDiscountAmount)}`, right - 3, y + 2, { align: 'right' });
      y += 7;
      pdf.setFillColor(...soft);
      pdf.setDrawColor(...primary);
      pdf.roundedRect(left, y, width, 14, 1.5, 1.5, 'FD');
      pdf.setTextColor(...dark);
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(10);
      pdf.text('TOTAL AMOUNT', left + 4, y + 9);
      pdf.setTextColor(...primary);
      pdf.setFontSize(12);
      pdf.text(formatPdfAmount(bill.amount), right - 4, y + 9, { align: 'right' });
      y += 19;
      pdf.setTextColor(...dark);
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(8.5);
      pdf.text(`Paid: ${formatPdfAmount(bill.paidAmount ?? 0)}`, left + 3, y + 2);
      pdf.text(`Due: ${formatPdfAmount(getBillDueAmount(bill))}`, right - 3, y + 2, { align: 'right' });
      y += 7;
      pdf.setTextColor(...muted);
      pdf.text(`Previous due at issue: ${formatPdfAmount(previousDueAmount)}`, left + 3, y + 2);
      pdf.text(
        `Total pending at issue: ${formatPdfAmount(previousDueAmount + getBillDueAmount(bill))}`,
        right - 3,
        y + 2,
        { align: 'right' }
      );

      const pageCount = pdf.getNumberOfPages();
      for (let page = 1; page <= pageCount; page += 1) {
        pdf.setPage(page);
        pdf.setDrawColor(...border);
        pdf.line(left, 283, right, 283);
        pdf.setTextColor(...muted);
        pdf.setFont('helvetica', 'normal');
        pdf.setFontSize(7.5);
        pdf.text(`Issued by ${billValue(bill.issuedBy)}  |  PATIENT COPY`, left, 288);
        pdf.text(`${page} / ${pageCount}`, right, 288, { align: 'right' });
      }
      return pdf;
    } catch (pdfError) {
      throw pdfError instanceof Error ? pdfError : new Error('Could not generate the bill PDF.');
    }
  }

  async function downloadPdf(bill: BillRecord) {
    setIsDownloading(true);
    setError('');
    try {
      const pdf = await createBillPdf(bill);
      pdf.save(`bill-${bill.invoiceNumber}.pdf`);
    } catch (downloadError) {
      setError(downloadError instanceof Error ? downloadError.message : 'Could not download the PDF.');
    } finally {
      setIsDownloading(false);
    }
  }

  async function sendBillByWhatsApp(bill: BillRecord) {
    if (isSendingWhatsApp) return;

    const recipient = normalizePatientPhoneNumber(whatsAppRecipient);
    if (!isValidPatientPhoneNumber(recipient)) {
      setWhatsAppSendError('Enter a valid 10-digit WhatsApp number, optionally with the +91 country code.');
      return;
    }

    setIsSendingWhatsApp(true);
    setWhatsAppSendError('');
    try {
      const pdf = await createBillPdf(bill);
      const formData = new FormData();
      formData.set('recipientPhoneNumber', whatsAppRecipient);
      formData.set(
        'file',
        pdf.output('blob'),
        `bill-${bill.invoiceNumber}.pdf`
      );

      const response = await fetch(`/api/bills/${encodeURIComponent(bill._id)}/whatsapp`, {
        method: 'POST',
        body: formData,
      });
      const result: unknown = await response.json();
      if (!response.ok) {
        throw new Error(errorMessage(result, 'WhatsApp could not send this bill. Please try again.'));
      }
      if (
        !result ||
        typeof result !== 'object' ||
        !('status' in result) ||
        result.status !== 'sent'
      ) {
        throw new Error('Received an invalid WhatsApp delivery response.');
      }

      setWhatsAppSendSuccess(`WhatsApp accepted the bill PDF for delivery to +91 ${recipient}.`);
      setIsConfirmingWhatsAppSend(false);
    } catch (sendError) {
      setWhatsAppSendError(
        sendError instanceof Error
          ? sendError.message
          : 'WhatsApp could not send this bill. Please try again.'
      );
    } finally {
      setIsSendingWhatsApp(false);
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
  const billSubtotal = Number(((Number(fee) || 0) + medicineSubtotal).toFixed(2));
  const consultationFeeDiscountAmount = Number(
    ((Number(fee) || 0) * (Number(consultationDiscountPercent) || 0) / 100).toFixed(2)
  );
  const discountedBillTotal = Number((billSubtotal - consultationFeeDiscountAmount).toFixed(2));
  const estimatedDue = Number(Math.max(
    0,
    discountedBillTotal - (Number(paidAmount) || 0)
  ).toFixed(2));
  const previousDueAmount = selectedAppointment
    ? getPatientPreviousDueAmount(bills, selectedAppointment)
    : 0;
  const totalPatientDue = Number((previousDueAmount + estimatedDue).toFixed(2));
  const activeBillClinicalDetails = activeBill
    ? [
        { label: 'Medical history', value: activeBill.patient.history },
        { label: 'Sensitivity', value: activeBill.patient.sensitiveTo },
        { label: 'Past personal history', value: activeBill.patient.pastPersonalHistory },
        { label: 'Temperature', value: activeBill.patient.temperature },
        { label: 'Blood pressure', value: activeBill.patient.bloodPressure },
        { label: 'RBS', value: activeBill.patient.rbs },
        { label: 'SpO2', value: activeBill.patient.spo2 },
        { label: 'Investigation findings', value: activeBill.patient.investigationFindings },
      ].filter(detail => Boolean(detail.value?.trim()))
    : [];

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
              <label className="mt-3 block text-sm font-medium text-slate-700">
                Consultation fee discount (%)
                <input
                  type="number"
                  min={0}
                  max={100}
                  step="0.01"
                  value={consultationDiscountPercent}
                  onChange={event => setConsultationDiscountPercent(event.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-indigo-400 focus:ring-4 focus:ring-indigo-500/10"
                />
              </label>
              <div className="mt-4 flex items-center justify-between rounded-xl bg-indigo-50 px-4 py-3">
                <span className="text-sm font-semibold text-indigo-900">Consultation fee before discount</span>
                <span className="text-lg font-bold text-indigo-900">{formatAmount(Number(fee) || 0)}</span>
              </div>
              <div className="mt-2 flex items-center justify-between gap-3 text-sm text-slate-600">
                <span>Inventory medicine charges (after medicine discounts)</span>
                <span>
                  {isLoadingMedicineSubtotal ? 'Loading...' : formatAmount(medicineSubtotal)}
                </span>
              </div>
              <div className="mt-3 space-y-2 rounded-xl border border-indigo-100 px-4 py-3">
                <div className="flex items-center justify-between gap-3 text-sm text-slate-600">
                  <span>Subtotal</span>
                  <span>{formatAmount(billSubtotal)}</span>
                </div>
                <div className="flex items-center justify-between gap-3 text-sm text-slate-600">
                  <span>Consultation fee discount ({Number(consultationDiscountPercent) || 0}%)</span>
                  <span>-{formatAmount(consultationFeeDiscountAmount)}</span>
                </div>
                <div className="flex items-center justify-between gap-3 border-t border-indigo-100 pt-2 text-sm text-slate-600">
                  <span>Previous pending balance</span>
                  <span>{formatAmount(previousDueAmount)}</span>
                </div>
                <div className="flex items-center justify-between gap-3 border-t border-indigo-100 pt-2">
                  <span className="font-semibold text-slate-800">This visit&apos;s bill</span>
                  <span className="text-lg font-bold text-slate-900">
                    {formatAmount(discountedBillTotal)}
                  </span>
                </div>
                <label className="block text-sm font-medium text-slate-700">
                  Amount paid (INR)
                  <input
                    type="text"
                    inputMode="decimal"
                    value={paidAmount}
                    onChange={event => setPaidAmount(event.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-400 focus:ring-4 focus:ring-indigo-500/10"
                  />
                </label>
                <div className="flex items-center justify-between gap-3 rounded-lg bg-amber-50 px-3 py-2 text-amber-900">
                  <span className="font-semibold">Remaining due for this visit</span>
                  <span className="font-bold">{formatAmount(estimatedDue)}</span>
                </div>
                <div className="flex items-center justify-between gap-3 rounded-lg bg-rose-50 px-3 py-2 text-rose-900">
                  <span className="font-semibold">Total pending after this visit</span>
                  <span className="font-bold">{formatAmount(totalPatientDue)}</span>
                </div>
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
                  <button
                    type="button"
                    onClick={() => {
                      setWhatsAppRecipient(activeBill.patient.phoneNumber);
                      setWhatsAppSendError(activeBill.patient.phoneNumber.trim()
                        ? ''
                        : 'No phone number is saved on this bill. Enter a WhatsApp number to continue.');
                      setWhatsAppSendSuccess('');
                      setIsConfirmingWhatsAppSend(true);
                    }}
                    className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-3 py-2 text-sm font-semibold text-white transition hover:bg-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:ring-offset-2"
                    aria-label={`Open WhatsApp to send bill ${activeBill.invoiceNumber}`}
                    title="Open WhatsApp to send bill"
                  >
                    <MessageCircle className="h-4 w-4" />
                    WhatsApp
                  </button>
                </div>
              </div>
              {whatsAppSendSuccess && (
                <p role="status" className="billing-no-print mb-3 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
                  {whatsAppSendSuccess}
                </p>
              )}
              <article
                id="billing-print-document"
                className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5"
              >
                <header className="billing-print-section flex flex-col justify-between gap-3 border-b-2 border-indigo-100 pb-3 sm:flex-row sm:items-start">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-[0.16em] text-indigo-600">Savani Clinic</p>
                    <h2 className="mt-2 text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
                      Medical Bill &amp; Medicine Summary
                    </h2>
                  </div>
                  <dl className="text-sm sm:text-right">
                    <dt className="text-xs font-semibold uppercase tracking-wide text-indigo-600">Patient bill</dt>
                    <dd className="mt-1 font-semibold text-slate-900">Invoice</dd>
                    <dt className="mt-1 text-xs font-medium uppercase tracking-wide text-slate-500">Invoice number</dt>
                    <dd className="mt-1 font-semibold text-slate-900">{activeBill.invoiceNumber}</dd>
                    <dt className="mt-2 text-xs font-medium uppercase tracking-wide text-slate-500">Issued</dt>
                    <dd className="mt-1 text-slate-700">{formatDate(activeBill.issuedAt)}</dd>
                  </dl>
                </header>

                <section className="billing-print-section mt-3">
                  <h3 className="mb-2 text-sm font-bold uppercase tracking-wide text-slate-800">Patient information</h3>
                  <dl className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                    <Detail label="Patient name" value={activeBill.patient.patientName} />
                    <Detail label="Patient code" value={activeBill.patient.patientCode} />
                    <Detail label="Phone" value={activeBill.patient.phoneNumber} />
                    <Detail label="Patient type" value={activeBill.patient.patientType} />
                    <Detail
                      label="Sex / age"
                      value={`${billValue(activeBill.patient.sex)} / ${billValue(activeBill.patient.age, 'Not stated')}`}
                    />
                    <Detail label="Department" value={activeBill.patient.department} />
                  </dl>
                </section>

                <section className="billing-print-section mt-3">
                  <h3 className="mb-2 text-sm font-bold uppercase tracking-wide text-slate-800">
                    Appointment &amp; visit details
                  </h3>
                  <dl className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                    <Detail
                      label="Visit date & time"
                      value={billValue(`${formatVisitDate(activeBill.patient.preferredDate)}${activeBill.patient.preferredTime ? ` at ${activeBill.patient.preferredTime}` : ''}`)}
                    />
                    <Detail label="Booking source" value={activeBill.patient.bookingSource} />
                    <Detail label="Assigned doctor" value={activeBill.patient.assignedDoctor} />
                    <Detail label="Reason for visit" value={billValue(activeBill.patient.symptoms, 'Not provided')} />
                    <Detail
                      label="Known case / remarks"
                      value={[activeBill.patient.knownCaseOf, activeBill.patient.remarks].filter(Boolean).join(' / ') || 'Not specified'}
                    />
                    <Detail
                      label="Weight"
                      value={activeBill.patient.weight ? `${activeBill.patient.weight} kg` : 'Not recorded'}
                    />
                  </dl>
                </section>

                {activeBillClinicalDetails.length > 0 && (
                  <section className="billing-print-section mt-3">
                    <h3 className="mb-2 text-sm font-bold uppercase tracking-wide text-slate-800">Clinical observations</h3>
                    <dl className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                      {activeBillClinicalDetails.map(detail => (
                        <Detail key={detail.label} label={detail.label} value={detail.value} />
                      ))}
                    </dl>
                  </section>
                )}

                <section className="billing-print-section mt-4">
                  <h3 className="mb-2 text-sm font-bold uppercase tracking-wide text-slate-800">
                    Medicine &amp; dosage schedule
                  </h3>
                  {activeBill.medicines.length ? (
                    <div className="overflow-hidden rounded-xl border border-slate-200">
                      <table className="w-full table-fixed text-left text-[11px] sm:text-xs">
                        <thead className="bg-indigo-50 text-[10px] font-semibold uppercase tracking-wide text-slate-600 sm:text-xs">
                          <tr>
                            <th className="w-[28%] px-2 py-1.5 sm:px-3">Medicine</th>
                            <th className="w-[12%] px-1.5 py-1.5 sm:px-2">Dose</th>
                            <th className="w-[14%] px-1.5 py-1.5 sm:px-2">Frequency</th>
                            <th className="w-[12%] px-1.5 py-1.5 sm:px-2">Duration</th>
                            <th className="w-[10%] px-1.5 py-1.5 sm:px-2">Qty</th>
                            <th className="w-[12%] px-1.5 py-1.5 sm:px-2">Unit price</th>
                            <th className="w-[12%] px-1.5 py-1.5 text-right sm:px-2">Amount</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {activeBill.medicines.map((medicine, index) => (
                            <tr key={`${medicine.medicineName}-${index}`}>
                              <td className="break-words px-2 py-1.5 sm:px-3">
                                <span className="block font-semibold text-slate-800">{medicine.medicineName}</span>
                                <span className="block text-[9px] text-slate-500 sm:text-[10px]">
                                  {medicine.source === 'inventory' ? 'Clinic inventory' : 'Other'}
                                  {medicine.discountPercent
                                    ? ` · ${medicine.discountPercent}% medicine discount`
                                    : ''}
                                  {medicine.instructions ? ` · ${medicine.instructions}` : ''}
                                </span>
                              </td>
                              <td className="break-words px-1.5 py-1.5 text-slate-600 sm:px-2">{formatDosage(medicine.dosage)}</td>
                              <td className="break-words px-1.5 py-1.5 text-slate-600 sm:px-2">{formatFrequency(medicine.frequency)}</td>
                              <td className="break-words px-1.5 py-1.5 text-slate-600 sm:px-2">{formatDuration(medicine.duration)}</td>
                              <td className="break-words px-1.5 py-1.5 text-slate-600 sm:px-2">
                                {medicine.source === 'inventory'
                                  ? `${medicine.quantityToDispense ?? 0} ${medicine.inventoryUnit ?? ''}`.trim()
                                  : '—'}
                              </td>
                              <td className="break-words px-1.5 py-1.5 text-slate-600 sm:px-2">
                                {medicine.source === 'inventory' ? formatAmount(medicine.unitPrice ?? 0) : '—'}
                              </td>
                              <td className="break-words px-1.5 py-1.5 text-right font-semibold text-slate-800 sm:px-2">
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

                <section className="billing-print-section mt-4 border-t border-indigo-100 pt-3">
                  <div className="flex items-center justify-between gap-3 text-xs text-slate-600">
                    <span>Doctor consultation fee</span>
                    <span>{formatAmount(activeBill.consultationFee ?? activeBill.amount)}</span>
                  </div>
                  <div className="mt-1 flex items-center justify-between gap-3 text-xs text-slate-600">
                    <span>Inventory medicine charges</span>
                    <span>
                      {formatAmount(activeBill.medicines.reduce((total, medicine) =>
                        total + (medicine.source === 'inventory' ? medicine.lineTotal ?? 0 : 0), 0))}
                    </span>
                  </div>
                  <div className="mt-1 flex items-center justify-between gap-3 text-xs text-slate-600">
                    <span>Subtotal</span>
                    <span>
                      {formatAmount((activeBill.consultationFee ?? activeBill.amount) +
                        activeBill.medicines.reduce((total, medicine) =>
                          total + (medicine.source === 'inventory' ? medicine.lineTotal ?? 0 : 0), 0))}
                    </span>
                  </div>
                  <div className="mt-1 flex items-center justify-between gap-3 text-xs text-slate-600">
                    <span>Consultation fee discount ({activeBill.consultationDiscountPercent ?? 0}%)</span>
                    <span>-{formatAmount(activeBill.consultationDiscountAmount ?? 0)}</span>
                  </div>
                  <div className="mt-2 flex items-center justify-between gap-3 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2 text-slate-900">
                    <span className="font-bold uppercase tracking-wide">Total amount</span>
                    <span className="text-lg font-bold text-indigo-600">{formatAmount(activeBill.amount)}</span>
                  </div>
                  <div className="mt-2 flex items-center justify-between gap-3 text-xs text-slate-600">
                    <span>Amount paid</span>
                    <span>{formatAmount(activeBill.paidAmount ?? 0)}</span>
                  </div>
                  <div className="mt-1 flex items-center justify-between gap-3 text-xs text-slate-600">
                    <span>Previous due at issue</span>
                    <span>{formatAmount(activeBill.previousDueAmount ?? 0)}</span>
                  </div>
                  <div className="mt-1 flex items-center justify-between gap-3 text-sm font-semibold text-amber-800">
                    <span>Remaining due for this visit</span>
                    <span>{formatAmount(getBillDueAmount(activeBill))}</span>
                  </div>
                  <div className="mt-1 flex items-center justify-between gap-3 rounded-lg bg-rose-50 px-3 py-2 text-sm font-bold text-rose-900">
                    <span>Total pending at issue</span>
                    <span>{formatAmount((activeBill.previousDueAmount ?? 0) + getBillDueAmount(activeBill))}</span>
                  </div>
                </section>
                <footer className="billing-print-section mt-3 flex items-center justify-between gap-3 border-t border-slate-200 pt-2 text-xs text-slate-500">
                  <span>Issued by {billValue(activeBill.issuedBy)}</span>
                  <span className="font-bold tracking-wide text-indigo-600">PATIENT COPY</span>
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
            <label className="relative mt-3 block max-w-md">
              <span className="sr-only">Search previously issued bills by patient name or code</span>
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={billSearch}
                onChange={event => setBillSearch(event.target.value)}
                placeholder="Search by patient name or code"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-3 text-sm outline-none focus:border-indigo-400 focus:bg-white focus:ring-4 focus:ring-indigo-500/10"
              />
            </label>
          </header>
          <div className="divide-y divide-slate-100">
            {filteredBills.map(bill => (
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
                    setWhatsAppSendSuccess('');
                  }}
                  className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-3 text-left"
                >
                  <span>
                    <span className="block text-sm font-semibold text-slate-900">{bill.patient.patientName}</span>
                    <span className="mt-0.5 block text-xs text-slate-500">
                      {bill.invoiceNumber} · {formatDate(bill.issuedAt)}
                    </span>
                    <span className="mt-1 block text-xs font-medium text-amber-700">
                      Due: {formatAmount(getBillDueAmount(bill))}
                    </span>
                  </span>
                  <span className="font-semibold text-slate-800">{formatAmount(bill.amount)}</span>
                </button>
                {getBillDueAmount(bill) > 0 && (
                  <div className="flex w-full flex-wrap items-center gap-2 pl-12 sm:w-auto sm:pl-0">
                    <label className="sr-only" htmlFor={`payment-${bill._id}`}>Payment amount</label>
                    <input
                      id={`payment-${bill._id}`}
                      type="number"
                      min="0.01"
                      max={getBillDueAmount(bill)}
                      step="0.01"
                      value={paymentAmounts[bill._id] ?? ''}
                      onChange={event => setPaymentAmounts(current => ({
                        ...current,
                        [bill._id]: event.target.value,
                      }))}
                      placeholder="Payment amount"
                      className="w-36 rounded-lg border border-slate-200 px-2.5 py-2 text-sm outline-none focus:border-indigo-400 focus:ring-4 focus:ring-indigo-500/10"
                    />
                    <button
                      type="button"
                      onClick={() => void recordPayment(bill)}
                      disabled={recordingPaymentId === bill._id}
                      className="rounded-lg bg-amber-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-amber-700 disabled:opacity-50"
                    >
                      {recordingPaymentId === bill._id ? 'Saving...' : 'Record payment'}
                    </button>
                  </div>
                )}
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
            {filteredBills.length === 0 && (
              <p className="p-6 text-center text-sm text-slate-500">
                No issued bills match that patient name or code.
              </p>
            )}
          </div>
        </section>
      )}

      {isConfirmingWhatsAppSend && activeBill && (
        <div className="billing-no-print fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-sm">
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="confirm-whatsapp-bill-title"
            aria-describedby="confirm-whatsapp-bill-description"
            className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white shadow-2xl ring-1 ring-slate-900/10"
          >
            <header className="flex items-start gap-4 border-b border-slate-100 p-5 sm:p-6">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 ring-1 ring-emerald-600/10">
                <MessageCircle className="h-5 w-5" />
              </span>
              <div className="min-w-0 flex-1">
                <h2 id="confirm-whatsapp-bill-title" className="text-lg font-semibold text-slate-900">
                  Send bill PDF through WhatsApp?
                </h2>
                <p id="confirm-whatsapp-bill-description" className="mt-1 text-sm leading-6 text-slate-600">
                  The PDF will be sent to the selected recipient from the clinic&apos;s WhatsApp Business account, with no text message or caption.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close WhatsApp confirmation"
                disabled={isSendingWhatsApp}
                onClick={() => setIsConfirmingWhatsAppSend(false)}
                className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50"
              >
                <X className="h-5 w-5" />
              </button>
            </header>

            <div className="space-y-5 p-5 sm:p-6">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Patient</p>
                    <p className="mt-1 font-semibold text-slate-900">{activeBill.patient.patientName}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Invoice</p>
                    <p className="mt-1 font-semibold text-slate-900">{activeBill.invoiceNumber}</p>
                  </div>
                </div>
                <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div>
                    <dt className="text-xs text-slate-500">Visit date &amp; time</dt>
                    <dd className="mt-1 text-sm font-medium text-slate-800">
                      {formatVisitDate(activeBill.patient.preferredDate)}
                      {activeBill.patient.preferredTime ? ` at ${activeBill.patient.preferredTime}` : ''}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Total</dt>
                    <dd className="mt-1 text-sm font-semibold text-slate-900">{formatAmount(activeBill.amount)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Paid</dt>
                    <dd className="mt-1 text-sm font-medium text-slate-800">
                      {formatAmount(activeBill.paidAmount ?? 0)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Due</dt>
                    <dd className="mt-1 text-sm font-medium text-amber-700">
                      {formatAmount(activeBill.dueAmount ?? 0)}
                    </dd>
                  </div>
                </dl>
                <p className="mt-3 border-t border-slate-200 pt-3 text-xs text-slate-500">
                  The issued PDF includes the bill details and {activeBill.medicines.length} medicine item{activeBill.medicines.length === 1 ? '' : 's'}.
                </p>
              </div>

              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Phone number saved on the bill
                </p>
                <p className="mt-1 rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-700">
                  {billValue(activeBill.patient.phoneNumber, 'No phone number saved')}
                </p>
              </div>

              <div>
                <label htmlFor="whatsapp-recipient-number" className="text-sm font-semibold text-slate-800">
                  WhatsApp recipient number
                </label>
                <input
                  id="whatsapp-recipient-number"
                  type="tel"
                  autoComplete="tel"
                  inputMode="tel"
                  value={whatsAppRecipient}
                  onChange={event => {
                    setWhatsAppRecipient(event.target.value);
                    setWhatsAppSendError('');
                  }}
                  placeholder="10-digit number or +91 number"
                  disabled={isSendingWhatsApp}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm text-slate-800 outline-none transition focus:border-emerald-400 focus:ring-4 focus:ring-emerald-500/10 disabled:bg-slate-50"
                />
                <p className="mt-1.5 text-xs leading-5 text-slate-500">
                  You may edit the recipient for this message only. This will not update the patient number on the issued bill.
                </p>
              </div>

              {whatsAppSendError && (
                <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-sm text-rose-700">
                  {whatsAppSendError}
                </p>
              )}
            </div>

            <footer className="flex flex-col-reverse gap-2 border-t border-slate-100 bg-slate-50/70 px-5 py-4 sm:flex-row sm:justify-end sm:px-6">
              <button
                type="button"
                disabled={isSendingWhatsApp}
                onClick={() => setIsConfirmingWhatsAppSend(false)}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isSendingWhatsApp || !whatsAppRecipient.trim()}
                onClick={() => void sendBillByWhatsApp(activeBill)}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700 disabled:cursor-wait disabled:opacity-60"
              >
                {isSendingWhatsApp
                  ? <Loader2 className="h-4 w-4 animate-spin" />
                  : <MessageCircle className="h-4 w-4" />}
                {isSendingWhatsApp ? 'Sending PDF...' : 'Send PDF on WhatsApp'}
              </button>
            </footer>
          </section>
        </div>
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
                  Are you sure you want to issue the bill for <span className="font-semibold text-slate-900">{selectedAppointment.patientName}</span>? This visit&apos;s total is <span className="font-semibold text-slate-900">{formatAmount(discountedBillTotal)}</span>. Previous pending is <span className="font-semibold text-slate-900">{formatAmount(previousDueAmount)}</span>, so the total pending after the recorded payment will be <span className="font-semibold text-slate-900">{formatAmount(totalPatientDue)}</span>.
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
