import { NextResponse } from 'next/server';
import { authorizeRoles } from '@/lib/auth';
import { connectDB } from '@/lib/mongodb';
import { buildPatientMobileNumbersCsv } from '@/lib/reports';
import Appointment from '@/models/Appointments';

export async function GET() {
  try {
    const auth = await authorizeRoles(['doctor']);
    if (auth.response) return auth.response;

    await connectDB();
    const patients = await Appointment.aggregate<{ _id: string }>([
      {
        $match: {
          appointmentDeletedAt: null,
          phoneNumber: { $type: 'string', $ne: '' },
        },
      },
      { $group: { _id: '$phoneNumber' } },
      { $sort: { _id: 1 } },
    ]);
    const csv = buildPatientMobileNumbersCsv(patients.map(({ _id }) => _id));

    return new NextResponse(csv, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="patient-mobile-numbers.csv"',
        'Cache-Control': 'no-store',
      },
    });
  } catch (error) {
    console.error('GET /api/reports/patient-mobile-numbers error:', error);
    return NextResponse.json(
      { error: 'Failed to export patient mobile numbers' },
      { status: 500 }
    );
  }
}
