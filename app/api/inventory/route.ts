import { NextRequest, NextResponse } from 'next/server';
import { authorizeRoles } from '@/lib/auth';
import { connectDB } from '@/lib/mongodb';
import { inventoryStatus, parseInventoryItemInput, serializeInventoryItem } from '@/lib/inventory';
import InventoryItem from '@/models/InventoryItem';

export async function GET() {
  try {
    const auth = await authorizeRoles(['doctor', 'receptionist']);
    if (auth.response) return auth.response;
    await connectDB();
    const items = await InventoryItem.find({}).sort({ category: 1, name: 1 }).lean();
    return NextResponse.json(items.map(item => serializeInventoryItem({
      ...item,
      status: inventoryStatus(item.quantity, item.minStock, item.expiryDate ?? ''),
    })));
  } catch (error) {
    console.error('GET /api/inventory error:', error);
    return NextResponse.json({ error: 'Failed to load inventory' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await authorizeRoles(['doctor', 'receptionist']);
    if (auth.response) return auth.response;
    await connectDB();

    const data = parseInventoryItemInput(await req.json());
    if (!data) {
      return NextResponse.json({ error: 'Enter valid inventory details.' }, { status: 400 });
    }

    const item = await InventoryItem.create({
      ...data,
      status: inventoryStatus(data.quantity, data.minStock, data.expiryDate),
      lastUpdated: new Date(),
    });
    return NextResponse.json(serializeInventoryItem(item.toObject()), { status: 201 });
  } catch (error) {
    if (error && typeof error === 'object' && 'code' in error && error.code === 11000) {
      return NextResponse.json({ error: 'That inventory SKU is already in use.' }, { status: 409 });
    }
    console.error('POST /api/inventory error:', error);
    return NextResponse.json({ error: 'Failed to add inventory item' }, { status: 500 });
  }
}
