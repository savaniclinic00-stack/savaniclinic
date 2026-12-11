import { Types } from 'mongoose';
import { NextRequest, NextResponse } from 'next/server';
import { authorizeRoles } from '@/lib/auth';
import { connectDB } from '@/lib/mongodb';
import { inventoryStatus, parseInventoryItemInput, serializeInventoryItem } from '@/lib/inventory';
import InventoryItem from '@/models/InventoryItem';
import Medicine from '@/models/Medicine';

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(req: NextRequest, { params }: RouteContext) {
  try {
    const auth = await authorizeRoles(['doctor', 'receptionist']);
    if (auth.response) return auth.response;
    const { id } = await params;
    if (!Types.ObjectId.isValid(id)) {
      return NextResponse.json({ error: 'Invalid inventory item ID.' }, { status: 400 });
    }
    await connectDB();

    const data = parseInventoryItemInput(await req.json());
    if (!data) {
      return NextResponse.json({ error: 'Enter valid inventory details.' }, { status: 400 });
    }
    const linkedMedicineExists = await Medicine.exists({ inventoryItemId: id });
    const currentItem = await InventoryItem.findById(id).select('unit').lean();
    if (!currentItem) return NextResponse.json({ error: 'Inventory item not found.' }, { status: 404 });
    if (linkedMedicineExists && (data.category !== 'Medications' || data.unit !== currentItem.unit)) {
      return NextResponse.json(
        { error: 'Category and unit cannot be changed while this item is linked to patient prescriptions.' },
        { status: 409 }
      );
    }
    const item = await InventoryItem.findByIdAndUpdate(
      id,
      {
        ...data,
        status: inventoryStatus(data.quantity, data.minStock, data.expiryDate),
        lastUpdated: new Date(),
      },
      { returnDocument: 'after', runValidators: true }
    ).lean();
    if (!item) return NextResponse.json({ error: 'Inventory item not found.' }, { status: 404 });
    return NextResponse.json(serializeInventoryItem(item));
  } catch (error) {
    if (error && typeof error === 'object' && 'code' in error && error.code === 11000) {
      return NextResponse.json({ error: 'That inventory SKU is already in use.' }, { status: 409 });
    }
    console.error('PATCH /api/inventory/[id] error:', error);
    return NextResponse.json({ error: 'Failed to update inventory item' }, { status: 500 });
  }
}

export async function DELETE(_req: Request, { params }: RouteContext) {
  try {
    const auth = await authorizeRoles(['doctor', 'receptionist']);
    if (auth.response) return auth.response;
    const { id } = await params;
    if (!Types.ObjectId.isValid(id)) {
      return NextResponse.json({ error: 'Invalid inventory item ID.' }, { status: 400 });
    }
    await connectDB();
    if (await Medicine.exists({ inventoryItemId: id })) {
      return NextResponse.json(
        { error: 'This item is linked to patient prescriptions. Remove those prescriptions before deleting it.' },
        { status: 409 }
      );
    }
    const item = await InventoryItem.findByIdAndDelete(id);
    if (!item) return NextResponse.json({ error: 'Inventory item not found.' }, { status: 404 });
    return NextResponse.json({ status: 'deleted' });
  } catch (error) {
    console.error('DELETE /api/inventory/[id] error:', error);
    return NextResponse.json({ error: 'Failed to delete inventory item' }, { status: 500 });
  }
}
