
const GameRoom = require("../models/GameRoom");
const Territory = require("../models/Territory");
const { TOTAL_TERRITORIES } = require("../constants/gameRules");
const {
    gameChannel,
    emitGameState,
    isPlayerIn,
} = require("./helpers");
const { handleLanding } = require("./territoryHandlers");
const {
    calculateScores,
    determineWinners,
} = require("../utils/scoring");

const MIN_PLAYERS = 2;
const BOARD_SIZE = TOTAL_TERRITORIES;
const DICE_SIDES = 6;

async function loadMyGame(socket) {
    const code = socket.data.code;

    if (!code) return { error: "Join a game first" };

    const room = await GameRoom.findOne({ code });

    if (!room) return { error: "Room not found" };

    if (!isPlayerIn(room, socket.user._id)) {
        return { error: "You are not in this room" };
    }

    return { room };
}

function currentPlayerIndex(room) {
    return room.players.findIndex(
        (p) => p.turnOrder === room.currentTurn
    );
}

function isMyTurn(room, userId) {
    const player = room.players[currentPlayerIndex(room)];

    return player && String(player.user) === String(userId);
}

const NO_CHALLENGE = {
    challengeId: null,
    player: null,
    territoryIndex: null,
    expiresAt: null,
};

function rollDice() {
    return Math.floor(Math.random() * DICE_SIDES) + 1;
}

function registerTurnHandlers(io, socket) {
    // Start the game
    socket.on("game:start", async (_data, callback) => {
        try {
            const { room, error } = await loadMyGame(socket);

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

    // Roll the dice
    socket.on("turn:roll", async (_data, callback) => {
        try {
            const { room, error } = await loadMyGame(socket);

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

            const newPosition =
                (room.players[index].position + roll) % BOARD_SIZE;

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
                        [`players.${index}.position`]: newPosition,
                    },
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
            });

            // The move is saved before handling the landing.
            try {
                await handleLanding(io, updated, index);
            } catch (err) {
                console.log("handleLanding failed:", err);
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

    // End the current turn
    socket.on("turn:end", async (_data, callback) => {
        try {
            const { room, error } = await loadMyGame(socket);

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

            const playerCount = room.players.length;
            const updates = {};

            let nextTurn = room.currentTurn;
            let nextRound = room.round;

            // Find the next player who is not skipping a turn.
            for (let step = 0; step < playerCount; step++) {
                nextTurn = (nextTurn + 1) % playerCount;

                if (nextTurn === 0) {
                    nextRound++;
                }

                const i = room.players.findIndex(
                    (p) => p.turnOrder === nextTurn
                );

                if (i === -1) break;

                if (!room.players[i].skipNextTurn) {
                    break;
                }

                updates[`players.${i}.skipNextTurn`] = false;
            }

            const gameOver = nextRound > room.maxRounds;
            let gameResult = null;

            if (gameOver) {
                // Calculate coins + territory values + defense upgrades.
                const scores = await calculateScores(room);

                // Save every player's final score.
                room.players.forEach((player, index) => {
                    updates[`players.${index}.finalScore`] =
                        scores[index].finalScore;
                });

                // Apply score and coin tie-break rules.
                gameResult = determineWinners(scores);

                updates.status = "finished";
                updates.endedAt = new Date();
                updates.winners = gameResult.winners;
            } else {
                updates.currentTurn = nextTurn;
                updates.round = nextRound;
            }

            updates.turnRolled = false;
            updates.lastRoll = null;
            updates.pendingChallenge = NO_CHALLENGE;

            const updated = await GameRoom.findOneAndUpdate(
                {
                    _id: room._id,
                    status: "active",
                    currentTurn: room.currentTurn,
                    round: room.round,
                    turnRolled: true,
                },
                { $set: updates },
                { returnDocument: "after" }
            );

            if (!updated) {
                return callback?.({
                    ok: false,
                    error: "Turn already ended",
                });
            }

            if (gameOver) {
                io.to(gameChannel(room.code)).emit("game:over", {
                    winners: gameResult.winners,
                    suddenDeathRequired: gameResult.suddenDeathRequired,
                    contenders: gameResult.contenders || [],
                });
            } else {
                const next = room.players.find(
                    (p) => p.turnOrder === nextTurn
                );

                if (next) {
                    io.to(gameChannel(room.code)).emit("turn:changed", {
                        userId: next.user,
                        round: nextRound,
                    });
                }
            }

            await emitGameState(io, room.code);

            callback?.({ ok: true });
        } catch (err) {
            console.log(err);
            callback?.({
                ok: false,
                error: "Could not end turn",
            });
        }
    });

    // Let a player close their open challenge without waiting for the timer.
    socket.on("challenge:giveUp", async (_data, callback) => {
        try {
            const { room, error } = await loadMyGame(socket);

            if (error) {
                return callback?.({ ok: false, error });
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
