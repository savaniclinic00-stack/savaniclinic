import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import Appointment from '../../../../models/Appointments';
import Bill from '@/models/Bill';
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
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

function getRevenueDateRanges(date: string) {
  const [year, month, day] = date.split('-').map(Number);
  const dateUtc = new Date(Date.UTC(year, month - 1, day));
  const dayOfWeek = dateUtc.getUTCDay();
  const mondayOffset = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
  const weekStart = new Date(dateUtc);
  weekStart.setUTCDate(weekStart.getUTCDate() - mondayOffset);

  function toClinicDateStart(value: Date) {
    const year = value.getUTCFullYear();
    const month = String(value.getUTCMonth() + 1).padStart(2, '0');
    const day = String(value.getUTCDate()).padStart(2, '0');
    return new Date(`${year}-${month}-${day}T00:00:00+05:30`);
  }

  const nextDay = new Date(dateUtc);
  nextDay.setUTCDate(nextDay.getUTCDate() + 1);
  const monthStart = new Date(Date.UTC(year, month - 1, 1));

  return {
    todayStart: toClinicDateStart(dateUtc),
    todayEnd: toClinicDateStart(nextDay),
    weekStart: toClinicDateStart(weekStart),
    monthStart: toClinicDateStart(monthStart),
  };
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
    const revenueDateRanges = getRevenueDateRanges(today);
    await connectDB();

    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    const [
      counts,
      patientCount,
      newPatients30d,
      byDepartment,
      revenue,
    ] = await Promise.all([
        Appointment.aggregate([
          { $match: { appointmentDeletedAt: null } },
          {
            $group: {
              _id: null,
              totalBookings: { $sum: 1 },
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
        Appointment.aggregate([
          { $match: { appointmentDeletedAt: null } },
          { $group: { _id: '$department', count: { $sum: 1 } } },
          { $sort: { count: -1 } },
        ]),
        Bill.aggregate([
          {
            $project: {
              payments: {
                $cond: [
                  { $gt: [{ $size: { $ifNull: ['$paymentHistory', []] } }, 0] },
                  '$paymentHistory',
                  [{
                    amount: { $ifNull: ['$paidAmount', 0] },
                    receivedAt: '$issuedAt',
                  }],
                ],
              },
            },
          },
          { $unwind: '$payments' },
          {
            $group: {
              _id: null,
              totalRevenue: { $sum: '$payments.amount' },
              todayRevenue: {
                $sum: {
                  $cond: [
                    {
                      $and: [
                        { $gte: ['$payments.receivedAt', revenueDateRanges.todayStart] },
                        { $lt: ['$payments.receivedAt', revenueDateRanges.todayEnd] },
                      ],
                    },
                    '$payments.amount',
                    0,
                  ],
                },
              },
              weeklyRevenue: {
                $sum: {
                  $cond: [
                    {
                      $and: [
                        { $gte: ['$payments.receivedAt', revenueDateRanges.weekStart] },
                        { $lt: ['$payments.receivedAt', revenueDateRanges.todayEnd] },
                      ],
                    },
                    '$payments.amount',
                    0,
                  ],
                },
              },
              monthlyRevenue: {
                $sum: {
                  $cond: [
                    {
                      $and: [
                        { $gte: ['$payments.receivedAt', revenueDateRanges.monthStart] },
                        { $lt: ['$payments.receivedAt', revenueDateRanges.todayEnd] },
                      ],
                    },
                    '$payments.amount',
                    0,
                  ],
                },
              },
            },
          },
        ]),
      ]);

    const totals = counts[0] ?? {
      totalBookings: 0,
      todayAppointments: 0,
      completedConsultations: 0,
      pendingAppointments: 0,
      waitingPatients: 0,
      whatsAppBookingsToday: 0,
      walkInPatientsToday: 0,
      cancelledAppointments: 0,
    };
    const revenueTotals = revenue[0] ?? {
      totalRevenue: 0,
      todayRevenue: 0,
      weeklyRevenue: 0,
      monthlyRevenue: 0,
    };
    const totalPatients = patientCount[0]?.totalPatients ?? 0;

    return NextResponse.json({
      ...totals,
      ...revenueTotals,
      totalPatients,
      newPatients30d,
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
