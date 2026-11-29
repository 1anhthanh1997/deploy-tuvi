/**
 * High-precision 12 Jie (Tiết) solar-term solver (Meeus Ch.25).
 * Cached per Gregorian year. Accuracy target: < 1 minute.
 */

export interface SolarTermEntry {
  /** Calendar month index of the Jie (1=Tiểu hàn .. 12=Đại tuyết) */
  month: number;
  name: string;
  targetDeg: number;
  /** BaZi month branch index 1..12 (Tý..Hợi) that begins at this Jie */
  baziChiIndex: number;
  /** UTC Julian Day (fractional) of the exact Jie moment */
  jdUtc: number;
}

const DEG2RAD = Math.PI / 180;

const JIE_DEFS: ReadonlyArray<{
  month: number;
  name: string;
  targetDeg: number;
  baziChiIndex: number;
}> = [
  { month: 1, name: "Tiểu hàn", targetDeg: 285.0, baziChiIndex: 2 },
  { month: 2, name: "Lập xuân", targetDeg: 315.0, baziChiIndex: 3 },
  { month: 3, name: "Kinh trập", targetDeg: 345.0, baziChiIndex: 4 },
  { month: 4, name: "Thanh minh", targetDeg: 15.0, baziChiIndex: 5 },
  { month: 5, name: "Lập hạ", targetDeg: 45.0, baziChiIndex: 6 },
  { month: 6, name: "Mang chủng", targetDeg: 75.0, baziChiIndex: 7 },
  { month: 7, name: "Tiểu thử", targetDeg: 105.0, baziChiIndex: 8 },
  { month: 8, name: "Lập thu", targetDeg: 135.0, baziChiIndex: 9 },
  { month: 9, name: "Bạch lộ", targetDeg: 165.0, baziChiIndex: 10 },
  { month: 10, name: "Hàn lộ", targetDeg: 195.0, baziChiIndex: 11 },
  { month: 11, name: "Lập đông", targetDeg: 225.0, baziChiIndex: 12 },
  { month: 12, name: "Đại tuyết", targetDeg: 255.0, baziChiIndex: 1 },
];

const cache = new Map<number, SolarTermEntry[]>();

function rad(deg: number): number {
  return deg * DEG2RAD;
}

function deltaTDays(year: number): number {
  const t = year - 2000;
  return (62.92 + 0.32217 * t + 0.005589 * t * t) / 86400;
}

/** Apparent geocentric solar ecliptic longitude λ in degrees [0, 360). */
export function apparentSolarLongitude(jdUtc: number, year: number): number {
  const jde = jdUtc + deltaTDays(year);
  const T = (jde - 2451545.0) / 36525.0;
  const L0 = 280.4664567 + 36000.76982779 * T + 0.0003032028 * T * T;
  const M = 357.5291092 + 35999.0502909 * T - 0.0001537 * T * T;
  const mRad = rad(M);
  const C =
    (1.914602 - 0.004817 * T - 0.000014 * T * T) * Math.sin(mRad) +
    (0.019993 - 0.000101 * T) * Math.sin(2 * mRad) +
    0.000289 * Math.sin(3 * mRad);

  const dLamArcsec =
    4.838 * Math.cos(rad(351.52 + 22518.4428 * T)) +
    5.526 * Math.cos(rad(253.14 + 45036.8857 * T)) +
    7.208 * Math.cos(rad(157.23 + 32964.4673 * T)) +
    6.454 * Math.sin(rad(297.85 + 445267.1117 * T)) +
    6.4 * Math.sin(rad(252.08 + 20.19 * T)) +
    2.731 * Math.cos(rad(42.43 + 65928.9346 * T)) +
    1.8 * Math.cos(rad(90.0 + 33718.14 * T));

  const omega = 125.04 - 1934.136 * T;
  const lambda =
    ((L0 + C + dLamArcsec / 3600.0 - 0.00569 - 0.00478 * Math.sin(rad(omega))) %
      360 +
      360) %
    360;
  return lambda;
}

/** Julian Day from Y-M-D H:M:S (UTC continuum; caller subtracts timezone). */
export function jdFromYmdHms(
  year: number,
  month: number,
  day: number,
  hour = 12,
  minute = 0,
  second = 0
): number {
  let y = year;
  let m = month;
  if (m <= 2) {
    y -= 1;
    m += 12;
  }
  const A = Math.floor(y / 100);
  const B = 2 - A + Math.floor(A / 4);
  const dayFrac = (hour + minute / 60 + second / 3600) / 24;
  return (
    Math.floor(365.25 * (y + 4716)) +
    Math.floor(30.6001 * (m + 1)) +
    day +
    dayFrac +
    B -
    1524.5
  );
}

