import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import Appointment from '../../../../models/Appointments';
import { authorizeRoles } from '@/lib/auth';

function isValidDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return (
    !Number.isNaN(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === value
  );
}

function getLocalDate() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export async function GET(req: NextRequest) {
  try {
    const auth = await authorizeRoles(['doctor']);
    if (auth.response) return auth.response;

    const requestedDate = new URL(req.url).searchParams.get('date');
    if (requestedDate && !isValidDate(requestedDate)) {
      return NextResponse.json({ error: 'Invalid date' }, { status: 400 });
    }

    const today = requestedDate ?? getLocalDate();
    await connectDB();

    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    const [
      counts,
      patientCount,
      newPatients30d,
      insuredCount,
      byDepartment,
    ] = await Promise.all([
        Appointment.aggregate([
          {
            $group: {
              _id: null,
              totalBookings: { $sum: 1 },
              totalRevenue: {
                $sum: {
                  $cond: [
                    { $eq: ['$status', 'Cancelled'] },
                    0,
                    { $ifNull: ['$price', 0] },
                  ],
                },
              },
              todayAppointments: {
                $sum: { $cond: [{ $eq: ['$preferredDate', today] }, 1, 0] },
              },
              completedConsultations: {
                $sum: {
                  $cond: [
                    { $eq: ['$status', 'Completed'] },
                    1,
                    0,
                  ],
                },
              },
              pendingAppointments: {
                $sum: {
                  $cond: [
                    { $eq: ['$status', 'Confirmed'] },
                    1,
                    0,
                  ],
                },
              },
              waitingPatients: {
                $sum: {
                  $cond: [
                    {
                      $and: [
                        { $eq: ['$queueStatus', 'waiting'] },
                        { $ne: ['$status', 'Cancelled'] },
                      ],
                    },
                    1,
                    0,
                  ],
                },
              },
              whatsAppBookingsToday: {
                $sum: {
                  $cond: [
                    {
                      $and: [
                        { $eq: ['$preferredDate', today] },
                        { $eq: ['$bookingSource', 'WhatsApp'] },
                      ],
                    },
                    1,
                    0,
                  ],
                },
              },
              walkInPatientsToday: {
                $sum: {
                  $cond: [
                    {
                      $and: [
                        { $eq: ['$preferredDate', today] },
                        { $eq: ['$bookingSource', 'Walk-in'] },
                      ],
                    },
                    1,
                    0,
                  ],
                },
              },
              cancelledAppointments: {
                $sum: {
                  $cond: [
                    { $eq: ['$status', 'Cancelled'] },
                    1,
                    0,
                  ],
                },
              },
            },
          },
        ]),
        Appointment.aggregate([
          { $group: { _id: '$phoneNumber' } },
          { $count: 'totalPatients' },
        ]),
        Appointment.countDocuments({
          patientType: 'New Patient',
          createdAt: { $gte: thirtyDaysAgo },
        }),
        Appointment.countDocuments({ hasInsurance: 'Yes' }),
        Appointment.aggregate([
          { $group: { _id: '$department', count: { $sum: 1 } } },
          { $sort: { count: -1 } },
        ]),
      ]);

    const totals = counts[0] ?? {
      totalBookings: 0,
      totalRevenue: 0,
      todayAppointments: 0,
      completedConsultations: 0,
      pendingAppointments: 0,
      waitingPatients: 0,
      whatsAppBookingsToday: 0,
      walkInPatientsToday: 0,
      cancelledAppointments: 0,
    };
    const totalPatients = patientCount[0]?.totalPatients ?? 0;
    const insuredPercent =
      totals.totalBookings > 0
        ? Math.round((insuredCount / totals.totalBookings) * 100)
        : 0;

    return NextResponse.json({
      ...totals,
      totalPatients,
      newPatients30d,
      insuredPercent,
      byDepartment: byDepartment.map((d) => ({
        department: d._id,
        count: d.count,
      })),
    });
  } catch (error) {
    console.error('GET /api/reports/stats error:', error);
    return NextResponse.json(
      { error: 'Failed to compute stats' },
      { status: 500 }
    );
  }
}
