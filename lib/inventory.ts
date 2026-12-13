import type { IInventoryItem } from '@/models/InventoryItem';

export interface InventoryItemInput {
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
  expiryDate: string;
}

export function getLocalDateString(date: Date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function isInventoryExpired(expiryDate: string | undefined, today = getLocalDateString()): boolean {
  if (!expiryDate) return false;
  const date = expiryDate.slice(0, 10);
  return !/^\d{4}-\d{2}-\d{2}$/.test(date) || date < today;
}

export function parseInventoryItemInput(value: unknown): InventoryItemInput | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const data = value as Record<string, unknown>;
  const categories = ['Medications', 'Medical Supplies', 'Equipment'];
  const textFieldLimits = {
    name: 120,
    sku: 64,
    unit: 32,
    supplier: 120,
  } as const;
  if (Object.entries(textFieldLimits).some(([field, maxLength]) =>
    typeof data[field] !== 'string' || !data[field].trim() || (data[field] as string).trim().length > maxLength
  )) return null;
  if (typeof data.category !== 'string' || !categories.includes(data.category)) return null;
  if (typeof data.description !== 'string' || data.description.length > 500) return null;
  const location = data.location === undefined ? '' : data.location;
  if (typeof location !== 'string' || location.trim().length > 120) return null;
  const expiryDate = typeof data.expiryDate === 'string' ? data.expiryDate : '';
  if (expiryDate !== '' && (
    !/^\d{4}-\d{2}-\d{2}$/.test(expiryDate) ||
    Number.isNaN(Date.parse(`${expiryDate}T00:00:00.000Z`)) ||
    new Date(`${expiryDate}T00:00:00.000Z`).toISOString().slice(0, 10) !== expiryDate
  )) return null;

  const numericFields = ['quantity', 'minStock', 'maxStock'] as const;
  if (numericFields.some(field =>
    typeof data[field] !== 'number' || !Number.isInteger(data[field]) || data[field] < 0
  )) return null;
  const priceFields = ['costPrice', 'sellingPrice'] as const;
  if (priceFields.some(field =>
    typeof data[field] !== 'number' || !Number.isFinite(data[field]) || data[field] < 0
  )) return null;
  if ((data.maxStock as number) < (data.minStock as number)) return null;

  return {
    name: (data.name as string).trim(),
    category: data.category as InventoryItemInput['category'],
    description: data.description.trim(),
    sku: (data.sku as string).trim(),
    quantity: data.quantity as number,
    unit: (data.unit as string).trim(),
    minStock: data.minStock as number,
    maxStock: data.maxStock as number,
    costPrice: data.costPrice as number,
    sellingPrice: data.sellingPrice as number,
    location: location.trim(),
    supplier: (data.supplier as string).trim(),
    expiryDate,
  };
}

export function inventoryStatus(
  quantity: number,
  minStock: number,
  expiryDate: string
): IInventoryItem['status'] {
  if (isInventoryExpired(expiryDate)) return 'Expired';
  if (quantity <= 0) return 'Out of Stock';
  if (quantity < minStock) return 'Low Stock';
  return 'In Stock';
}

export function serializeInventoryItem(item: Record<string, unknown>) {
  return { ...item, id: String(item._id) };
}
