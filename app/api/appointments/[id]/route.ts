import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import Appointment from '../../../../models/Appointments';
import Medicine from '@/models/Medicine';
import { authorizeRoles, verifyPassword } from '@/lib/auth';
import User from '@/models/User';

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
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await authorizeRoles(['doctor', 'receptionist']);
    if (auth.response) return auth.response;
    await connectDB();
    const { id } = await params;
    const searchParams = new URL(req.url).searchParams;
    const preservePatient = searchParams.get('preservePatient') === 'true';
    const permanentlyDeletePatient = searchParams.get('permanent') === 'true';
    if (preservePatient && permanentlyDeletePatient) {
      return NextResponse.json({ error: 'Choose either appointment removal or patient deletion' }, { status: 400 });
    }
    if (preservePatient && auth.user.role !== 'doctor') {
      return NextResponse.json({ error: 'Only doctors can remove an appointment while preserving its patient record' }, { status: 403 });
    }
    if (permanentlyDeletePatient) {
      let body: unknown;
      try {
        body = await req.json();
      } catch {
        return NextResponse.json({ error: 'Password is required to permanently delete a patient' }, { status: 400 });
      }
      const password = body && typeof body === 'object' && !Array.isArray(body) &&
        'password' in body && typeof body.password === 'string'
        ? body.password
        : '';
      if (!password || password.length > 128) {
        return NextResponse.json({ error: 'Password is required to permanently delete a patient' }, { status: 400 });
      }

      const user = await User.findById(auth.user.id).select('+passwordHash +passwordSalt');
      const passwordMatches = user
        ? await verifyPassword(password, user.passwordHash, user.passwordSalt)
        : false;
      if (!user || user.active === false || !passwordMatches) {
        return NextResponse.json({ error: 'Incorrect password' }, { status: 401 });
      }

      const patient = await Appointment.findById(id).select('phoneNumber').lean();
      if (!patient) {
        return NextResponse.json({ error: 'Appointment not found' }, { status: 404 });
      }

      const patientAppointments = patient.phoneNumber
        ? await Appointment.find({ phoneNumber: patient.phoneNumber }).select('_id').lean()
        : [{ _id: patient._id }];
      const appointmentIds = patientAppointments.map(visit => visit._id);
      await Medicine.deleteMany({ patientId: { $in: appointmentIds } });
      await Appointment.deleteMany({ _id: { $in: appointmentIds } });
      return NextResponse.json({ status: 'deleted' });
    }

    const appointment = preservePatient
      ? await Appointment.findOneAndUpdate(
          {
            _id: id,
            queueStatus: { $nin: ['reception', 'waiting'] },
            appointmentDeletedAt: null,
          },
          {
            $set: {
              appointmentDeletedAt: new Date(),
              queueStatus: 'called',
              isInConsultation: false,
            },
          },
          { returnDocument: 'after', runValidators: true }
        )
      : await Appointment.findOneAndDelete(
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
    return NextResponse.json({ status: preservePatient ? 'appointment removed' : 'deleted' });
  } catch (error) {
    console.error('DELETE /api/appointments/[id] error:', error);
    return NextResponse.json(
      { error: 'Failed to delete appointment' },
      { status: 500 }
    );
  }
}
