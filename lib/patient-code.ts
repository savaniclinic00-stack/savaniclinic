import { randomInt } from 'node:crypto';
import Appointment from '@/models/Appointments';

function initialsFromName(patientName: string) {
  const words = patientName
    .trim()
    .split(/\s+/)
    .map(word =>
      word
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z]/gi, '')
    )
    .filter(Boolean);

  if (words.length === 0) {
    throw new Error('Patient name is required to generate a patient code.');
  }

  const firstName = words[0];
  const surname = words.length > 1 ? words[words.length - 1] : '';
  const firstInitial = firstName[0];
  const secondInitial = surname[0] ?? firstName[1] ?? firstInitial;

  return `${firstInitial}${secondInitial}`.toUpperCase();
}

export async function getOrCreatePatientCode(
  patientName: string,
  phoneNumber: string
) {
  const initials = initialsFromName(patientName);
  const existingPatient = await Appointment.findOne({
    phoneNumber: phoneNumber.trim(),
    patientCode: { $exists: true, $nin: ['', null] },
  })
    .select('patientCode')
    .lean();

  if (existingPatient?.patientCode) return existingPatient.patientCode;

  for (let attempt = 0; attempt < 30; attempt += 1) {
    const patientCode = `${initials}${randomInt(10_000, 100_000)}`;
    const existingCode = await Appointment.exists({ patientCode });
    if (!existingCode) return patientCode;
  }

  throw new Error('Could not generate a unique patient code. Please try again.');
}
