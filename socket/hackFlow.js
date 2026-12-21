// Pay or Hack: landing on someone else's territory lets the player pay the toll,
// or take a harder challenge to steal it (fail = pay double).
// Every result is one guarded update, so a double click or a timeout race applies once.
const GameRoom = require("../models/GameRoom");
const Territory = require("../models/Territory");
const assignChallenge = require("../utils/assignChallenge");

const {
  gameChannel,
  userChannel,
  emitGameState,
  emitChallenge,
} = require("./helpers");

const { NO_CHALLENGE, NO_DECISION, endTurnSoon } = require("./turnFlow");

const {
  DECISION_MS,
  AFTER_CHALLENGE_MS,
  HACK_PENALTY_MULTIPLIER,
  MIN_DEFENSE_LEVEL,
  HACK_DEFENSE_LOSS,
  HACK_PROTECTION_ROUNDS,
} = require("../constants/gameRules");

const {
  TERRITORY_DIFFICULTIES,
  calculateToll,
  hackDifficulty,
  hackDurationMs,
  canBeHacked,
} = require("../utils/territoryRules");

const idOf = (value) => String(value?._id ?? value ?? "");

const indexOfUser = (room, userId) =>
  room.players.findIndex((p) => idOf(p.user) === idOf(userId));

// the turn hasn't moved on since `room` was read
const sameTurn = (room) => ({
  _id: room._id,
  status: "active",
  currentTurn: room.currentTurn,
  round: room.round,
  turnRolled: true,
});

// Pay the owner the toll, or everything the player has if that's less.
// Also clears a pending decision. Returns the updated room, or null if it already changed.
async function payToll(io, room, { playerIndex, territoryIndex, toll, guard = {} }) {
  const player = room.players[playerIndex];
  const owner = room.territories[territoryIndex].owner;
  const ownerIndex = indexOfUser(room, owner);
  const amount = Math.max(0, Math.min(toll, player.coins));

  const updated = await GameRoom.findOneAndUpdate(
    {
      ...sameTurn(room),
      [`players.${playerIndex}.user`]: player.user,
      [`players.${playerIndex}.coins`]: { $gte: amount },
      [`territories.${territoryIndex}.owner`]: owner,
      ...guard,
    },
    {
      $inc: {
        [`players.${playerIndex}.coins`]: -amount,
        ...(ownerIndex !== -1 && { [`players.${ownerIndex}.coins`]: amount }),
      },
      $set: { pendingDecision: NO_DECISION },
    },
    { returnDocument: "after" }
  );

  if (!updated) return null;

  io.to(gameChannel(room.code)).emit("territory:toll", {
    payer: player.user,
    owner,
    territory: territoryIndex,
    toll: amount,
    short: amount < toll, // couldn't afford all of it
  });

  return updated;
}

// What the decision card shows
function decisionPayload(room, territory) {
  const d = room.pendingDecision;
  const state = room.territories[d.territoryIndex];
  return {
    territoryIndex: d.territoryIndex,
    territory: territory.name,
    owner: state.owner,
    toll: d.toll,
    defenseLevel: state.defenseLevel || 1,
    hackDifficulty: d.hackDifficulty,
    hackSeconds: d.hackSeconds,
    penalty: d.toll * HACK_PENALTY_MULTIPLIER,
    expiresAt: d.expiresAt,
  };
}

// Landed on someone else's territory: let the player choose, or charge the toll
// straight away when there is no choice (hardened, just stolen, or too poor).
async function landOnOwnedTerritory(io, room, playerIndex, territoryIndex, territory) {
  const player = room.players[playerIndex];
  const state = room.territories[territoryIndex];
  const toll = calculateToll(territory.value);

  if (!canBeHacked(room, state, player, toll)) {
    return payToll(io, room, { playerIndex, territoryIndex, toll });
  }

  const level = state.defenseLevel || 1;
  const expiresAt = new Date(Date.now() + DECISION_MS);

  const updated = await GameRoom.findOneAndUpdate(
    {
      ...sameTurn(room),
      "pendingDecision.player": null,
      "pendingChallenge.challengeId": null,
      [`players.${playerIndex}.user`]: player.user,
      [`territories.${territoryIndex}.owner`]: state.owner,
    },
    {
      $set: {
        pendingDecision: {
          player: player.user,
          territoryIndex,
          toll,
          expiresAt,
          hackDifficulty: hackDifficulty(TERRITORY_DIFFICULTIES[territory.boardIndex], level),
          hackSeconds: Math.round(hackDurationMs(level) / 1000) + (player.bonusTime || 0),
        },
        // the decision timer pays the toll first; this only covers a server restart
        turnEndsAt: new Date(expiresAt.getTime() + AFTER_CHALLENGE_MS),
      },
    },
    { returnDocument: "after" }
  );

  if (!updated) return null;

  io.to(userChannel(player.user)).emit("territory:decision", decisionPayload(updated, territory));
  return updated;
}

