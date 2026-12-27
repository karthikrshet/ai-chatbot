export const number = (n) => Number(n || 0).toLocaleString();
export const percent = (part, whole) => (whole ? `${Math.round((100 * part) / whole)}%` : 'No data');
export const count = (n, one, many) => `${number(n)} ${n === 1 ? one : many}`;
export const fullDate = (ms) => new Date(ms).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
export const shortDay = (day) => new Date(`${day}T00:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });

const relative = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' });
export function ago(ms) {
  const seconds = (ms - Date.now()) / 1000;
  for (const [unit, size] of [['day', 86400], ['hour', 3600], ['minute', 60]]) {
    if (Math.abs(seconds) >= size) return relative.format(Math.round(seconds / size), unit);
  }
  return 'just now';
}
