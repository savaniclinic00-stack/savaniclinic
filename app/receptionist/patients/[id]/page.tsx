import Image from 'next/image';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Types } from 'mongoose';
import { ArrowLeft, CalendarDays, Phone, UserRound } from 'lucide-react';
import { connectDB } from '@/lib/mongodb';
import Appointment from '@/models/Appointments';
import PatientPhotoViewer from '@/components/PatientPhotoViewer';

function Detail({ label, value }: { label: string; value: string | number | null | undefined }) {
  return (
    <div className="min-w-0 rounded-lg bg-slate-50 px-2.5 py-2">
      <dt className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">{label}</dt>
      <dd className="mt-0.5 break-words text-xs font-medium leading-4 text-slate-900">{value || '—'}</dd>
    </div>
  );
}

export default async function ReceptionistPatientDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!Types.ObjectId.isValid(id)) notFound();

  await connectDB();
  const patient = await Appointment.findById(id).select('-photoDataUrl').lean();
  if (!patient) notFound();
  return (
    <div className="mx-auto max-w-7xl p-4 sm:p-6 lg:p-8">
      <Link
        href="/receptionist/patients"
        className="mb-3 inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 transition hover:text-indigo-700"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to patient records
      </Link>

      <article className="overflow-hidden rounded-3xl bg-white shadow-sm ring-1 ring-slate-200/70">
        <header className="flex flex-col gap-3 bg-gradient-to-br from-white to-indigo-50 p-4 sm:flex-row sm:items-center sm:gap-4 sm:p-4">
          <PatientPhotoViewer patientId={id} patientName={patient.patientName} className="rounded-xl">
            {patient.photoUrl ? (
              <Image
                src={patient.photoUrl}
                alt=""
                width={56}
                height={56}
                unoptimized
                className="h-14 w-14 rounded-xl object-cover ring-2 ring-white shadow-sm"
              />
            ) : (
              <span className="flex h-14 w-14 items-center justify-center rounded-xl bg-indigo-100 text-indigo-700 ring-2 ring-white shadow-sm">
                <UserRound className="h-7 w-7" />
              </span>
            )}
          </PatientPhotoViewer>
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-indigo-600">Patient record</p>
            <h1 className="truncate text-xl font-semibold tracking-tight text-slate-900">
              {patient.patientName}
            </h1>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
              <span>{patient.patientCode || 'No patient code'}</span>
              <span>{patient.department}</span>
              <span className="inline-flex items-center gap-1.5">
                <Phone className="h-3.5 w-3.5" />
                {patient.phoneNumber}
              </span>
            </div>
          </div>
          <span className={`w-fit rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1 ${
            patient.status === 'Completed'
              ? 'bg-emerald-50 text-emerald-700 ring-emerald-600/20'
              : patient.status === 'Cancelled'
                ? 'bg-rose-50 text-rose-700 ring-rose-600/20'
                : 'bg-amber-50 text-amber-700 ring-amber-600/20'
          }`}>
            {patient.status}
          </span>
        </header>

        <div className="grid gap-3 border-t border-slate-100 bg-slate-50/60 p-3 sm:grid-cols-2 xl:grid-cols-3">
          <section className="rounded-xl bg-white p-3 shadow-sm ring-1 ring-slate-200/70">
            <div className="mb-3 flex items-center gap-2">
              <CalendarDays className="h-4 w-4 text-indigo-600" />
              <h2 className="text-sm font-semibold text-slate-900">Appointment</h2>
            </div>
            <dl className="grid gap-2 sm:grid-cols-2">
              <Detail label="Visit date" value={patient.preferredDate} />
              <Detail label="Visit time" value={patient.preferredTime} />
              <Detail label="Patient type" value={patient.patientType} />
              <Detail label="Assigned doctor" value={patient.assignedDoctor} />
            </dl>
          </section>

          <section className="rounded-xl bg-white p-3 shadow-sm ring-1 ring-slate-200/70">
            <div className="mb-3 flex items-center gap-2">
              <UserRound className="h-4 w-4 text-indigo-600" />
              <h2 className="text-sm font-semibold text-slate-900">Patient information</h2>
            </div>
            <dl className="grid gap-2 sm:grid-cols-2">
              <Detail label="Phone number" value={patient.phoneNumber} />
              <Detail label="Patient code" value={patient.patientCode} />
              <Detail label="Sex" value={patient.sex} />
              <Detail label="Age" value={patient.age} />
            </dl>
          </section>

          <section className="rounded-xl bg-white p-3 shadow-sm ring-1 ring-slate-200/70 xl:col-span-1">
            <h2 className="mb-3 text-sm font-semibold text-slate-900">Visit notes and history</h2>
            <dl className="grid gap-2 sm:grid-cols-2 xl:grid-cols-1">
              <Detail label="Symptoms / reason for visit" value={patient.symptoms} />
              <Detail label="History" value={patient.history} />
              <Detail label="Known case of" value={patient.knownCaseOf} />
              <Detail label="Sensitive to" value={patient.sensitiveTo} />
              <Detail label="Past / personal history" value={patient.pastPersonalHistory} />
              <Detail label="Remarks" value={patient.remarks} />
            </dl>
          </section>
        </div>
      </article>
    </div>
  );
}
