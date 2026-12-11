'use client';

import { ChevronDown, Package, Pill } from 'lucide-react';

export default function MedicineSourceSelect({
  value,
  onChange,
}: {
  value: 'inventory' | 'other';
  onChange: (value: 'inventory' | 'other') => void;
}) {
  const isInventory = value === 'inventory';
  const SourceIcon = isInventory ? Package : Pill;

  return (
    <label className="block text-sm font-medium text-slate-700">
      Medicine source *
      <span className="relative mt-1.5 block">
        <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-indigo-600">
          <SourceIcon className="h-4 w-4" aria-hidden="true" />
        </span>
        <select
          value={value}
          onChange={event => onChange(event.target.value as 'inventory' | 'other')}
          className="w-full appearance-none rounded-xl border border-slate-200 bg-gradient-to-br from-white to-indigo-50/50 py-3 pl-10 pr-10 text-sm font-semibold text-slate-800 shadow-sm outline-none transition hover:border-indigo-200 focus:border-indigo-400 focus:ring-4 focus:ring-indigo-500/10"
        >
          <option value="inventory">Our inventory · Recommended</option>
          <option value="other">Other · Not in inventory</option>
        </select>
        <ChevronDown
          className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
          aria-hidden="true"
        />
      </span>
      <span className="mt-1.5 block text-xs font-normal text-slate-500">
        {isInventory
          ? 'Dispensed stock is deducted and added to the bill.'
          : 'For medicines supplied outside clinic inventory.'}
      </span>
    </label>
  );
}
