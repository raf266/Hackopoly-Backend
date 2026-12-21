const Territory = require("../models/Territory");
const GameRoom = require("../models/GameRoom");
const Challenge = require("../models/Challenge");

const assignChallenge = require("../utils/assignChallenge");
const checkFlagRateLimit = require("../utils/socketRateLimiter");
const verifyGameFlag = require("../utils/verifyGameFlag");

const {
  userChannel,
  emitGameState,
  emitChallenge,
  isPlayerIn,
  gameChannel,
} = require("./helpers");

const { BOARD_LAYOUT } = require("../constants/gameRules");
const { triggerSecurityEvent, sendToQuarantine } = require("./specialSquares");
const { NO_CHALLENGE, endTurnSoon, finishGame } = require("./turnFlow");
// the difficulty table and the toll live in utils/territoryRules.js (shared with Pay or Hack)
const { TERRITORY_DIFFICULTIES } = require("../utils/territoryRules");
const {
  landOnOwnedTerritory,
  chooseToll,
  chooseHack,
  stealTerritory,
  payHackPenalty,
} = require("./hackFlow");

// Send a returning player their open challenge again
async function resendChallenge(io, room, userId) {
  const pending = room.pendingChallenge;

  if (
    room.status !== "active" ||
    !pending?.challengeId ||
    String(pending.player) !== String(userId) ||
    pending.expiresAt <= new Date()
  ) {
    return;
  }

  const challenge = await Challenge.findById(pending.challengeId);

  if (!challenge) return;

  emitChallenge(io, userId, {
    challenge,
    territoryIndex: pending.territoryIndex,
    expiresAt: pending.expiresAt,
    kind: pending.kind || "capture",
    owner: pending.owner,
    defenseLevel: room.territories[pending.territoryIndex]?.defenseLevel ?? null,
  });
}

// Handle a player landing on a square
async function handleLanding(io, room, playerIndex) {
  const player = room.players[playerIndex];

  if (!player) return;

  // What is on this square: a territory, a Security Alert, Breach!, Start or Quarantine
  const square = BOARD_LAYOUT[player.position];

  if (!square) return;

  if (square.type === "event") {
    await triggerSecurityEvent(io, room, playerIndex);
    return;
  }

  if (square.type === "goToQuarantine") {
    await sendToQuarantine(io, room, playerIndex);
    return;
  }

  // Start and Quarantine ("just visiting"): nothing happens
  if (square.type !== "territory") return;

  // the square number and the territory number are different now
  const territoryIndex = square.territory;
  const territoryState = room.territories[territoryIndex];

  if (!territoryState) return;

  const territory = await Territory.findById(
    territoryState.territoryId
  );

  if (!territory) return;

  // Case 1: The player owns this territory
  if (
    territoryState.owner &&
    String(territoryState.owner) === String(player.user)
  ) {
    return;
  }

  // Case 2: Another player owns this territory: Pay or Hack (socket/hackFlow.js).
  // The player chooses, or pays the toll straight away when a hack isn't possible.
  if (territoryState.owner) {
    const updatedRoom = await landOnOwnedTerritory(
      io,
      room,
      playerIndex,
      territoryIndex,
      territory
    );

    if (!updatedRoom) {
      io.to(userChannel(player.user)).emit("territory:error", {
        message: "Unable to process the toll. Please try again.",
      });

      return;
    }

    await emitGameState(io, updatedRoom.code);
    return;
  }

  // Case 3: The territory is free
  if (room.pendingChallenge?.challengeId) return;

  const difficulty = TERRITORY_DIFFICULTIES[territory.boardIndex];

  if (!difficulty) return;

  const result = await assignChallenge(
    room,
    playerIndex,
    territoryIndex,
    territory.category,
    difficulty,
    player.position
  );

  if (!result) {
    io.to(userChannel(player.user)).emit("challenge:error", {
      message: "Unable to start the challenge. Please try again.",
    });

    return;
  }

  emitChallenge(io, player.user, {
    challenge: result.challenge,
    territoryIndex,
    expiresAt: result.expiresAt,
  });

  await emitGameState(io, room.code);
}

// One try: a wrong flag on a free territory closes the challenge with no capture
async function failChallenge(io, room, userId, challengeId) {
  const updated = await GameRoom.findOneAndUpdate(
    {
      _id: room._id,
      status: "active",
      "pendingChallenge.player": userId,
      "pendingChallenge.challengeId": challengeId,
      "pendingChallenge.kind": { $ne: "hack" },
    },
    { $set: { pendingChallenge: NO_CHALLENGE } },
    { returnDocument: "after" }
  );

  if (!updated) return false;

  io.to(gameChannel(room.code)).emit("challenge:failed", {
    userId,
    territory: room.pendingChallenge.territoryIndex,
  });

  await endTurnSoon(io, updated);
  await emitGameState(io, room.code);
  return true;
}

