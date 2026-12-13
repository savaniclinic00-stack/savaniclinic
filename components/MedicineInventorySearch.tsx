'use client';

import { Search, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { getLocalDateString, isInventoryExpired } from '@/lib/inventory';

export interface MedicineInventoryOption {
  id: string;
  name: string;
  quantity: number;
  unit: string;
  sellingPrice: number;
  expiryDate?: string;
  category: string;
}

function getUnavailableReason(item: MedicineInventoryOption, today: string) {
  if (item.quantity <= 0) return 'Out of stock';
  if (isInventoryExpired(item.expiryDate, today)) return 'Expired';
  return null;
}

export default function MedicineInventorySearch({
  items,
  value,
  selectedItemId,
  isLoading,
  onSearchChange,
  onSelectItem,
}: {
  items: MedicineInventoryOption[];
  value: string;
  selectedItemId: string;
  isLoading: boolean;
  onSearchChange: (value: string) => void;
  onSelectItem: (item: MedicineInventoryOption) => void;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const selectedItem = items.find(item => item.id === selectedItemId);
  const query = value.trim().toLocaleLowerCase();
  const today = getLocalDateString();
  const matches = [...items]
    .filter(item => !query || item.name.toLocaleLowerCase().includes(query))
    .sort((a, b) => {
      const availabilityDifference = Number(!!getUnavailableReason(a, today)) -
        Number(!!getUnavailableReason(b, today));
      return availabilityDifference || a.name.localeCompare(b.name);
    })
    .slice(0, 6);

  return (
    <div
      className="relative"
      onBlur={event => {
        const nextFocused = event.relatedTarget;
        if (!(nextFocused instanceof Node) || !event.currentTarget.contains(nextFocused)) {
          setIsOpen(false);
        }
      }}
    >
      <label className="block text-sm font-medium text-slate-700" htmlFor="inventory-medicine-search">
        Inventory medicine *
      </label>
      <span className="relative mt-1.5 block">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-indigo-500" aria-hidden="true" />
        <input
          id="inventory-medicine-search"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={isOpen}
          aria-controls="inventory-medicine-options"
          autoComplete="off"
          required
          value={value}
          onFocus={() => setIsOpen(true)}
          onChange={event => {
            onSearchChange(event.target.value);
            setIsOpen(true);
          }}
          placeholder={isLoading ? 'Loading inventory...' : 'Search medicines by name'}
          disabled={isLoading}
          className="w-full rounded-xl border border-slate-200 bg-white py-3 pl-10 pr-3 text-sm text-slate-800 shadow-sm outline-none transition placeholder:text-slate-400 hover:border-indigo-200 focus:border-indigo-400 focus:ring-4 focus:ring-indigo-500/10 disabled:bg-slate-50"
        />
      </span>

      {isOpen && (
        <div
          id="inventory-medicine-options"
          role="listbox"
          className="absolute z-30 mt-2 max-h-72 w-full overflow-y-auto rounded-2xl border border-slate-200 bg-white p-2 shadow-xl shadow-slate-900/10 ring-1 ring-slate-900/5"
        >
          <div className="flex items-center gap-2 px-2.5 py-2 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
            <Sparkles className="h-3.5 w-3.5 text-indigo-500" aria-hidden="true" />
            Recommended from inventory
          </div>
          {isLoading ? (
            <p className="px-3 py-4 text-sm text-slate-500">Loading clinic inventory...</p>
          ) : items.length === 0 ? (
            <p className="px-3 py-4 text-sm leading-5 text-slate-500">
              No medicines are in inventory yet. Add stock or choose “Other”.
            </p>
          ) : matches.length === 0 ? (
            <p className="px-3 py-4 text-sm text-slate-500">No matching medicines found.</p>
          ) : (
            matches.map(item => {
              const unavailableReason = getUnavailableReason(item, today);
              const unavailable = !!unavailableReason;
              const isSelected = selectedItemId === item.id;
              return (
                <button
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  key={item.id}
                  disabled={unavailable}
                  onClick={() => {
                    onSelectItem(item);
                    setIsOpen(false);
                  }}
                  className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition hover:bg-indigo-50 focus:bg-indigo-50 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                    <span className="text-sm font-bold">{item.name.trim().charAt(0).toUpperCase()}</span>
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-slate-800">{item.name}</span>
                    <span className="mt-0.5 block text-xs text-slate-500">
                      ₹{item.sellingPrice.toFixed(2)} per {item.unit}
                    </span>
                  </span>
                  <span className={`shrink-0 rounded-full px-2 py-1 text-[11px] font-semibold ${
                    unavailable ? 'bg-amber-50 text-amber-700' : 'bg-emerald-50 text-emerald-700'
                  }`} title={unavailableReason === 'Expired' && item.expiryDate
                    ? `Expired on ${item.expiryDate}`
                    : undefined}>
                    {unavailableReason ?? `${item.quantity} ${item.unit}`}
                  </span>
                </button>
              );
            })
          )}
          {!isLoading && matches.length > 0 && matches.every(item => getUnavailableReason(item, today)) && (
            <p className="mx-1 mb-1 mt-2 rounded-xl bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-800">
              No assignable stock for these matches. Expired medicines cannot be assigned; add stock or select “Other”.
            </p>
          )}
        </div>
      )}

      {selectedItem && (
        <div className="mt-2 flex items-center justify-between gap-3 rounded-xl border border-indigo-100 bg-indigo-50/70 px-3 py-2.5">
          <span className="min-w-0 text-xs text-indigo-900">
            <span className="font-semibold">{selectedItem.name}</span>
            <span className="text-indigo-700"> · {selectedItem.quantity} {selectedItem.unit} in stock</span>
          </span>
          <span className="shrink-0 text-xs font-semibold text-indigo-800">
            ₹{selectedItem.sellingPrice.toFixed(2)} / {selectedItem.unit}
          </span>
        </div>
      )}
    </div>
  );
}
