import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import Appointment from '../../../../models/Appointments';
import Medicine from '@/models/Medicine';
import { authorizeRoles } from '@/lib/auth';

// PATCH /api/appointments/:id — used by the dashboard to mark an
// appointment Completed/Cancelled or to assign a doctor.
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await authorizeRoles(['doctor', 'receptionist']);
    if (auth.response) return auth.response;
    const { id } = await params;
    await connectDB();
    const body = await req.json();

    const allowedUpdates: Record<string, unknown> = {};
    const editableFields = [
      'patientName',
      'phoneNumber',
      'patientType',
      'department',
      'assignedDoctor',
      'preferredDate',
      'preferredTime',
      'symptoms',
      'patientCode',
      'history',
      'sex',
      'age',
      'knownCaseOf',
      'sensitiveTo',
      'pastPersonalHistory',
      'remarks',
      'temperature',
      'bloodPressure',
      'weight',
      'rbs',
      'spo2',
      'investigationFindings',
      'status',
      'price',
    ] as const;
    for (const field of editableFields) {
      if (field in body) allowedUpdates[field] = body[field];
    }
    if (
      auth.user.role === 'doctor' &&
      (body.status === 'Completed' || body.status === 'Cancelled')
    ) {
      allowedUpdates.queueStatus = 'called';
      allowedUpdates.isInConsultation = false;
    }

    const appointment = await Appointment.findOneAndUpdate(
      auth.user.role === 'doctor'
        ? { _id: id, queueStatus: { $nin: ['reception', 'waiting'] } }
        : { _id: id },
      { $set: allowedUpdates },
      { returnDocument: 'after', runValidators: true }
    );

    if (!appointment) {
      return NextResponse.json(
        { error: 'Appointment not found' },
        { status: 404 }
      );
    }

    return NextResponse.json(appointment);
  } catch (error) {
    console.error('PATCH /api/appointments/[id] error:', error);
    return NextResponse.json(
      { error: 'Failed to update appointment' },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await authorizeRoles(['doctor', 'receptionist']);
    if (auth.response) return auth.response;
    await connectDB();
    const { id } = await params;
    const appointment = await Appointment.findOneAndDelete(
      auth.user.role === 'doctor'
        ? { _id: id, queueStatus: { $nin: ['reception', 'waiting'] } }
        : { _id: id }
    );
    if (!appointment) {
      return NextResponse.json(
        { error: 'Appointment not found' },
        { status: 404 }
      );
    }
    await Medicine.deleteMany({ patientId: id });
    return NextResponse.json({ status: 'deleted' });
  } catch (error) {
    console.error('DELETE /api/appointments/[id] error:', error);
    return NextResponse.json(
      { error: 'Failed to delete appointment' },
      { status: 500 }
    );
  }
}
