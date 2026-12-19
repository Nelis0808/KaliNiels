// =================================================================
// LEVENSPECH — BELEGGINGEN (financiële keuzes op het vakje 📈)
// -----------------------------------------------------------------
//   id, name, emoji, description
//   cost     wat je inlegt (wordt direct betaald; kan alleen als je genoeg geld hebt)
//   value    vaste waarde die de belegging telt in het eindvermogen (bv. 110000 = 10% rente)
//   wheel    in plaats van `value`: draai aan het rad, de uitkomst bepaalt de waarde:
//            [{ from, to, multiplier }]  waarde = cost × multiplier
// =================================================================
export const investments = [
  { id: 'savings', name: 'Spaarrekening', emoji: '🏦', cost: 100000, value: 110000,
    description: 'Saai maar veilig: je krijgt er 10% bij.' },
  { id: 'stocks', name: 'Aandelen', emoji: '📈', cost: 100000,
    description: 'Draai aan het rad: 1-3 verlies, 4-7 winst, 8-10 jackpot.',
    wheel: [{ from: 1, to: 3, multiplier: 0.5 }, { from: 4, to: 7, multiplier: 1.3 }, { from: 8, to: 10, multiplier: 2.2 }] },
  { id: 'crypto', name: 'Cryptomunt', emoji: '🪙', cost: 50000,
    description: 'Hoog risico: bijna altijd weg, maar soms ineens tien keer zoveel.',
    wheel: [{ from: 1, to: 8, multiplier: 0 }, { from: 9, to: 10, multiplier: 10 }] },
];