/** Integer JDN for Gregorian calendar date (noon-based). */
export function jdFromDate(day: number, month: number, year: number): number {
  return Math.floor(jdFromYmdHms(year, month, day, 12, 0, 0) + 0.5);
}

export function ymdFromJdUtc(
  jdUtc: number,
  timeZone: number
): { year: number; month: number; day: number; hour: number; minute: number } {
  const jdLocal = jdUtc + timeZone / 24;
  const Z = Math.floor(jdLocal + 0.5);
  const F = jdLocal + 0.5 - Z;
  let A = Z;
  if (Z >= 2299161) {
    const alpha = Math.floor((Z - 1867216.25) / 36524.25);
    A = Z + 1 + alpha - Math.floor(alpha / 4);
  }
  const B = A + 1524;
  const C = Math.floor((B - 122.1) / 365.25);
  const D = Math.floor(365.25 * C);
  const E = Math.floor((B - D) / 30.6001);
  const day = B - D - Math.floor(30.6001 * E) + F;
  const month = E < 14 ? E - 1 : E - 13;
  const year = month > 2 ? C - 4716 : C - 4715;
  const dayInt = Math.floor(day);
  const frac = day - dayInt;
  const hourFloat = frac * 24;
  const hour = Math.floor(hourFloat);
  let minute = Math.round((hourFloat - hour) * 60);
  let outHour = hour;
  if (minute === 60) {
    minute = 59;
  }
  return { year, month, day: dayInt, hour: outHour, minute };
}

function solveJie(
  year: number,
  month: number,
  targetDeg: number,
  name: string,
  baziChiIndex: number
): SolarTermEntry {
  let jdUtc = jdFromYmdHms(year, month, 6, 0, 0, 0);
  for (let i = 0; i < 12; i++) {
    const lam = apparentSolarLongitude(jdUtc, year);
    const diff = (((targetDeg - lam) % 360) + 540) % 360 - 180;
    jdUtc += diff / 0.98564736;
  }
  return { month, name, targetDeg, baziChiIndex, jdUtc };
}

/** 12 Jie of a Gregorian year, cached. */
export function getSolarTermsForYear(year: number): SolarTermEntry[] {
  const cached = cache.get(year);
  if (cached) return cached;
  const terms = JIE_DEFS.map((d) =>
    solveJie(year, d.month, d.targetDeg, d.name, d.baziChiIndex)
  );
  cache.set(year, terms);
  return terms;
}

export function getLapXuan(year: number): SolarTermEntry {
  return getSolarTermsForYear(year)[1];
}

export function getTieuHan(year: number): SolarTermEntry {
  return getSolarTermsForYear(year)[0];
}

/**
 * Continuous 14-term window:
 * [Đại tuyết of Y-1, Tiểu hàn..Đại tuyết of Y, Tiểu hàn of Y+1]
 */
export function buildJieWindow(solarY: number): SolarTermEntry[] {
  const prev = getSolarTermsForYear(solarY - 1);
  const curr = getSolarTermsForYear(solarY);
  const next = getSolarTermsForYear(solarY + 1);
  return [prev[11], ...curr, next[0]];
}

export function findJieBracket(
  birthJdUtc: number,
  solarY: number
): { currentJie: SolarTermEntry; nextJie: SolarTermEntry; index: number } {
  const window = buildJieWindow(solarY);
  for (let i = 0; i < window.length - 1; i++) {
    if (window[i].jdUtc <= birthJdUtc && birthJdUtc < window[i + 1].jdUtc) {
      return { currentJie: window[i], nextJie: window[i + 1], index: i };
    }
  }
  if (birthJdUtc < window[0].jdUtc) {
    return { currentJie: window[0], nextJie: window[1], index: 0 };
  }
  const last = window.length - 2;
  return { currentJie: window[last], nextJie: window[last + 1], index: last };
}

export function formatTermLocal(
  term: SolarTermEntry,
  timeZone: number
): string {
  const t = ymdFromJdUtc(term.jdUtc, timeZone);
  const hh = String(t.hour).padStart(2, "0");
  const mm = String(t.minute).padStart(2, "0");
  return `${term.name} (${hh}:${mm})`;
}
