import { Types } from 'mongoose';
import { NextResponse } from 'next/server';
import { authorizeRoles } from '@/lib/auth';
import { connectDB } from '@/lib/mongodb';
import Appointment from '@/models/Appointments';

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await authorizeRoles(['doctor', 'receptionist']);
    if (auth.response) return auth.response;

    const { id } = await params;
    if (!Types.ObjectId.isValid(id)) {
      return NextResponse.json({ error: 'Patient not found' }, { status: 404 });
    }

    await connectDB();
    const appointment = await Appointment.findById(id)
      .select('phoneNumber patientCode')
      .lean();
    if (!appointment) {
      return NextResponse.json({ error: 'Patient not found' }, { status: 404 });
    }

    const visits = await Appointment.find(
      appointment.phoneNumber
        ? { phoneNumber: appointment.phoneNumber }
        : { patientCode: appointment.patientCode }
    )
      .select('photoUrl photos createdAt')
      .sort({ createdAt: -1 })
      .lean();

    const photos = visits.flatMap(visit => {
      const visitPhotos = visit.photos?.filter((photo: { url: string; takenAt?: Date }) => photo.url).map((photo: { url: string; takenAt?: Date }) => ({
        url: photo.url,
        takenAt: photo.takenAt?.toISOString() ?? visit.createdAt.toISOString(),
      })) ?? [];
      if (visitPhotos.length) return visitPhotos;
      return visit.photoUrl
        ? [{ url: visit.photoUrl, takenAt: visit.createdAt.toISOString() }]
        : [];
    }).sort((first, second) => second.takenAt.localeCompare(first.takenAt));

    return NextResponse.json(photos);
  } catch (error) {
    console.error('GET /api/patients/[id]/photos error:', error);
    return NextResponse.json(
      { error: 'Failed to fetch patient photos' },
      { status: 500 }
    );
  }
}
