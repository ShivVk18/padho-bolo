// Practice streak: consecutive days with at least one reading.
function dayKey(d: Date): string {
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

/** Consecutive calendar days (local time) ending today or yesterday with ≥ 1 attempt. */
export function streakDays(isoDates: string[], today: Date = new Date()): number {
  const days = new Set(isoDates.map((s) => dayKey(new Date(s))));
  const cursor = new Date(today);
  if (!days.has(dayKey(cursor))) cursor.setDate(cursor.getDate() - 1);
  let n = 0;
  while (days.has(dayKey(cursor))) {
    n++;
    cursor.setDate(cursor.getDate() - 1);
  }
  return n;
}
