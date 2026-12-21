const crypto = require("crypto");
const mongoose = require("mongoose");

// the board tokens a player can stand as; must match TOKEN_KEYS in the frontend
const TOKENS = ["lock", "horse", "worm", "hook", "usb", "router", "key", "bot"];

const playerStateSchema = new mongoose.Schema({
    user: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true,
    },
    turnOrder: {
        type: Number,
        required: true,
    },
    token: {
        type: String,
        enum: [...TOKENS, null],
        default: null, // null = use the token for this seat
    },
    coins: {
        type: Number,
        default: 500,
        min: 0,
    },
    cards: {
        type: [String],
        default: [],
    },
    position: {
        type: Number,
        default: 0,
    },
    skipNextTurn: {
        type: Boolean,
        default: false,
    },
    // Insider Tip card: seconds added to this player's next challenge
    bonusTime: {
        type: Number,
        default: 0,
    },
    finalScore: {
        type: Number,
        default: 0,
    },
});

const territoryStateSchema = new mongoose.Schema({
    territoryId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Territory",
        required: true,
    },
    owner: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        default: null, // null = nobody owns it yet
    },
    // Ransomware card: frozen until the owner solves a recovery puzzle
    frozen: {
        type: Boolean,
        default: false,
    },
    defenseLevel: {
        type: Number,
        default: 1,
        min: 1,
        max: 5,
    },
    protectedUntilRound: {
        type: Number,
        default: 0,
    },
});

const gameRoomSchema = new mongoose.Schema(
  {
    host: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    code: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
    },
    status: {
      type: String,
      // suddenDeath: the last round ended in a tie; the tied players race to solve a challenge.
      enum: ["waiting", "active", "suddenDeath", "finished"],
      default: "waiting",
    },
    currentTurn: {
      type: Number,
      default: 0,
    },
    turnRolled: {
      type: Boolean,
      default: false,
    },
    lastRoll: {
      type: Number,
      default: null,
    },
    // When the current turn times out (null = not playing)
    turnEndsAt: {
      type: Date,
      default: null,
    },
    // Since when nobody has been connected to the room (null = someone is)
    emptySince: {
      type: Date,
      default: null,
    },
    // The challenge currently open for a player (set on landing, read on flag submit).
    // All fields null = no open challenge.
    pendingChallenge: {
      challengeId: { type: mongoose.Schema.Types.ObjectId, ref: "Challenge", default: null },
      player: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
      territoryIndex: { type: Number, default: null },
      expiresAt: { type: Date, default: null },
      // capture: a free territory. hack: stealing someone else's (Pay or Hack)
      kind: { type: String, enum: ["capture", "hack"], default: "capture" },
      owner: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null }, // who is being hacked
      toll: { type: Number, default: null }, // the normal toll, for the failed-hack penalty
    },
    // Pay or Hack: the player who landed on someone else's territory is choosing.
    // All fields null = nobody is deciding.
    pendingDecision: {
      player: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
      territoryIndex: { type: Number, default: null },
      toll: { type: Number, default: null },
      expiresAt: { type: Date, default: null },
      // what a hack would be, so the card can show it (also after a refresh)
      hackDifficulty: { type: Number, default: null },
      hackSeconds: { type: Number, default: null },
    },
    assignedChallengeIds: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: "Challenge",
    }],
    round: {
      type: Number,
      default: 1,
    },
    maxRounds: {
      type: Number,
      default: 10,
      min: [5, "maxRounds must be at least 5"],
      max: [20, "maxRounds can be at most 20"],
    },
    flagSeed: {
      type: String,
      select: false,
      default: () => crypto.randomBytes(16).toString("hex"),
    },
    players: {
      type: [playerStateSchema],
      validate: {
        validator: (players) => players.length <= 6,
        message: "A room can have at most 6 players",
      },
    },
    territories: [territoryStateSchema],
    eventLog: [
      {
        eventCode: {
          type: String,
          required: true,
        },
        player: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "User",
        },
        round: {
          type: Number,
          required: true,
        },
      },
    ],
    winners: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
      },
    ],
    // Sudden Death tie-breaker state
    decidedBy: {
      type: String,
      enum: ["score", "coins", "suddenDeath", "draw", null],
      default: null,
    },
    suddenDeath: {
      active: { type: Boolean, default: false },
      contenders: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
      eligiblePlayers: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
      challengeId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Challenge",
        default: null,
      },
      expiresAt: { type: Date, default: null },
      winner: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
      startedAt: { type: Date, default: null },
      attempt: { type: Number, default: 0 },
      usedChallengeIds: [{ type: mongoose.Schema.Types.ObjectId, ref: "Challenge" }],
    },
    startedAt: {
      type: Date,
    },
    endedAt: {
      type: Date,
    },
    description: {
      type: String,
      default: "",
    },
    name: {
      type: String,
      default: "",
    },
  },
  { timestamps: true },
);

const GameRoom = mongoose.model("GameRoom", gameRoomSchema);

// the token a player shows: their pick, or the one for their seat
function tokenOf(player) {
  return player.token || TOKENS[player.turnOrder % TOKENS.length];
}

// first token nobody in the room is showing
function freeToken(players) {
  const used = players.map(tokenOf);
  return TOKENS.find((t) => !used.includes(t)) || null;
}

module.exports = GameRoom;
module.exports.TOKENS = TOKENS;
module.exports.tokenOf = tokenOf;
module.exports.freeToken = freeToken;
