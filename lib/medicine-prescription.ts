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
