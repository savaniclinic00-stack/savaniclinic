import { Document, model, models, Schema, Types } from 'mongoose';
import type { BillMedicine, BillPatient, BillPayment } from '@/lib/billing';

export interface IBill extends Document {
  appointmentId: Types.ObjectId;
  invoiceNumber: string;
  issuedAt: Date;
  amount: number;
  previousDueAmount: number;
  consultationFee: number;
  consultationDiscountPercent: number;
  consultationDiscountAmount: number;
  paidAmount: number;
  dueAmount: number;
  paymentHistory: BillPayment[];
  issuedBy: string;
  patient: BillPatient;
  medicines: BillMedicine[];
}

const BillPatientSchema = new Schema<BillPatient>(
  {
    patientName: { type: String, required: true },
    phoneNumber: { type: String, required: true },
    patientCode: { type: String, default: '' },
    patientType: { type: String, default: '' },
    sex: { type: String, default: '' },
    age: { type: String, default: '' },
    department: { type: String, default: '' },
    assignedDoctor: { type: String, default: '' },
    preferredDate: { type: String, default: '' },
    preferredTime: { type: String, default: '' },
    bookingSource: { type: String, default: '' },
    symptoms: { type: String, default: '' },
    history: { type: String, default: '' },
    knownCaseOf: { type: String, default: '' },
    sensitiveTo: { type: String, default: '' },
    pastPersonalHistory: { type: String, default: '' },
    remarks: { type: String, default: '' },
    temperature: { type: String, default: '' },
    bloodPressure: { type: String, default: '' },
    weight: { type: String, default: '' },
    rbs: { type: String, default: '' },
    spo2: { type: String, default: '' },
    investigationFindings: { type: String, default: '' },
  },
  { _id: false }
);

const BillMedicineSchema = new Schema<BillMedicine>(
  {
    medicineName: { type: String, required: true },
    source: { type: String, enum: ['inventory', 'other'], default: 'other' },
    quantityToDispense: { type: Number, min: 1, default: null },
    inventoryUnit: { type: String, default: '' },
    unitPrice: { type: Number, min: 0, default: 0 },
    lineTotal: { type: Number, min: 0, default: 0 },
    discountPercent: { type: Number, min: 0, max: 100, default: 0 },
    dosage: { type: String, default: '' },
    frequency: { type: String, default: '' },
    duration: { type: String, default: '' },
    instructions: { type: String, default: '' },
  },
  { _id: false }
);

const BillPaymentSchema = new Schema<BillPayment>(
  {
    amount: { type: Number, required: true, min: 0 },
    receivedAt: { type: Date, required: true },
  },
  { _id: false }
);

const BillSchema = new Schema<IBill>(
  {
    appointmentId: {
      type: Schema.Types.ObjectId,
      ref: 'Appointment',
      required: true,
      unique: true,
      index: true,
    },
    invoiceNumber: { type: String, required: true, unique: true, index: true },
    issuedAt: { type: Date, required: true },
    amount: { type: Number, required: true, min: 0 },
    previousDueAmount: { type: Number, min: 0, default: 0 },
    consultationFee: { type: Number, required: true, min: 0, default: 0 },
    consultationDiscountPercent: { type: Number, min: 0, max: 100, default: 0 },
    consultationDiscountAmount: { type: Number, min: 0, default: 0 },
    paidAmount: { type: Number, min: 0, default: 0 },
    dueAmount: { type: Number, min: 0, default: 0 },
    paymentHistory: { type: [BillPaymentSchema], default: [] },
    issuedBy: { type: String, required: true },
    patient: { type: BillPatientSchema, required: true },
    medicines: { type: [BillMedicineSchema], default: [] },
  },
  { timestamps: true, collection: 'bills' }
);

export default models.Bill || model<IBill>('Bill', BillSchema, 'bills');
