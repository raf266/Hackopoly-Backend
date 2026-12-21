const {
  TOLL_PERCENTAGE,
  MINIMUM_TOLL,
  UNHACKABLE_DEFENSE_LEVEL,
  HACK_BASE_MS,
  HACK_TIME_CUT_MS,
  HACK_MIN_MS,
} = require("../constants/gameRules");

// Challenge difficulty for each territory number (its boardIndex)
const TERRITORY_DIFFICULTIES = {
  0: 1,
  1: 1,
  2: 2,
  3: 2,
  4: 3,
  5: 3,
  6: 3,
  7: 4,
  8: 4,
  9: 5,
  10: 4, // AI Core
  11: 1, // Git Repository
};

const MAX_DIFFICULTY = 5;

// The toll for landing on someone else's territory
function calculateToll(territoryValue) {
  return Math.max(MINIMUM_TOLL, Math.ceil(territoryValue * TOLL_PERCENTAGE));
}

// Pay or Hack: a hack is harder by the defense level, at most 5
function hackDifficulty(baseDifficulty, defenseLevel) {
  return Math.min(MAX_DIFFICULTY, (baseDifficulty || 1) + (defenseLevel || 1));
}

// ...and shorter: 2:00, minus 15 seconds per level above 1, at least 1:00
function hackDurationMs(defenseLevel) {
  const level = defenseLevel || 1;
  return Math.max(HACK_MIN_MS, HACK_BASE_MS - HACK_TIME_CUT_MS * (level - 1));
}

// Whether the player who landed gets the choice, or just pays the toll:
// not hardened, not stolen this round or the last, and they can afford the toll
function canBeHacked(room, territoryState, player, toll) {
  return (
    (territoryState.defenseLevel || 1) < UNHACKABLE_DEFENSE_LEVEL &&
    room.round > (territoryState.protectedUntilRound || 0) &&
    player.coins >= toll
  );
}

module.exports = {
  TERRITORY_DIFFICULTIES,
  calculateToll,
  hackDifficulty,
  hackDurationMs,
  canBeHacked,
};
