'use client';

import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import {
  UserPlus,
  CalendarCheck,
  BarChart3,
  ReceiptText,
  Menu,
  X,
  Package,
  UsersRound,
} from 'lucide-react';
import { useState } from 'react';
import SignOutButton from '@/components/SignOutButton';

const navItems = [
  { icon: BarChart3, label: 'Statistics', href: '/' },
  { icon: CalendarCheck, label: 'Appointments', href: '/appointments' },
  { icon: UserPlus, label: 'Patients', href: '/patients' },
  { icon: ReceiptText, label: 'Billing', href: '/billing' },
  { icon: Package, label: 'Inventory', href: '/inventory' },
  { icon: UsersRound, label: 'Receptionists', href: '/receptionists' },
];

export default function Sidebar() {
  const pathname = usePathname();
  const [isMobileOpen, setIsMobileOpen] = useState(false);

  return (
    <>
      {/* Mobile menu button */}
      <button
        onClick={() => setIsMobileOpen(!isMobileOpen)}
        aria-label={isMobileOpen ? 'Close menu' : 'Open menu'}
        className="fixed left-4 top-4 z-50 rounded-xl border border-slate-200 bg-white p-2 text-slate-700 shadow-sm transition hover:bg-slate-50 lg:hidden"
      >
        {isMobileOpen ? <X size={22} /> : <Menu size={22} />}
      </button>

      {/* Overlay */}
      {isMobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/30 backdrop-blur-sm lg:hidden"
          onClick={() => setIsMobileOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`
          fixed inset-y-0 left-0 z-40 w-[270px] shrink-0
          flex flex-col
          border-r border-slate-200/70 bg-white shadow-sm
          transition-transform duration-300 ease-in-out
          lg:static lg:translate-x-0
          ${isMobileOpen ? 'translate-x-0' : '-translate-x-full'}
        `}
      >
        {/* Brand */}
        <div className="border-b border-slate-100 p-5">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 shrink-0 overflow-hidden rounded-xl ring-1 ring-indigo-600/10">
              <Image
                src="/savaniogo.jpeg"
                alt="Savani Clinic logo"
                width={40}
                height={40}
                className="h-full w-full object-cover"
                priority
              />
            </div>
            <div>
              <h1 className="text-base font-semibold tracking-tight text-slate-900">
                Clinic CRM
              </h1>
              <p className="text-xs text-slate-500">Medical Management</p>
            </div>
          </div>
        </div>

        {/* Navigation */}
        <nav className="flex-1 overflow-y-auto p-3">
          <p className="px-3 pb-2 pt-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Administration
          </p>
          <ul className="space-y-1">
            {navItems.map((item) => {
              const isActive = pathname === item.href || pathname.startsWith(`${item.href}/`);
              const Icon = item.icon;
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={() => setIsMobileOpen(false)}
                    aria-current={isActive ? 'page' : undefined}
                    className={`
                      group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium
                      transition-colors duration-150
                      ${isActive
                        ? 'bg-indigo-50 text-indigo-700 ring-1 ring-indigo-600/10'
                        : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                      }
                    `}
                  >
                    <Icon
                      size={18}
                      className={
                        isActive
                          ? 'text-indigo-600'
                          : 'text-slate-400 group-hover:text-slate-600'
                      }
                    />
                    <span className="flex-1">{item.label}</span>
                    {isActive && (
                      <span className="h-1.5 w-1.5 rounded-full bg-indigo-500" aria-hidden="true" />
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        {/* Footer */}
        <div className="flex items-center justify-between gap-2 border-t border-slate-100 p-4">
          <div className="min-w-0 rounded-xl bg-slate-50 px-3 py-2.5">
            <p className="text-xs font-medium text-slate-600">Doctor workspace</p>
            <p className="text-[11px] text-slate-400">Manage clinic access</p>
          </div>
          <SignOutButton />
        </div>
      </aside>
    </>
  );
}