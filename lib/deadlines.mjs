const DAY_IN_MS = 24 * 60 * 60 * 1000;

/** Labels an exact deadline relative to the current instant. */
export function deadlineLabel(value, now = Date.now()) {
  if (!value) return 'No deadline announced';
  const deadline = new Date(value).getTime();
  if (!Number.isFinite(deadline)) return 'Deadline unavailable';
  const remaining = deadline - now;
  if (remaining <= 0) return 'Deadline passed';
  if (remaining <= DAY_IN_MS) return 'Due within 24 hours';
  return `${Math.ceil(remaining / DAY_IN_MS)} days left`;
}
