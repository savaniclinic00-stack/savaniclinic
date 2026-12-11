import { Types } from 'mongoose';
import { NextResponse } from 'next/server';
import { authorizeRoles } from '@/lib/auth';
import Bill from '@/models/Bill';
import { connectDB } from '@/lib/mongodb';

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await authorizeRoles(['doctor', 'receptionist']);
    if (auth.response) return auth.response;

    const { id } = await params;
    if (!Types.ObjectId.isValid(id)) {
      return NextResponse.json({ error: 'Invalid bill ID' }, { status: 400 });
    }

    await connectDB();
    const bill = await Bill.findByIdAndDelete(id);
    if (!bill) {
      return NextResponse.json({ error: 'Bill not found' }, { status: 404 });
    }

    return NextResponse.json({ status: 'deleted' });
  } catch (error) {
    console.error('DELETE /api/bills/[id] error:', error);
    return NextResponse.json({ error: 'Failed to delete bill' }, { status: 500 });
  }
}
