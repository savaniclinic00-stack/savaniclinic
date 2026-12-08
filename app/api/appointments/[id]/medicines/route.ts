import { Types } from 'mongoose';
import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import Appointment from '@/models/Appointments';
import Medicine from '@/models/Medicine';
import { authorizeRoles } from '@/lib/auth';

type RouteContext = { params: Promise<{ id: string }> };

async function findPatient(id: string, role: 'doctor' | 'receptionist') {
  if (!Types.ObjectId.isValid(id)) return null;
  const patient = await Appointment.findById(id).select('_id queueStatus').lean();
  if (!patient || (role === 'doctor' && patient.queueStatus === 'reception')) return null;
  return patient;
}

export async function GET(_req: NextRequest, { params }: RouteContext) {
  try {
    const auth = await authorizeRoles(['doctor', 'receptionist']);
    if (auth.response) return auth.response;
    const { id } = await params;
    await connectDB();
    const patient = await findPatient(id, auth.user.role);
    if (!patient) {
      return NextResponse.json({ error: 'Patient not found' }, { status: 404 });
    }

    const medicines = await Medicine.find({ patientId: patient._id })
      .sort({ createdAt: -1 })
      .lean();
    return NextResponse.json(medicines);
  } catch (error) {
    console.error('GET /api/appointments/[id]/medicines error:', error);
    return NextResponse.json(
      { error: 'Failed to fetch patient medicines' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest, { params }: RouteContext) {
  try {
    const auth = await authorizeRoles(['doctor', 'receptionist']);
    if (auth.response) return auth.response;
    const { id } = await params;
    await connectDB();
    const patient = await findPatient(id, auth.user.role);
    if (!patient) {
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
        return NextResponse.json(
          { error: `${field} is required` },
          { status: 400 }
        );
      }
    }

    const medicine = await Medicine.create({
      patientId: patient._id,
      medicineName: data.medicineName,
      dosage: data.dosage,
      frequency: data.frequency,
      duration: data.duration,
      instructions: typeof data.instructions === 'string' ? data.instructions : '',
    });

    return NextResponse.json(medicine, { status: 201 });
  } catch (error) {
    console.error('POST /api/appointments/[id]/medicines error:', error);
    return NextResponse.json(
      { error: 'Failed to save patient medicine' },
      { status: 500 }
    );
  }
}
