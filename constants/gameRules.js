
const STARTING_COINS = 500;

const TOTAL_TERRITORIES = 10;
const MAX_ROUNDS = 10;

const MIN_DEFENSE_LEVEL = 1;
const MAX_DEFENSE_LEVEL = 5;
const DEFENSE_VALUE_PER_LEVEL = 50;
const UPGRADE_COST_PER_LEVEL = 100;

const TOLL_PERCENTAGE = 0.2;
const MINIMUM_TOLL = 50;

const TIE_BREAK_RULES = [
  "highestAssetValue",
  "mostRemainingCoins",
  "sharedWin",
];

// How long a player has to roll, and then to end the turn
const TURN_MS = 60 * 1000;
// Extra time to end the turn after a challenge runs out
const AFTER_CHALLENGE_MS = 30 * 1000;

// How long each Sudden Death challenge stays open
const SUDDEN_DEATH_MS = 2 * 60 * 1000;

// Waiting and active rooms are deleted after being empty this long
const EMPTY_ROOM_MS = 30 * 60 * 1000;
// Finished games are kept this long
const FINISHED_ROOM_MS = 7 * 24 * 60 * 60 * 1000;

const XP_REWARDS = {
  game: 50, // finishing a game
  win: 100,
  solve: 25, // each challenge solved in the game
};

module.exports = {
  STARTING_COINS,
  TOTAL_TERRITORIES,
  MAX_ROUNDS,
  MIN_DEFENSE_LEVEL,
  MAX_DEFENSE_LEVEL,
  DEFENSE_VALUE_PER_LEVEL,
  UPGRADE_COST_PER_LEVEL,
  TOLL_PERCENTAGE,
  MINIMUM_TOLL,
  TIE_BREAK_RULES,
  TURN_MS,
  AFTER_CHALLENGE_MS,
  SUDDEN_DEATH_MS,
  EMPTY_ROOM_MS,
  FINISHED_ROOM_MS,
  XP_REWARDS,
};
