import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import Session, { BookingStep, ISession } from '@/models/Session';
import Appointment from '../../../models/Appointments';
import { getOrCreatePatientCode } from '@/lib/patient-code';
import {
  DEPARTMENTS,
  getServiceByDepartment,
} from '@/lib/departments';
import {
  isValidPatientPhoneNumber,
  isValidPatientType,
  isValidVisitDate,
  isValidVisitTime,
  normalizePatientPhoneNumber,
} from '@/lib/patient-intake';
import {
  sendWhatsAppText,
  sendWhatsAppButtons,
  sendWhatsAppList,
  extractIncomingMessage,
} from '@/lib/whatsapp';

// ============================================
// Meta requires this GET endpoint for webhook verification, done once when
// you paste the callback URL + verify token into the developer console.
// ============================================
export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const mode = searchParams.get('hub.mode');
  const token = searchParams.get('hub.verify_token');
  const challenge = searchParams.get('hub.challenge');

  const verifyToken =
    process.env.WHATSAPP_VERIFY_TOKEN ?? process.env.VERIFY_TOKEN;

  if (mode === 'subscribe' && token === verifyToken) {
    return new NextResponse(challenge ?? '', { status: 200 });
  }
  return new NextResponse('Forbidden', { status: 403 });
}

// ============================================
// POST receives every inbound message event from Meta. We keep the
// conversation state (which question we're on + answers so far) in a
// Session document keyed by phone number, since serverless functions
// don't retain memory (global.appointments/global.sessions) between calls.
// ============================================
export async function POST(req: NextRequest) {
  try {
    const payload = await req.json();
    await connectDB();

    const entry = payload?.entry?.[0];
    const change = entry?.changes?.[0];
    const value = change?.value;
    const message = value?.messages?.[0];

    // Ignore status callbacks (delivered/read receipts) — only handle
    // actual inbound messages.
    if (!message) {
      return NextResponse.json({ status: 'ignored' });
    }

    const from: string = message.from; // e.g. "919876543210"
    const { text, replyId } = extractIncomingMessage(message);
    const userInput = (replyId ?? text ?? '').trim();

    let session = await Session.findOne({ phoneNumber: from });

    // Brand new conversation
    if (!session) {
      session = await Session.create({
        phoneNumber: from,
        step: 'ASK_PATIENT_TYPE',
        data: {},
      });
      await sendWhatsAppButtons(
        from,
        "👋 Welcome! I'm the booking assistant. Are you a new or returning patient?",
        [
          { id: 'New Patient', title: 'New Patient' },
          { id: 'Returning Patient', title: 'Returning Patient' },
        ]
      );
      return NextResponse.json({ status: 'started' });
    }

    // Let a patient restart at any time
    if (/^(restart|start over|hi|hello)$/i.test(userInput)) {
      session.step = 'ASK_PATIENT_TYPE';
      session.data = {};
      await saveSession(session);
      await sendWhatsAppButtons(
        from,
        "Let's start again. Are you a new or returning patient?",
        [
          { id: 'New Patient', title: 'New Patient' },
          { id: 'Returning Patient', title: 'Returning Patient' },
        ]
      );
      return NextResponse.json({ status: 'restarted' });
    }

    await handleStep(from, userInput, session);
    return NextResponse.json({ status: 'ok' });
  } catch (error) {
    console.error('Webhook error:', error);
    // Always 200 back to Meta so it doesn't disable/retry-storm the webhook;
    // errors are logged server-side instead.
    return NextResponse.json({ status: 'error' });
  }
}

async function saveSession(session: ISession) {
  session.markModified('data');
  await session.save();
}

