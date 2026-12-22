// =================================================================
// LEVENSPECH — PERKS (voordeeltjes)
// -----------------------------------------------------------------
// Een "perk" is een klein, in data beschreven voordeel dat aan een
// carrière, huis of voertuig kan hangen:
//     perks: [ { type: 'paydayExtra', amount: 2000 } ]
// De spelregels (engine.js) tellen alle perks van een speler op, dus
// een nieuw voordeel toevoegen aan een carrière/huis/auto is alleen
// data aanpassen. Een NIEUW perk-TYPE bedenken = één regel in PERK_TYPES
// hieronder + één plek in engine.js die het gebruikt (zoek op het type).
//
//   paydayExtra      { amount, source? }  extra geld bij elke salarisuitbetaling (source = optioneel, bv. 'sponsoren')
//   cardIncomeBoost  { pct }     % extra bij geld dat je van kaarten/gebeurtenissen WINT
//   expenseDiscount  { pct }     % korting op onverwachte kosten (kaarten, gebeurtenissen, vakjes)
//   houseDiscount    { pct }     % korting bij het kopen van een huis
//   vehicleDiscount  { pct }     % korting bij het kopen van een voertuig
//   retirementBonus  { amount }  extra geld bij pensioen
//   familyBonus      { amount }  cadeautje bij elk kind dat geboren wordt
//   finalBonus       { amount }  telt mee bij het eindvermogen
// =================================================================

const eur = (n) => `€\u00A0${Math.round(n).toLocaleString('nl-NL')}`;

export const PERK_TYPES = {
  paydayExtra:     { label: (p) => (p.source ? `+${eur(p.amount)} van ${p.source} bij elke uitbetaling` : `+${eur(p.amount)} extra bij elke uitbetaling`),        fields: ['amount'] },
  cardIncomeBoost: { label: (p) => `+${p.pct}% op gewonnen geld uit kaarten`,             fields: ['pct'] },
  expenseDiscount: { label: (p) => `${p.pct}% korting op onverwachte kosten`,             fields: ['pct'] },
  houseDiscount:   { label: (p) => `${p.pct}% korting op een huis`,                       fields: ['pct'] },
  vehicleDiscount: { label: (p) => `${p.pct}% korting op een voertuig`,                   fields: ['pct'] },
  retirementBonus: { label: (p) => `+${eur(p.amount)} bij pensioen`,                      fields: ['amount'] },
  familyBonus:     { label: (p) => `+${eur(p.amount)} bij elk kind`,                      fields: ['amount'] },
  finalBonus:      { label: (p) => `+${eur(p.amount)} bij het eindvermogen`,              fields: ['amount'] },
};

/** Leesbare tekst voor één perk (onbekend type = leeg, zodat oude data nooit crasht). */
export function describePerk(perk) {
  const t = perk && PERK_TYPES[perk.type];
  return t ? t.label(perk) : '';
}

/** Alleen geldige perks (bekend type, getal groter dan 0). */
export function cleanPerks(perks) {
  return (Array.isArray(perks) ? perks : []).filter((p) => {
    const t = p && PERK_TYPES[p.type];
    return t && t.fields.every((f) => Number.isFinite(Number(p[f])) && Number(p[f]) > 0);
  }).map((p) => ({ ...p, ...Object.fromEntries(PERK_TYPES[p.type].fields.map((f) => [f, Number(p[f])])) }));
}

/** Som van één getalveld over alle perks van één type. */
export function sumPerks(perks, type, field) {
  return (perks || []).filter((p) => p.type === type).reduce((n, p) => n + (Number(p[field]) || 0), 0);
}
