// =================================================================
// LEVENSPECH — AFBEELDINGEN EN CLOUDFLARE
// -----------------------------------------------------------------
// Alle afbeeldingen zijn OPTIONEEL. Zonder afbeelding (of als je niet
// bent ingelogd) gebruikt het spel de ingebouwde tekeningen en emoji.
//
// NAAMGEVING: elk onderdeel heeft een vaste "slot"-naam:
//     <soort>_<id>        bv. career_pilot, money_500, house_villa,
//                         card_car_repair, vehicle_minivan
// (streepjes in een id worden underscores). Het bestand in Cloudflare R2
// heet <slot>.<extensie>, bv. career_pilot.png. Upload je een bestand met
// die naam, dan wordt het automatisch gebruikt (ingelogd). Via
// de dev-pagina (Levenspech-beheer) → Afbeeldingen kun je ook een willekeurig geüpload bestand
// aan een slot koppelen.
//
// MAN / VROUW (alleen carrières en geld): het plaatje hangt af van het karakter
// dat de speler heeft gekozen (man of vrouw). De bestandsnaam begint dan met
// male_ of female_:
//     male_pilot.png      female_pilot.png          (carrière "pilot")
//     male_money_500.png  female_money_500.png      (biljet van 500)
// Volgorde per onderdeel (zie visuals.js):
//   1. Cloudflare, ingelogd:  male_/female_ (passend bij het karakter)
//   2. Cloudflare, ingelogd:  de oude naam zonder man/vrouw (career_pilot.png, money_500.png)
//   3. een bestand/link uit de inhoud (`image`, of `images: { male, female }`)
//   4. de ingebouwde tekening of emoji  (dit is ook wat je uitgelogd ziet)
//
// De Worker (cloudflare/levenspech/) bewaart de bestanden; zie
// ACTION-EXPANSION-PLAN.md §2.14 voor de installatie.
// =================================================================
export const imageConfig = {
  // Zet hier de URL van de Levenspech-Worker (zonder / aan het eind).
  // Zolang er 'YOUR-SUBDOMAIN' in staat, werkt het spel volledig met de
  // ingebouwde plaatjes en worden aanpassingen alleen in deze browser bewaard.
  workerUrl: 'https://levenspech.YOUR-SUBDOMAIN.workers.dev',

  // Toegestane bestandsnaam-extensies, in volgorde van voorkeur
  extensions: ['png', 'webp', 'jpg', 'jpeg', 'svg', 'gif'],

  // Soorten die een slot hebben (soort -> hoe de slot-naam wordt opgebouwd)
  kinds: {
    career:  { label: 'Carrières',   prefix: 'career' },
    card:    { label: 'Kaarten',     prefix: 'card' },
    house:   { label: 'Huizen',      prefix: 'house' },
    vehicle: { label: 'Voertuigen',  prefix: 'vehicle' },
    money:   { label: 'Geld',        prefix: 'money' },
  },

  // Plaatjes worden vóór het uploaden verkleind (px, langste zijde)
  maxUploadDimension: 1024,
  maxUploadBytes: 2 * 1024 * 1024,
};

const slugOf = (id) => String(id).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');

/** Slot-naam voor een soort + id, bv. slotName('card','car-repair') -> 'card_car_repair' */
export function slotName(kind, id) {
  return `${imageConfig.kinds[kind]?.prefix || kind}_${slugOf(id)}`;
}

// ---------------------------------------------------------------
// Man / vrouw
// ---------------------------------------------------------------
/** Soorten waarvan het plaatje afhangt van het gekozen karakter. */
export const GENDER_KINDS = new Set(['career', 'money']);
/** 'f' of 'm' -> voorvoegsel van de bestandsnaam */
export const GENDER_PREFIX = { m: 'male', f: 'female' };
export const GENDER_LABEL = { m: 'man', f: 'vrouw' };

/**
 * Slot voor één geslacht, bv. slotNameFor('career','pilot','f') -> 'female_pilot',
 * slotNameFor('money',500,'m') -> 'male_money_500'. Soorten zonder man/vrouw geven gewoon slotName().
 */
export function slotNameFor(kind, id, gender) {
  if (!GENDER_KINDS.has(gender ? kind : '') || !GENDER_PREFIX[gender]) return slotName(kind, id);
  return kind === 'career' ? `${GENDER_PREFIX[gender]}_${slugOf(id)}` : `${GENDER_PREFIX[gender]}_${slotName(kind, id)}`;
}

/**
 * Alle slots die een onderdeel kan gebruiken, in volgorde van voorkeur (eerste die bestaat wint).
 * Zonder `gender` (bv. in het beheer): de oude naam, daarna man, daarna vrouw.
 */
export function slotChain(kind, id, gender) {
  const legacy = slotName(kind, id);
  if (!GENDER_KINDS.has(kind)) return [legacy];
  const order = GENDER_PREFIX[gender] ? [gender] : ['m', 'f'];
  const chain = order.map((g) => slotNameFor(kind, id, g));
  if (kind === 'money') order.forEach((g) => chain.push(`${GENDER_PREFIX[g]}_${slugOf(id)}`)); // ook male_500.png is goed
  return GENDER_PREFIX[gender] ? [...chain, legacy] : [legacy, ...chain];
}
