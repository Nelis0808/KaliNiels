// =================================================================
// SEIZOENEN
// Bepaalt welke feestdagengroet op de startpagina hoort.
//
// TESTEN (er is bewust geen knop voor op de site):
//   index.html?preview=kerst
//   index.html?preview=oudnieuw
//   index.html?preview=chinees_nieuwjaar           (komend Chinees nieuwjaar)
//   index.html?preview=chinees_nieuwjaar&jaar=2028 (een ander dier bekijken)
// =================================================================

const params = new URLSearchParams(window.location.search);
export const preview = params.get('preview');
export const previewYear = Number(params.get('jaar')) || null;

const DAY = 86400000;
const dayNumber = (year, monthIndex, day) => Date.UTC(year, monthIndex, day) / DAY;
const todayNumber = (now) => dayNumber(now.getFullYear(), now.getMonth(), now.getDate());

// Vaste periode (maand/dag), ook over de jaarwisseling heen.
export function isInSeason({ from, to }, now = new Date()) {
  const key = (month, day) => month * 100 + day;
  const today = key(now.getMonth() + 1, now.getDate());
  const start = key(from.month, from.day);
  const end = key(to.month, to.day);
  return start <= end ? today >= start && today <= end : today >= start || today <= end;
}

// Het jaartal dat je met oud en nieuw ingaat.
export function upcomingYear(now = new Date()) {
  return now.getMonth() >= 6 ? now.getFullYear() + 1 : now.getFullYear();
}

// -----------------------------------------------------------------
// CHINEES NIEUWJAAR
// Regel van de Chinese maankalender (Chinese tijd, UTC+8):
//   - een maand begint op de dag van de nieuwe maan;
//   - de maand met de winterzonnewende is altijd maand 11;
//   - nieuwjaar is de 2e nieuwe maan daarna, of de 3e als er in die
//     periode een schrikkelmaand valt (zoals in 2033/2034).
// Maan en zon worden berekend (J. Meeus, Astronomical Algorithms),
// dus er is geen datumlijst die kan verlopen.
// -----------------------------------------------------------------
const RAD = Math.PI / 180;
const sin = (deg) => Math.sin(deg * RAD);
const CHINA = 8 / 24;

// Verschil tussen atoomtijd en wereldtijd in dagen (benadering)
const deltaT = (year) => (year < 2050 ? 62.92 + 0.32217 * (year - 2000) + 0.005589 * (year - 2000) ** 2
  : -20 + 32 * ((year - 1820) / 100) ** 2) / 86400;

// Juliaanse dag (UT) van nieuwe maan nummer k (k = 0: januari 2000)
function newMoon(k) {
  const T = k / 1236.85;
  const E = 1 - 0.002516 * T - 0.0000074 * T * T;
  const M = 2.5534 + 29.1053567 * k - 0.0000014 * T * T;                     // zon
  const N = 201.5643 + 385.81693528 * k + 0.0107582 * T * T;                 // maan
  const F = 160.7108 + 390.67050284 * k - 0.0016118 * T * T;
  const O = 124.7746 - 1.56375588 * k + 0.0020672 * T * T;
  const terms = [
    [-0.4072, N], [0.17241 * E, M], [0.01608, 2 * N], [0.01039, 2 * F], [0.00739 * E, N - M],
    [-0.00514 * E, N + M], [0.00208 * E * E, 2 * M], [-0.00111, N - 2 * F], [-0.00057, N + 2 * F],
    [0.00056 * E, 2 * N + M], [-0.00042, 3 * N], [0.00042 * E, M + 2 * F], [0.00038 * E, M - 2 * F],
    [-0.00024 * E, 2 * N - M], [-0.00017, O], [-0.00007, N + 2 * M], [0.00004, 2 * N - 2 * F],
    [0.00004, 3 * M], [0.00003, N + M - 2 * F], [0.00003, 2 * N + 2 * F], [-0.00003, N + M + 2 * F],
    [0.00003, N - M + 2 * F], [-0.00002, N - M - 2 * F], [-0.00002, 3 * N + M], [0.00002, 4 * N],
  ];
  const planets = [
    [325, 299.77, 0.107408], [165, 251.88, 0.016321], [164, 251.83, 26.651886], [126, 349.42, 36.412478],
    [110, 84.66, 18.206239], [62, 141.74, 53.303771], [60, 207.14, 2.453732], [56, 154.84, 7.30686],
    [47, 34.52, 27.261239], [42, 207.19, 0.121824], [40, 291.34, 1.844379], [37, 161.72, 24.198154],
    [35, 239.56, 25.513099], [23, 331.55, 3.592518],
  ];
  const jde = 2451550.09766 + 29.530588861 * k + 0.00015437 * T * T
    + terms.reduce((sum, [c, angle]) => sum + c * sin(angle), 0)
    + planets.reduce((sum, [c, base, rate]) => sum + c * 1e-6 * sin(base + rate * k), 0);
  return jde - deltaT(2000 + k / 12.3685);
}

