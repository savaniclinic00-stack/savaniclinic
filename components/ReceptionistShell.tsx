'use client';

import { useContext } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  CalendarDays,
  CalendarCheck,
  LayoutDashboard,
  Stethoscope,
  UserRound,
} from 'lucide-react';
import SignOutButton from '@/components/SignOutButton';
import { AuthContext } from '@/components/AuthContext';

const receptionistItems = [
  { label: 'Front desk', href: '/receptionist', icon: CalendarDays },
  { label: 'Patient records', href: '/receptionist/patients', icon: UserRound },
  { label: 'Appointments', href: '/receptionist/visits', icon: CalendarCheck },
];

export default function ReceptionistShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const user = useContext(AuthContext);
  const isDoctor = user?.role === 'doctor';

  return (
    <div className="flex h-screen overflow-hidden bg-slate-50">
      <aside className="hidden w-64 shrink-0 flex-col border-r border-slate-200 bg-white lg:flex">
        <div className="border-b border-slate-100 p-5">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-50 text-sky-700 ring-1 ring-sky-600/10">
              <Stethoscope className="h-5 w-5" />
            </span>
            <div>
              <p className="font-semibold tracking-tight text-slate-900">Clinic CRM</p>
              <p className="text-xs text-slate-500">Reception workspace</p>
            </div>
          </div>
        </div>

        <nav aria-label="Reception navigation" className="flex-1 p-3">
          <p className="px-3 pb-2 pt-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Reception
          </p>
          <ul className="space-y-1">
            {receptionistItems.map(item => {
              const Icon = item.icon;
              const active = pathname === item.href ||
                (item.href !== '/receptionist' && pathname.startsWith(`${item.href}/`));
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={active ? 'page' : undefined}
                    className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                      active
                        ? 'bg-sky-50 text-sky-800 ring-1 ring-sky-600/10'
                        : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                    }`}
                  >
                    <Icon className={`h-[18px] w-[18px] ${active ? 'text-sky-700' : 'text-slate-400'}`} />
                    {item.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="shrink-0 border-b border-slate-200 bg-white px-4 py-3 sm:px-6">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-3">
            <p className="hidden text-sm font-semibold text-slate-500 sm:block">Switch dashboard</p>
            <nav aria-label="Dashboard switcher" className="ml-auto flex items-center gap-2">
              {isDoctor && (
                <Link
                  href="/"
                  className="inline-flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
                >
                  <LayoutDashboard className="h-4 w-4" />
                  Doctor&apos;s dashboard
                </Link>
              )}
              <Link
                href="/receptionist"
                aria-current="page"
                className="inline-flex items-center gap-2 rounded-xl bg-sky-50 px-3 py-2 text-sm font-semibold text-sky-800 ring-1 ring-sky-600/10"
              >
                <UserRound className="h-4 w-4" />
                Receptionist
              </Link>
              <SignOutButton />
            </nav>
          </div>
        </header>

        <nav aria-label="Reception navigation" className="flex gap-2 overflow-x-auto border-b border-slate-200 bg-white px-4 py-2 lg:hidden">
          {receptionistItems.map(item => {
            const active = pathname === item.href ||
              (item.href !== '/receptionist' && pathname.startsWith(`${item.href}/`));
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={`shrink-0 rounded-lg px-3 py-2 text-sm font-medium ${
                  active ? 'bg-sky-50 text-sky-800' : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <main className="min-h-0 flex-1 overflow-y-auto">{children}</main>
      </div>
    </div>
  );
}
