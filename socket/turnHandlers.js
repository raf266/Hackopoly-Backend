
const GameRoom = require("../models/GameRoom");
const Territory = require("../models/Territory");
const Challenge = require("../models/Challenge");

const { TOTAL_TERRITORIES } = require("../constants/gameRules");

const {
    gameChannel,
    userChannel,
    emitGameState,
    isPlayerIn,
} = require("./helpers");

const { handleLanding } = require("./territoryHandlers");

const {
    calculateScores,
    determineWinners,
} = require("../utils/scoring");

const SUDDEN_DEATH_DURATION = 120 * 1000;

// Prevent duplicate timers for the same game in this server process.
const suddenDeathTimers = new Map();

const MIN_PLAYERS = 2;
const BOARD_SIZE = TOTAL_TERRITORIES;
const DICE_SIDES = 6;

const NO_CHALLENGE = {
    challengeId: null,
    player: null,
    territoryIndex: null,
    expiresAt: null,
};

// Find a random Advanced CTF challenge at difficulty 5.
// excludeChallengeId ensures the second challenge is different.
async function getRandomAdvancedChallenge(excludeChallengeId = null) {
    const filter = {
        category: "Advanced CTF",
        difficulty: 5,
    };

    if (excludeChallengeId) {
        filter._id = { $ne: excludeChallengeId };
    }

    const challenges = await Challenge.find(filter)
        .select("title description category difficulty hints files")
        .lean();

    if (!challenges.length) return null;

    const randomIndex = Math.floor(Math.random() * challenges.length);

    return challenges[randomIndex];
}

// Send the same challenge and expiry time to every contender.
function sendSuddenDeathChallenge(io, room, challenge) {
    const challengeData = {
        id: challenge._id,
        title: challenge.title,
        description: challenge.description,
        category: challenge.category,
        difficulty: challenge.difficulty,
        hints: challenge.hints,
        files: challenge.files,
    };

    const expiresAt = room.suddenDeath.expiresAt;
    const attempt = room.suddenDeath.attempt;

    io.to(gameChannel(room.code)).emit("game:suddenDeath", {
        contenders: room.suddenDeath.contenders,
        attempt,
        challengeId: challenge._id,
        expiresAt,
    });

    room.suddenDeath.contenders.forEach((contenderId) => {
        io.to(userChannel(contenderId)).emit("challenge:open", {
            challenge: challengeData,
            territoryIndex: null,
            expiresAt,
            suddenDeath: true,
            attempt,
        });
    });
}

// End the game in a draw after the second challenge expires.
async function finishSuddenDeathDraw(io, room) {
    const updated = await GameRoom.findOneAndUpdate(
        {
            _id: room._id,
            status: "suddenDeath",
            "suddenDeath.attempt": 2,
            "suddenDeath.challengeId": room.suddenDeath.challengeId,
            "suddenDeath.winner": null,
            "suddenDeath.expiresAt": { $lte: new Date() },
        },
        {
            $set: {
                status: "finished",
                endedAt: new Date(),
                winners: [],
            },
        },
        { returnDocument: "after" }
    );

    if (!updated) return;

    const scores = updated.players.map((player) => ({
        userId: player.user,
        finalScore: player.finalScore,
    }));

    io.to(gameChannel(updated.code)).emit("game:over", {
        winners: [],
        draw: true,
        reason: "Both Sudden Death challenges expired without a correct solution.",
        scores,
    });

    await emitGameState(io, updated.code);
}

