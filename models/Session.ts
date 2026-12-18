import { Schema, models, model, Document } from 'mongoose';

export type BotLanguage = 'en' | 'hi' | 'gu';

export type BookingStep =
  | 'ASK_LANGUAGE'
  | 'ASK_PATIENT_TYPE'
  | 'ASK_DEPARTMENT'
  | 'ASK_NAME'
  | 'ASK_AGE'
  | 'ASK_SEX'
  | 'ASK_DATE'
  | 'ASK_TIME'
  | 'ASK_VISIT_TIME'
  | 'ASK_SYMPTOMS'
  | 'ASK_PHONE';

export interface SessionData {
  language?: BotLanguage;
  patientType?: string;
  department?: string;
  patientName?: string;
  age?: string;
  sex?: string;
  preferredDate?: string;
  preferredTime?: string;
  symptoms?: string;
  phoneNumber?: string;
}

export interface ISession extends Document {
  phoneNumber: string;
  step: BookingStep;
  data: SessionData;
  updatedAt: Date;
}

const SessionSchema = new Schema<ISession>(
  {
    phoneNumber: { type: String, required: true, unique: true, index: true },
    step: { type: String, required: true, default: 'ASK_LANGUAGE' },
    data: { type: Schema.Types.Mixed, default: {} },
  },
  { timestamps: true }
);

export default models.Session || model<ISession>('Session', SessionSchema);