// The player chose to pay (or the decision ran out: pass the timeout guard)
async function chooseToll(io, room, userId, guard = { "pendingDecision.player": userId }) {
  const d = room.pendingDecision;
  const playerIndex = indexOfUser(room, d?.player);

  if (!d?.player || playerIndex === -1) return null;

  const updated = await payToll(io, room, {
    playerIndex,
    territoryIndex: d.territoryIndex,
    toll: d.toll,
    guard,
  });

  if (!updated) return null;

  await endTurnSoon(io, updated);
  await emitGameState(io, room.code);
  return updated;
}

// The player chose to hack: open the harder, shorter challenge
async function chooseHack(io, room, userId) {
  const d = room.pendingDecision;
  const playerIndex = indexOfUser(room, userId);

  if (!d?.player || idOf(d.player) !== idOf(userId) || playerIndex === -1) {
    return { ok: false, error: "You have nothing to decide" };
  }
  if (new Date(d.expiresAt) <= new Date()) {
    return { ok: false, error: "Too late: the toll is being paid" };
  }

  const state = room.territories[d.territoryIndex];
  const territory = await Territory.findById(state.territoryId);
  if (!territory) return { ok: false, error: "Territory not found" };

  const level = state.defenseLevel || 1;
  const player = room.players[playerIndex];

  // one update: the decision is used up and the challenge opens, so a double click hacks once
  const result = await assignChallenge(
    room,
    playerIndex,
    d.territoryIndex,
    territory.category,
    hackDifficulty(TERRITORY_DIFFICULTIES[territory.boardIndex], level),
    player.position,
    {
      kind: "hack",
      owner: state.owner,
      toll: d.toll,
      durationMs: hackDurationMs(level),
      guard: {
        "pendingDecision.player": player.user,
        [`territories.${d.territoryIndex}.owner`]: state.owner,
      },
      set: { pendingDecision: NO_DECISION },
    }
  );

  if (!result) return { ok: false, error: "Could not start the hack" };

  emitChallenge(io, player.user, {
    challenge: result.challenge,
    territoryIndex: d.territoryIndex,
    expiresAt: result.expiresAt,
    kind: "hack",
    owner: state.owner,
    defenseLevel: level,
  });

  await emitGameState(io, room.code);
  return { ok: true };
}

// A correct hack flag: the territory changes hands, loses a defense level,
// and can't be hacked back straight away. The attacker also earns the territory's
// value in coins, like capturing a free territory.
async function stealTerritory(io, room, userId, challengeId, verification) {
  const pending = room.pendingChallenge;
  const t = pending?.territoryIndex;

  if (pending?.kind !== "hack" || !Number.isInteger(t)) {
    return { success: false, message: "No hack is running." };
  }

  const state = room.territories[t];
  const level = state.defenseLevel || 1;
  const attackerIndex = indexOfUser(room, userId);
  const territory = await Territory.findById(state.territoryId);

  if (attackerIndex === -1 || !territory) {
    return { success: false, message: "The hack could not be completed." };
  }

  const reward = territory.value;

  const updated = await GameRoom.findOneAndUpdate(
    {
      _id: room._id,
      status: "active",
      currentTurn: verification.currentTurn,
      round: verification.round,
      turnRolled: true,
      "pendingChallenge.kind": "hack",
      "pendingChallenge.player": userId,
      "pendingChallenge.challengeId": challengeId,
      "pendingChallenge.expiresAt": { $gt: new Date() },
      [`territories.${t}.owner`]: pending.owner,
      [`players.${attackerIndex}.user`]: userId,
    },
    {
      $inc: { [`players.${attackerIndex}.coins`]: reward },
      $set: {
        [`territories.${t}.owner`]: userId,
        [`territories.${t}.defenseLevel`]: Math.max(MIN_DEFENSE_LEVEL, level - HACK_DEFENSE_LOSS),
        [`territories.${t}.protectedUntilRound`]: room.round + HACK_PROTECTION_ROUNDS,
        pendingChallenge: NO_CHALLENGE,
      },
    },
    { returnDocument: "after" }
  );

  if (!updated) {
    return { success: false, message: "The hack could not be completed. The game state may have changed." };
  }

  io.to(gameChannel(room.code)).emit("territory:hacked", {
    attacker: userId,
    owner: pending.owner,
    territory: t,
    defenseLevel: updated.territories[t].defenseLevel,
    reward,
  });

  await endTurnSoon(io, updated);
  await emitGameState(io, room.code);
  return { success: true, reward };
}

