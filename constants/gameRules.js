
const STARTING_COINS = 500;

const TOTAL_TERRITORIES = 12;
const MAX_ROUNDS = 10;

const MIN_DEFENSE_LEVEL = 1;
const MAX_DEFENSE_LEVEL = 5;
const DEFENSE_VALUE_PER_LEVEL = 100; // the same as UPGRADE_COST_PER_LEVEL, so an upgrade keeps your score level
const UPGRADE_COST_PER_LEVEL = 100;

// The board: 16 squares, clockwise from Start. Corners are Start, Quarantine,
// a Security Alert and Breach!; the 12 territories go round between them, cheapest
// first, so the values climb toward Headquarters. `territory` is the territory number
// (its boardIndex in the seed, 0-11), not the square. Must match BOARD_LAYOUT in the frontend.
const BOARD_LAYOUT = [
  { type: "start" }, // 0: +START_BONUS every time you pass it
  { type: "territory", territory: 11 }, // 1 Git Repository: the cheapest
  { type: "territory", territory: 0 }, // 2 Email Server
  { type: "territory", territory: 1 }, // 3 Web Server
  { type: "quarantine" }, // 4 just visiting
  { type: "territory", territory: 2 }, // 5 Workstation
  { type: "territory", territory: 3 }, // 6 Database
  { type: "territory", territory: 4 }, // 7 Dark Market
  { type: "event" }, // 8 Security Alert: a random event
  { type: "territory", territory: 5 }, // 9 Firewall
  { type: "territory", territory: 6 }, // 10 Cloud Server
  { type: "territory", territory: 7 }, // 11 Security Operations Center
  { type: "goToQuarantine" }, // 12 Breach!: straight to Quarantine, miss a turn
  { type: "territory", territory: 8 }, // 13 Data Center
  { type: "territory", territory: 10 }, // 14 AI Core
  { type: "territory", territory: 9 }, // 15 Headquarters: the priciest, last before Start
];
const BOARD_SIZE = BOARD_LAYOUT.length;
const QUARANTINE_SQUARE = BOARD_LAYOUT.findIndex((s) => s.type === "quarantine");
// Coins for passing (or landing on) Start by rolling
const START_BONUS = 100;

const TOLL_PERCENTAGE = 0.2;
const MINIMUM_TOLL = 50;

const TIE_BREAK_RULES = [
  "highestAssetValue",
  "mostRemainingCoins",
  "sharedWin",
];

// How long a player has to roll
const TURN_MS = 30 * 1000;
// The turn ends on its own once the player is done (landed, solved the flag, gave up):
// this pause lets everyone see what happened before the next player goes
const AUTO_END_MS = 2500;
// after a Security Alert the card is drawn and read on screen, so wait longer
const ALERT_CARD_MS = 4500;
// A challenge that runs out ends the turn this long after
const AFTER_CHALLENGE_MS = AUTO_END_MS;

// Pay or Hack: landing on someone else's territory lets you pay the toll or try to steal it.
// How long the player has to choose (then the toll is paid for them)
const DECISION_MS = 20 * 1000;
// A failed hack costs this many tolls
const HACK_PENALTY_MULTIPLIER = 2;
// Hack time: 2 minutes, minus this per defense level above 1, never under HACK_MIN_MS
const HACK_BASE_MS = 2 * 60 * 1000;
const HACK_TIME_CUT_MS = 15 * 1000;
const HACK_MIN_MS = 60 * 1000;
// At this defense level a territory can't be hacked: toll only
const UNHACKABLE_DEFENSE_LEVEL = MAX_DEFENSE_LEVEL;
// After a hack: the defense drops this much, and it can't be hacked back for this many rounds
const HACK_DEFENSE_LOSS = 1;
const HACK_PROTECTION_ROUNDS = 1;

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
  BOARD_LAYOUT,
  BOARD_SIZE,
  QUARANTINE_SQUARE,
  START_BONUS,
  TOLL_PERCENTAGE,
  MINIMUM_TOLL,
  TIE_BREAK_RULES,
  TURN_MS,
  AUTO_END_MS,
  ALERT_CARD_MS,
  AFTER_CHALLENGE_MS,
  DECISION_MS,
  HACK_PENALTY_MULTIPLIER,
  HACK_BASE_MS,
  HACK_TIME_CUT_MS,
  HACK_MIN_MS,
  UNHACKABLE_DEFENSE_LEVEL,
  HACK_DEFENSE_LOSS,
  HACK_PROTECTION_ROUNDS,
  SUDDEN_DEATH_MS,
  EMPTY_ROOM_MS,
  FINISHED_ROOM_MS,
  XP_REWARDS,
};