// Capture a territory after a correct normal challenge submission
async function captureTerritory(
  io,
  room,
  userId,
  challengeId,
  verificationResult
) {
  if (!verificationResult?.valid || !verificationResult.correct) {
    return {
      success: false,
      message: "The flag has not been verified as correct.",
    };
  }

  const territoryIndex = verificationResult.territoryIndex;

  if (
    !Number.isInteger(territoryIndex) ||
    territoryIndex < 0 ||
    territoryIndex >= room.territories.length
  ) {
    return {
      success: false,
      message: "Invalid territory.",
    };
  }

  const playerIndex = room.players.findIndex(
    (player) => String(player.user) === String(userId)
  );

  if (playerIndex === -1) {
    return {
      success: false,
      message: "Player not found in this game.",
    };
  }

  const territoryState = room.territories[territoryIndex];

  const territory = await Territory.findById(
    territoryState.territoryId
  );

  if (!territory) {
    return {
      success: false,
      message: "Territory not found.",
    };
  }

  const now = new Date();

  // Atomically capture the territory, award coins,
  // and clear the pending challenge
  const updatedRoom = await GameRoom.findOneAndUpdate(
    {
      _id: room._id,
      status: "active",
      currentTurn: verificationResult.currentTurn,
      round: verificationResult.round,
      turnRolled: true,
      [`players.${playerIndex}.user`]: userId,
      [`territories.${territoryIndex}.owner`]: null,
      "pendingChallenge.kind": { $ne: "hack" },
      "pendingChallenge.challengeId": challengeId,
      "pendingChallenge.player": userId,
      "pendingChallenge.territoryIndex": territoryIndex,
      "pendingChallenge.expiresAt": { $gt: now },
    },
    {
      $set: {
        [`territories.${territoryIndex}.owner`]: userId,
        pendingChallenge: NO_CHALLENGE,
      },
      $inc: {
        [`players.${playerIndex}.coins`]: territory.value,
      },
    },
    {
      returnDocument: "after",
    }
  );

  if (!updatedRoom) {
    return {
      success: false,
      message: "Territory capture failed. The game state may have changed.",
    };
  }

  // solving the flag is the end of the turn
  await endTurnSoon(io, updatedRoom);
  await emitGameState(io, updatedRoom.code);

  return {
    success: true,
    territory,
    reward: territory.value,
  };
}

// Award the Sudden Death win to the first player
// whose correct submission is successfully saved.

async function claimSuddenDeathWin(
  io,
  room,
  userId,
  challengeId
) {
  const now = new Date();

  // Atomically claim the win so only one eligible player can win.
  const claimedRoom = await GameRoom.findOneAndUpdate(
    {
      _id: room._id,
      status: "suddenDeath",
      "suddenDeath.active": true,
      "suddenDeath.winner": null,
      "suddenDeath.challengeId": challengeId,
      "suddenDeath.eligiblePlayers": userId,
      "suddenDeath.expiresAt": { $gt: now },
    },
    {
      $set: {
        "suddenDeath.winner": userId,
      },
    },
    {
      returnDocument: "after",
    }
  );

  if (!claimedRoom) {
    const latestRoom = await GameRoom.findById(room._id);

    const winner = latestRoom?.suddenDeath?.winner;

    return {
      success: false,
      correct: true,
      won: false,
      message: winner && String(winner) !== String(userId)
        ? "Your flag was correct, but another player submitted first and won."
        : "Your flag was correct, but the Sudden Death challenge is no longer active.",
    };
  }

  // Use the shared game-ending flow to update statistics and announce the winner.
  const finishedRoom = await finishGame(
    io,
    claimedRoom,
    "suddenDeath",
    {
      winners: [userId],
      guard: {
        "suddenDeath.winner": userId,
        "suddenDeath.challengeId": challengeId,
      },
    }
  );

  if (!finishedRoom) {
    return {
      success: false,
      correct: true,
      won: false,
      message: "Your flag was correct, but the game could not be finalized.",
    };
  }

  return {
    success: true,
    correct: true,
    won: true,
    message: "Correct flag! You won Sudden Death and the game!",
  };
}


