import { DEPARTMENTS } from '@/lib/departments';

export function normalizePatientPhoneNumber(value: string): string {
  const digits = value.replace(/\D/g, '');
  return digits.length === 12 && digits.startsWith('91')
    ? digits.slice(2)
    : digits;
}

export function isValidPatientPhoneNumber(value: string): boolean {
  return /^\d{10}$/.test(value);
}

export function isValidPatientType(value: unknown): value is 'New Patient' | 'Returning Patient' {
  return value === 'New Patient' || value === 'Returning Patient';
}

export function isValidPatientDepartment(value: unknown): value is string {
  return typeof value === 'string' &&
    DEPARTMENTS.some(department => department.label === value);
}

export function isValidVisitDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day;
}

export function isValidVisitTime(value: unknown): value is string {
  return typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}
