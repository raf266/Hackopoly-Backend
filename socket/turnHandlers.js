
const GameRoom = require("../models/GameRoom");
const Territory = require("../models/Territory");

const {
    BOARD_SIZE,
    BOARD_LAYOUT,
    START_BONUS,
    ALERT_CARD_MS,
} = require("../constants/gameRules");

const {
    gameChannel,
    userChannel,
    emitGameState,
    isPlayerIn,
} = require("./helpers");

const { handleLanding } = require("./territoryHandlers");
const { payHackPenalty } = require("./hackFlow");

const {
    NO_CHALLENGE,
    newTurnDeadline,
    advanceTurn,
    endTurnSoon,
} = require("./turnFlow");

const MIN_PLAYERS = 2;
const DICE_SIDES = 6;

function currentPlayerIndex(room) {
    return room.players.findIndex(
        (p) => p.turnOrder === room.currentTurn
    );
}

function isMyTurn(room, userId) {
    const player = room.players[currentPlayerIndex(room)];

    return player && String(player.user) === String(userId);
}

function rollDice() {
    return Math.floor(Math.random() * DICE_SIDES) + 1;
}

async function loadMyGame(socket, io) {
    const code = socket.data.code;

    if (!code) return { error: "Join a game first" };

    const room = await GameRoom.findOne({ code });

    if (!room) return { error: "Room not found" };

    if (!isPlayerIn(room, socket.user._id)) {
        return { error: "You are not in this room" };
    }

    return { room };
}

