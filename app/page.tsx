'use client';

import { useEffect, useState } from 'react';
import {
  Users,
  CalendarCheck,
  CheckCircle2,
  Clock3,
  MessageCircle,
  UserRound,
  XCircle,
  IndianRupee,
  Timer,
  Loader2,
  Download,
  ChevronDown,
  type LucideIcon,
} from 'lucide-react';
import { refreshClientSession } from '@/lib/client-session';

type StatisticsKpis = {
  totalPatients: number;
  todayAppointments: number;
  completedConsultations: number;
  pendingAppointments: number;
  waitingPatients: number;
  whatsAppBookingsToday: number;
  walkInPatientsToday: number;
  cancelledAppointments: number;
  todayRevenue: number;
  weeklyRevenue: number;
  monthlyRevenue: number;
  totalRevenue: number;
};

const statisticsKeys: (keyof StatisticsKpis)[] = [
  'totalPatients',
  'todayAppointments',
  'completedConsultations',
  'pendingAppointments',
  'waitingPatients',
  'whatsAppBookingsToday',
  'walkInPatientsToday',
  'cancelledAppointments',
  'todayRevenue',
  'weeklyRevenue',
  'monthlyRevenue',
  'totalRevenue',
];

function isStatisticsKpis(value: unknown): value is StatisticsKpis {
  if (typeof value !== 'object' || value === null) return false;
  const record = value as Record<string, unknown>;
  return statisticsKeys.every(
    (key) => typeof record[key] === 'number' && Number.isFinite(record[key])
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

const currencyFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});

const statsCards: {
  title: string;
  key: keyof StatisticsKpis;
  icon: LucideIcon;
  tint: string;
  valueColor: string;
}[] = [
  {
    title: 'Total Patients',
    key: 'totalPatients',
    icon: Users,
    tint: 'bg-indigo-50 text-indigo-600 ring-indigo-600/10',
    valueColor: 'text-slate-900',
  },
  {
    title: "Today's Appointments",
    key: 'todayAppointments',
    icon: CalendarCheck,
    tint: 'bg-sky-50 text-sky-600 ring-sky-600/10',
    valueColor: 'text-slate-900',
  },
  {
    title: 'Completed Consultations',
    key: 'completedConsultations',
    icon: CheckCircle2,
    tint: 'bg-emerald-50 text-emerald-600 ring-emerald-600/10',
    valueColor: 'text-emerald-600',
  },
  {
    title: 'Pending Appointments',
    key: 'pendingAppointments',
    icon: Clock3,
    tint: 'bg-blue-50 text-blue-600 ring-blue-600/10',
    valueColor: 'text-blue-600',
  },
  {
    title: 'Waiting Patients',
    key: 'waitingPatients',
    icon: Timer,
    tint: 'bg-amber-50 text-amber-600 ring-amber-600/10',
    valueColor: 'text-slate-900',
  },
  {
    title: 'WhatsApp Bookings Today',
    key: 'whatsAppBookingsToday',
    icon: MessageCircle,
    tint: 'bg-emerald-50 text-emerald-600 ring-emerald-600/10',
    valueColor: 'text-emerald-600',
  },
  {
    title: 'Walk-in Patients Today',
    key: 'walkInPatientsToday',
    icon: UserRound,
    tint: 'bg-indigo-50 text-indigo-600 ring-indigo-600/10',
    valueColor: 'text-blue-600',
  },
  {
    title: 'Cancelled Appointments',
    key: 'cancelledAppointments',
    icon: XCircle,
    tint: 'bg-rose-50 text-rose-600 ring-rose-600/10',
    valueColor: 'text-rose-500',
  },
  {
    title: "Today's Revenue",
    key: 'todayRevenue',
    icon: IndianRupee,
    tint: 'bg-emerald-50 text-emerald-600 ring-emerald-600/10',
    valueColor: 'text-slate-900',
  },
  {
    title: 'Weekly Revenue',
    key: 'weeklyRevenue',
    icon: IndianRupee,
    tint: 'bg-emerald-50 text-emerald-600 ring-emerald-600/10',
    valueColor: 'text-slate-900',
  },
  {
    title: 'Monthly Revenue',
    key: 'monthlyRevenue',
    icon: IndianRupee,
    tint: 'bg-emerald-50 text-emerald-600 ring-emerald-600/10',
    valueColor: 'text-slate-900',
  },
  {
    title: 'Total Revenue',
    key: 'totalRevenue',
    icon: IndianRupee,
    tint: 'bg-emerald-50 text-emerald-600 ring-emerald-600/10',
    valueColor: 'text-slate-900',
  },
];

const revenueStatsCards = statsCards.filter(stat => stat.key.endsWith('Revenue'));
const otherStatsCards = statsCards.filter(stat => !stat.key.endsWith('Revenue'));

