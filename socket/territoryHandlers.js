const Territory = require("../models/Territory");
const GameRoom = require("../models/GameRoom");

const assignChallenge = require("../utils/assignChallenge");
const checkFlagRateLimit = require("../utils/socketRateLimiter");
const verifyGameFlag = require("../utils/verifyGameFlag");

const {
  gameChannel,
  userChannel,
  emitGameState,
  isPlayerIn,
} = require("./helpers");

const {
  TOLL_PERCENTAGE,
  MINIMUM_TOLL,
} = require("../constants/gameRules");

// Challenge difficulty based on territory board position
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
};

// Calculate the toll for an owned territory
function calculateToll(territoryValue) {
  return Math.max(
    MINIMUM_TOLL,
    Math.ceil(territoryValue * TOLL_PERCENTAGE)
  );
}

// Handle a player landing on a territory
async function handleLanding(io, room, playerIndex) {
  const player = room.players[playerIndex];

  if (!player) return;

  const territoryIndex = player.position;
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

  // Case 2: Another player owns this territory
  if (territoryState.owner) {
    const ownerIndex = room.players.findIndex(
      (p) => String(p.user) === String(territoryState.owner)
    );

    if (ownerIndex === -1) return;

    const toll = calculateToll(territory.value);

    if (player.coins < toll) {
      io.to(userChannel(player.user)).emit("territory:error", {
        message: "You do not have enough coins to pay this toll.",
        requiredCoins: toll,
        availableCoins: player.coins,
      });

      return;
    }

    // Atomically transfer coins between the players
    const updatedRoom = await GameRoom.findOneAndUpdate(
      {
        _id: room._id,
        [`territories.${territoryIndex}.owner`]: territoryState.owner,
        [`players.${playerIndex}.coins`]: { $gte: toll },
      },
      {
        $inc: {
          [`players.${playerIndex}.coins`]: -toll,
          [`players.${ownerIndex}.coins`]: toll,
        },
      },
      {
        returnDocument: "after",
      }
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
    difficulty
  );

  if (!result) {
    io.to(userChannel(player.user)).emit("challenge:error", {
      message: "Unable to start the challenge. Please try again.",
    });

    return;
  }

  // Send the challenge privately to the assigned player
  io.to(userChannel(player.user)).emit("challenge:open", {
    challenge: {
      _id: result.challenge._id,
      title: result.challenge.title,
      description: result.challenge.description,
      category: result.challenge.category,
      difficulty: result.challenge.difficulty,
      hints: result.challenge.hints,
      files: result.challenge.files,
    },
    territoryIndex,
    expiresAt: result.expiresAt,
  });

  await emitGameState(io, room.code);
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
      "pendingChallenge.challengeId": challengeId,
      "pendingChallenge.player": userId,
      "pendingChallenge.territoryIndex": territoryIndex,
      "pendingChallenge.expiresAt": { $gt: now },
    },
    {
      $set: {
        [`territories.${territoryIndex}.owner`]: userId,
        pendingChallenge: {
          challengeId: null,
          player: null,
          territoryIndex: null,
          expiresAt: null,
        },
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

  // This update is atomic. Only one contender can change
  // the winner from null and finish the game.
  const updatedRoom = await GameRoom.findOneAndUpdate(
    {
      _id: room._id,
      status: "suddenDeath",
      "suddenDeath.winner": null,
      "suddenDeath.challengeId": challengeId,
      "suddenDeath.contenders": userId,
      "suddenDeath.expiresAt": { $gt: now },
    },
    {
      $set: {
        "suddenDeath.winner": userId,
        "suddenDeath.expiresAt": null,
        status: "finished",
        endedAt: now,
        winners: [userId],
      },
    },
    {
      returnDocument: "after",
    }
  );

  if (!updatedRoom) {
    // Another correct submission may have won the race,
    // or the challenge may have expired or changed.
    const latestRoom = await GameRoom.findById(room._id);

    if (
      latestRoom &&
      latestRoom.status === "finished" &&
      String(latestRoom.suddenDeath?.winner) !== "null" &&
      latestRoom.suddenDeath?.winner
    ) {
      const anotherPlayerWon =
        String(latestRoom.suddenDeath.winner) !== String(userId);

      return {
        success: false,
        correct: true,
        won: false,
        message: anotherPlayerWon
          ? "Your flag was correct, but another player submitted first and won."
          : "Your flag was correct, and you have already won.",
      };
    }

    return {
      success: false,
      correct: true,
      won: false,
      message: "Your flag was correct, but the Sudden Death challenge is no longer active.",
    };
  }

  // Announce the winner to everyone in the game
  io.to(gameChannel(updatedRoom.code)).emit("game:over", {
    winners: [userId],
    winner: userId,
    draw: false,
    reason: "suddenDeath",
  });

  await emitGameState(io, updatedRoom.code);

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
    async ({ challengeId, flag } = {}) => {
      try {
        // Get the game code from the joined socket room
        const gameCode = socket.data.code;

        // Validate submission data
        if (!gameCode || !challengeId || typeof flag !== "string") {
          socket.emit("challenge:result", {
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
          socket.emit("challenge:result", {
            challengeId,
            correct: false,
            message: "Game not found or you are not a member.",
          });

          return;
        }

        // Check the player's flag submission rate limit
        const rateLimit = checkFlagRateLimit(socket.user._id);

        if (!rateLimit.allowed) {
          socket.emit("challenge:result", {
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
          socket.emit("challenge:result", {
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

          socket.emit("challenge:result", {
            challengeId,
            correct: true,
            suddenDeath: true,
            won: winResult.won,
            message: winResult.message,
          });

          return;
        }

        // Normal challenge: capture the territory only
        // if the submitted flag is correct.
        if (result.correct) {
          const captureResult = await captureTerritory(
            io,
            room,
            socket.user._id,
            challengeId,
            result
          );

          if (!captureResult.success) {
            socket.emit("challenge:result", {
              challengeId,
              correct: false,
              message: captureResult.message,
            });

            return;
          }
        }

        // Send the result to the submitting player
        socket.emit("challenge:result", {
          challengeId,
          correct: result.correct,
          message: result.correct
            ? "Correct flag! Territory captured."
            : result.message,
        });
      } catch (error) {
        console.error("Error submitting challenge flag:", error);

        socket.emit("challenge:result", {
          challengeId,
          correct: false,
          message: "An error occurred while checking your flag.",
        });
      }
    }
  );
}

module.exports = registerTerritoryHandlers;
module.exports.handleLanding = handleLanding;
module.exports.captureTerritory = captureTerritory;
module.exports.claimSuddenDeathWin = claimSuddenDeathWin;