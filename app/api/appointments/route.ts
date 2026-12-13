import { NextRequest, NextResponse } from 'next/server';
import { createHash } from 'node:crypto';
import { connectDB } from '../../../lib/mongodb';
import { getOrCreatePatientCode } from '@/lib/patient-code';
import {
  isValidPatientDepartment,
  isValidPatientPhoneNumber,
  isValidPatientType,
  isValidVisitDate,
  isValidVisitTime,
  normalizePatientPhoneNumber,
} from '@/lib/patient-intake';
import Appointment from '../../../models/Appointments';
import { authorizeRoles } from '@/lib/auth';

async function uploadPatientPhoto(photoDataUrl: string) {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;
  if (!cloudName || !apiKey || !apiSecret) {
    throw new Error('Cloudinary environment variables are not configured');
  }

  const photoMatch = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]*={0,2})$/.exec(photoDataUrl);
  if (!photoMatch) throw new Error('Invalid patient photo data');

  const [, mimeType, base64] = photoMatch;
  const folder = 'patient-photos';
  const timestamp = Math.floor(Date.now() / 1000);
  const signature = createHash('sha1')
    .update(`folder=${folder}&timestamp=${timestamp}${apiSecret}`)
    .digest('hex');
  const bytes = Buffer.from(base64, 'base64');
  const imageBytes = new Uint8Array(bytes.byteLength);
  imageBytes.set(bytes);

  const form = new FormData();
  form.append('file', new Blob([imageBytes], { type: mimeType }), `patient-photo.${mimeType.split('/')[1]}`);
  form.append('api_key', apiKey);
  form.append('timestamp', String(timestamp));
  form.append('folder', folder);
  form.append('signature', signature);

  const response = await fetch(`https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/image/upload`, {
    method: 'POST',
    body: form,
  });
  const result = await response.json();
  if (!response.ok || typeof result.secure_url !== 'string') {
    throw new Error(`Cloudinary upload failed (${response.status})`);
  }

  return result.secure_url;
}

// GET /api/appointments — list every appointment, newest first.
// Supports optional ?status=Confirmed|Completed|Cancelled and
// ?department=Cardiology query filters used by the dashboard.
export async function GET(req: NextRequest) {
  try {
    const auth = await authorizeRoles(['doctor', 'receptionist']);
    if (auth.response) return auth.response;
    await connectDB();

    const { searchParams } = new URL(req.url);
    const status = searchParams.get('status');
    const department = searchParams.get('department');

    const filter: Record<string, unknown> = {};
    if (status && status !== 'all') filter.status = status;
    if (department && department !== 'All') filter.department = department;
    if (auth.user.role === 'doctor') {
      filter.queueStatus = { $nin: ['reception', 'waiting'] };
    }

    const appointments = await Appointment.find(filter)
      .select('-photoDataUrl')
      .sort({ createdAt: -1 })
      .lean();

    return NextResponse.json(appointments);
  } catch (error) {
    console.error('GET /api/appointments error:', error);
    return NextResponse.json(
      { error: 'Failed to fetch appointments' },
      { status: 500 }
    );
  }
}

// POST /api/appointments — lets staff create a walk-in/phone booking
// directly from the dashboard (not just via WhatsApp).
export async function POST(req: NextRequest) {
  try {
    const auth = await authorizeRoles(['doctor', 'receptionist']);
    if (auth.response) return auth.response;
    await connectDB();
    const body = await req.json();
    const patientName =
      typeof body.patientName === 'string' ? body.patientName.trim() : '';
    const phoneNumber =
      typeof body.phoneNumber === 'string'
        ? normalizePatientPhoneNumber(body.phoneNumber)
        : '';
    if (!patientName || patientName.length > 120) {
      return NextResponse.json(
        { error: 'Patient name is required and must be 120 characters or fewer' },
        { status: 400 }
      );
    }
    if (!isValidPatientPhoneNumber(phoneNumber)) {
      return NextResponse.json(
        { error: 'Enter a valid 10-digit patient phone number' },
        { status: 400 }
      );
    }
    if (
      !isValidPatientType(body.patientType) ||
      !isValidPatientDepartment(body.department) ||
      !isValidVisitDate(body.preferredDate) ||
      !isValidVisitTime(body.preferredTime)
    ) {
      return NextResponse.json(
        { error: 'Patient type, department, visit date, and visit time are required and must be valid' },
        { status: 400 }
      );
    }
    const patientCode = await getOrCreatePatientCode(
      patientName,
      phoneNumber
    );
    const photoDataUrl = body.photoDataUrl ?? '';

    if (typeof photoDataUrl !== 'string') {
      return NextResponse.json({ error: 'Invalid patient photo' }, { status: 400 });
    }

    if (photoDataUrl) {
      const photoMatch = /^data:image\/(?:jpeg|png|webp);base64,([A-Za-z0-9+/]*={0,2})$/.exec(photoDataUrl);
      if (!photoMatch) {
        return NextResponse.json({ error: 'Photo must be a JPG, PNG, or WebP image' }, { status: 400 });
      }
      const base64 = photoMatch[1];
      const padding = base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0;
      const photoBytes = Math.floor((base64.length * 3) / 4) - padding;
      if (photoBytes > 2 * 1024 * 1024) {
        return NextResponse.json({ error: 'Photo must be 2 MB or smaller' }, { status: 400 });
      }
    }
    if (photoDataUrl && (
      !process.env.CLOUDINARY_CLOUD_NAME ||
      !process.env.CLOUDINARY_API_KEY ||
      !process.env.CLOUDINARY_API_SECRET
    )) {
      return NextResponse.json(
        { error: 'Cloudinary is not configured. Check the CLOUDINARY_* values in .env.local.' },
        { status: 503 }
      );
    }

    let photoUrl = '';
    if (photoDataUrl) {
      try {
        photoUrl = await uploadPatientPhoto(photoDataUrl);
      } catch (error) {
        console.error('Cloudinary patient photo upload failed:', error);
        return NextResponse.json(
          { error: 'Photo upload failed. The patient was not saved; please try again.' },
          { status: 502 }
        );
      }
    }

    const appointmentData = {
      patientName,
      phoneNumber,
      patientType: body.patientType,
      department: body.department,
      assignedDoctor: body.assignedDoctor ?? null,
      preferredDate: body.preferredDate,
      preferredTime: body.preferredTime,
      symptoms: body.symptoms?.trim() || 'Not provided',
      photoUrl,
      patientCode,
      history: body.history ?? '',
      sex: body.sex ?? '',
      age: body.age ?? '',
      knownCaseOf: body.knownCaseOf ?? '',
      sensitiveTo: body.sensitiveTo ?? '',
      pastPersonalHistory: body.pastPersonalHistory ?? '',
      remarks: body.remarks ?? '',
      temperature: body.temperature ?? '',
      bloodPressure: body.bloodPressure ?? '',
      weight: body.weight ?? '',
      rbs: body.rbs ?? '',
      spo2: body.spo2 ?? '',
      investigationFindings: body.investigationFindings ?? '',
      status: body.status ?? 'Confirmed',
      bookingSource: 'Walk-in',
      price: body.price ?? 0,
    };

    const appointment = await Appointment.create({
      ...appointmentData,
      queueStatus: auth.user.role === 'receptionist' ? 'reception' : 'called',
    });

    return NextResponse.json(appointment, { status: 201 });
  } catch (error) {
    console.error('POST /api/appointments error:', error);
    return NextResponse.json(
      { error: 'Failed to create appointment' },
      { status: 500 }
    );
  }
}
