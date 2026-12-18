'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Info, Loader2, Send, Stethoscope } from 'lucide-react';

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
  attendingPatient: QueuePatient | null;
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
    (queue.attendingPatient === null || isQueuePatient(queue.attendingPatient)) &&
    typeof queue.pendingCount === 'number';
}

function getErrorMessage(value: unknown, fallback: string) {
  if (value && typeof value === 'object' && 'error' in value && typeof value.error === 'string') {
    return value.error;
  }
  return fallback;
}

export default function PatientQueue({
  role,
  onPatientReleased,
}: {
  role: 'doctor' | 'receptionist';
  onPatientReleased?: () => void;
}) {
  const [queue, setQueue] = useState<QueueSnapshot | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isUpdating, setIsUpdating] = useState(false);
  const [error, setError] = useState('');
  const lastAttendingPatientId = useRef<string | null>(null);
  const hasLoadedQueue = useRef(false);
  const activeQueueRequest = useRef<AbortController | null>(null);

  const loadQueue = useCallback(async () => {
    if (activeQueueRequest.current) return;

    const controller = new AbortController();
    activeQueueRequest.current = controller;
    let timedOut = false;
    const requestTimeout = window.setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, 15000);

    try {
      const response = await fetch('/api/appointments/queue', {
        cache: 'no-store',
        signal: controller.signal,
      });
      const result: unknown = await response.json();
      if (!response.ok) throw new Error(getErrorMessage(result, 'Could not load the patient queue.'));
      if (!isQueueSnapshot(result)) throw new Error('Received an invalid patient queue response.');
      if (role === 'doctor') {
        const attendingPatientId = result.attendingPatient?._id ?? null;
        if (
          hasLoadedQueue.current &&
          attendingPatientId &&
          attendingPatientId !== lastAttendingPatientId.current
        ) {
          onPatientReleased?.();
        }
        lastAttendingPatientId.current = attendingPatientId;
        hasLoadedQueue.current = true;
      }
      setQueue(result);
      setError('');
    } catch (loadError) {
      if (controller.signal.aborted && !timedOut) return;
      setError(timedOut
        ? 'Loading the patient queue timed out. Retrying shortly.'
        : loadError instanceof Error
          ? loadError.message
          : 'Could not load the patient queue.'
      );
    } finally {
      window.clearTimeout(requestTimeout);
      if (activeQueueRequest.current === controller) {
        activeQueueRequest.current = null;
        setIsLoading(false);
      }
    }
  }, [onPatientReleased, role]);

  useEffect(() => {
    const refreshVisibleQueue = () => {
      if (document.visibilityState === 'visible') void loadQueue();
    };

    const initialLoadId = window.setTimeout(refreshVisibleQueue, 0);
    const intervalId = window.setInterval(refreshVisibleQueue, 5000);
    document.addEventListener('visibilitychange', refreshVisibleQueue);
    return () => {
      window.clearTimeout(initialLoadId);
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', refreshVisibleQueue);
      activeQueueRequest.current?.abort();
      activeQueueRequest.current = null;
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

  const patient = queue?.nextPatient;
  const waitingCount = role === 'doctor'
    ? (queue?.pendingCount ?? 0) + Number(!!queue?.waitingPatient)
    : (queue?.pendingCount ?? 0) + Number(!!queue?.nextPatient);
  const canAdvance = role === 'doctor'
    ? !!queue?.nextPatient && !queue.waitingPatient && !queue.attendingPatient
    : !!queue?.nextPatient;

  return (
    <div className="flex shrink-0 flex-wrap items-center justify-end gap-2.5">
      {(queue?.attendingPatient || queue?.waitingPatient ||
        (role === 'receptionist' && queue?.nextPatient) || error) && (
        <div className="flex w-72 max-w-[calc(100vw-2rem)] flex-col gap-2">
          {role === 'doctor' && queue?.attendingPatient && (
            <div role="status" className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-left shadow-sm">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <div>
                <p className="text-xs font-semibold text-amber-900">Consultation in progress</p>
                <p className="mt-0.5 text-xs leading-5 text-amber-800">
                  Complete or cancel {queue.attendingPatient.patientName}&apos;s visit before calling the next patient.
                </p>
              </div>
            </div>
          )}
          {role === 'doctor' && queue?.waitingPatient && !queue.attendingPatient && (
            <div role="status" className="flex items-start gap-2.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2.5 text-left shadow-sm">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600" />
              <div>
                <p className="text-xs font-semibold text-indigo-900">Waiting for reception</p>
                <p className="mt-0.5 text-xs leading-5 text-indigo-800">
                  {queue.waitingPatient.patientName} is at reception. Ask the receptionist to select Send next to add them to your queue.
                </p>
              </div>
            </div>
          )}
          {role === 'receptionist' && queue?.nextPatient && (
            <div role="status" className="flex items-start gap-2.5 rounded-xl border border-sky-200 bg-sky-50 px-3 py-2.5 text-left shadow-sm">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-600" />
              <div>
                <p className="text-xs font-semibold text-sky-900">Doctor requested a patient</p>
                <p className="mt-0.5 text-xs leading-5 text-sky-800">
                  Send {queue.nextPatient.patientName} to the doctor dashboard.
                </p>
              </div>
            </div>
          )}
          {error && (
            <div role="alert" className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-left shadow-sm">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <p className="text-xs leading-5 text-rose-800">{error}</p>
            </div>
          )}
        </div>
      )}
      <button
        type="button"
        disabled={isLoading || isUpdating || !canAdvance}
        onClick={() => void updateQueue(role === 'receptionist' ? patient?._id : undefined)}
        title={role === 'doctor' && queue?.attendingPatient
          ? `Complete ${queue.attendingPatient.patientName} before calling the next patient`
          : role === 'doctor' && queue?.waitingPatient
            ? `Waiting for reception to send ${queue.waitingPatient.patientName}`
            : role === 'receptionist' && queue?.nextPatient
              ? `The doctor requested ${queue.nextPatient.patientName}`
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
    </div>
  );
}
