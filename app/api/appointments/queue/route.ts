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

    if (auth.user.role === 'doctor') {
      const [nextPatient, waitingPatient, attendingPatient, pendingCount] = await Promise.all([
        Appointment.findOne({ queueStatus: 'reception' })
          .select(queuePatientFields)
          .sort({ createdAt: 1 })
          .lean(),
        Appointment.findOne({ queueStatus: 'waiting' })
          .select(queuePatientFields)
          .lean(),
        Appointment.findOne({ isInConsultation: true })
          .select(queuePatientFields)
          .lean(),
        Appointment.countDocuments({ queueStatus: 'reception' }),
      ]);

      return NextResponse.json({
        nextPatient,
        waitingPatient,
        attendingPatient,
        pendingCount,
      });
    }

    const [nextPatient, pendingCount] = await Promise.all([
      Appointment.findOne({ queueStatus: 'waiting' })
        .select(queuePatientFields)
        .sort({ createdAt: 1 })
        .lean(),
      Appointment.countDocuments({ queueStatus: 'reception' }),
    ]);

    return NextResponse.json({
      nextPatient,
      waitingPatient: null,
      attendingPatient: null,
      pendingCount,
    });
  } catch (error) {
    console.error('GET /api/appointments/queue error:', error);
    return NextResponse.json({ error: 'Failed to fetch patient queue' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  let action: unknown;
  try {
    const auth = await authorizeRoles(['doctor', 'receptionist']);
    if (auth.response) return auth.response;
    await connectDB();

    const body: unknown = await req.json();
    if (!body || typeof body !== 'object' || Array.isArray(body) || !('action' in body)) {
      return NextResponse.json({ error: 'Invalid queue action' }, { status: 400 });
    }

    action = body.action;
    if (action === 'send-next') {
      if (auth.user.role !== 'receptionist') {
        return NextResponse.json({ error: 'Only reception can send a patient' }, { status: 403 });
      }
      if (!('patientId' in body) || typeof body.patientId !== 'string' || !Types.ObjectId.isValid(body.patientId)) {
        return NextResponse.json({ error: 'Invalid patient ID' }, { status: 400 });
      }

      const patient = await Appointment.findOneAndUpdate(
        { _id: body.patientId, queueStatus: 'waiting' },
        { $set: { queueStatus: 'attending', isInConsultation: true } },
        { returnDocument: 'after', runValidators: true }
      ).select('-photoDataUrl').lean();

      if (!patient) {
        return NextResponse.json({ error: 'The doctor has not requested this patient or the request is no longer active' }, { status: 409 });
      }
      return NextResponse.json(patient);
    }

    if (action === 'send-whatsapp') {
      if (auth.user.role !== 'receptionist') {
        return NextResponse.json({ error: 'Only reception can send a WhatsApp booking' }, { status: 403 });
      }
      if (!('patientId' in body) || typeof body.patientId !== 'string' || !Types.ObjectId.isValid(body.patientId)) {
        return NextResponse.json({ error: 'Invalid patient ID' }, { status: 400 });
      }
      if (await Appointment.exists({ isInConsultation: true })) {
        return NextResponse.json(
          { error: 'Complete or cancel the current patient before sending another to the doctor.' },
          { status: 409 }
        );
      }
      if (await Appointment.exists({ queueStatus: 'waiting' })) {
        return NextResponse.json(
          { error: 'Send the patient already requested by the doctor before sending another patient.' },
          { status: 409 }
        );
      }

      const patient = await Appointment.findOneAndUpdate(
        {
          _id: body.patientId,
          bookingSource: 'WhatsApp',
          queueStatus: 'reception',
          status: 'Confirmed',
        },
        { $set: { queueStatus: 'attending', isInConsultation: true } },
        { returnDocument: 'after', runValidators: true }
      ).select('-photoDataUrl').lean();

      if (!patient) {
        return NextResponse.json(
          { error: 'This WhatsApp booking is no longer waiting at reception.' },
          { status: 409 }
        );
      }
      return NextResponse.json(patient);
    }

    if (action === 'call-next') {
      if (auth.user.role !== 'doctor') {
        return NextResponse.json({ error: 'Only a doctor can call the next patient' }, { status: 403 });
      }
      if (await Appointment.exists({ isInConsultation: true })) {
        return NextResponse.json(
          { error: 'Complete or cancel the current patient before requesting the next patient.' },
          { status: 409 }
        );
      }

      const patientFilter: { _id?: string; queueStatus: 'reception' } = {
        queueStatus: 'reception',
      };
      if ('patientId' in body) {
        if (typeof body.patientId !== 'string' || !Types.ObjectId.isValid(body.patientId)) {
          return NextResponse.json({ error: 'Invalid patient ID' }, { status: 400 });
        }
        patientFilter._id = body.patientId;
      }

      const patient = await Appointment.findOneAndUpdate(
        patientFilter,
        { $set: { queueStatus: 'waiting' } },
        { returnDocument: 'after', sort: { createdAt: 1 }, runValidators: true }
      ).select('-photoDataUrl').lean();

      if (!patient) {
        return NextResponse.json(
          { error: patientFilter._id
            ? 'This patient is no longer waiting at reception'
            : 'There is no patient at reception to request' },
          { status: 409 }
        );
      }
      return NextResponse.json(patient);
    }

    return NextResponse.json({ error: 'Unsupported queue action' }, { status: 400 });
  } catch (error) {
    if (error && typeof error === 'object' && 'code' in error && error.code === 11000) {
      if (action === 'call-next') {
        return NextResponse.json(
          { error: 'A patient request is already pending or a consultation is active.' },
          { status: 409 }
        );
      }
      if (action === 'send-next') {
        return NextResponse.json(
          { error: 'Complete or cancel the current patient before sending the next patient.' },
          { status: 409 }
        );
      }
      if (action === 'send-whatsapp') {
        return NextResponse.json(
          { error: 'Complete or cancel the current patient before sending another to the doctor.' },
          { status: 409 }
        );
      }
      return NextResponse.json(
        { error: 'A patient is already waiting for the doctor. Call next before sending another.' },
        { status: 409 }
      );
    }
    console.error('POST /api/appointments/queue error:', error);
    return NextResponse.json({ error: 'Failed to update patient queue' }, { status: 500 });
  }
}
