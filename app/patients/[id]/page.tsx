import Image from 'next/image';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Types } from 'mongoose';
import {
  Activity,
  ArrowLeft,
  CalendarDays,
  ClipboardList,
  HeartPulse,
  Phone,
  UserRound,
  BadgeIndianRupee,
} from 'lucide-react';
import { connectDB } from '@/lib/mongodb';
import Appointment from '@/models/Appointments';
import Bill from '@/models/Bill';
import { getAuthenticatedUser } from '@/lib/auth';
import EditPatientButton from './edit-patient-button';
import PatientMedicines from './patient-medicines';
import PastVisitHistory from './past-visit-history';
import PatientPhotoViewer from '@/components/PatientPhotoViewer';

function Detail({ label, value }: { label: string; value: string | number | null | undefined }) {
  return (
    <div className="min-w-0 rounded-lg bg-slate-50 px-2.5 py-2">
      <dt className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">{label}</dt>
      <dd className="mt-0.5 break-words text-xs font-medium leading-4 text-slate-900">{value ?? '—'}</dd>
    </div>
  );
}

function SectionHeading({
  icon: Icon,
  title,
  description,
}: {
  icon: typeof CalendarDays;
  title: string;
  description: string;
}) {
  return (
    <div className="mb-3 flex items-center gap-2">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 ring-1 ring-indigo-600/10">
        <Icon className="h-4 w-4" />
      </span>
      <div>
        <h2 className="text-sm font-semibold text-slate-900">{title}</h2>
        <p className="text-xs text-slate-500">{description}</p>
      </div>
    </div>
  );
}