// Register territory-related socket events
function registerTerritoryHandlers(io, socket) {
  socket.on(
    "challenge:submit",
    async ({ challengeId, flag } = {}, callback) => {
      // Answer the submitting player both ways: the challenge:result event and the callback.
      // ok is false only when the flag could not be checked; a wrong flag is ok with correct: false.
      const reply = (result, ok = false) => {
        socket.emit("challenge:result", result);
        callback?.({ ok, ...result, error: ok ? undefined : result.message });
      };

      try {
        // Get the game code from the joined socket room
        const gameCode = socket.data.code;

        // Validate submission data
        if (!gameCode || !challengeId || typeof flag !== "string") {
          reply({
            challengeId,
            correct: false,
            message: "Active game room, challenge ID, and flag are required.",
          });

          return;
        }

        // Find the game room
        const room = await GameRoom.findOne({
          code: String(gameCode).toUpperCase(),
        });

        // Confirm that the authenticated player belongs to this room
        if (!room || !isPlayerIn(room, socket.user._id)) {
          reply({
            challengeId,
            correct: false,
            message: "Game not found or you are not a member.",
          });

          return;
        }

        // Check the player's flag submission rate limit
        const rateLimit = checkFlagRateLimit(socket.user._id);

        if (!rateLimit.allowed) {
          reply({
            challengeId,
            correct: false,
            status: rateLimit.status,
            message: rateLimit.message,
            retryAfter: rateLimit.retryAfter,
          });

          return;
        }

        // Verify the flag and record the submission
        const result = await verifyGameFlag(
          room._id,
          socket.user._id,
          challengeId,
          flag
        );
        if (!result.valid) {
          reply({
            challengeId,
            correct: false,
            status: result.status,
            message: result.message,
          });

          return;
        }

        // Handle a correct Sudden Death submission separately.
        // It must not capture a territory.
        if (result.suddenDeath && result.correct) {
          const winResult = await claimSuddenDeathWin(
            io,
            room,
            socket.user._id,
            challengeId
          );

          // reply answers the callback too, so the pop-up doesn't hang on "Validating..."
          reply({
            challengeId,
            correct: winResult.won,
            suddenDeath: true,
            won: winResult.won,
            message: winResult.message,
          }, true);

          return;
        }

        // One try: a wrong Sudden Death flag leaves the others racing.
        if (result.suddenDeath) {
          reply({
            challengeId,
            correct: false,
            suddenDeath: true,
            message: "Wrong flag. That was your one try.",
          }, true);

          return;
        }

        // One try: a wrong hack flag fails the hack and pays the penalty.
        if (!result.correct && room.pendingChallenge?.kind === "hack") {
          const failed = await payHackPenalty(io, room, {
            guard: {
              "pendingChallenge.player": socket.user._id,
              "pendingChallenge.challengeId": challengeId,
            },
            reason: "wrongFlag",
          });

          reply({
            challengeId,
            correct: false,
            hack: true,
            message: failed
              ? `Wrong flag. Hack failed: you paid ${failed.penalty} coins.`
              : "This hack is already over.",
          }, Boolean(failed));

          return;
        }

        // One try: a wrong flag on a free territory ends the challenge, no capture.
        if (!result.correct) {
          const failed = await failChallenge(io, room, socket.user._id, challengeId);

          reply({
            challengeId,
            correct: false,
            message: failed
              ? "Wrong flag. Challenge failed: no capture this time."
              : "This challenge is already over.",
          }, failed);

          return;
        }

        // Pay or Hack: a correct hack flag steals the territory.
        if (room.pendingChallenge?.kind === "hack") {
          const stolen = await stealTerritory(
            io,
            room,
            socket.user._id,
            challengeId,
            result
          );

          reply({
            challengeId,
            correct: stolen.success,
            hack: true,
            reward: stolen.reward,
            message: stolen.success
              ? `Hacked! The territory is yours, plus ${stolen.reward} coins.`
              : stolen.message,
          }, stolen.success);

          return;
        }

        // Normal challenge: the flag is correct, capture the territory.
        const captureResult = await captureTerritory(
          io,
          room,
          socket.user._id,
          challengeId,
          result
        );

        if (!captureResult.success) {
          reply({
            challengeId,
            correct: false,
            message: captureResult.message,
          });

          return;
        }

        reply({
          challengeId,
          correct: true,
          message: "Correct flag! Territory captured.",
        }, true);
      } catch (error) {
        console.error("Error submitting challenge flag:", error);

        reply({
          challengeId,
          correct: false,
          message: "An error occurred while checking your flag.",
        });
      }
    }
  );

  // Pay or Hack: the player who landed on someone else's territory chooses.
  // Both clear the decision in the same update, so only one choice is applied.
  async function loadDecision(callback) {
    const code = socket.data.code;
    const room = code && (await GameRoom.findOne({ code }));

    if (!room || !isPlayerIn(room, socket.user._id)) {
      callback?.({ ok: false, error: "Game not found or you are not a member." });
      return null;
    }
    if (String(room.pendingDecision?.player) !== String(socket.user._id)) {
      callback?.({ ok: false, error: "You have nothing to decide." });
      return null;
    }
    return room;
  }

  socket.on("territory:payToll", async (_data, callback) => {
    try {
      const room = await loadDecision(callback);
      if (!room) return;

      const updated = await chooseToll(io, room, socket.user._id);
      callback?.(updated ? { ok: true } : { ok: false, error: "Already decided." });
    } catch (error) {
      console.error("Error paying the toll:", error);
      callback?.({ ok: false, error: "Could not pay the toll." });
    }
  });

  socket.on("territory:hack", async (_data, callback) => {
    try {
      const room = await loadDecision(callback);
      if (!room) return;

      callback?.(await chooseHack(io, room, socket.user._id));
    } catch (error) {
      console.error("Error starting the hack:", error);
      callback?.({ ok: false, error: "Could not start the hack." });
    }
  });
}

module.exports = registerTerritoryHandlers;
module.exports.handleLanding = handleLanding;
module.exports.resendChallenge = resendChallenge;
module.exports.captureTerritory = captureTerritory;
module.exports.claimSuddenDeathWin = claimSuddenDeathWin;