function registerTurnHandlers(io, socket) {

    // Start the game.
    socket.on("game:start", async (_data, callback) => {
        try {
            const { room, error } = await loadMyGame(socket, io);

            if (error) {
                return callback?.({ ok: false, error });
            }

            if (String(room.host) !== String(socket.user._id)) {
                return callback?.({
                    ok: false,
                    error: "Only the host can start the game",
                });
            }

            if (room.status !== "waiting") {
                return callback?.({
                    ok: false,
                    error: "The game has already started",
                });
            }

            if (room.players.length < MIN_PLAYERS) {
                return callback?.({
                    ok: false,
                    error: `Need at least ${MIN_PLAYERS} players`,
                });
            }

            const allTerritories = await Territory.find().sort("boardIndex");

            if (!allTerritories.length) {
                return callback?.({
                    ok: false,
                    error: "No territories found. Run the seed script",
                });
            }

            const started = await GameRoom.findOneAndUpdate(
                { _id: room._id, status: "waiting" },
                {
                    $set: {
                        status: "active",
                        startedAt: new Date(),
                        currentTurn: 0,
                        round: 1,
                        turnRolled: false,
                        lastRoll: null,
                        turnEndsAt: newTurnDeadline(),
                        territories: allTerritories.map((t) => ({
                            territoryId: t._id,
                        })),
                        pendingChallenge: NO_CHALLENGE,
                    },
                },
                { returnDocument: "after" }
            );

            if (!started) {
                return callback?.({
                    ok: false,
                    error: "The game has already started",
                });
            }

            io.to(gameChannel(room.code)).emit("game:started");

            await emitGameState(io, room.code);

            callback?.({ ok: true });
        } catch (err) {
            console.log(err);
            callback?.({
                ok: false,
                error: "Could not start game",
            });
        }
    });

    // Roll the dice.
    socket.on("turn:roll", async (_data, callback) => {
        try {
            const { room, error } = await loadMyGame(socket, io);

            if (error) {
                return callback?.({ ok: false, error });
            }

            if (room.status !== "active") {
                return callback?.({
                    ok: false,
                    error: "The game is not running",
                });
            }

            if (!isMyTurn(room, socket.user._id)) {
                return callback?.({
                    ok: false,
                    error: "It's not your turn",
                });
            }

            if (room.turnRolled) {
                return callback?.({
                    ok: false,
                    error: "You already rolled this turn",
                });
            }

            const index = currentPlayerIndex(room);
            const roll = rollDice();

            const steps = room.players[index].position + roll;
            const newPosition = steps % BOARD_SIZE;
            const passedStart = steps >= BOARD_SIZE;

            const updated = await GameRoom.findOneAndUpdate(
                {
                    _id: room._id,
                    status: "active",
                    currentTurn: room.currentTurn,
                    round: room.round,
                    turnRolled: false,
                },
                {
                    $set: {
                        turnRolled: true,
                        lastRoll: roll,
                        turnEndsAt: newTurnDeadline(),
                        [`players.${index}.position`]: newPosition,
                    },
                    ...(passedStart && {
                        $inc: {
                            [`players.${index}.coins`]: START_BONUS,
                        },
                    }),
                },
                { returnDocument: "after" }
            );

            if (!updated) {
                return callback?.({
                    ok: false,
                    error: "You already rolled this turn",
                });
            }

            io.to(gameChannel(room.code)).emit("turn:rolled", {
                userId: socket.user._id,
                roll,
                position: newPosition,
                startBonus: passedStart ? START_BONUS : 0,
            });

            try {
                await handleLanding(io, updated, index);
            } catch (err) {
                console.log("handleLanding failed:", err);
            }

            const landed = await GameRoom.findById(room._id);

            // nothing left to do: no challenge open and no Pay or Hack choice to make
            if (
                landed &&
                !landed.pendingChallenge?.challengeId &&
                !landed.pendingDecision?.player
            ) {
                const drewCard =
                    BOARD_LAYOUT[newPosition].type === "event";

                await endTurnSoon(
                    io,
                    updated,
                    drewCard ? ALERT_CARD_MS : undefined
                );
            }

            await emitGameState(io, room.code);

            callback?.({
                ok: true,
                roll,
                position: newPosition,
            });
        } catch (err) {
            console.log(err);
            callback?.({
                ok: false,
                error: "Could not roll",
            });
        }
    });

    // End the current turn.
    socket.on("turn:end", async (_data, callback) => {
        try {
            const { room, error } = await loadMyGame(socket, io);

            if (error) {
                return callback?.({ ok: false, error });
            }

            if (room.status !== "active") {
                return callback?.({
                    ok: false,
                    error: "The game is not running",
                });
            }

            if (!isMyTurn(room, socket.user._id)) {
                return callback?.({
                    ok: false,
                    error: "It's not your turn",
                });
            }

            if (!room.turnRolled) {
                return callback?.({
                    ok: false,
                    error: "Roll the dice first",
                });
            }

            if (room.pendingDecision?.player) {
                return callback?.({
                    ok: false,
                    error: "Choose first: pay the toll or hack",
                });
            }

            const pending = room.pendingChallenge;

            if (
                pending?.challengeId &&
                pending.expiresAt &&
                pending.expiresAt > new Date()
            ) {
                return callback?.({
                    ok: false,
                    error: "Finish or give up the challenge first",
                });
            }

            const updated = await advanceTurn(io, room);

            if (!updated) {
                return callback?.({
                    ok: false,
                    error: "Turn already ended",
                });
            }

            callback?.({ ok: true });
        } catch (err) {
            console.log(err);
            callback?.({
                ok: false,
                error: "Could not end turn",
            });
        }
    });

    // Let a player close their open normal challenge.
    socket.on("challenge:giveUp", async (_data, callback) => {
        try {
            const { room, error } = await loadMyGame(socket, io);

            if (error) {
                return callback?.({ ok: false, error });
            }

            // giving up a hack (Pay or Hack) costs double the toll
            if (
                room.pendingChallenge?.kind === "hack" &&
                String(room.pendingChallenge.player) === String(socket.user._id)
            ) {
                const penalised = await payHackPenalty(io, room, {
                    guard: { "pendingChallenge.player": socket.user._id },
                    reason: "gaveUp",
                });

                if (!penalised) {
                    return callback?.({
                        ok: false,
                        error: "You have no open challenge",
                    });
                }

                io.to(gameChannel(room.code)).emit("challenge:gaveUp", {
                    userId: socket.user._id,
                });

                return callback?.({ ok: true });
            }

            const updated = await GameRoom.findOneAndUpdate(
                {
                    _id: room._id,
                    status: "active",
                    "pendingChallenge.player": socket.user._id,
                },
                {
                    $set: {
                        pendingChallenge: NO_CHALLENGE,
                    },
                },
                { returnDocument: "after" }
            );

            if (!updated) {
                return callback?.({
                    ok: false,
                    error: "You have no open challenge",
                });
            }

            io.to(gameChannel(room.code)).emit("challenge:gaveUp", {
                userId: socket.user._id,
            });

            await endTurnSoon(io, updated);

            await emitGameState(io, room.code);

            callback?.({ ok: true });
        } catch (err) {
            console.log(err);
            callback?.({
                ok: false,
                error: "Could not give up the challenge",
            });
        }
    });
}

module.exports = registerTurnHandlers;
