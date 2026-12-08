'use client';

import { useCallback, useEffect, useState } from 'react';
import { Loader2, Send, Stethoscope } from 'lucide-react';

interface QueuePatient {
  _id: string;
  patientName: string;
  department: string;
  preferredDate: string;
  preferredTime: string;
}

interface QueueSnapshot {
  nextPatient: QueuePatient | null;
  waitingPatient: QueuePatient | null;
  pendingCount: number;
}

function isQueuePatient(value: unknown): value is QueuePatient {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const patient = value as Record<string, unknown>;
  return typeof patient._id === 'string' &&
    typeof patient.patientName === 'string' &&
    typeof patient.department === 'string' &&
    typeof patient.preferredDate === 'string' &&
    typeof patient.preferredTime === 'string';
}

function isQueueSnapshot(value: unknown): value is QueueSnapshot {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const queue = value as Record<string, unknown>;
  return (queue.nextPatient === null || isQueuePatient(queue.nextPatient)) &&
    (queue.waitingPatient === null || isQueuePatient(queue.waitingPatient)) &&
    typeof queue.pendingCount === 'number';
}

function getErrorMessage(value: unknown, fallback: string) {
  if (value && typeof value === 'object' && 'error' in value && typeof value.error === 'string') {
    return value.error;
  }
  return fallback;
}

export default function PatientQueue({ role }: { role: 'doctor' | 'receptionist' }) {
  const [queue, setQueue] = useState<QueueSnapshot | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isUpdating, setIsUpdating] = useState(false);
  const [error, setError] = useState('');

  const loadQueue = useCallback(async () => {
    try {
      const response = await fetch('/api/appointments/queue', { cache: 'no-store' });
      const result: unknown = await response.json();
      if (!response.ok) throw new Error(getErrorMessage(result, 'Could not load the patient queue.'));
      if (!isQueueSnapshot(result)) throw new Error('Received an invalid patient queue response.');
      setQueue(result);
      setError('');
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Could not load the patient queue.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    const initialLoadId = window.setTimeout(() => void loadQueue(), 0);
    const intervalId = window.setInterval(() => void loadQueue(), 4000);
    return () => {
      window.clearTimeout(initialLoadId);
      window.clearInterval(intervalId);
    };
  }, [loadQueue]);

  async function updateQueue(patientId?: string) {
    setError('');
    setIsUpdating(true);
    try {
      const response = await fetch('/api/appointments/queue', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(role === 'receptionist'
          ? { action: 'send-next', patientId }
          : { action: 'call-next' }),
      });
      const result: unknown = await response.json();
      if (!response.ok) throw new Error(getErrorMessage(result, 'Could not update the patient queue.'));
      await loadQueue();
    } catch (updateError) {
      setError(updateError instanceof Error ? updateError.message : 'Could not update the patient queue.');
    } finally {
      setIsUpdating(false);
    }
  }

  const patient = role === 'doctor' ? queue?.waitingPatient : queue?.nextPatient;
  const waitingCount = role === 'doctor'
    ? Number(!!queue?.waitingPatient)
    : (queue?.pendingCount ?? 0) + Number(!!queue?.waitingPatient);
  const canAdvance = role === 'doctor'
    ? !!queue?.waitingPatient
    : !!queue?.nextPatient && !queue.waitingPatient;

  return (
    <div className="flex flex-col items-start gap-1">
      <button
        type="button"
        disabled={isLoading || isUpdating || !canAdvance}
        onClick={() => void updateQueue(role === 'receptionist' ? patient?._id : undefined)}
        title={role === 'receptionist' && queue?.waitingPatient
          ? `${queue.waitingPatient.patientName} is waiting for the doctor to call`
          : `${waitingCount} patient${waitingCount === 1 ? '' : 's'} waiting`}
        aria-label={`${role === 'doctor' ? 'Call next' : 'Send next patient'}; ${waitingCount} waiting`}
        className={`inline-flex shrink-0 items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold text-white shadow-sm transition disabled:cursor-not-allowed disabled:opacity-50 ${
          role === 'doctor' ? 'bg-indigo-600 hover:bg-indigo-700' : 'bg-sky-700 hover:bg-sky-800'
        }`}
      >
        {isUpdating || isLoading
          ? <Loader2 className="h-4 w-4 animate-spin" />
          : role === 'doctor' ? <Stethoscope className="h-4 w-4" /> : <Send className="h-4 w-4" />}
        {role === 'doctor' ? 'Call next' : 'Send next'}
        <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-white/20 px-1.5 py-0.5 text-xs">
          {waitingCount}
        </span>
      </button>
      {error && (
        <span role="alert" className="max-w-56 text-xs text-rose-700">
          {error}
        </span>
      )}
    </div>
  );
}
