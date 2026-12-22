'use client';

import { useState, type FormEvent } from 'react';
import { BadgeIndianRupee } from 'lucide-react';
import { fetchWithAuthRefresh } from '@/lib/client-session';

interface OutstandingBill {
  _id: string;
  invoiceNumber: string;
  amount: number;
  dueAmount: number;
  issuedAt: string;
}

function isUpdatedBill(value: unknown): value is Pick<OutstandingBill, '_id' | 'dueAmount'> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const bill = value as Record<string, unknown>;
  return typeof bill._id === 'string' &&
    typeof bill.dueAmount === 'number' &&
    Number.isFinite(bill.dueAmount) &&
    bill.dueAmount >= 0;
}

function errorMessage(result: unknown, fallback: string) {
  return result && typeof result === 'object' && 'error' in result &&
    typeof result.error === 'string'
    ? result.error
    : fallback;
}

function formatAmount(amount: number) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

export default function PatientOutstandingBills({
  initialBills,
}: {
  initialBills: OutstandingBill[];
}) {
  const [bills, setBills] = useState(initialBills);
  const [payingBillId, setPayingBillId] = useState<string | null>(null);
  const [paymentAmount, setPaymentAmount] = useState('');
  const [savingBillId, setSavingBillId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const totalDue = Number(bills.reduce((sum, bill) => sum + bill.dueAmount, 0).toFixed(2));

  async function recordPayment(event: FormEvent<HTMLFormElement>, bill: OutstandingBill) {
    event.preventDefault();
    const amount = Number(paymentAmount);
    if (!Number.isFinite(amount) || amount <= 0 ||
      !/^\d+(?:\.\d{1,2})?$/.test(paymentAmount.trim())) {
      setError('Enter a payment greater than zero with up to two decimal places.');
      return;
    }
    if (amount > bill.dueAmount) {
      setError(`Payment cannot exceed the remaining due of ${formatAmount(bill.dueAmount)}.`);
      return;
    }

    setSavingBillId(bill._id);
    setError('');
    setSuccess('');
    try {
      const response = await fetchWithAuthRefresh(
        `/api/bills/${encodeURIComponent(bill._id)}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ paymentAmount: amount }),
        }
      );
      const result: unknown = await response.json();
      if (!response.ok) throw new Error(errorMessage(result, 'Could not record this payment.'));
      if (!isUpdatedBill(result)) throw new Error('Received an invalid payment response.');

      setBills(current => current
        .map(existing => existing._id === result._id
          ? { ...existing, dueAmount: result.dueAmount }
          : existing)
        .filter(existing => existing.dueAmount > 0));
      setPaymentAmount('');
      setPayingBillId(null);
      setSuccess(`Payment of ${formatAmount(amount)} recorded.`);
    } catch (paymentError) {
      setError(paymentError instanceof Error
        ? paymentError.message
        : 'Could not record this payment.');
    } finally {
      setSavingBillId(null);
    }
  }

  return (
    <section className="border-t border-amber-100 bg-amber-50/60 p-3">
      <div className="mb-3 flex items-center gap-2">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 ring-1 ring-indigo-600/10">
          <BadgeIndianRupee className="h-4 w-4" />
        </span>
        <div>
          <h2 className="text-sm font-semibold text-slate-900">
            Outstanding due · {formatAmount(totalDue)}
          </h2>
          <p className="text-xs text-slate-500">Unpaid balances from this patient&apos;s earlier bills</p>
        </div>
      </div>

      {error && (
        <p role="alert" className="mb-3 rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-sm text-rose-700">
          {error}
        </p>
      )}
      {success && (
        <p role="status" className="mb-3 rounded-lg border border-emerald-200 bg-emerald-50 p-2.5 text-sm text-emerald-700">
          {success}
        </p>
      )}

      {bills.length === 0 ? (
        <p className="rounded-xl bg-white p-3 text-sm text-slate-600 shadow-sm ring-1 ring-emerald-200/70">
          No outstanding bills.
        </p>
      ) : (
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {bills.map(bill => (
            <article key={bill._id} className="rounded-xl bg-white p-3 shadow-sm ring-1 ring-amber-200/70">
              <p className="text-xs font-semibold text-slate-900">{bill.invoiceNumber}</p>
              <p className="mt-1 text-[11px] text-slate-500">
                Bill total {formatAmount(bill.amount)} · issued {bill.issuedAt}
              </p>
              <p className="mt-1 text-sm font-bold text-amber-700">Due {formatAmount(bill.dueAmount)}</p>
              {payingBillId === bill._id ? (
                <form
                  className="mt-3 space-y-2 border-t border-slate-100 pt-3"
                  onSubmit={event => void recordPayment(event, bill)}
                >
                  <label className="block text-xs font-medium text-slate-700">
                    Amount to pay (INR)
                    <input
                      type="text"
                      inputMode="decimal"
                      value={paymentAmount}
                      onChange={event => setPaymentAmount(event.target.value)}
                      aria-label={`Amount to pay for ${bill.invoiceNumber}`}
                      placeholder="Enter payment amount"
                      className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-2 text-sm outline-none focus:border-indigo-400 focus:ring-4 focus:ring-indigo-500/10"
                    />
                  </label>
                  <div className="flex gap-2">
                    <button
                      type="submit"
                      disabled={savingBillId === bill._id}
                      className="rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-indigo-700 disabled:opacity-50"
                    >
                      {savingBillId === bill._id ? 'Saving...' : 'Record payment'}
                    </button>
                    <button
                      type="button"
                      disabled={savingBillId === bill._id}
                      onClick={() => {
                        setPayingBillId(null);
                        setPaymentAmount('');
                        setError('');
                      }}
                      className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              ) : (
                <button
                  type="button"
                  aria-expanded={false}
                  onClick={() => {
                    setPayingBillId(bill._id);
                    setPaymentAmount('');
                    setError('');
                    setSuccess('');
                  }}
                  className="mt-3 rounded-lg bg-amber-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-amber-700"
                >
                  Pay bill
                </button>
              )}
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