// Schijnbare lengte van de zon in graden
function sunLongitude(jd) {
  const T = (jd - 2451545) / 36525;
  const M = 357.52911 + 35999.05029 * T - 0.0001537 * T * T;
  const center = (1.914602 - 0.004817 * T) * sin(M) + (0.019993 - 0.000101 * T) * sin(2 * M) + 0.000289 * sin(3 * M);
  const value = 280.46646 + 36000.76983 * T + center - 0.00569 - 0.00478 * sin(125.04 - 1934.136 * T);
  return ((value % 360) + 360) % 360;
}

// Kalenderdag in China van de nieuwe maan, als Juliaanse dag om 00:00 UT+8
const monthStart = (k) => Math.floor(newMoon(k) + CHINA + 0.5) - 0.5;
// Welk "twaalfde deel" van de zonnebaan geldt aan het begin van die dag
const sector = (day) => Math.floor(sunLongitude(day - CHINA) / 30);

// Nummer van de nieuwe maan waarmee maand 11 begint in het gegeven jaar
function monthEleven(year) {
  let k = Math.round((year - 2000 + 0.97) * 12.3685) - 1;
  while (sector(monthStart(k + 1)) < 9) k += 1; // 9 x 30 = 270 graden = zonnewende
  while (sector(monthStart(k)) >= 9) k -= 1;
  return k;
}

export function chineseNewYear(year) {
  const k = monthEleven(year - 1);
  let offset = 2;
  if (monthEleven(year) - k === 13) {
    // Een maand zonder nieuw zonnedeel is de schrikkelmaand
    const leap = [1, 2].some((i) => sector(monthStart(k + i)) === sector(monthStart(k + i + 1)));
    if (leap) offset = 3;
  }
  const jd = monthStart(k + offset);
  return new Date((jd + 0.5 - 2440588) * DAY + DAY / 2); // 12:00 UTC op die kalenderdag
}

// De twaalf dieren; 2020 was het jaar van de rat.
const ANIMALS = [
  { name: 'de Rat', emoji: '🐭' },
  { name: 'de Os', emoji: '🐮' },
  { name: 'de Tijger', emoji: '🐯' },
  { name: 'het Konijn', emoji: '🐰' },
  { name: 'de Draak', emoji: '🐲' },
  { name: 'de Slang', emoji: '🐍' },
  { name: 'het Paard', emoji: '🐴' },
  { name: 'de Geit', emoji: '🐐' },
  { name: 'de Aap', emoji: '🐵' },
  { name: 'de Haan', emoji: '🐓' },
  { name: 'de Hond', emoji: '🐶' },
  { name: 'het Varken', emoji: '🐷' },
];

export const chineseAnimal = (year) => ANIMALS[(((year - 2020) % 12) + 12) % 12];

// Geeft het jaar terug als `now` in de week rond Chinees nieuwjaar valt, anders null.
export function chineseSeasonYear({ daysBefore, daysAfter }, now = new Date()) {
  const date = chineseNewYear(now.getFullYear());
  const diff = todayNumber(now) - dayNumber(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
  return diff >= -daysBefore && diff <= daysAfter ? now.getFullYear() : null;
}
