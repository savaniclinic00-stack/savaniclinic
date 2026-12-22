import { normalizePatientPhoneNumber } from '@/lib/patient-intake';

export interface BillPatient {
  patientName: string;
  phoneNumber: string;
  patientCode: string;
  patientType: string;
  sex: string;
  age: string;
  department: string;
  assignedDoctor: string;
  preferredDate: string;
  preferredTime: string;
  bookingSource: string;
  symptoms: string;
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
}

export interface BillMedicine {
  medicineName: string;
  source?: 'inventory' | 'other';
  quantityToDispense?: number;
  inventoryUnit?: string;
  unitPrice?: number;
  lineTotal?: number;
  discountPercent?: number;
  dosage: string;
  frequency: string;
  duration: string;
  instructions: string;
}

export interface BillPayment {
  amount: number;
  receivedAt: Date;
}

export interface BillRecord {
  _id: string;
  appointmentId: string;
  invoiceNumber: string;
  issuedAt: string;
  amount: number;
  previousDueAmount?: number;
  consultationFee?: number;
  consultationDiscountPercent?: number;
  consultationDiscountAmount?: number;
  paidAmount?: number;
  dueAmount?: number;
  issuedBy: string;
  patient: BillPatient;
  medicines: BillMedicine[];
}

type BillBalanceRecord = Pick<BillRecord, 'amount' | 'dueAmount' | 'paidAmount' | 'patient'>;

export function getBillDueAmount(bill: Pick<BillRecord, 'amount' | 'dueAmount' | 'paidAmount'>) {
  return bill.dueAmount ?? Math.max(0, Number((bill.amount - (bill.paidAmount ?? 0)).toFixed(2)));
}

export function getPatientPreviousDueAmount(
  bills: readonly BillBalanceRecord[],
  patient: Pick<BillPatient, 'patientCode' | 'phoneNumber'>
) {
  const patientCode = patient.patientCode.trim();
  const phoneNumber = normalizePatientPhoneNumber(patient.phoneNumber);
  const previousDue = bills.reduce((total, bill) => {
    const billPatientCode = bill.patient.patientCode?.trim() ?? '';
    const matchesPatient = patientCode && billPatientCode
      ? patientCode === billPatientCode
      : phoneNumber.length > 0 &&
        phoneNumber === normalizePatientPhoneNumber(bill.patient.phoneNumber);
    return matchesPatient ? total + getBillDueAmount(bill) : total;
  }, 0);

  return Number(previousDue.toFixed(2));
}
