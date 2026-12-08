import { Types } from 'mongoose';
import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import Appointment from '@/models/Appointments';
import Medicine from '@/models/Medicine';
import { authorizeRoles } from '@/lib/auth';

type RouteContext = { params: Promise<{ id: string; medicineId: string }> };

export async function PATCH(req: NextRequest, { params }: RouteContext) {
  try {
    const auth = await authorizeRoles(['doctor', 'receptionist']);
    if (auth.response) return auth.response;
    const { id, medicineId } = await params;
    if (!Types.ObjectId.isValid(id) || !Types.ObjectId.isValid(medicineId)) {
      return NextResponse.json({ error: 'Invalid patient or medicine ID' }, { status: 400 });
    }

    await connectDB();
    const patient = await Appointment.findById(id).select('_id queueStatus').lean();
    if (!patient || (auth.user.role === 'doctor' && patient.queueStatus === 'reception')) {
      return NextResponse.json({ error: 'Patient not found' }, { status: 404 });
    }

    const body: unknown = await req.json();
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return NextResponse.json({ error: 'Invalid medicine details' }, { status: 400 });
    }

    const data = body as Record<string, unknown>;
    const requiredFields = ['medicineName', 'dosage', 'frequency', 'duration'] as const;
    for (const field of requiredFields) {
      if (typeof data[field] !== 'string' || !data[field].trim()) {
        return NextResponse.json({ error: `${field} is required` }, { status: 400 });
      }
    }

    const medicine = await Medicine.findOneAndUpdate(
      { _id: medicineId, patientId: patient._id },
      {
        medicineName: data.medicineName,
        dosage: data.dosage,
        frequency: data.frequency,
        duration: data.duration,
        instructions: typeof data.instructions === 'string' ? data.instructions : '',
      },
      { returnDocument: 'after', runValidators: true }
    ).lean();

    if (!medicine) {
      return NextResponse.json({ error: 'Medicine not found for this patient' }, { status: 404 });
    }

    return NextResponse.json(medicine);
  } catch (error) {
    console.error('PATCH /api/appointments/[id]/medicines/[medicineId] error:', error);
    return NextResponse.json(
      { error: 'Failed to update patient medicine' },
      { status: 500 }
    );
  }
}

export async function DELETE(_req: NextRequest, { params }: RouteContext) {
  try {
    const auth = await authorizeRoles(['doctor', 'receptionist']);
    if (auth.response) return auth.response;
    const { id, medicineId } = await params;
    if (!Types.ObjectId.isValid(id) || !Types.ObjectId.isValid(medicineId)) {
      return NextResponse.json({ error: 'Invalid patient or medicine ID' }, { status: 400 });
    }

    await connectDB();
    const patient = await Appointment.findById(id).select('_id queueStatus').lean();
    if (!patient || (auth.user.role === 'doctor' && patient.queueStatus === 'reception')) {
      return NextResponse.json({ error: 'Patient not found' }, { status: 404 });
    }

    const medicine = await Medicine.findOneAndDelete({
      _id: medicineId,
      patientId: patient._id,
    });
    if (!medicine) {
      return NextResponse.json({ error: 'Medicine not found for this patient' }, { status: 404 });
    }

    return NextResponse.json({ status: 'deleted' });
  } catch (error) {
    console.error('DELETE /api/appointments/[id]/medicines/[medicineId] error:', error);
    return NextResponse.json(
      { error: 'Failed to delete patient medicine' },
      { status: 500 }
    );
  }
}
