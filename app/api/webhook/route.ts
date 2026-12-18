import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import Session, { BookingStep, BotLanguage, ISession } from '@/models/Session';
import Appointment from '../../../models/Appointments';
import { getOrCreatePatientCode } from '@/lib/patient-code';
import {
  DEPARTMENTS,
  getServiceByDepartment,
} from '@/lib/departments';
import {
  isValidPatientDepartment,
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

function getClinicDate() {
  const now = new Date();
  const year = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
  }).format(now);
  const month = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Kolkata',
    month: '2-digit',
  }).format(now);
  const day = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
  }).format(now);
  return `${year}-${month}-${day}`;
}

const sexOptions = ['Female', 'Male', 'Other', 'Prefer not to say'];

interface BotCopy {
  dateQuestion: string;
  patientTypeQuestion: string;
  patientTypeInvalid: string;
  newPatient: string;
  returningPatient: string;
  departmentQuestion: string;
  departmentButton: string;
  departmentInvalid: string;
  nameQuestion: string;
  nameInvalid: string;
  ageQuestion: string;
  ageInvalid: string;
  sexQuestion: string;
  sexInvalid: string;
  preferredTimeQuestion: string;
  dateInvalid: string;
  timeInvalid: string;
  symptomsQuestion: string;
  symptomsInvalid: string;
  phoneQuestion: string;
  phoneInvalid: string;
  incomplete: string;
  confirmed: string;
  patientLabel: string;
  ageLabel: string;
  sexLabel: string;
  departmentLabel: string;
  dateLabel: string;
  timeLabel: string;
  phoneLabel: string;
  notProvided: string;
  postBooking: string;
  restartHint: string;
}