// Handle a Sudden Death challenge expiring.
async function handleSuddenDeathExpiry(io, roomId, challengeId, attempt) {
    try {
        const room = await GameRoom.findById(roomId);

        if (
            !room ||
            room.status !== "suddenDeath" ||
            String(room.suddenDeath.challengeId) !== String(challengeId) ||
            room.suddenDeath.attempt !== attempt ||
            room.suddenDeath.winner
        ) {
            return;
        }

        if (new Date(room.suddenDeath.expiresAt) > new Date()) {
            scheduleSuddenDeathExpiry(io, room);
            return;
        }

        if (attempt === 1) {
            const secondChallenge = await getRandomAdvancedChallenge(
                room.suddenDeath.challengeId
            );

            // Do not invent a fallback if no second challenge exists.
            if (!secondChallenge) {
                console.error(
                    "Sudden Death: No second Advanced CTF difficulty 5 challenge is available."
                );
                return;
            }

            const expiresAt = new Date(
                Date.now() + SUDDEN_DEATH_DURATION
            );

            const updated = await GameRoom.findOneAndUpdate(
                {
                    _id: room._id,
                    status: "suddenDeath",
                    "suddenDeath.attempt": 1,
                    "suddenDeath.challengeId": challengeId,
                    "suddenDeath.winner": null,
                    "suddenDeath.expiresAt": { $lte: new Date() },
                },
                {
                    $set: {
                        "suddenDeath.challengeId": secondChallenge._id,
                        "suddenDeath.expiresAt": expiresAt,
                        "suddenDeath.attempt": 2,
                    },
                },
                { returnDocument: "after" }
            );

            if (!updated) return;

            sendSuddenDeathChallenge(io, updated, secondChallenge);

            await emitGameState(io, updated.code);

            scheduleSuddenDeathExpiry(
                io,
                updated
            );

            return;
        }

        if (attempt === 2) {
            await finishSuddenDeathDraw(io, room);
        }
    } catch (err) {
        console.error("Sudden Death expiry failed:", err);
    }
}

// Schedule the expiry of the current Sudden Death challenge.
function scheduleSuddenDeathExpiry(io, room) {
    const roomId = String(room._id);

    if (suddenDeathTimers.has(roomId)) {
        clearTimeout(suddenDeathTimers.get(roomId));
    }

    const delay = Math.max(
        0,
        new Date(room.suddenDeath.expiresAt).getTime() - Date.now()
    );

    const timer = setTimeout(async () => {
        suddenDeathTimers.delete(roomId);

        await handleSuddenDeathExpiry(
            io,
            room._id,
            room.suddenDeath.challengeId,
            room.suddenDeath.attempt
        );
    }, delay);

    suddenDeathTimers.set(roomId, timer);
}

async function loadMyGame(socket, io) {
    const code = socket.data.code;

    if (!code) return { error: "Join a game first" };

    const room = await GameRoom.findOne({ code });

    if (!room) return { error: "Room not found" };

    if (!isPlayerIn(room, socket.user._id)) {
        return { error: "You are not in this room" };
    }

    // Recreate the timer if a player interacts after a server restart.
    if (room.status === "suddenDeath") {
        scheduleSuddenDeathExpiry(io, room);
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

function rollDice() {
    return Math.floor(Math.random() * DICE_SIDES) + 1;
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
            let firstChallenge = null;
            let suddenDeathExpiresAt = null;

            if (gameOver) {
                const scores = await calculateScores(room);

                room.players.forEach((player, index) => {
                    updates[`players.${index}.finalScore`] =
                        scores[index].finalScore;
                });

                gameResult = determineWinners(scores);

                if (gameResult.suddenDeathRequired) {
                    // Select the first Advanced CTF difficulty 5 challenge.
                    firstChallenge = await getRandomAdvancedChallenge();

                    if (!firstChallenge) {
                        return callback?.({
                            ok: false,
                            error: "No Advanced CTF difficulty 5 challenges are available",
                        });
                    }

                    suddenDeathExpiresAt = new Date(
                        Date.now() + SUDDEN_DEATH_DURATION
                    );

                    updates.status = "suddenDeath";
                    updates.winners = [];
                    updates.suddenDeath = {
                        contenders: gameResult.contenders,
                        challengeId: firstChallenge._id,
                        expiresAt: suddenDeathExpiresAt,
                        winner: null,
                        startedAt: new Date(),
                        attempt: 1,
                    };
                } else {
                    updates.status = "finished";
                    updates.endedAt = new Date();
                    updates.winners = gameResult.winners;
                }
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

            if (gameOver && gameResult.suddenDeathRequired) {
                sendSuddenDeathChallenge(io, updated, firstChallenge);

                scheduleSuddenDeathExpiry(io, updated);
            } else if (gameOver) {
                io.to(gameChannel(room.code)).emit("game:over", {
                    winners: gameResult.winners,
                    suddenDeathRequired: false,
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

    // Let a player close their open normal challenge.
    socket.on("challenge:giveUp", async (_data, callback) => {
        try {
            const { room, error } = await loadMyGame(socket, io);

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
