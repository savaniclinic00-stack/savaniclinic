import { Document, model, models, Schema } from 'mongoose';

export interface IInventoryItem extends Document {
  name: string;
  category: 'Medications' | 'Medical Supplies' | 'Equipment';
  description: string;
  sku: string;
  quantity: number;
  unit: string;
  minStock: number;
  maxStock: number;
  costPrice: number;
  sellingPrice: number;
  location: string;
  supplier: string;
  expiryDate?: string;
  status: 'In Stock' | 'Low Stock' | 'Out of Stock' | 'Expired';
  lastUpdated: Date;
  createdAt: Date;
  updatedAt: Date;
}

const InventoryItemSchema = new Schema<IInventoryItem>(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    category: {
      type: String,
      enum: ['Medications', 'Medical Supplies', 'Equipment'],
      required: true,
    },
    description: { type: String, default: '', trim: true, maxlength: 500 },
    sku: { type: String, required: true, trim: true, maxlength: 64, unique: true, index: true },
    quantity: { type: Number, required: true, min: 0, validate: Number.isInteger },
    unit: { type: String, required: true, trim: true, maxlength: 32 },
    minStock: { type: Number, required: true, min: 0, validate: Number.isInteger },
    maxStock: { type: Number, required: true, min: 0, validate: Number.isInteger },
    costPrice: { type: Number, required: true, min: 0 },
    sellingPrice: { type: Number, required: true, min: 0 },
    location: { type: String, default: '', trim: true, maxlength: 120 },
    supplier: { type: String, required: true, trim: true, maxlength: 120 },
    expiryDate: { type: String, default: '' },
    status: {
      type: String,
      enum: ['In Stock', 'Low Stock', 'Out of Stock', 'Expired'],
      required: true,
    },
    lastUpdated: { type: Date, required: true, default: Date.now },
  },
  { timestamps: true, collection: 'inventory_items' }
);

export default models.InventoryItem ||
  model<IInventoryItem>('InventoryItem', InventoryItemSchema, 'inventory_items');