const botCopy: Record<BotLanguage, BotCopy> = {
  en: {
    dateQuestion:
      'What date would you like to book your appointment for? Enter it as YYYY-MM-DD (year-month-day).',
    patientTypeQuestion:
      "We'll use this WhatsApp number and book under General Medicine. Are you a new or returning patient?",
    patientTypeInvalid: 'Please choose whether this is a new or returning patient.',
    newPatient: 'New Patient',
    returningPatient: 'Returning Patient',
    departmentQuestion: 'Please choose a department from the list.',
    departmentButton: 'Choose department',
    departmentInvalid: 'Please choose a department from the list.',
    nameQuestion: "What's the patient's full name?",
    nameInvalid: 'Please enter the patient’s full name (up to 120 characters).',
    ageQuestion: 'What is the patient’s age in years? Reply "skip" if you prefer not to provide it.',
    ageInvalid: 'Please enter an age from 0 to 130, or reply "skip".',
    sexQuestion: 'What is the patient’s sex?',
    sexInvalid: 'Please select one of the listed options for the patient’s sex.',
    preferredTimeQuestion:
      'What visit time would you prefer? Enter 24-hour time as HH:mm (for example, 09:30).',
    dateInvalid: 'Please enter a valid visit date in YYYY-MM-DD format (year-month-day).',
    timeInvalid:
      'Please enter a valid visit time in 24-hour HH:mm format (for example, 09:30).',
    symptomsQuestion: 'Briefly describe the reason for the visit or any symptoms (or reply "skip").',
    symptomsInvalid: 'Please keep the visit reason or symptoms to 1,000 characters or fewer, or reply "skip".',
    phoneQuestion:
      'What is the patient’s 10-digit mobile number? You may include +91; we will save it in the same 10-digit format as the clinic form.',
    phoneInvalid: 'Please enter a valid 10-digit mobile number, optionally with the +91 country code.',
    incomplete: 'Your booking session was incomplete. Reply "hi" to start again.',
    confirmed: 'Booking confirmed!',
    patientLabel: 'Patient',
    ageLabel: 'Age',
    sexLabel: 'Sex',
    departmentLabel: 'Department',
    dateLabel: 'Date',
    timeLabel: 'Time',
    phoneLabel: 'Phone',
    notProvided: 'Not provided',
    postBooking:
      'Our staff will assign a doctor and reach out if anything changes. Reply "restart" any time to book another appointment.',
    restartHint: 'Reply "hi" to start a new booking.',
  },
  hi: {
    dateQuestion:
      'आप किस तारीख को अपॉइंटमेंट बुक करना चाहते हैं? तारीख YYYY-MM-DD प्रारूप में लिखें (वर्ष-महीना-दिन)।',
    patientTypeQuestion:
      'हम इसी WhatsApp नंबर का उपयोग करेंगे और जनरल मेडिसिन में अपॉइंटमेंट बुक करेंगे। क्या आप नए मरीज़ हैं या पहले से पंजीकृत?',
    patientTypeInvalid: 'कृपया बताएं कि आप नए मरीज़ हैं या पहले से पंजीकृत हैं।',
    newPatient: 'नए मरीज़',
    returningPatient: 'पहले से पंजीकृत',
    departmentQuestion: 'कृपया सूची में से विभाग चुनें।',
    departmentButton: 'विभाग चुनें',
    departmentInvalid: 'कृपया सूची में से विभाग चुनें।',
    nameQuestion: 'मरीज़ का पूरा नाम क्या है?',
    nameInvalid: 'कृपया मरीज़ का पूरा नाम लिखें (अधिकतम 120 अक्षर)।',
    ageQuestion: 'मरीज़ की उम्र कितनी है? बताना न चाहें तो "skip" लिखें।',
    ageInvalid: 'कृपया 0 से 130 के बीच उम्र लिखें या "skip" लिखें।',
    sexQuestion: 'मरीज़ का लिंग क्या है?',
    sexInvalid: 'कृपया सूची में से मरीज़ का लिंग चुनें।',
    preferredTimeQuestion: 'आप किस समय आना चाहेंगे? 24-घंटे के HH:mm प्रारूप में लिखें (जैसे 09:30)।',
    dateInvalid: 'कृपया तारीख YYYY-MM-DD प्रारूप में लिखें (वर्ष-महीना-दिन)।',
    timeInvalid: 'कृपया समय 24-घंटे के HH:mm प्रारूप में लिखें (जैसे 09:30)।',
    symptomsQuestion: 'विज़िट का कारण या लक्षण संक्षेप में बताएं (या "skip" लिखें)।',
    symptomsInvalid: 'कृपया कारण या लक्षण 1,000 अक्षरों तक लिखें या "skip" लिखें।',
    phoneQuestion:
      'मरीज़ का 10 अंकों का मोबाइल नंबर क्या है? आप +91 भी जोड़ सकते हैं; नंबर क्लिनिक फ़ॉर्म की तरह 10 अंकों में सहेजा जाएगा।',
    phoneInvalid: 'कृपया 10 अंकों का मोबाइल नंबर लिखें। आप +91 जोड़ सकते हैं।',
    incomplete: 'आपकी बुकिंग अधूरी रह गई। फिर से शुरू करने के लिए "hi" लिखें।',
    confirmed: 'अपॉइंटमेंट बुक हो गया!',
    patientLabel: 'मरीज़',
    ageLabel: 'उम्र',
    sexLabel: 'लिंग',
    departmentLabel: 'विभाग',
    dateLabel: 'तारीख',
    timeLabel: 'समय',
    phoneLabel: 'फ़ोन',
    notProvided: 'नहीं बताया',
    postBooking:
      'हमारा स्टाफ़ डॉक्टर तय करेगा और बदलाव होने पर आपसे संपर्क करेगा। दूसरा अपॉइंटमेंट बुक करने के लिए कभी भी "restart" लिखें।',
    restartHint: 'नई बुकिंग शुरू करने के लिए "hi" लिखें।',
  },
  gu: {
    dateQuestion:
      'તમે કઈ તારીખે એપોઇન્ટમેન્ટ બુક કરવા માંગો છો? તારીખ YYYY-MM-DD ફોર્મેટમાં લખો (વર્ષ-મહિનો-દિવસ).',
    patientTypeQuestion:
      'અમે આ WhatsApp નંબરનો ઉપયોગ કરીશું અને જનરલ મેડિસિનમાં એપોઇન્ટમેન્ટ બુક કરીશું. તમે નવા દર્દી છો કે પહેલેથી નોંધાયેલા?',
    patientTypeInvalid: 'કૃપા કરીને પસંદ કરો કે તમે નવા દર્દી છો કે પહેલેથી નોંધાયેલા છો.',
    newPatient: 'નવા દર્દી',
    returningPatient: 'પહેલેથી નોંધાયેલા',
    departmentQuestion: 'કૃપા કરીને યાદીમાંથી વિભાગ પસંદ કરો.',
    departmentButton: 'વિભાગ પસંદ કરો',
    departmentInvalid: 'કૃપા કરીને યાદીમાંથી વિભાગ પસંદ કરો.',
    nameQuestion: 'દર્દીનું પૂરું નામ શું છે?',
    nameInvalid: 'કૃપા કરીને દર્દીનું પૂરું નામ લખો (વધુમાં વધુ 120 અક્ષર).',
    ageQuestion: 'દર્દીની ઉંમર કેટલી છે? જણાવવા ન ઇચ્છતા હો તો "skip" લખો.',
    ageInvalid: 'કૃપા કરીને 0 થી 130 વચ્ચેની ઉંમર લખો અથવા "skip" લખો.',
    sexQuestion: 'દર્દીનું લિંગ શું છે?',
    sexInvalid: 'કૃપા કરીને યાદીમાંથી દર્દીનું લિંગ પસંદ કરો.',
    preferredTimeQuestion: 'તમને કયો સમય અનુકૂળ છે? 24-કલાકના HH:mm ફોર્મેટમાં લખો (જેમ કે 09:30).',
    dateInvalid: 'કૃપા કરીને તારીખ YYYY-MM-DD ફોર્મેટમાં લખો (વર્ષ-મહિનો-દિવસ).',
    timeInvalid: 'કૃપા કરીને સમય 24-કલાકના HH:mm ફોર્મેટમાં લખો (જેમ કે 09:30).',
    symptomsQuestion: 'મુલાકાતનું કારણ અથવા લક્ષણો ટૂંકમાં જણાવો (અથવા "skip" લખો).',
    symptomsInvalid: 'કૃપા કરીને કારણ અથવા લક્ષણો 1,000 અક્ષર સુધી લખો અથવા "skip" લખો.',
    phoneQuestion:
      'દર્દીનો 10 અંકનો મોબાઇલ નંબર શું છે? તમે +91 ઉમેરી શકો છો; નંબર ક્લિનિક ફોર્મની જેમ 10 અંકમાં સાચવવામાં આવશે.',
    phoneInvalid: 'કૃપા કરીને 10 અંકનો મોબાઇલ નંબર લખો. તમે +91 ઉમેરી શકો છો.',
    incomplete: 'તમારી બુકિંગ પ્રક્રિયા અધૂરી રહી. ફરી શરૂ કરવા માટે "hi" લખો.',
    confirmed: 'એપોઇન્ટમેન્ટ બુક થઈ ગઈ!',
    patientLabel: 'દર્દી',
    ageLabel: 'ઉંમર',
    sexLabel: 'લિંગ',
    departmentLabel: 'વિભાગ',
    dateLabel: 'તારીખ',
    timeLabel: 'સમય',
    phoneLabel: 'ફોન',
    notProvided: 'જણાવ્યું નથી',
    postBooking:
      'અમારો સ્ટાફ ડૉક્ટર નક્કી કરશે અને કોઈ ફેરફાર થશે તો સંપર્ક કરશે. બીજી એપોઇન્ટમેન્ટ બુક કરવા માટે ક્યારે પણ "restart" લખો.',
    restartHint: 'નવી બુકિંગ શરૂ કરવા માટે "hi" લખો.',
  },
};

