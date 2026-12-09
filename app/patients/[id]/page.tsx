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
} from 'lucide-react';
import { connectDB } from '@/lib/mongodb';
import Appointment from '@/models/Appointments';
import { getAuthenticatedUser } from '@/lib/auth';
import EditPatientButton from './edit-patient-button';
import PatientMedicines from './patient-medicines';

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
  if (!patient || patient.queueStatus === 'reception') notFound();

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
          {patient.photoUrl ? (
            <Image
              src={patient.photoUrl}
              alt={`${patient.patientName} photo`}
              width={56}
              height={56}
              unoptimized
              className="h-14 w-14 shrink-0 rounded-xl object-cover ring-2 ring-white shadow-sm"
            />
          ) : (
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-indigo-100 text-indigo-600 ring-2 ring-white shadow-sm">
              <UserRound className="h-7 w-7" />
            </div>
          )}

          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-indigo-600">
              Patient profile
            </p>
            <h1 className="truncate text-xl font-semibold tracking-tight text-slate-900">
              {patient.patientName}
            </h1>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
              <span>{patient.patientCode || 'No patient code'}</span>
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
                patientCode: patient.patientCode ?? '',
                history: patient.history ?? '',
                sex: patient.sex ?? '',
                age: patient.age ?? '',
                knownCaseOf: patient.knownCaseOf ?? '',
                sensitiveTo: patient.sensitiveTo ?? '',
                pastPersonalHistory: patient.pastPersonalHistory ?? '',
                remarks: patient.remarks ?? '',
                temperature: patient.temperature ?? '',
                bloodPressure: patient.bloodPressure ?? '',
                weight: patient.weight ?? '',
                rbs: patient.rbs ?? '',
                spo2: patient.spo2 ?? '',
                investigationFindings: patient.investigationFindings ?? '',
                hasInsurance: patient.hasInsurance ?? 'No',
                status: patient.status ?? 'Confirmed',
                price: String(patient.price ?? 0),
              }}
            />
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
              <Detail label="Insurance" value={patient.hasInsurance} />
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
              <Detail label="Patient code" value={patient.patientCode} />
              <Detail label="Sex" value={patient.sex} />
              <Detail label="Age" value={patient.age} />
            </dl>
          </section>

          <section className="rounded-xl bg-white p-3 shadow-sm ring-1 ring-slate-200/70">
            <SectionHeading
              icon={HeartPulse}
              title="Medical history"
              description="Relevant patient background"
            />
            <dl className="grid gap-2 sm:grid-cols-2">
              <Detail label="History" value={patient.history} />
              <Detail label="Known case of" value={patient.knownCaseOf} />
              <Detail label="Sensitive to" value={patient.sensitiveTo} />
              <Detail label="Past / personal history" value={patient.pastPersonalHistory} />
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

          <PatientMedicines patientId={id} />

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
      </section>
    </main>
  );
}
