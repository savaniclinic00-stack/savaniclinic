'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { CalendarDays, Eye, EyeOff, X } from 'lucide-react';

interface PastVisit {
  id: string;
  date: string;
  time: string;
  department: string;
  patientType: string;
  symptoms: string;
  remarks: string;
  temperature: string;
  bloodPressure: string;
  weight: string;
  rbs: string;
  spo2: string;
  investigationFindings: string;
  appointmentRemoved: boolean;
}

export default function PastVisitHistory({ visits }: { visits: PastVisit[] }) {
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsOpen(false);
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [isOpen]);

  return (
    <>
      <button
        type="button"
        aria-expanded={isOpen}
        aria-haspopup="dialog"
        onClick={() => setIsOpen(open => !open)}
        className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-indigo-700 shadow-sm transition hover:bg-indigo-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
      >
        {isOpen ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
        {isOpen ? 'Hide past visits' : 'Show past visits'}
      </button>
      {isOpen && createPortal(
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/50 p-3 backdrop-blur-sm sm:p-6"
          onClick={() => setIsOpen(false)}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="past-visit-history-title"
            className="flex max-h-[calc(100dvh-1.5rem)] w-full max-w-6xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl ring-1 ring-slate-900/10 sm:max-h-[calc(100dvh-3rem)]"
            onClick={event => event.stopPropagation()}
          >
            <header className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-100 px-4 py-3 sm:px-6 sm:py-4">
              <div className="flex min-w-0 items-center gap-2">
                <CalendarDays className="h-5 w-5 shrink-0 text-indigo-600" />
                <div>
                  <h2 id="past-visit-history-title" className="text-base font-semibold text-slate-900">
                    Past visits
                  </h2>
                  <p className="text-xs text-slate-500">Visit-specific notes and examination history</p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close past visit history"
                autoFocus
                onClick={() => setIsOpen(false)}
                className="rounded-lg p-2 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
              >
                <X className="h-5 w-5" />
              </button>
            </header>
            <div className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-5">
              {visits.length ? (
                <div className="grid gap-3 sm:grid-cols-2">
                  {visits.map(visit => (
                    <article key={visit.id} className="rounded-xl bg-slate-50 p-3 ring-1 ring-slate-200/70 sm:p-4">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className="text-sm font-semibold text-slate-900">
                            {visit.date} · {visit.department || 'Department not recorded'}
                          </h3>
                          <p className="mt-0.5 text-xs text-slate-500">
                            {visit.time || 'Time not recorded'} · {visit.patientType || 'Patient type not recorded'}
                          </p>
                        </div>
                        {visit.appointmentRemoved && (
                          <span className="shrink-0 rounded-full bg-white px-2 py-0.5 text-[10px] font-medium text-slate-500 ring-1 ring-slate-200">
                            Appointment removed
                          </span>
                        )}
                      </div>
                      <dl className="mt-3 grid gap-2 sm:grid-cols-2">
                        {[
                          ['Symptoms / complaint', visit.symptoms],
                          ['Remarks', visit.remarks],
                          ['Temperature (°C)', visit.temperature],
                          ['Blood pressure (mmHg)', visit.bloodPressure],
                          ['Weight (kg)', visit.weight],
                          ['RBS (mg/dL)', visit.rbs],
                          ['SpO2 (%)', visit.spo2],
                          ['Investigation findings', visit.investigationFindings],
                        ].map(([label, value]) => (
                          <div key={label} className="min-w-0 rounded-lg bg-white px-2.5 py-2">
                            <dt className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">{label}</dt>
                            <dd className="mt-0.5 break-words text-xs leading-4 text-slate-900">{value || '—'}</dd>
                          </div>
                        ))}
                      </dl>
                    </article>
                  ))}
                </div>
              ) : (
                <p className="rounded-xl bg-slate-50 px-3 py-8 text-center text-sm text-slate-500">
                  No past visits recorded.
                </p>
              )}
            </div>
          </section>
        </div>,
        document.body
      )}
    </>
  );
}