const departmentLabels: Record<BotLanguage, Record<string, string>> = {
  en: Object.fromEntries(DEPARTMENTS.map(department => [department.id, department.label])),
  hi: {
    general_medicine: 'सामान्य चिकित्सा',
    dental_care: 'दंत चिकित्सा',
    pediatrics: 'बाल रोग',
    cardiology: 'हृदय रोग',
    orthopedics: 'हड्डी रोग',
    gynecology: 'स्त्री रोग',
    ent: 'कान-नाक-गला',
    dermatology: 'त्वचा रोग',
    other: 'अन्य / निश्चित नहीं',
  },
  gu: {
    general_medicine: 'સામાન્ય દવા',
    dental_care: 'દાંતની સારવાર',
    pediatrics: 'બાળરોગ',
    cardiology: 'હૃદયરોગ',
    orthopedics: 'હાડકાંના રોગ',
    gynecology: 'સ્ત્રીરોગ',
    ent: 'કાન-નાક-ગળું',
    dermatology: 'ત્વચા રોગ',
    other: 'અન્ય / ખાતરી નથી',
  },
};

const sexLabels: Record<BotLanguage, Record<string, string>> = {
  en: Object.fromEntries(sexOptions.map(option => [option, option])),
  hi: {
    Female: 'महिला',
    Male: 'पुरुष',
    Other: 'अन्य',
    'Prefer not to say': 'बताना नहीं चाहते',
  },
  gu: {
    Female: 'સ્ત્રી',
    Male: 'પુરુષ',
    Other: 'અન્ય',
    'Prefer not to say': 'જણાવવું નથી',
  },
};

