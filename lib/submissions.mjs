// Parse the decimal digits before doing arithmetic. Never round a submitted value.
export function cents(input) {
  if (typeof input !== 'string' && typeof input !== 'number') return null;
  const value = String(input).trim();
  if (!/^(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/.test(value)) return null;
  const [whole, fraction = ''] = value.split('.');
  const total = Number(whole + fraction.padEnd(2, '0'));
  return Number.isSafeInteger(total) && total > 0 ? total : null;
}

export function pledgeCents(input) {
  const total = cents(input);
  return total !== null && total >= 99 && total <= 1_000_000 ? total : null;
}

export function beforeDeadline(deadline, now = Date.now()) {
  return deadline == null || Date.parse(deadline) > now;
}
