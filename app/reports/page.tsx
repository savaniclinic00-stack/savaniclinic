'use client';

import { useEffect, useState } from 'react';
import {
  FileText, Download, Calendar, Filter, MessageCircle, Users, ShieldCheck, Loader2,
} from 'lucide-react';

const reports = [
  { id: '1', title: 'WhatsApp Booking Report', description: 'Every appointment booked through the bot, with patient type and status', date: '2026-08-29', type: 'Bookings', downloads: 45 },
  { id: '2', title: 'Department Demand Report', description: 'Which departments patients are requesting most via WhatsApp', date: '2026-08-25', type: 'Bookings', downloads: 32 },
  { id: '3', title: 'Insurance Coverage Report', description: 'Share of bookings made with vs. without insurance, by department', date: '2026-08-22', type: 'Insurance', downloads: 28 },
  { id: '4', title: 'Monthly Revenue Report', description: 'Detailed breakdown of revenue by department', date: '2026-08-01', type: 'Financial', downloads: 19 },
];

const reportTypes = ['All Types', 'Bookings', 'Insurance', 'Financial'];

interface Stats { totalBookings: number; newPatients30d: number; insuredPercent: number; }

function typeStyle(type: string) {
  switch (type) {
    case 'Bookings': return 'bg-indigo-50 text-indigo-700 ring-indigo-600/10';
    case 'Insurance': return 'bg-sky-50 text-sky-700 ring-sky-600/10';
    case 'Financial': return 'bg-emerald-50 text-emerald-700 ring-emerald-600/10';
    default: return 'bg-slate-100 text-slate-600 ring-slate-500/10';
  }
}

export default function ReportsPage() {
  const [typeFilter, setTypeFilter] = useState('All Types');
  const [stats, setStats] = useState<Stats | null>(null);
  const [isLoadingStats, setIsLoadingStats] = useState(true);

  useEffect(() => {
    let cancelled = false;
    async function loadStats() {
      try {
        const res = await fetch('/api/reports/stats', { cache: 'no-store' });
        if (!res.ok) throw new Error('Failed to load stats');
        const data: Stats = await res.json();
        if (!cancelled) setStats(data);
      } catch (err) { console.error(err); }
      finally { if (!cancelled) setIsLoadingStats(false); }
    }
    loadStats();
    return () => { cancelled = true; };
  }, []);

  const quickStats = [
    { label: 'Bookings via WhatsApp', value: stats?.totalBookings ?? '—', icon: MessageCircle, tint: 'bg-indigo-50 text-indigo-600 ring-indigo-600/10' },
    { label: 'New Patients (30d)', value: stats?.newPatients30d ?? '—', icon: Users, tint: 'bg-sky-50 text-sky-600 ring-sky-600/10' },
    { label: 'Insured Bookings', value: stats ? `${stats.insuredPercent}%` : '—', icon: ShieldCheck, tint: 'bg-emerald-50 text-emerald-600 ring-emerald-600/10' },
  ];

  const filteredReports = typeFilter === 'All Types' ? reports : reports.filter(r => r.type === typeFilter);

  return (
    <div className="mx-auto max-w-7xl p-4 sm:p-6 lg:p-8">
      <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-2xl lg:text-3xl font-semibold tracking-tight text-slate-900">Reports</h1>
          <p className="mt-1 text-sm text-slate-500">Generate and manage clinic reports</p>
        </div>
        <button className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2">
          <FileText size={18} /> Generate Report
        </button>
      </div>

      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
        {quickStats.map(stat => {
          const Icon = stat.icon;
          return (
            <div key={stat.label} className="rounded-2xl bg-white p-4 ring-1 ring-slate-200/70 shadow-sm">
              <div className="flex items-center gap-3">
                <div className={`flex h-10 w-10 items-center justify-center rounded-xl ring-1 ${stat.tint}`}><Icon size={18} /></div>
                <div>
                  <p className="text-xs font-medium uppercase tracking-wider text-slate-500">{stat.label}</p>
                  {isLoadingStats ? <Loader2 className="mt-1 h-5 w-5 animate-spin text-slate-300" />
                    : <p className="text-2xl font-semibold text-slate-900">{stat.value}</p>}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <div className="overflow-hidden rounded-2xl bg-white ring-1 ring-slate-200/70 shadow-sm">
        <div className="flex flex-col gap-4 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-1.5">
              <Filter size={15} className="text-slate-400" />
              <select value={typeFilter} onChange={e => setTypeFilter(e.target.value)}
                className="bg-transparent text-sm text-slate-700 focus:outline-none">
                {reportTypes.map(t => <option key={t}>{t}</option>)}
              </select>
            </div>
            <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-1.5">
              <Calendar size={15} className="text-slate-400" />
              <input type="date" className="bg-transparent text-sm text-slate-700 focus:outline-none" />
            </div>
          </div>
          <button className="inline-flex items-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2 text-sm font-medium text-indigo-700 transition hover:bg-indigo-100">
            <Download size={16} /> Export All
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80">
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">Report</th>
                <th className="hidden px-4 py-3 text-center text-xs font-semibold uppercase tracking-wider text-slate-500 md:table-cell">Type</th>
                <th className="hidden px-4 py-3 text-center text-xs font-semibold uppercase tracking-wider text-slate-500 lg:table-cell">Date</th>
                <th className="hidden px-4 py-3 text-center text-xs font-semibold uppercase tracking-wider text-slate-500 sm:table-cell">Downloads</th>
                <th className="px-4 py-3 text-center text-xs font-semibold uppercase tracking-wider text-slate-500">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredReports.map(r => (
                <tr key={r.id} className="transition hover:bg-slate-50/60">
                  <td className="px-4 py-3.5">
                    <p className="font-medium text-slate-900">{r.title}</p>
                    <p className="text-xs text-slate-500">{r.description}</p>
                  </td>
                  <td className="hidden px-4 py-3.5 text-center md:table-cell">
                    <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ${typeStyle(r.type)}`}>{r.type}</span>
                  </td>
                  <td className="hidden px-4 py-3.5 text-center text-slate-600 lg:table-cell">{r.date}</td>
                  <td className="hidden px-4 py-3.5 text-center text-slate-600 sm:table-cell">{r.downloads}</td>
                  <td className="px-4 py-3.5 text-center">
                    <button className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-50 px-3 py-1.5 text-xs font-medium text-indigo-700 ring-1 ring-indigo-600/10 transition hover:bg-indigo-100">
                      <Download size={14} /> <span className="hidden sm:inline">Download</span>
                    </button>
                  </td>
                </tr>
              ))}
              {filteredReports.length === 0 && (
                <tr><td colSpan={5} className="py-12 text-center text-slate-500">No reports under {typeFilter}.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}