// A hack that ran out or was given up: pay the owner double the toll,
// or everything the attacker has if that's less. `reason`: "timeout" or "gaveUp".
async function payHackPenalty(io, room, { guard = {}, reason = "timeout" } = {}) {
  const pending = room.pendingChallenge;
  if (pending?.kind !== "hack" || !pending.challengeId) return null;

  const attackerIndex = indexOfUser(room, pending.player);
  const ownerIndex = indexOfUser(room, pending.owner);
  if (attackerIndex === -1) return null;

  const penalty = (pending.toll || 0) * HACK_PENALTY_MULTIPLIER;
  const amount = Math.max(0, Math.min(penalty, room.players[attackerIndex].coins));

  const updated = await GameRoom.findOneAndUpdate(
    {
      _id: room._id,
      status: "active",
      "pendingChallenge.kind": "hack",
      "pendingChallenge.challengeId": pending.challengeId,
      "pendingChallenge.player": pending.player,
      [`players.${attackerIndex}.coins`]: { $gte: amount },
      ...guard,
    },
    {
      $inc: {
        [`players.${attackerIndex}.coins`]: -amount,
        ...(ownerIndex !== -1 && { [`players.${ownerIndex}.coins`]: amount }),
      },
      $set: { pendingChallenge: NO_CHALLENGE },
    },
    { returnDocument: "after" }
  );

  if (!updated) return null;

  io.to(gameChannel(room.code)).emit("territory:hackFailed", {
    attacker: pending.player,
    owner: pending.owner,
    territory: pending.territoryIndex,
    penalty: amount,
    reason,
  });

  await endTurnSoon(io, updated);
  await emitGameState(io, room.code);
  return { room: updated, penalty: amount };
}

// Run by the game timer: decisions that ran out pay the toll, hacks that ran out pay the penalty.
// Runs before the turn timer, so a turn never moves on with a choice or a hack unsettled.
async function resolveExpiredHacks(io) {
  const now = new Date();

  const deciding = await GameRoom.find({
    status: "active",
    "pendingDecision.player": { $ne: null },
    "pendingDecision.expiresAt": { $lte: now },
  });

  for (const room of deciding) {
    try {
      await chooseToll(io, room, room.pendingDecision.player, {
        "pendingDecision.player": room.pendingDecision.player,
        "pendingDecision.expiresAt": { $lte: now },
      });
    } catch (err) {
      console.log(`Decision timeout failed for ${room.code}:`, err);
    }
  }

  const hacking = await GameRoom.find({
    status: "active",
    "pendingChallenge.kind": "hack",
    "pendingChallenge.challengeId": { $ne: null },
    "pendingChallenge.expiresAt": { $lte: now },
  });

  for (const room of hacking) {
    try {
      await payHackPenalty(io, room, {
        guard: { "pendingChallenge.expiresAt": { $lte: now } },
        reason: "timeout",
      });
    } catch (err) {
      console.log(`Hack timeout failed for ${room.code}:`, err);
    }
  }
}

module.exports = {
  payToll,
  landOnOwnedTerritory,
  chooseToll,
  chooseHack,
  stealTerritory,
  payHackPenalty,
  resolveExpiredHacks,
};
