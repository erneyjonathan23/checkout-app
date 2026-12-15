const formatter = new Intl.NumberFormat('es-CO', {
  style: 'currency',
  currency: 'COP',
  maximumFractionDigits: 0,
});

/** Amounts travel in cents of COP: 1000000 → "$ 10.000". */
export const formatCop = (cents: number): string =>
  formatter.format(Math.round(cents / 100));
