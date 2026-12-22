// =================================================================
// LEVENSPECH — STANDAARD-INHOUD (alle config bij elkaar)
// -----------------------------------------------------------------
// content.js voegt hier de aanpassingen uit de dev-pagina (Levenspech-beheer) overheen.
// =================================================================
import { careers } from './careers.js';
import { lifeCards, lifeCardCategories } from './lifeCards.js';
import { houses } from './houses.js';
import { vehicles } from './vehicles.js';
import { money } from './money.js';
import { investments } from './investments.js';
import { gameRules } from './gameRules.js';
import { mystery } from './mystery.js';
import { duels } from './minigames.js';
import { board, spaceTypes } from './board.js';
import { playerDefaults, appearanceOptions, avatarPresets, partnerPresets, childNames, childNamesByGender } from './players.js';

export const defaultContent = {
  careers, lifeCards, houses, vehicles, money, investments, gameRules, mystery, duels,
};
export const staticContent = {
  board, spaceTypes, lifeCardCategories, playerDefaults, appearanceOptions, avatarPresets, partnerPresets, childNames, childNamesByGender,
};
