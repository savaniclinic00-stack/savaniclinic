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
  consultationFee?: number;
  consultationDiscountPercent?: number;
  consultationDiscountAmount?: number;
  paidAmount?: number;
  dueAmount?: number;
  issuedBy: string;
  patient: BillPatient;
  medicines: BillMedicine[];
}