export default async function PatientDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!Types.ObjectId.isValid(id)) notFound();

  const user = await getAuthenticatedUser();
  if (!user) notFound();
  if (user.role === 'receptionist') notFound();

  await connectDB();
  const patient = await Appointment.findById(id).select('-photoDataUrl').lean();
  if (!patient) notFound();
  const patientVisits = await Appointment.find({ phoneNumber: patient.phoneNumber })
    .select('-photoDataUrl')
    .sort({ createdAt: -1 })
    .lean();
  const profileValue = (field: 'photoUrl' | 'patientCode' | 'history' | 'sex' | 'age' | 'knownCaseOf' | 'sensitiveTo' | 'pastPersonalHistory') =>
    patient[field]?.trim()
      ? patient[field]
      : patientVisits.find(visit => visit[field]?.trim())?.[field] || '';
  const patientProfile = {
    ...patient,
    photoUrl: profileValue('photoUrl'),
    patientCode: profileValue('patientCode'),
    history: profileValue('history'),
    sex: profileValue('sex'),
    age: profileValue('age'),
    knownCaseOf: profileValue('knownCaseOf'),
    sensitiveTo: profileValue('sensitiveTo'),
    pastPersonalHistory: profileValue('pastPersonalHistory'),
  };
  const previousVisits = patientVisits.filter(visit => visit._id.toString() !== id);
  const outstandingBills = await Bill.find({
    ...(patientProfile.patientCode
      ? { 'patient.patientCode': patientProfile.patientCode }
      : { 'patient.phoneNumber': patient.phoneNumber }),
    dueAmount: { $gt: 0 },
  })
    .select('invoiceNumber amount dueAmount issuedAt')
    .sort({ issuedAt: -1 })
    .lean();
  const totalDue = Number(outstandingBills.reduce((sum, bill) => sum + bill.dueAmount, 0).toFixed(2));
  const waitingForReception = patient.queueStatus === 'reception' || patient.queueStatus === 'waiting';

  const statusClass = patient.status === 'Completed'
    ? 'bg-emerald-50 text-emerald-700 ring-emerald-600/20'
    : patient.status === 'Cancelled'
      ? 'bg-rose-50 text-rose-700 ring-rose-600/20'
      : 'bg-amber-50 text-amber-700 ring-amber-600/20';

  return (
    <main className="mx-auto max-w-7xl p-4 sm:p-6 lg:p-8">
      <Link
        href="/patients"
        className="mb-3 inline-flex items-center gap-1.5 rounded-lg text-xs font-medium text-slate-500 transition hover:text-indigo-600"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to patients
      </Link>

      <section className="overflow-hidden rounded-3xl bg-white shadow-sm ring-1 ring-slate-200/70">
        <header className="flex flex-col gap-3 bg-gradient-to-br from-white via-white to-indigo-50/70 p-4 sm:flex-row sm:items-center sm:gap-4 sm:p-4">
          <PatientPhotoViewer patientId={id} patientName={patient.patientName} className="rounded-xl">
            {patientProfile.photoUrl ? (
              <Image
                src={patientProfile.photoUrl}
                alt=""
                width={56}
                height={56}
                unoptimized
                className="h-14 w-14 rounded-xl object-cover ring-2 ring-white shadow-sm"
              />
            ) : (
              <span className="flex h-14 w-14 items-center justify-center rounded-xl bg-indigo-100 text-indigo-600 ring-2 ring-white shadow-sm">
                <UserRound className="h-7 w-7" />
              </span>
            )}
          </PatientPhotoViewer>

          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-indigo-600">
              Patient profile
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="truncate text-xl font-semibold tracking-tight text-slate-900">
                {patient.patientName}
              </h1>
              <PastVisitHistory
                visits={previousVisits.map(visit => ({
                  id: visit._id.toString(),
                  date: visit.preferredDate || visit.createdAt.toISOString().slice(0, 10),
                  time: visit.preferredTime ?? '',
                  department: visit.department ?? '',
                  patientType: visit.patientType ?? '',
                  symptoms: visit.symptoms ?? '',
                  remarks: visit.remarks ?? '',
                  temperature: visit.temperature ?? '',
                  bloodPressure: visit.bloodPressure ?? '',
                  weight: visit.weight ?? '',
                  rbs: visit.rbs ?? '',
                  spo2: visit.spo2 ?? '',
                  investigationFindings: visit.investigationFindings ?? '',
                  appointmentRemoved: Boolean(visit.appointmentDeletedAt),
                }))}
              />
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
              <span>{patientProfile.patientCode || 'No patient code'}</span>
              <span className="hidden h-1 w-1 rounded-full bg-slate-300 sm:block" />
              <span>{patient.department}</span>
              {patient.phoneNumber && (
                <span className="inline-flex items-center gap-1.5">
                  <Phone className="h-3.5 w-3.5" />
                  {patient.phoneNumber}
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 sm:justify-end">
            <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1 ${statusClass}`}>
              {patient.status}
            </span>
            {!waitingForReception && (
              <EditPatientButton
                patientId={id}
                initialValues={{
                  patientName: patient.patientName ?? '',
                  phoneNumber: patient.phoneNumber ?? '',
                  patientType: patient.patientType ?? 'New Patient',
                  department: patient.department ?? '',
                  assignedDoctor: patient.assignedDoctor ?? '',
                  preferredDate: patient.preferredDate ?? '',
                  preferredTime: patient.preferredTime ?? '',
                  symptoms: patient.symptoms ?? '',
                  patientCode: patientProfile.patientCode ?? '',
                  history: patientProfile.history ?? '',
                  sex: patientProfile.sex ?? '',
                  age: patientProfile.age ?? '',
                  knownCaseOf: patientProfile.knownCaseOf ?? '',
                  sensitiveTo: patientProfile.sensitiveTo ?? '',
                  pastPersonalHistory: patientProfile.pastPersonalHistory ?? '',
                  remarks: patient.remarks ?? '',
                  temperature: patient.temperature ?? '',
                  bloodPressure: patient.bloodPressure ?? '',
                  weight: patient.weight ?? '',
                  rbs: patient.rbs ?? '',
                  spo2: patient.spo2 ?? '',
                  investigationFindings: patient.investigationFindings ?? '',
                  status: patient.status ?? 'Confirmed',
                  price: String(patient.price ?? 0),
                }}
              />
            )}
          </div>
        </header>

        <div className="grid gap-3 border-t border-slate-100 bg-slate-50/60 p-3 sm:grid-cols-2 xl:grid-cols-3">
          <section className="rounded-xl bg-white p-3 shadow-sm ring-1 ring-slate-200/70">
            <SectionHeading
              icon={CalendarDays}
              title="Appointment"
              description="Visit schedule and booking details"
            />
            <dl className="grid gap-2 sm:grid-cols-2">
              <Detail label="Department" value={patient.department} />
              <Detail label="Patient type" value={patient.patientType} />
              <Detail label="Visit date" value={patient.preferredDate} />
              <Detail label="Visit time" value={patient.preferredTime} />
              <Detail label="Assigned doctor" value={patient.assignedDoctor} />
              <Detail label="Price" value={patient.price} />
            </dl>
          </section>

          <section className="rounded-xl bg-white p-3 shadow-sm ring-1 ring-slate-200/70">
            <SectionHeading
              icon={UserRound}
              title="Patient information"
              description="Contact and personal details"
            />
            <dl className="grid gap-2 sm:grid-cols-2">
              <Detail label="Phone number" value={patient.phoneNumber} />
              <Detail label="Patient code" value={patientProfile.patientCode} />
              <Detail label="Sex" value={patientProfile.sex} />
              <Detail label="Age" value={patientProfile.age} />
            </dl>
          </section>

          <section className="rounded-xl bg-white p-3 shadow-sm ring-1 ring-slate-200/70">
            <SectionHeading
              icon={HeartPulse}
              title="Medical history"
              description="Relevant patient background"
            />
            <dl className="grid gap-2 sm:grid-cols-2">
              <Detail label="History" value={patientProfile.history} />
              <Detail label="Known case of" value={patientProfile.knownCaseOf} />
              <Detail label="Sensitive to" value={patientProfile.sensitiveTo} />
              <Detail label="Past / personal history" value={patientProfile.pastPersonalHistory} />
            </dl>
          </section>

          <section className="rounded-xl bg-white p-3 shadow-sm ring-1 ring-slate-200/70">
            <SectionHeading
              icon={Activity}
              title="Examination"
              description="Vitals recorded during the visit"
            />
            <dl className="grid gap-2 sm:grid-cols-2">
              <Detail label="Temperature (°C)" value={patient.temperature} />
              <Detail label="Blood pressure (mmHg)" value={patient.bloodPressure} />
              <Detail label="Weight (kg)" value={patient.weight} />
              <Detail label="RBS (mg/dL)" value={patient.rbs} />
              <Detail label="SpO2 (%)" value={patient.spo2} />
            </dl>
          </section>

          <PatientMedicines
            patientId={id}
            patientName={patient.patientName}
            currentVisitDate={patient.preferredDate}
            currentDepartment={patient.department}
            readOnly={waitingForReception}
          />

          <section className="rounded-xl bg-white p-3 shadow-sm ring-1 ring-slate-200/70">
            <SectionHeading
              icon={ClipboardList}
              title="Visit notes"
              description="Symptoms and additional remarks"
            />
            <dl className="grid gap-2 md:grid-cols-2">
              <Detail label="Symptoms / complaint" value={patient.symptoms} />
              <Detail label="Remarks" value={patient.remarks} />
            </dl>
          </section>
        </div>

        {outstandingBills.length > 0 && (
          <section className="border-t border-amber-100 bg-amber-50/60 p-3">
            <SectionHeading
              icon={BadgeIndianRupee}
              title={`Outstanding due · ₹${totalDue.toFixed(2)}`}
              description="Unpaid balances from this patient's earlier bills"
            />
            <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
              {outstandingBills.map(bill => (
                <div key={bill._id.toString()} className="rounded-xl bg-white p-3 shadow-sm ring-1 ring-amber-200/70">
                  <p className="text-xs font-semibold text-slate-900">{bill.invoiceNumber}</p>
                  <p className="mt-1 text-[11px] text-slate-500">
                    Bill total ₹{bill.amount.toFixed(2)} · issued {bill.issuedAt.toISOString().slice(0, 10)}
                  </p>
                  <p className="mt-1 text-sm font-bold text-amber-700">Due ₹{bill.dueAmount.toFixed(2)}</p>
                </div>
              ))}
            </div>
          </section>
        )}
      </section>
    </main>
  );
}
