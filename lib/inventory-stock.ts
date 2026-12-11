import { Types } from 'mongoose';
import InventoryItem from '@/models/InventoryItem';
import type { IInventoryItem } from '@/models/InventoryItem';

type StockResult =
  | { item: IInventoryItem; error?: never }
  | { item?: never; error: string; status: number };

export async function takeInventoryStock(
  inventoryItemId: Types.ObjectId | string,
  quantity: number
): Promise<StockResult> {
  const today = new Date().toISOString().slice(0, 10);
  const item = await InventoryItem.findOneAndUpdate(
    {
      _id: inventoryItemId,
      category: 'Medications',
      quantity: { $gte: quantity },
      $or: [
        { expiryDate: '' },
        { expiryDate: { $exists: false } },
        { expiryDate: null },
        { expiryDate: { $gte: today } },
      ],
    },
    { $inc: { quantity: -quantity }, $set: { lastUpdated: new Date() } },
    { returnDocument: 'after', runValidators: true }
  );
  if (item) {
    return { item };
  }

  const current = await InventoryItem.findById(inventoryItemId).lean();
  if (!current || current.category !== 'Medications') {
    return { error: 'The selected medicine is no longer available in inventory.', status: 404 };
  }
  if (current.expiryDate && current.expiryDate < today) {
    return { error: 'This medicine has expired and cannot be dispensed.', status: 409 };
  }
  if (current.quantity <= 0) {
    return {
      error: 'This medicine is not available in stock. Please choose “Other” or update the inventory.',
      status: 409,
    };
  }
  return {
    error: `Only ${current.quantity} ${current.unit} available; reduce the dispense quantity or choose “Other”.`,
    status: 409,
  };
}

export async function returnInventoryStock(
  inventoryItemId: Types.ObjectId | string,
  quantity: number
) {
  const item = await InventoryItem.findByIdAndUpdate(
    inventoryItemId,
    { $inc: { quantity }, $set: { lastUpdated: new Date() } },
    { returnDocument: 'after', runValidators: true }
  );
  if (!item) throw new Error('The linked inventory item no longer exists.');
}
