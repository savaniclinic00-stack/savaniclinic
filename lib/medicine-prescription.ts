export function calculateQuantityToDispense(
  dosage: number,
  frequency: number,
  duration: number
): number | null {
  if (
    !Number.isFinite(dosage) || dosage <= 0 ||
    !Number.isFinite(frequency) || frequency <= 0 ||
    !Number.isFinite(duration) || duration <= 0
  ) {
    return null;
  }

  const quantity = Math.ceil(dosage * frequency * duration);
  return Number.isSafeInteger(quantity) && quantity > 0 ? quantity : null;
}

export function isPositiveFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

function formatPrescriptionNumber(value: number | string | null | undefined): string {
  const normalized = String(value ?? '').trim();
  return normalized || 'Not specified';
}

export function formatDosage(value: number | string | null | undefined): string {
  const dosage = formatPrescriptionNumber(value);
  if (dosage === 'Not specified') return dosage;
  if (/^\d+(?:\.\d+)?$/.test(dosage)) {
    return `${dosage} ${Number(dosage) === 1 ? 'dose' : 'doses'}`;
  }
  return dosage;
}

export function formatFrequency(value: number | string | null | undefined): string {
  const frequency = formatPrescriptionNumber(value);
  if (frequency === 'Not specified') return frequency;
  if (/^\d+(?:\.\d+)?$/.test(frequency)) {
    return `${frequency} ${Number(frequency) === 1 ? 'time/day' : 'times/day'}`;
  }
  return frequency;
}

export function formatDuration(value: number | string | null | undefined): string {
  const duration = formatPrescriptionNumber(value);
  if (duration === 'Not specified') return duration;
  if (/^\d+(?:\.\d+)?$/.test(duration)) {
    return `${duration} ${Number(duration) === 1 ? 'day' : 'days'}`;
  }
  return duration;
}

export function formatPrescriptionSchedule(
  dosage: number | string | null | undefined,
  frequency: number | string | null | undefined,
  duration: number | string | null | undefined
): string {
  return `${formatDosage(dosage)} · ${formatFrequency(frequency)} · ${formatDuration(duration)}`;
}
