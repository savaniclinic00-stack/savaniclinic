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
  Activity,
  PieChart as PieChartIcon,
  Star,
  Timer,
  ArrowDownRight,
  ChevronDown,
  Loader2,
  type LucideIcon,
} from 'lucide-react';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Legend,
} from 'recharts';

const monthlyData = [
  { month: 'Jan', revenue: 45000, appointments: 120 },
  { month: 'Feb', revenue: 52000, appointments: 135 },
  { month: 'Mar', revenue: 48000, appointments: 125 },
  { month: 'Apr', revenue: 61000, appointments: 150 },
  { month: 'May', revenue: 58000, appointments: 140 },
  { month: 'Jun', revenue: 67000, appointments: 165 },
];

const patientData = [
  { name: 'Cardiology', value: 35 },
  { name: 'Neurology', value: 25 },
  { name: 'Pediatrics', value: 20 },
  { name: 'Orthopedics', value: 15 },
  { name: 'Others', value: 5 },
];

// Light-friendly indigo / sky / emerald family
const COLORS = ['#4F6BED', '#60A5FA', '#34D399', '#FBBF24', '#CBD5E1'];

type StatisticsKpis = {
  totalPatients: number;
  todayAppointments: number;
  completedConsultations: number;
  pendingAppointments: number;
  waitingPatients: number;
  whatsAppBookingsToday: number;
  walkInPatientsToday: number;
  cancelledAppointments: number;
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
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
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
];

const tooltipStyle = {
  backgroundColor: 'white',
  border: '1px solid #E2E8F0',
  borderRadius: '12px',
  boxShadow: '0 8px 24px -6px rgba(15, 23, 42, 0.12)',
  fontSize: '12px',
  padding: '8px 12px',
} as const;

