'use client';

import { useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import {
  CalendarDays,
  Menu,
  Package,
  ReceiptText,
  UsersRound,
  X,
} from 'lucide-react';
import SignOutButton from '@/components/SignOutButton';

const receptionistItems = [
  { label: 'Front desk', href: '/receptionist', icon: CalendarDays },
  { label: 'Patient records', href: '/receptionist/patients', icon: UsersRound },
 /* { label: 'Scheduled visits', href: '/receptionist/visits', icon: CalendarCheck },*/
  { label: 'Inventory', href: '/receptionist/inventory', icon: Package },
  { label: 'Billing', href: '/receptionist/billing', icon: ReceiptText },
];

export default function ReceptionistShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [isMobileOpen, setIsMobileOpen] = useState(false);

  return (
    <div className="flex h-screen overflow-hidden">
      <button
        type="button"
        onClick={() => setIsMobileOpen(current => !current)}
        aria-label={isMobileOpen ? 'Close menu' : 'Open menu'}
        aria-expanded={isMobileOpen}
        className="fixed left-4 top-4 z-50 rounded-xl border border-slate-200 bg-white p-2 text-slate-700 shadow-sm transition hover:bg-slate-50 lg:hidden"
      >
        {isMobileOpen ? <X size={22} /> : <Menu size={22} />}
      </button>

      {isMobileOpen && (
        <button
          type="button"
          aria-label="Close navigation menu"
          className="fixed inset-0 z-40 bg-slate-900/30 backdrop-blur-sm lg:hidden"
          onClick={() => setIsMobileOpen(false)}
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-[270px] shrink-0 flex-col border-r border-slate-200/70 bg-white shadow-sm transition-transform duration-300 ease-in-out lg:static lg:translate-x-0 ${
          isMobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="border-b border-slate-100 p-5">
          <div className="flex items-center gap-3">
            <span className="h-10 w-10 shrink-0 overflow-hidden rounded-xl ring-1 ring-indigo-600/10">
              <Image
                src="/savaniogo.jpeg"
                alt="Savani Clinic logo"
                width={40}
                height={40}
                className="h-full w-full object-cover"
                priority
              />
            </span>
            <div>
              <h1 className="text-base font-semibold tracking-tight text-slate-900">Clinic CRM</h1>
              <p className="text-xs text-slate-500">Medical Management</p>
            </div>
          </div>
        </div>

        <nav aria-label="Reception navigation" className="flex-1 overflow-y-auto p-3">
          <p className="px-3 pb-2 pt-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Reception workspace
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
                    prefetch={false}
                    onClick={() => setIsMobileOpen(false)}
                    aria-current={active ? 'page' : undefined}
                    className={`group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors duration-150 ${
                      active
                        ? 'bg-indigo-50 text-indigo-700 ring-1 ring-indigo-600/10'
                        : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                    }`}
                  >
                    <Icon
                      size={18}
                      className={active ? 'text-indigo-600' : 'text-slate-400 group-hover:text-slate-600'}
                    />
                    <span className="flex-1">{item.label}</span>
                    {active && <span className="h-1.5 w-1.5 rounded-full bg-indigo-500" aria-hidden="true" />}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="flex items-center justify-between gap-2 border-t border-slate-100 p-4">
          <div className="min-w-0 rounded-xl bg-slate-50 px-3 py-2.5">
            <p className="text-xs font-medium text-slate-600">Reception workspace</p>
            <p className="text-[11px] text-slate-400">Manage clinic appointments</p>
          </div>
          <SignOutButton />
        </div>
      </aside>

      <main className="min-w-0 flex-1 overflow-y-auto bg-gray-50 pt-14 lg:pt-0">{children}</main>
    </div>
  );
}
