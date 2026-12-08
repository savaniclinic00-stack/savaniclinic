import { NextRequest, NextResponse } from 'next/server';
import { Types } from 'mongoose';
import { authorizeRoles } from '@/lib/auth';
import { connectDB } from '@/lib/mongodb';
import Appointment from '@/models/Appointments';

const queuePatientFields = '_id patientName department preferredDate preferredTime';

export async function GET() {
  try {
    const auth = await authorizeRoles(['doctor', 'receptionist']);
    if (auth.response) return auth.response;
    await connectDB();

    const waitingPatient = await Appointment.findOne({ queueStatus: 'waiting' })
      .select(queuePatientFields)
      .lean();

    if (auth.user.role === 'doctor') {
      return NextResponse.json({ nextPatient: null, waitingPatient, pendingCount: 0 });
    }

    const [nextPatient, pendingCount] = await Promise.all([
      Appointment.findOne({ queueStatus: 'reception' })
        .select(queuePatientFields)
        .sort({ createdAt: 1 })
        .lean(),
      Appointment.countDocuments({ queueStatus: 'reception' }),
    ]);

    return NextResponse.json({ nextPatient, waitingPatient, pendingCount });
  } catch (error) {
    console.error('GET /api/appointments/queue error:', error);
    return NextResponse.json({ error: 'Failed to fetch patient queue' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await authorizeRoles(['doctor', 'receptionist']);
    if (auth.response) return auth.response;
    await connectDB();

    const body: unknown = await req.json();
    if (!body || typeof body !== 'object' || Array.isArray(body) || !('action' in body)) {
      return NextResponse.json({ error: 'Invalid queue action' }, { status: 400 });
    }

    const action = body.action;
    if (action === 'send-next') {
      if (auth.user.role !== 'receptionist') {
        return NextResponse.json({ error: 'Only reception can send a patient' }, { status: 403 });
      }
      if (!('patientId' in body) || typeof body.patientId !== 'string' || !Types.ObjectId.isValid(body.patientId)) {
        return NextResponse.json({ error: 'Invalid patient ID' }, { status: 400 });
      }

      const patient = await Appointment.findOneAndUpdate(
        { _id: body.patientId, queueStatus: 'reception' },
        { $set: { queueStatus: 'waiting' } },
        { returnDocument: 'after', runValidators: true }
      ).select('-photoDataUrl').lean();

      if (!patient) {
        return NextResponse.json({ error: 'Patient is no longer waiting at reception' }, { status: 409 });
      }
      return NextResponse.json(patient);
    }

    if (action === 'call-next') {
      if (auth.user.role !== 'doctor') {
        return NextResponse.json({ error: 'Only a doctor can call the next patient' }, { status: 403 });
      }

      const patient = await Appointment.findOneAndUpdate(
        { queueStatus: 'waiting' },
        { $set: { queueStatus: 'called' } },
        { returnDocument: 'after', sort: { createdAt: 1 }, runValidators: true }
      ).select('-photoDataUrl').lean();

      if (!patient) {
        return NextResponse.json({ error: 'There is no patient waiting to be called' }, { status: 409 });
      }
      return NextResponse.json(patient);
    }

    return NextResponse.json({ error: 'Unsupported queue action' }, { status: 400 });
  } catch (error) {
    if (error && typeof error === 'object' && 'code' in error && error.code === 11000) {
      return NextResponse.json(
        { error: 'A patient is already waiting for the doctor. Call next before sending another.' },
        { status: 409 }
      );
    }
    console.error('POST /api/appointments/queue error:', error);
    return NextResponse.json({ error: 'Failed to update patient queue' }, { status: 500 });
  }
}
