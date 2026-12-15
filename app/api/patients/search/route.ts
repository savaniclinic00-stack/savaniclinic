import { NextRequest, NextResponse } from 'next/server';
import { authorizeRoles } from '@/lib/auth';
import { connectDB } from '@/lib/mongodb';
import Appointment from '@/models/Appointments';

const patientFields = [
  'patientName',
  'phoneNumber',
  'patientType',
  'department',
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
].join(' ');

const autofillFields = [
  'patientCode',
  'history',
  'sex',
  'age',
  'knownCaseOf',
  'sensitiveTo',
  'pastPersonalHistory',
  'symptoms',
  'remarks',
  'temperature',
  'bloodPressure',
  'weight',
  'rbs',
  'spo2',
  'investigationFindings',
] as const;

export async function GET(req: NextRequest) {
  try {
    const auth = await authorizeRoles(['doctor', 'receptionist']);
    if (auth.response) return auth.response;

    const query = new URL(req.url).searchParams.get('q')?.trim() ?? '';
    if (query.length < 2 || query.length > 80) {
      return NextResponse.json([]);
    }

    await connectDB();
    const escapedQuery = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const accessFilter = auth.user.role === 'doctor'
      ? { queueStatus: { $nin: ['reception', 'waiting'] } }
      : {};
    const matches = await Appointment.find({
      ...accessFilter,
      $or: [
        { patientName: { $regex: escapedQuery, $options: 'i' } },
        { patientCode: { $regex: escapedQuery, $options: 'i' } },
      ],
    })
      .select('phoneNumber patientCode')
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();

    const identities = new Map<string, { phoneNumber: string; patientCode: string }>();
    for (const match of matches) {
      const phoneNumber = match.phoneNumber ?? '';
      const patientCode = match.patientCode ?? '';
      const identity = phoneNumber || patientCode;
      if (identity && !identities.has(identity)) {
        identities.set(identity, { phoneNumber, patientCode });
      }
      if (identities.size >= 10) break;
    }

    const patients = await Promise.all(
      Array.from(identities.values()).map(async ({ phoneNumber, patientCode }) => {
        const visits = await Appointment.find({
          ...accessFilter,
          ...(phoneNumber ? { phoneNumber } : { patientCode }),
        })
          .select(patientFields)
          .sort({ createdAt: -1 })
          .limit(50)
          .lean();
        const latestVisit = visits[0];
        if (!latestVisit) return null;

        const patient: Record<string, unknown> = { ...latestVisit };
        for (const field of autofillFields) {
          const value = latestVisit[field];
          if (typeof value === 'string' && value.trim() && value !== 'Not provided') continue;
          const previousValue = visits.find(visit => {
            const candidate = visit[field];
            return typeof candidate === 'string' && candidate.trim() && candidate !== 'Not provided';
          })?.[field];
          if (typeof previousValue === 'string') patient[field] = previousValue;
        }
        return patient;
      })
    );

    return NextResponse.json(patients.filter(Boolean));
  } catch (error) {
    console.error('GET /api/patients/search error:', error);
    return NextResponse.json(
      { error: 'Failed to search patient records' },
      { status: 500 }
    );
  }
}
