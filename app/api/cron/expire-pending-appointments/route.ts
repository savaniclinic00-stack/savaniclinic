import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import {
  getClinicDate,
  isAppointmentExpired,
} from '@/lib/appointment-expiration';
import Appointment from '@/models/Appointments';
import Bill from '@/models/Bill';
import Medicine from '@/models/Medicine';

export const runtime = 'nodejs';

const oneDayMilliseconds = 24 * 60 * 60 * 1000;

export async function GET(req: NextRequest) {
  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret) {
    return NextResponse.json(
      { error: 'Appointment cleanup is not configured.' },
      { status: 503 }
    );
  }
  if (req.headers.get('authorization') !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    await connectDB();
    const now = new Date();
    const oldestCandidateDate = getClinicDate(new Date(now.getTime() - oneDayMilliseconds));
    const candidates = await Appointment.find({
      status: 'Confirmed',
      appointmentDeletedAt: null,
      preferredDate: { $lte: oldestCandidateDate },
    })
      .select('_id preferredDate preferredTime')
      .lean();

    let cancelledAppointments = 0;
    for (const appointment of candidates) {
      if (!isAppointmentExpired(appointment.preferredDate, appointment.preferredTime, now)) {
        continue;
      }
      if (await Bill.exists({ appointmentId: appointment._id })) continue;

      const cancelled = await Appointment.findOneAndUpdate(
        {
          _id: appointment._id,
          status: 'Confirmed',
          appointmentDeletedAt: null,
          preferredDate: appointment.preferredDate,
          preferredTime: appointment.preferredTime,
        },
        { $set: { status: 'Cancelled', autoCancelledAt: now } },
        { returnDocument: 'after', runValidators: true }
      )
        .select('_id')
        .lean();
      if (cancelled) cancelledAppointments += 1;
    }

    const autoCancelledAppointments = await Appointment.find({
      status: 'Cancelled',
      autoCancelledAt: { $type: 'date' },
    })
      .select('_id')
      .lean();

    let deletedAppointments = 0;
    let deletedMedicines = 0;
    for (const appointment of autoCancelledAppointments) {
      if (await Bill.exists({ appointmentId: appointment._id })) {
        await Appointment.updateOne(
          { _id: appointment._id, autoCancelledAt: { $type: 'date' } },
          { $unset: { autoCancelledAt: 1 } }
        );
        continue;
      }

      const medicineResult = await Medicine.deleteMany({ patientId: appointment._id });
      const deletionResult = await Appointment.deleteOne({
        _id: appointment._id,
        status: 'Cancelled',
        autoCancelledAt: { $type: 'date' },
      });
      if (deletionResult.deletedCount === 1) {
        deletedAppointments += 1;
        deletedMedicines += medicineResult.deletedCount;
      }
    }

    console.info('Expired pending appointment cleanup completed:', {
      cancelledAppointments,
      deletedAppointments,
      deletedMedicines,
    });
    return NextResponse.json({
      status: 'completed',
      cancelledAppointments,
      deletedAppointments,
      deletedMedicines,
    });
  } catch (error) {
    console.error('Expired pending appointment cleanup failed:', error);
    return NextResponse.json(
      { error: 'Could not clean up expired pending appointments.' },
      { status: 500 }
    );
  }
}
