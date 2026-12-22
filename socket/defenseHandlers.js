
const GameRoom = require("../models/GameRoom");

const {
  gameChannel,
  emitGameState,
  isPlayerIn,
} = require("./helpers");

const {
  MAX_DEFENSE_LEVEL,
  UPGRADE_COST_PER_LEVEL,
} = require("../constants/gameRules");

const { newTurnDeadline } = require("./turnFlow");

// Register defense upgrade socket events
function registerDefenseHandlers(io, socket) {
  socket.on(
    "territory:upgrade",
    async ({ territoryIndex } = {}, callback) => {
      try {
        // The player must join a game first
        const code = socket.data.code;

        if (!code) {
          return callback?.({
            ok: false,
            error: "Join a game first.",
          });
        }

        // Find the game room
        const room = await GameRoom.findOne({ code });

        if (!room) {
          return callback?.({
            ok: false,
            error: "Game room not found.",
          });
        }

        // Verify that the player belongs to this room
        if (!isPlayerIn(room, socket.user._id)) {
          return callback?.({
            ok: false,
            error: "You are not a member of this game.",
          });
        }

        // The game must be active
        if (room.status !== "active") {
          return callback?.({
            ok: false,
            error: "The game is not running.",
          });
        }

        // Find the requesting player
        const playerIndex = room.players.findIndex(
          (player) =>
            String(player.user._id || player.user) ===
            String(socket.user._id)
        );

        const player = room.players[playerIndex];

        // Upgrades are allowed only during the player's turn
        if (player.turnOrder !== room.currentTurn) {
          return callback?.({
            ok: false,
            error: "You can only upgrade during your turn.",
          });
        }

        // Validate the territory index
        if (
          !Number.isInteger(territoryIndex) ||
          territoryIndex < 0 ||
          territoryIndex >= room.territories.length
        ) {
          return callback?.({
            ok: false,
            error: "Invalid territory.",
          });
        }

        const territoryState = room.territories[territoryIndex];

        // Only the owner can upgrade a territory
        if (
          !territoryState.owner ||
          String(territoryState.owner) !== String(socket.user._id)
        ) {
          return callback?.({
            ok: false,
            error: "You can only upgrade territories you own.",
          });
        }

        // Check the maximum defense level
        if (territoryState.defenseLevel >= MAX_DEFENSE_LEVEL) {
          return callback?.({
            ok: false,
            error: "This territory already has maximum defense.",
          });
        }

        // Check whether the player can afford the upgrade
        if (player.coins < UPGRADE_COST_PER_LEVEL) {
          return callback?.({
            ok: false,
            error: "You do not have enough coins.",
            requiredCoins: UPGRADE_COST_PER_LEVEL,
            availableCoins: player.coins,
          });
        }

        // Before the roll, an upgrade restarts the roll timer, so upgrading never
        // eats into the time to roll. Once the dice are rolled the deadline belongs
        // to the landing or the challenge, so it is left alone.
        const restartTimer = !room.turnRolled;

        // Atomically deduct coins and increase defense level
        const updatedRoom = await GameRoom.findOneAndUpdate(
          {
            _id: room._id,
            status: "active",
            currentTurn: room.currentTurn,
            turnRolled: room.turnRolled,
            [`players.${playerIndex}.user`]: socket.user._id,
            [`players.${playerIndex}.coins`]: {
              $gte: UPGRADE_COST_PER_LEVEL,
            },
            [`territories.${territoryIndex}.owner`]: socket.user._id,
            [`territories.${territoryIndex}.defenseLevel`]:
              territoryState.defenseLevel,
          },
          {
            $inc: {
              [`players.${playerIndex}.coins`]:
                -UPGRADE_COST_PER_LEVEL,
              [`territories.${territoryIndex}.defenseLevel`]: 1,
            },
            ...(restartTimer && { $set: { turnEndsAt: newTurnDeadline() } }),
          },
          {
            returnDocument: "after",
          }
        );

        if (!updatedRoom) {
          return callback?.({
            ok: false,
            error: "Upgrade failed. Please refresh the game and try again.",
          });
        }

        const updatedPlayer = updatedRoom.players[playerIndex];
        const updatedTerritory =
          updatedRoom.territories[territoryIndex];

        // Notify everyone in the game
        io.to(gameChannel(room.code)).emit("territory:upgraded", {
          userId: socket.user._id,
          territoryIndex,
          defenseLevel: updatedTerritory.defenseLevel,
          coins: updatedPlayer.coins,
        });

        // Broadcast the latest game state
        await emitGameState(io, room.code);

        callback?.({
          ok: true,
          message: "Territory defense upgraded successfully!",
          defenseLevel: updatedTerritory.defenseLevel,
          coins: updatedPlayer.coins,
        });
      } catch (error) {
        console.error("Defense upgrade error:", error);

        callback?.({
          ok: false,
          error: "Could not upgrade territory defense.",
        });
      }
    }
  );
}

module.exports = registerDefenseHandlers;