const languageButtons = [
  { id: 'language_en', title: 'English' },
  { id: 'language_hi', title: 'हिन्दी' },
  { id: 'language_gu', title: 'ગુજરાતી' },
] satisfies { id: string; title: string }[];

function parseBotLanguage(input: string): BotLanguage | null {
  const normalized = input.trim().toLocaleLowerCase().replace(/^language_/, '');
  if (normalized === 'en' || normalized === 'english') return 'en';
  if (['hi', 'hindi', 'हिन्दी', 'हिंदी'].includes(normalized)) return 'hi';
  if (['gu', 'gujarati', 'ગુજરાતી'].includes(normalized)) return 'gu';
  return null;
}

function isValidPatientAge(value: string) {
  return /^\d{1,3}$/.test(value) && Number(value) <= 130;
}

async function sendLanguagePrompt(from: string) {
  await sendWhatsAppButtons(
    from,
    '👋 Welcome! Choose your language to continue.\nआगे बढ़ने के लिए भाषा चुनें।\nઆગળ વધવા માટે તમારી ભાષા પસંદ કરો.',
    languageButtons
  );
}

async function sendPatientTypePrompt(
  from: string,
  language: BotLanguage,
  invalid = false
) {
  const copy = botCopy[language];
  await sendWhatsAppButtons(
    from,
    invalid ? copy.patientTypeInvalid : copy.patientTypeQuestion,
    [
      { id: 'new_patient', title: copy.newPatient },
      { id: 'returning_patient', title: copy.returningPatient },
    ]
  );
}

async function sendDepartmentPrompt(
  from: string,
  language: BotLanguage,
  invalid = false
) {
  const copy = botCopy[language];
  await sendWhatsAppList(
    from,
    invalid ? copy.departmentInvalid : copy.departmentQuestion,
    copy.departmentButton,
    DEPARTMENTS.map(department => ({
      id: department.id,
      title: departmentLabels[language][department.id],
    }))
  );
}

