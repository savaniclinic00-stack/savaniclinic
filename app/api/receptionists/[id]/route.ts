import { NextResponse } from 'next/server';
import { Types } from 'mongoose';
import { authorizeRoles } from '@/lib/auth';
import { connectDB } from '@/lib/mongodb';
import RefreshSession from '@/models/RefreshSession';
import User from '@/models/User';

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await authorizeRoles(['doctor']);
    if (auth.response) return auth.response;

    const { id } = await params;
    if (!Types.ObjectId.isValid(id)) {
      return NextResponse.json({ error: 'Invalid receptionist ID' }, { status: 400 });
    }

    await connectDB();
    const receptionist = await User.findOneAndDelete({ _id: id, role: 'receptionist' });
    if (!receptionist) {
      return NextResponse.json({ error: 'Receptionist not found' }, { status: 404 });
    }
    await RefreshSession.deleteMany({ userId: receptionist._id });
    return NextResponse.json({ status: 'deleted' });
  } catch (error) {
    console.error('DELETE /api/receptionists/[id] error:', error);
    return NextResponse.json({ error: 'Could not delete receptionist account' }, { status: 500 });
  }
}
