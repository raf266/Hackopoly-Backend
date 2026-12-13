const GameRoom = require("../models/GameRoom");
const { gameChannel, emitGameState, isPlayerIn } = require("./helpers");

const MIN_PLAYERS = 2;
const BOARD_SIZE = 20; // TODO: import from constants/gameRules.js once Member 4 adds it
const DICE_SIDES = 6;


async function loadMyGame(socket) {
    const code = socket.data.code;
    if (!code) return { error: "Join a game first" };
    const room = await GameRoom.findOne({ code });
    if (!room) return { error: "Room not found" };
    if (!isPlayerIn(room, socket.user._id)) return { error: "You are not in this room" };
    return { room };
}

function currentPlayerIndex(room) {
    return room.players.findIndex((p) => p.turnOrder === room.currentTurn);
}

function isMyTurn(room, userId) {
    const player = room.players[currentPlayerIndex(room)];
    return player && String(player.user) === String(userId);
}

function rollDice() {
    return Math.floor(Math.random() * DICE_SIDES) + 1;
}

// TODO: use scoring.js (coins + territory values + upgrades, with tie-break rules)
function calculateScore(player) {
    return player.coins;
}


function registerTurnHandlers(io, socket) {
    socket.on("game:start", async (_data, callback) => {
        try {
            const { room, error } = await loadMyGame(socket);
            if (error) return callback?.({ ok: false, error });
            if (String(room.host) !== String(socket.user._id))
                return callback?.({ ok: false, error: "Only the host can start the game" });
            if (room.status !== "waiting")
                return callback?.({ ok: false, error: "The game has already started" });
            if (room.players.length < MIN_PLAYERS)
                return callback?.({ ok: false, error: `Need at least ${MIN_PLAYERS} players` });

            // TODO: turn on once Member 4 adds models/Territory.js and the seed script.
            // Also add `const Territory = require("../models/Territory");` at the top.
            // const allTerritories = await Territory.find().sort("boardIndex");
            // if (!allTerritories.length)
            //     return callback?.({ ok: false, error: "No territories found. Run the seed script" });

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
                        // TODO: turn on together with the Territory lookup above
                        // territories: allTerritories.map((t) => ({ territoryId: t._id })),
                    },
                },
                { returnDocument: "after" }
            );
            if (!started) return callback?.({ ok: false, error: "The game has already started" });

            io.to(gameChannel(room.code)).emit("game:started");
            await emitGameState(io, room.code);
            callback?.({ ok: true });
        } catch (err) {
            console.log(err);
            callback?.({ ok: false, error: "Could not start game" });
        }
    });

    socket.on("turn:roll", async (_data, callback) => {
        try {
            const { room, error } = await loadMyGame(socket);
            if (error) return callback?.({ ok: false, error });
            if (room.status !== "active")
                return callback?.({ ok: false, error: "The game is not running" });
            if (!isMyTurn(room, socket.user._id))
                return callback?.({ ok: false, error: "It's not your turn" });
            if (room.turnRolled)
                return callback?.({ ok: false, error: "You already rolled this turn" });

            const index = currentPlayerIndex(room);
            const roll = rollDice();
            const newPosition = (room.players[index].position + roll) % BOARD_SIZE;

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
            if (!updated) return callback?.({ ok: false, error: "You already rolled this turn" });

            io.to(gameChannel(room.code)).emit("turn:rolled", {
                userId: socket.user._id,
                roll,
                position: newPosition,
            });
            await emitGameState(io, room.code);
            callback?.({ ok: true, roll, position: newPosition });
        } catch (err) {
            console.log(err);
            callback?.({ ok: false, error: "Could not roll" });
        }
    });

    socket.on("turn:end", async (_data, callback) => {
        try {
            const { room, error } = await loadMyGame(socket);
            if (error) return callback?.({ ok: false, error });
            if (room.status !== "active")
                return callback?.({ ok: false, error: "The game is not running" });
            if (!isMyTurn(room, socket.user._id))
                return callback?.({ ok: false, error: "It's not your turn" });
            if (!room.turnRolled)
                return callback?.({ ok: false, error: "Roll the dice first" });

            const playerCount = room.players.length;
            const updates = {};
            let nextTurn = room.currentTurn;
            let nextRound = room.round;
            for (let step = 0; step < playerCount; step++) {
                nextTurn = (nextTurn + 1) % playerCount;
                if (nextTurn === 0) nextRound++;

                const i = room.players.findIndex((p) => p.turnOrder === nextTurn);
                if (!room.players[i].skipNextTurn) break;
                updates[`players.${i}.skipNextTurn`] = false; // they miss this turn
            }

            const gameOver = nextRound > room.maxRounds;
            if (gameOver) {
                const scores = room.players.map(calculateScore);
                const best = Math.max(...scores);
                room.players.forEach((p, i) => {
                    updates[`players.${i}.finalScore`] = scores[i];
                });
                updates.status = "finished";
                updates.endedAt = new Date();
                updates.winners = room.players.filter((p, i) => scores[i] === best).map((p) => p.user);
            } else {
                updates.currentTurn = nextTurn;
                updates.round = nextRound;
            }
            updates.turnRolled = false;
            updates.lastRoll = null;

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
            if (!updated) return callback?.({ ok: false, error: "Turn already ended" });

            if (gameOver) {
                io.to(gameChannel(room.code)).emit("game:over", { winners: updates.winners });
            } else {
                const next = room.players.find((p) => p.turnOrder === nextTurn);
                io.to(gameChannel(room.code)).emit("turn:changed", {
                    userId: next.user,
                    round: nextRound,
                });
            }
            await emitGameState(io, room.code);
            callback?.({ ok: true });
        } catch (err) {
            console.log(err);
            callback?.({ ok: false, error: "Could not end turn" });
        }
    });
}

module.exports = registerTurnHandlers;
