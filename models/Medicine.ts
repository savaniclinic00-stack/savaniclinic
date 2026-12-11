import { Schema, Types, model, models, Document } from 'mongoose';

export interface IMedicine extends Document {
  patientId: Types.ObjectId;
  medicineName: string;
  source: 'inventory' | 'other';
  inventoryItemId?: Types.ObjectId | null;
  quantityToDispense?: number | null;
  inventoryUnit?: string;
  unitPrice?: number;
  lineTotal?: number;
  dosage: string;
  frequency: string;
  duration: string;
  instructions: string;
  createdAt: Date;
  updatedAt: Date;
}

const MedicineSchema = new Schema<IMedicine>(
  {
    patientId: {
      type: Schema.Types.ObjectId,
      ref: 'Appointment',
      required: true,
      index: true,
    },
    medicineName: { type: String, required: true, trim: true, maxlength: 120 },
    source: { type: String, enum: ['inventory', 'other'], default: 'other' },
    inventoryItemId: {
      type: Schema.Types.ObjectId,
      ref: 'InventoryItem',
      default: null,
    },
    quantityToDispense: { type: Number, min: 1, default: null },
    inventoryUnit: { type: String, default: '' },
    unitPrice: { type: Number, min: 0, default: 0 },
    lineTotal: { type: Number, min: 0, default: 0 },
    dosage: { type: String, required: true, trim: true, maxlength: 120 },
    frequency: { type: String, required: true, trim: true, maxlength: 120 },
    duration: { type: String, required: true, trim: true, maxlength: 120 },
    instructions: { type: String, default: '', trim: true, maxlength: 1000 },
  },
  { timestamps: true, collection: 'medicines' }
);

export default models.Medicine ||
  model<IMedicine>('Medicine', MedicineSchema, 'medicines');