async function sendSexPrompt(from: string, language: BotLanguage, invalid = false) {
  const copy = botCopy[language];
  await sendWhatsAppList(
    from,
    invalid ? copy.sexInvalid : copy.sexQuestion,
    language === 'en' ? 'Select sex' : language === 'hi' ? 'लिंग चुनें' : 'લિંગ પસંદ કરો',
    sexOptions.map(option => ({ id: option, title: sexLabels[language][option] }))
  );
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
    const patientPhoneNumber = normalizePatientPhoneNumber(from);
    if (!isValidPatientPhoneNumber(patientPhoneNumber)) {
      await sendWhatsAppText(
        from,
        'We could not use this WhatsApp number to book. Please contact the clinic.\nइस नंबर से बुकिंग नहीं हो सकी। कृपया क्लिनिक से संपर्क करें।\nઆ નંબરથી બુકિંગ થઈ શકી નથી. કૃપા કરીને ક્લિનિકનો સંપર્ક કરો.'
      );
      return NextResponse.json({ status: 'invalid_sender_phone' });
    }

    const { text, replyId } = extractIncomingMessage(message);
    const userInput = (replyId ?? text ?? '').trim();

    let session = await Session.findOne({ phoneNumber: from });

    // Brand new conversation
    if (!session) {
      session = await Session.create({
        phoneNumber: from,
        step: 'ASK_LANGUAGE',
        data: {},
      });
      await sendLanguagePrompt(from);
      return NextResponse.json({ status: 'started' });
    }

    // Let a patient restart at any time
    if (
      session.step !== 'ASK_LANGUAGE' &&
      /^(restart|start over|hi|hello)$/i.test(userInput)
    ) {
      session.step = 'ASK_LANGUAGE';
      session.data = {};
      await saveSession(session);
      await sendLanguagePrompt(from);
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

async function completeBooking(
  from: string,
  session: ISession,
  phoneNumber: string
) {
  const { data } = session;
  const language = data.language ?? 'en';
  const copy = botCopy[language];
  const patientName = data.patientName?.trim();
  const department = data.department ?? DEPARTMENTS[0].label;
  const preferredDate = data.preferredDate ?? getClinicDate();

  if (
    !patientName ||
    !isValidPatientType(data.patientType) ||
    !isValidPatientDepartment(department) ||
    !isValidVisitDate(preferredDate) ||
    !isValidVisitTime(data.preferredTime)
  ) {
    await Session.deleteOne({ phoneNumber: from });
    await sendWhatsAppText(from, copy.incomplete);
    return;
  }

  const service = getServiceByDepartment(department);
  const patientCode = await getOrCreatePatientCode(patientName, phoneNumber);

  const appointment = await Appointment.create({
    patientName,
    phoneNumber,
    patientCode,
    patientType: data.patientType,
    department,
    assignedDoctor: null,
    preferredDate,
    preferredTime: data.preferredTime,
    symptoms: data.symptoms ?? 'Not provided',
    photoUrl: '',
    history: '',
    sex: data.sex ?? '',
    age: data.age ?? '',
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
    queueStatus: 'reception',
    price: service?.price ?? 0,
  });

  await Session.deleteOne({ phoneNumber: from });
  const departmentOption = DEPARTMENTS.find(item => item.label === appointment.department);
  const localizedSex = appointment.sex
    ? sexLabels[language][appointment.sex] ?? appointment.sex
    : copy.notProvided;

  await sendWhatsAppText(
    from,
    `✅ ${copy.confirmed}\n\n` +
      `${copy.patientLabel}: ${appointment.patientName}\n` +
      `${copy.ageLabel}: ${appointment.age || copy.notProvided}\n` +
      `${copy.sexLabel}: ${localizedSex}\n` +
      `${copy.departmentLabel}: ${departmentOption ? departmentLabels[language][departmentOption.id] : appointment.department}\n` +
      `${copy.dateLabel}: ${appointment.preferredDate}\n` +
      `${copy.timeLabel}: ${appointment.preferredTime}\n` +
      `${copy.phoneLabel}: ${appointment.phoneNumber}\n\n` +
      copy.postBooking
  );
}

async function handleStep(from: string, input: string, session: ISession) {
  const step: BookingStep = session.step;
  const language = session.data.language ?? 'en';
  const copy = botCopy[language];

  switch (step) {
    case 'ASK_LANGUAGE': {
      const selectedLanguage = parseBotLanguage(input);
      if (!selectedLanguage) {
        await sendLanguagePrompt(from);
        break;
      }
      session.data.language = selectedLanguage;
      session.step = 'ASK_DATE';
      await saveSession(session);
      await sendWhatsAppText(from, botCopy[selectedLanguage].dateQuestion);
      break;
    }

    case 'ASK_PATIENT_TYPE': {
      const normalizedInput = input.trim().toLocaleLowerCase();
      const patientType =
        normalizedInput === 'new_patient' ||
        normalizedInput === 'new patient' ||
        normalizedInput === copy.newPatient.toLocaleLowerCase()
          ? 'New Patient'
          : normalizedInput === 'returning_patient' ||
              normalizedInput === 'returning patient' ||
              normalizedInput === copy.returningPatient.toLocaleLowerCase()
            ? 'Returning Patient'
            : null;
      if (!isValidPatientType(patientType)) {
        await sendPatientTypePrompt(from, language, true);
        break;
      }
      session.data.patientType = patientType;
      session.step = 'ASK_NAME';
      await saveSession(session);

      await sendWhatsAppText(from, copy.nameQuestion);
      break;
    }

    case 'ASK_DEPARTMENT': {
      const normalizedInput = input.trim().toLocaleLowerCase();
      const department = DEPARTMENTS.find(item =>
        item.id === input ||
        item.label.toLocaleLowerCase() === normalizedInput ||
        departmentLabels[language][item.id].toLocaleLowerCase() === normalizedInput
      );
      if (!department) {
        await sendDepartmentPrompt(from, language, true);
        break;
      }
      session.data.department = department.label;
      session.step = 'ASK_NAME';
      await saveSession(session);

      await sendWhatsAppText(from, copy.nameQuestion);
      break;
    }

    case 'ASK_NAME': {
      const patientName = input.trim();
      if (!patientName || patientName.length > 120) {
        await sendWhatsAppText(
          from,
          copy.nameInvalid
        );
        break;
      }
      session.data.patientName = patientName;
      session.step = 'ASK_AGE';
      await saveSession(session);

      await sendWhatsAppText(
        from,
        copy.ageQuestion
      );
      break;
    }

    case 'ASK_AGE': {
      const age = input.trim();
      if (!/^skip$/i.test(age) && !isValidPatientAge(age)) {
        await sendWhatsAppText(
          from,
          copy.ageInvalid
        );
        break;
      }
      session.data.age = /^skip$/i.test(age) ? '' : age;
      session.step = 'ASK_SEX';
      await saveSession(session);

      await sendSexPrompt(from, language);
      break;
    }

    case 'ASK_SEX': {
      const normalizedInput = input.trim().toLocaleLowerCase();
      const sex = sexOptions.find(option =>
        option.toLocaleLowerCase() === normalizedInput ||
        sexLabels[language][option].toLocaleLowerCase() === normalizedInput
      );
      if (!sex) {
        await sendSexPrompt(from, language, true);
        break;
      }
      session.data.sex = sex;
      session.step = 'ASK_VISIT_TIME';
      await saveSession(session);

      await sendWhatsAppText(
        from,
        copy.preferredTimeQuestion
      );
      break;
    }

    case 'ASK_DATE': {
      if (!isValidVisitDate(input)) {
        await sendWhatsAppText(
          from,
          copy.dateInvalid
        );
        break;
      }
      session.data.preferredDate = input;
      session.step = 'ASK_PATIENT_TYPE';
      await saveSession(session);
      await sendPatientTypePrompt(from, language);
      break;
    }

    case 'ASK_TIME': {
      if (!isValidVisitTime(input)) {
        await sendWhatsAppText(
          from,
          copy.timeInvalid
        );
        break;
      }
      session.data.preferredTime = input;
      session.step = 'ASK_SYMPTOMS';
      await saveSession(session);

      await sendWhatsAppText(
        from,
        copy.symptomsQuestion
      );
      break;
    }

    case 'ASK_SYMPTOMS': {
      if (input.length > 1000) {
        await sendWhatsAppText(
          from,
          copy.symptomsInvalid
        );
        break;
      }
      session.data.symptoms = /^skip$/i.test(input) ? 'Not provided' : input;
      session.step = 'ASK_PHONE';
      await saveSession(session);
      await sendWhatsAppText(
        from,
        copy.phoneQuestion
      );
      break;
    }

    case 'ASK_PHONE': {
      const phoneNumber = normalizePatientPhoneNumber(input);
      if (!isValidPatientPhoneNumber(phoneNumber)) {
        await sendWhatsAppText(
          from,
          copy.phoneInvalid
        );
        break;
      }

      await completeBooking(from, session, phoneNumber);
      break;
    }

    case 'ASK_VISIT_TIME': {
      if (!isValidVisitTime(input)) {
        await sendWhatsAppText(from, copy.timeInvalid);
        break;
      }
      session.data.preferredTime = input;
      await completeBooking(
        from,
        session,
        normalizePatientPhoneNumber(from)
      );
      break;
    }

    default: {
      await Session.deleteOne({ phoneNumber: from });
      await sendWhatsAppText(from, copy.restartHint);
    }
  }
}
