import { isValidVisitDate, isValidVisitTime } from '@/lib/patient-intake';

const clinicUtcOffsetMilliseconds = 330 * 60 * 1000;
const oneDayMilliseconds = 24 * 60 * 60 * 1000;

export function getClinicDate(value: Date): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(value);
  const year = parts.find(part => part.type === 'year')?.value;
  const month = parts.find(part => part.type === 'month')?.value;
  const day = parts.find(part => part.type === 'day')?.value;
  if (!year || !month || !day) {
    throw new Error('Could not determine the clinic date.');
  }
  return `${year}-${month}-${day}`;
}

export function isAppointmentExpired(
  preferredDate: string,
  preferredTime: string,
  now: Date
): boolean {
  if (!isValidVisitDate(preferredDate) || !isValidVisitTime(preferredTime)) {
    return false;
  }

  const [year, month, day] = preferredDate.split('-').map(Number);
  const [hour, minute] = preferredTime.split(':').map(Number);
  const appointmentUtc = new Date(0);
  appointmentUtc.setUTCFullYear(year, month - 1, day);
  appointmentUtc.setUTCHours(hour, minute, 0, 0);

  const scheduledAt = appointmentUtc.getTime() - clinicUtcOffsetMilliseconds;
  return now.getTime() - scheduledAt > oneDayMilliseconds;
}
