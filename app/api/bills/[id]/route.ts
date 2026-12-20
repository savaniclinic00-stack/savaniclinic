import { Types } from 'mongoose';
import { NextRequest, NextResponse } from 'next/server';
import { authorizeRoles } from '@/lib/auth';
import Bill from '@/models/Bill';
import { connectDB } from '@/lib/mongodb';

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await authorizeRoles(['doctor', 'receptionist']);
    if (auth.response) return auth.response;

    const { id } = await params;
    if (!Types.ObjectId.isValid(id)) {
      return NextResponse.json({ error: 'Invalid bill ID' }, { status: 400 });
    }

    const body: unknown = await req.json();
    if (!body || typeof body !== 'object' || Array.isArray(body) ||
      !('paymentAmount' in body) || typeof body.paymentAmount !== 'number' ||
      !Number.isFinite(body.paymentAmount) || body.paymentAmount <= 0 ||
      Math.abs(body.paymentAmount * 100 - Math.round(body.paymentAmount * 100)) > 1e-8) {
      return NextResponse.json(
        { error: 'Enter a payment amount greater than zero with up to two decimal places.' },
        { status: 400 }
      );
    }

    await connectDB();
    const currentBill = await Bill.findById(id).lean();
    if (!currentBill) {
      return NextResponse.json({ error: 'Bill not found' }, { status: 404 });
    }
    const currentDue = currentBill.dueAmount ?? 0;
    if (body.paymentAmount > currentDue) {
      return NextResponse.json(
        { error: 'Payment cannot exceed the remaining due amount.' },
        { status: 400 }
      );
    }

    const nextDue = Number((currentDue - body.paymentAmount).toFixed(2));
    const nextPaid = Number(((currentBill.paidAmount ?? 0) + body.paymentAmount).toFixed(2));
    const paymentHistory = currentBill.paymentHistory?.length
      ? [...currentBill.paymentHistory, { amount: body.paymentAmount, receivedAt: new Date() }]
      : [
          ...((currentBill.paidAmount ?? 0) > 0
            ? [{ amount: currentBill.paidAmount, receivedAt: currentBill.issuedAt }]
            : []),
          { amount: body.paymentAmount, receivedAt: new Date() },
        ];
    const updatedBill = await Bill.findOneAndUpdate(
      { _id: currentBill._id, dueAmount: currentDue },
      { $set: { paidAmount: nextPaid, dueAmount: nextDue, paymentHistory } },
      { returnDocument: 'after', runValidators: true }
    ).lean();
    if (!updatedBill) {
      return NextResponse.json(
        { error: 'This bill was updated by another user. Reload and try again.' },
        { status: 409 }
      );
    }

    return NextResponse.json(updatedBill);
  } catch (error) {
    console.error('PATCH /api/bills/[id] error:', error);
    return NextResponse.json({ error: 'Failed to record payment' }, { status: 500 });
  }
}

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