async function handleStep(from: string, input: string, session: ISession) {
  const step: BookingStep = session.step;

  switch (step) {
    case 'ASK_PATIENT_TYPE': {
      const patientType =
        /^new(?: patient)?$/i.test(input)
          ? 'New Patient'
          : /^returning(?: patient)?$/i.test(input)
            ? 'Returning Patient'
            : null;
      if (!isValidPatientType(patientType)) {
        await sendWhatsAppButtons(
          from,
          'Please choose whether this is a new or returning patient.',
          [
            { id: 'New Patient', title: 'New Patient' },
            { id: 'Returning Patient', title: 'Returning Patient' },
          ]
        );
        break;
      }
      session.data.patientType = patientType;
      session.step = 'ASK_DEPARTMENT';
      await saveSession(session);

      await sendWhatsAppList(
        from,
        'Which department would you like to book with?',
        'Choose department',
        DEPARTMENTS.map((d) => ({ id: d.id, title: d.label }))
      );
      break;
    }

    case 'ASK_DEPARTMENT': {
      const department = DEPARTMENTS.find(
        item => item.id === input || item.label.toLowerCase() === input.toLowerCase()
      );
      if (!department) {
        await sendWhatsAppList(
          from,
          'Please choose a department from the list.',
          'Choose department',
          DEPARTMENTS.map(item => ({ id: item.id, title: item.label }))
        );
        break;
      }
      session.data.department = department.label;
      session.step = 'ASK_NAME';
      await saveSession(session);

      await sendWhatsAppText(from, "Great. What's the patient's full name?");
      break;
    }

    case 'ASK_NAME': {
      const patientName = input.trim();
      if (!patientName || patientName.length > 120) {
        await sendWhatsAppText(
          from,
          'Please enter the patient’s full name (up to 120 characters).'
        );
        break;
      }
      session.data.patientName = patientName;
      session.step = 'ASK_DATE';
      await saveSession(session);

      await sendWhatsAppText(
        from,
        'What visit date would you prefer? Enter it as YYYY-MM-DD (year-month-day).'
      );
      break;
    }

    case 'ASK_DATE': {
      if (!isValidVisitDate(input)) {
        await sendWhatsAppText(
          from,
          'Please enter a valid visit date in YYYY-MM-DD format (year-month-day).'
        );
        break;
      }
      session.data.preferredDate = input;
      session.step = 'ASK_TIME';
      await saveSession(session);

      await sendWhatsAppText(
        from,
        'What visit time would you prefer? Enter 24-hour time as HH:mm (for example, 09:30).'
      );
      break;
    }

    case 'ASK_TIME': {
      if (!isValidVisitTime(input)) {
        await sendWhatsAppText(
          from,
          'Please enter a valid visit time in 24-hour HH:mm format (for example, 09:30).'
        );
        break;
      }
      session.data.preferredTime = input;
      session.step = 'ASK_SYMPTOMS';
      await saveSession(session);

      await sendWhatsAppText(
        from,
        'Briefly describe the reason for the visit or any symptoms (or reply "skip").'
      );
      break;
    }

    case 'ASK_SYMPTOMS': {
      if (input.length > 1000) {
        await sendWhatsAppText(
          from,
          'Please keep the visit reason or symptoms to 1,000 characters or fewer, or reply "skip".'
        );
        break;
      }
      session.data.symptoms = /^skip$/i.test(input) ? 'Not provided' : input;
      session.step = 'ASK_PHONE';
      await saveSession(session);
      await sendWhatsAppText(
        from,
        'What is the patient’s 10-digit mobile number? You may include +91; we will save it in the same 10-digit format as the clinic form.'
      );
      break;
    }

    case 'ASK_PHONE': {
      const phoneNumber = normalizePatientPhoneNumber(input);
      if (!isValidPatientPhoneNumber(phoneNumber)) {
        await sendWhatsAppText(
          from,
          'Please enter a valid 10-digit mobile number, optionally with the +91 country code.'
        );
        break;
      }

      session.data.phoneNumber = phoneNumber;
      await saveSession(session);
      const { data } = session;
      const patientName = data.patientName?.trim();

      if (
        !patientName ||
        !isValidPatientType(data.patientType) ||
        !data.department ||
        !isValidVisitDate(data.preferredDate) ||
        !isValidVisitTime(data.preferredTime)
      ) {
        await Session.deleteOne({ phoneNumber: from });
        await sendWhatsAppText(
          from,
          'Your booking session was incomplete. Reply "hi" to start again.'
        );
        break;
      }

      const service = getServiceByDepartment(data.department);
      const patientCode = await getOrCreatePatientCode(patientName, phoneNumber);

      const appointment = await Appointment.create({
        patientName,
        phoneNumber,
        patientCode,
        patientType: data.patientType,
        department: data.department,
        assignedDoctor: null,
        preferredDate: data.preferredDate,
        preferredTime: data.preferredTime,
        symptoms: data.symptoms,
        photoUrl: '',
        history: '',
        sex: '',
        age: '',
        knownCaseOf: '',
        sensitiveTo: '',
        pastPersonalHistory: '',
        remarks: '',
        temperature: '',
        bloodPressure: '',
        weight: '',
        rbs: '',
        spo2: '',
        investigationFindings: '',
        status: 'Confirmed',
        bookingSource: 'WhatsApp',
        price: service?.price ?? 0,
      });

      // Conversation finished — remove the session so a future message
      // starts a fresh booking.
      await Session.deleteOne({ phoneNumber: from });

      await sendWhatsAppText(
        from,
        `✅ Booking confirmed!\n\n` +
          `Patient: ${appointment.patientName}\n` +
          `Department: ${appointment.department}\n` +
          `Date: ${appointment.preferredDate}\n` +
          `Time: ${appointment.preferredTime}\n\n` +
          `Our staff will assign a doctor and reach out if anything changes. Reply "restart" any time to book another appointment.`
      );
      break;
    }

    default: {
      await Session.deleteOne({ phoneNumber: from });
      await sendWhatsAppText(from, 'Reply "hi" to start a new booking.');
    }
  }
}
