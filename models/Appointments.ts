import { Schema, models, model, Document } from 'mongoose';

export type PatientType = 'New Patient' | 'Returning Patient';
export type AppointmentStatus = 'Confirmed' | 'Completed' | 'Cancelled';
export type PatientQueueStatus = 'reception' | 'waiting' | 'called' | 'attending';
export type AppointmentSource = 'WhatsApp' | 'Walk-in';

export interface IAppointment extends Document {
  patientName: string;
  phoneNumber: string;
  patientType: PatientType;
  department: string;
  assignedDoctor: string | null;
  preferredDate: string;
  preferredTime: string;
  symptoms: string;
  photoDataUrl: string;
  photoUrl: string;
  photos: Array<{ url: string; takenAt: Date }>;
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
  status: AppointmentStatus;
  queueStatus: PatientQueueStatus;
  isInConsultation: boolean;
  bookingSource: AppointmentSource;
  registeredByRole: 'doctor' | 'receptionist' | null;
  appointmentDeletedAt: Date | null;
  autoCancelledAt?: Date;
  price: number;
  createdAt: Date;
  updatedAt: Date;
}

const AppointmentSchema = new Schema<IAppointment>(
  {
    patientName: { type: String, required: true, trim: true },
    phoneNumber: { type: String, required: true, index: true, trim: true },
    patientType: {
      type: String,
      enum: ['New Patient', 'Returning Patient'],
      required: true,
    },
    department: { type: String, required: true },
    assignedDoctor: { type: String, default: null },
    preferredDate: { type: String, required: true },
    preferredTime: { type: String, required: true },
    symptoms: { type: String, default: 'Not provided' },
    photoDataUrl: { type: String, default: '' },
    photoUrl: { type: String, default: '' },
    photos: {
      type: [{ _id: false, url: { type: String, required: true }, takenAt: { type: Date, required: true } }],
      default: [],
    },
    patientCode: { type: String, default: '', trim: true },
    history: { type: String, default: '' },
    sex: { type: String, default: '' },
    age: { type: String, default: '' },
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
    status: {
      type: String,
      enum: ['Confirmed', 'Completed', 'Cancelled'],
      default: 'Confirmed',
    },
    queueStatus: {
      type: String,
      enum: ['reception', 'waiting', 'called', 'attending'],
      default: 'called',
    },
    isInConsultation: { type: Boolean, default: false },
    bookingSource: {
      type: String,
      enum: ['WhatsApp', 'Walk-in'],
      default: 'Walk-in',
    },
    registeredByRole: {
      type: String,
      enum: ['doctor', 'receptionist'],
      default: null,
    },
    appointmentDeletedAt: { type: Date, default: null },
    autoCancelledAt: { type: Date },
    price: { type: Number, default: 0 },
  },
  { timestamps: true, collection: 'appointments' }
);

AppointmentSchema.index({ status: 1, preferredDate: 1 });
AppointmentSchema.index({ autoCancelledAt: 1 }, { sparse: true });
AppointmentSchema.index({ appointmentDeletedAt: 1, createdAt: -1 });
AppointmentSchema.index({ queueStatus: 1, createdAt: 1 });

AppointmentSchema.index(
  { queueStatus: 1 },
  { unique: true, partialFilterExpression: { queueStatus: 'waiting' } }
);
AppointmentSchema.index(
  { isInConsultation: 1 },
  {
    unique: true,
    partialFilterExpression: { isInConsultation: true },
    name: 'unique_current_consultation',
  }
);

export default models.Appointment ||
  model<IAppointment>('Appointment', AppointmentSchema, 'appointments');