function StatisticsCard({
  stat,
  value,
  isLoading,
}: {
  stat: (typeof statsCards)[number];
  value: number | undefined;
  isLoading: boolean;
}) {
  const Icon = stat.icon;
  return (
    <div
      className="rounded-2xl bg-white p-5 ring-1 ring-slate-200/70 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-medium text-slate-500">{stat.title}</p>
          {isLoading ? (
            <Loader2
              aria-label="Loading statistics"
              className="mt-2 h-7 w-7 animate-spin text-slate-300"
            />
          ) : (
            <p className={`mt-1 text-2xl font-semibold tracking-tight ${stat.valueColor}`}>
              {typeof value === 'number'
                ? stat.key.endsWith('Revenue')
                  ? currencyFormatter.format(value)
                  : value.toLocaleString('en-IN')
                : '—'}
            </p>
          )}
        </div>
        <div
          className={`flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-xl ring-1 ${stat.tint}`}
        >
          <Icon size={20} />
        </div>
      </div>
    </div>
  );
}

export default function StatisticsPage() {
  const [stats, setStats] = useState<StatisticsKpis | null>(null);
  const [isLoadingStats, setIsLoadingStats] = useState(true);
  const [statsError, setStatsError] = useState<string | null>(null);
  const [isExportingPatients, setIsExportingPatients] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();

    async function loadStats() {
      try {
        const date = getLocalDate();
        const statsUrl = `/api/reports/stats?date=${date}`;
        const requestOptions = {
          cache: 'no-store',
          signal: controller.signal,
        } as const;
        let response = await fetch(statsUrl, requestOptions);
        if (response.status === 401) {
          const renewed = await refreshClientSession();
          if (renewed) response = await fetch(statsUrl, requestOptions);
        }
        if (!response.ok) {
          const errorBody: unknown = await response.json();
          const serverMessage = errorBody && typeof errorBody === 'object' &&
            'error' in errorBody && typeof errorBody.error === 'string'
            ? errorBody.error
            : `HTTP ${response.status}`;
          throw new Error(`Could not load statistics: ${serverMessage}`);
        }
        const data: unknown = await response.json();
        if (!isStatisticsKpis(data)) {
          throw new Error('Statistics response is missing numeric values');
        }
        setStats(data);
      } catch (error) {
        if (controller.signal.aborted) return;
        console.error('Could not load Statistics KPIs:', error);
        setStatsError(
          error instanceof Error ? error.message : 'Could not load statistics.'
        );
      } finally {
        if (!controller.signal.aborted) setIsLoadingStats(false);
      }
    }

    loadStats();
    return () => controller.abort();
  }, []);

  async function exportPatientMobileNumbers() {
    setIsExportingPatients(true);
    setExportError(null);
    try {
      const requestOptions = { cache: 'no-store' as const };
      let response = await fetch('/api/reports/patient-mobile-numbers', requestOptions);
      if (response.status === 401) {
        const renewed = await refreshClientSession();
        if (renewed) {
          response = await fetch('/api/reports/patient-mobile-numbers', requestOptions);
        }
      }
      if (!response.ok) {
        const errorBody: unknown = await response.json();
        const serverMessage = errorBody && typeof errorBody === 'object' &&
          'error' in errorBody && typeof errorBody.error === 'string'
          ? errorBody.error
          : `HTTP ${response.status}`;
        throw new Error(`Could not export patient mobile numbers: ${serverMessage}`);
      }

      const fileUrl = URL.createObjectURL(await response.blob());
      const link = document.createElement('a');
      link.href = fileUrl;
      link.download = 'patient-mobile-numbers.csv';
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(fileUrl), 1000);
    } catch (error) {
      console.error('Could not export patient mobile numbers:', error);
      setExportError(
        error instanceof Error ? error.message : 'Could not export patient mobile numbers.'
      );
    } finally {
      setIsExportingPatients(false);
    }
  }

  return (
    <div className="mx-auto max-w-7xl p-4 sm:p-6 lg:p-8">
      {/* Header */}
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl lg:text-3xl font-semibold tracking-tight text-slate-900">
            Statistics
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Overview of your clinic&apos;s performance metrics
          </p>
        </div>
        <button
          type="button"
          onClick={exportPatientMobileNumbers}
          disabled={isExportingPatients}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isExportingPatients ? <Loader2 size={18} className="animate-spin" /> : <Download size={18} />}
          {isExportingPatients ? 'Exporting…' : 'Export to Excel'}
        </button>
      </div>

      {exportError && (
        <p role="alert" className="mb-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
          {exportError}
        </p>
      )}

      {/* KPI Cards */}
      {statsError && (
        <p role="alert" className="mb-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
          {statsError}
        </p>
      )}
      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {otherStatsCards.map(stat => (
          <StatisticsCard
            key={stat.title}
            stat={stat}
            value={stats?.[stat.key]}
            isLoading={isLoadingStats}
          />
        ))}
      </div>

      <details className="mb-6 group overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-200/70">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-5 py-4 font-semibold text-slate-900">
          <span>Revenue statistics</span>
          <ChevronDown className="h-5 w-5 shrink-0 text-slate-500 transition-transform group-open:rotate-180" />
        </summary>
        <div className="grid grid-cols-1 gap-4 border-t border-slate-100 bg-slate-50/50 p-4 sm:grid-cols-2 xl:grid-cols-4">
          {revenueStatsCards.map(stat => (
            <StatisticsCard
              key={stat.title}
              stat={stat}
              value={stats?.[stat.key]}
              isLoading={isLoadingStats}
            />
          ))}
        </div>
      </details>

    </div>
  );
}