export default function StatisticsPage() {
  const [stats, setStats] = useState<StatisticsKpis | null>(null);
  const [isLoadingStats, setIsLoadingStats] = useState(true);
  const [statsError, setStatsError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();

    async function loadStats() {
      try {
        const date = getLocalDate();
        const response = await fetch(`/api/reports/stats?date=${date}`, {
          cache: 'no-store',
          signal: controller.signal,
        });
        if (!response.ok) throw new Error('Failed to load Statistics KPIs');
        const data: unknown = await response.json();
        if (!isStatisticsKpis(data)) {
          throw new Error('Statistics response is missing numeric values');
        }
        setStats(data);
      } catch (error) {
        if (controller.signal.aborted) return;
        console.error('Could not load Statistics KPIs:', error);
        setStatsError('Could not load statistics. Please refresh the page to try again.');
      } finally {
        if (!controller.signal.aborted) setIsLoadingStats(false);
      }
    }

    loadStats();
    return () => controller.abort();
  }, []);

  return (
    <div className="p-6 lg:p-8 max-w-7xl mx-auto">
      {/* Header */}
      <div className="mb-6">
        <h1 className="text-2xl lg:text-3xl font-semibold tracking-tight text-slate-900">
          Statistics
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Overview of your clinic&apos;s performance metrics
        </p>
      </div>

      {/* KPI Cards */}
      {statsError && (
        <p role="alert" className="mb-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
          {statsError}
        </p>
      )}
      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {statsCards.map((stat) => {
          const Icon = stat.icon;
          const value = stats?.[stat.key];
          return (
            <div
              key={stat.title}
              className="rounded-2xl bg-white p-5 ring-1 ring-slate-200/70 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-500">
                    {stat.title}
                  </p>
                  {isLoadingStats ? (
                    <Loader2
                      aria-label="Loading statistics"
                      className="mt-2 h-7 w-7 animate-spin text-slate-300"
                    />
                  ) : (
                    <p className={`mt-1 text-2xl font-semibold tracking-tight ${stat.valueColor}`}>
                      {typeof value === 'number'
                        ? value.toLocaleString('en-IN')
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
        })}
      </div>

      <section
        aria-label="Total revenue"
        className="mb-6 overflow-hidden rounded-2xl bg-gradient-to-r from-indigo-600 via-indigo-600 to-sky-600 p-6 text-white shadow-lg shadow-indigo-600/10 sm:p-8"
      >
        <div className="flex items-center justify-between gap-6">
          <div>
            <p className="text-sm font-semibold text-indigo-100">Total Revenue</p>
            {isLoadingStats ? (
              <Loader2
                aria-label="Loading total revenue"
                className="mt-2 h-8 w-8 animate-spin text-white/70"
              />
            ) : (
              <p className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">
                {typeof stats?.totalRevenue === 'number'
                  ? currencyFormatter.format(stats.totalRevenue)
                  : '—'}
              </p>
            )}
            <p className="mt-2 text-sm text-indigo-100/80">
              Based on non-cancelled appointment fees
            </p>
          </div>
          <div className="flex h-14 w-14 flex-shrink-0 items-center justify-center rounded-2xl bg-white/10 ring-1 ring-white/20 sm:h-16 sm:w-16">
            <IndianRupee aria-hidden="true" size={28} />
          </div>
        </div>
      </section>

      {/* Charts row */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Line chart */}
        <details className="group rounded-2xl bg-white p-6 ring-1 ring-slate-200/70 shadow-sm">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-3 [&::-webkit-details-marker]:hidden">
            <h2 className="text-base font-semibold text-slate-900">
              Revenue &amp; Appointments
            </h2>
            <ChevronDown
              aria-hidden="true"
              size={18}
              className="flex-shrink-0 text-slate-400 transition-transform group-open:rotate-180"
            />
          </summary>
          <div className="mt-4">
            <div className="mb-4 flex flex-wrap items-center justify-end gap-3">
              <div className="flex items-center gap-4 text-xs">
                <div className="flex items-center gap-1.5">
                  <span className="h-0.5 w-3 rounded-full bg-indigo-500" />
                  <span className="text-slate-500">Revenue</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="h-0.5 w-3 rounded-full bg-sky-400" />
                  <span className="text-slate-500">Appointments</span>
                </div>
              </div>
            </div>
            <div className="h-80">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={monthlyData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" />
                  <XAxis
                    dataKey="month"
                    stroke="#94A3B8"
                    fontSize={12}
                    tickLine={false}
                    axisLine={{ stroke: '#E2E8F0' }}
                  />
                  <YAxis
                    yAxisId="left"
                    stroke="#94A3B8"
                    fontSize={12}
                    tickLine={false}
                    axisLine={false}
                  />
                  <YAxis
                    yAxisId="right"
                    orientation="right"
                    stroke="#94A3B8"
                    fontSize={12}
                    tickLine={false}
                    axisLine={false}
                  />
                  <Tooltip contentStyle={tooltipStyle} cursor={{ stroke: '#E2E8F0' }} />
                  <Line
                    yAxisId="left"
                    type="monotone"
                    dataKey="revenue"
                    stroke="#4F6BED"
                    strokeWidth={2.5}
                    dot={{ fill: '#4F6BED', r: 3 }}
                    activeDot={{ r: 5, stroke: '#fff', strokeWidth: 2 }}
                  />
                  <Line
                    yAxisId="right"
                    type="monotone"
                    dataKey="appointments"
                    stroke="#38BDF8"
                    strokeWidth={2.5}
                    dot={{ fill: '#38BDF8', r: 3 }}
                    activeDot={{ r: 5, stroke: '#fff', strokeWidth: 2 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        </details>

        {/* Pie chart */}
        <details className="group rounded-2xl bg-white p-6 ring-1 ring-slate-200/70 shadow-sm">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-3 [&::-webkit-details-marker]:hidden">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 ring-1 ring-indigo-600/10">
                <PieChartIcon size={18} />
              </div>
              <h2 className="text-base font-semibold text-slate-900">
                Patient Distribution
              </h2>
            </div>
            <ChevronDown
              aria-hidden="true"
              size={18}
              className="flex-shrink-0 text-slate-400 transition-transform group-open:rotate-180"
            />
          </summary>
          <div className="mt-4 flex h-80 items-center justify-center">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={patientData}
                  cx="50%"
                  cy="50%"
                  innerRadius={60}
                  outerRadius={100}
                  paddingAngle={4}
                  dataKey="value"
                  stroke="#fff"
                  strokeWidth={2}
                >
                  {patientData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip contentStyle={tooltipStyle} />
                <Legend
                  verticalAlign="bottom"
                  height={40}
                  iconType="circle"
                  formatter={(value) => (
                    <span className="text-sm text-slate-600">{value}</span>
                  )}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </details>
      </div>

      {/* Bottom mini-cards */}
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
        <details className="group rounded-2xl bg-white p-6 ring-1 ring-slate-200/70 shadow-sm">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-3 [&::-webkit-details-marker]:hidden">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-amber-600 ring-1 ring-amber-600/10">
                <Star size={18} />
              </div>
              <h3 className="font-semibold text-slate-900">Patient Satisfaction</h3>
            </div>
            <ChevronDown
              aria-hidden="true"
              size={18}
              className="flex-shrink-0 text-slate-400 transition-transform group-open:rotate-180"
            />
          </summary>
          <div className="mt-4 flex items-end gap-1.5">
            <span className="text-3xl font-semibold tracking-tight text-slate-900">4.8</span>
            <span className="mb-1 text-sm text-slate-400">/ 5.0</span>
          </div>
          <p className="mt-1 text-sm text-slate-500">Based on 847 reviews</p>
        </details>

        <details className="group rounded-2xl bg-white p-6 ring-1 ring-slate-200/70 shadow-sm">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-3 [&::-webkit-details-marker]:hidden">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 ring-1 ring-indigo-600/10">
                <Timer size={18} />
              </div>
              <h3 className="font-semibold text-slate-900">Average Wait Time</h3>
            </div>
            <ChevronDown
              aria-hidden="true"
              size={18}
              className="flex-shrink-0 text-slate-400 transition-transform group-open:rotate-180"
            />
          </summary>
          <div className="mt-4 flex items-end gap-1.5">
            <span className="text-3xl font-semibold tracking-tight text-slate-900">12</span>
            <span className="mb-1 text-sm text-slate-400">minutes</span>
          </div>
          <p className="mt-1 inline-flex items-center gap-1 text-sm text-emerald-600">
            <ArrowDownRight size={14} /> 8% from last month
          </p>
        </details>

        <details className="group rounded-2xl bg-white p-6 ring-1 ring-slate-200/70 shadow-sm">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-3 [&::-webkit-details-marker]:hidden">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 ring-1 ring-emerald-600/10">
                <Activity size={18} />
              </div>
              <h3 className="font-semibold text-slate-900">Appointment Rate</h3>
            </div>
            <ChevronDown
              aria-hidden="true"
              size={18}
              className="flex-shrink-0 text-slate-400 transition-transform group-open:rotate-180"
            />
          </summary>
          <div className="mt-4 flex items-end gap-1.5">
            <span className="text-3xl font-semibold tracking-tight text-slate-900">94%</span>
          </div>
          <p className="mt-1 text-sm text-slate-500">
            Appointments kept vs scheduled
          </p>
        </details>
      </div>
    </div>
  );
}