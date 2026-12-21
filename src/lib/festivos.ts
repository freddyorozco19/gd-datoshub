/* Festivos de Colombia calculados (fijos, Ley Emiliani y los que dependen de la Pascua) y conteo de días hábiles.
   Las fechas se manejan como "YYYY-MM-DD" y se operan en UTC para que la zona horaria no corra el día. */

const DAY = 86400000;
const toMs = (s: string) => Date.parse(s.slice(0, 10) + "T00:00:00Z");
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);

function pascua(y: number): number {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100;
  const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const n = h + l - 7 * m + 114;
  return Date.UTC(y, Math.floor(n / 31) - 1, (n % 31) + 1);
}
const lunes = (ms: number) => ms + ((8 - new Date(ms).getUTCDay()) % 7) * DAY;

const cache = new Map<number, Set<string>>();
export function festivos(year: number): Set<string> {
  const hit = cache.get(year);
  if (hit) return hit;
  const at = (m: number, d: number) => Date.UTC(year, m - 1, d);
  const p = pascua(year);
  const set = new Set([
    ...[at(1, 1), at(5, 1), at(7, 20), at(8, 7), at(12, 8), at(12, 25)],
    ...[at(1, 6), at(3, 19), at(6, 29), at(8, 15), at(10, 12), at(11, 1), at(11, 11)].map(lunes),
    p - 3 * DAY, p - 2 * DAY, p + 43 * DAY, p + 64 * DAY, p + 71 * DAY,
  ].map(iso));
  cache.set(year, set);
  return set;
}

/** Días calendario entre dos fechas (negativo si `to` es anterior). */
export const diasCalendario = (from: string, to: string) => Math.round((toMs(to) - toMs(from)) / DAY);

/** Días hábiles después de `from` y hasta `to` inclusive (sin sábados, domingos ni festivos). */
export function diasHabiles(from: string, to: string): number {
  const a = toMs(from), b = toMs(to);
  if (b < a) return -diasHabiles(to, from);
  let n = 0;
  for (let t = a + DAY; t <= b; t += DAY) {
    const dow = new Date(t).getUTCDay();
    if (dow !== 0 && dow !== 6 && !festivos(new Date(t).getUTCFullYear()).has(iso(t))) n++;
  }
  return n;
}
