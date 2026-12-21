const GameRoom = require("../models/GameRoom");
const User = require("../models/User");
const Submission = require("../models/Submission");
const { TURN_MS, AUTO_END_MS, XP_REWARDS } = require("../constants/gameRules");
const { gameChannel, emitGameState } = require("./helpers");
const { calculateScores, determineWinners } = require("../utils/scoring");
const getSuddenDeathChallenge = require("../utils/getSuddenDeathChallenge");
const { firstAttempt, emitSuddenDeath } = require("./suddenDeath");

const NO_CHALLENGE = {
    challengeId: null,
    player: null,
    territoryIndex: null,
    expiresAt: null,
    kind: "capture",
    owner: null,
    toll: null,
};

// nobody is choosing between paying the toll and hacking
const NO_DECISION = {
    player: null,
    territoryIndex: null,
    toll: null,
    expiresAt: null,
    hackDifficulty: null,
    hackSeconds: null,
};

function newTurnDeadline() {
    return new Date(Date.now() + TURN_MS);
}

// Add this game to every player's stats and xp.
// Only called by the one update that finished the game, so it runs once.
async function recordResults(room) {
    const winners = room.winners.map(String);

    const solved = await Submission.aggregate([
        { $match: { gameId: room._id, correct: true } },
        { $group: { _id: "$userId", count: { $sum: 1 } } },
    ]);
    const solvesById = Object.fromEntries(
        solved.map((s) => [String(s._id), s.count])
    );

    await User.bulkWrite(
        room.players.map((player) => {
            const id = String(player.user);
            const won = winners.includes(id);
            const solves = solvesById[id] || 0;

            return {
                updateOne: {
                    filter: { _id: player.user },
                    update: {
                        $inc: {
                            "stats.games": 1,
                            "stats.wins": won ? 1 : 0,
                            "stats.solves": solves,
                            xp:
                                XP_REWARDS.game +
                                (won ? XP_REWARDS.win : 0) +
                                solves * XP_REWARDS.solve,
                        },
                    },
                },
            };
        })
    );
}

// Tell everyone the game is over and add it to every player's stats.
// Only called by the one update that finished the game, so it runs once.
async function announceGameOver(io, room) {
    try {
        await recordResults(room);
    } catch (err) {
        console.log("recordResults failed:", err); // the game is still over
    }

    io.to(gameChannel(room.code)).emit("game:over", {
        winners: room.winners,
        decidedBy: room.decidedBy,
    });
}

// Finish a game that is still being played or in Sudden Death.
// decidedBy: "suddenDeath" (pass winners: [the solver]) or "draw" (the tied players share the win).
// `guard` adds conditions to the update, so a game is only finished once:
// returns null if it had already finished or changed.
async function finishGame(io, room, decidedBy, { winners, guard = {}, beforeAnnounce  } = {}) {
    if (room.status === "finished") return null;

    const sharedBy =
        room.status === "suddenDeath" ? room.suddenDeath.eligiblePlayers : room.winners;
    const finalWinners = winners || sharedBy;

    const updated = await GameRoom.findOneAndUpdate(
        { _id: room._id, status: room.status, ...guard },
        {
            $set: {
                status: "finished",
                endedAt: new Date(),
                winners: finalWinners,
                decidedBy,
                turnEndsAt: null,
                pendingChallenge: NO_CHALLENGE,
                pendingDecision: NO_DECISION,
                "suddenDeath.active": false,
                "suddenDeath.expiresAt": null,
                "suddenDeath.winner": decidedBy === "suddenDeath" ? finalWinners[0] : null,
            },
        },
        { returnDocument: "after" }
    );

    if (!updated) return null;

    if (typeof beforeAnnounce === "function") {
        try {
            await beforeAnnounce(updated);
        } catch (err) {
            console.log("beforeAnnounce failed:", err);
        }
    }

    await announceGameOver(io, updated);
    await emitGameState(io, room.code);

    return updated;
}

// Pass the turn to the next player, or end the game after the last round:
// one winner finishes it, a tie starts Sudden Death.
// `guard` adds conditions to the update. Returns null if the turn had already changed.
async function advanceTurn(io, room, guard = {}) {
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

        const i = room.players.findIndex((p) => p.turnOrder === nextTurn);

        if (i === -1) break;

        if (!room.players[i].skipNextTurn) {
            break;
        }

        updates[`players.${i}.skipNextTurn`] = false;
    }

    const gameOver = nextRound > room.maxRounds;
    let suddenDeathChallenge = null;

    if (gameOver) {
        // Calculate coins + territory values + defense upgrades.
        const scores = await calculateScores(room);

        // Save every player's final score.
        room.players.forEach((player, index) => {
            updates[`players.${index}.finalScore`] = scores[index].finalScore;
        });

        const winners = determineWinners(scores);
        updates.turnEndsAt = null;

        if (winners.length > 1) {
            // Still tied after score and coins: Sudden Death, or a draw if no challenge is left
            suddenDeathChallenge = await getSuddenDeathChallenge();
        }

        if (suddenDeathChallenge) {
            updates.status = "suddenDeath";
            updates.suddenDeath = firstAttempt(suddenDeathChallenge, winners);
        } else {
            const topScore = Math.max(...scores.map((s) => s.finalScore));
            const scoreTie = scores.filter((s) => s.finalScore === topScore).length > 1;

            updates.status = "finished";
            updates.endedAt = new Date();
            updates.winners = winners;
            updates.decidedBy =
                winners.length > 1 ? "draw" : scoreTie ? "coins" : "score";
        }
    } else {
        updates.currentTurn = nextTurn;
        updates.round = nextRound;
        updates.turnEndsAt = newTurnDeadline();
    }

    updates.turnRolled = false;
    updates.lastRoll = null;
    updates.pendingChallenge = NO_CHALLENGE;
    updates.pendingDecision = NO_DECISION;

    const updated = await GameRoom.findOneAndUpdate(
        {
            _id: room._id,
            status: "active",
            currentTurn: room.currentTurn,
            round: room.round,
            turnRolled: room.turnRolled,
            ...guard,
        },
        { $set: updates },
        { returnDocument: "after" }
    );

    if (!updated) return null;

    if (suddenDeathChallenge) {
        await emitSuddenDeath(
            io.to(gameChannel(room.code)),
            updated,
            suddenDeathChallenge
        );
    } else if (gameOver) {
        await announceGameOver(io, updated);
    } else {
        const next = room.players.find((p) => p.turnOrder === nextTurn);

        if (next) {
            io.to(gameChannel(room.code)).emit("turn:changed", {
                userId: next.user,
                round: nextRound,
            });
        }
    }

    await emitGameState(io, room.code);

    return updated;
}

// End this turn by itself in `delay` ms: the player has nothing left to do.
// The deadline moves up too, so the turn timer still ends it if this server restarts.
// Does nothing if the turn already changed.
async function endTurnSoon(io, room, delay = AUTO_END_MS) {
    const { _id, currentTurn, round } = room;
    const moved = await GameRoom.findOneAndUpdate(
        { _id, status: "active", currentTurn, round, turnRolled: true },
        { $set: { turnEndsAt: new Date(Date.now() + delay) } },
        { returnDocument: "after" }
    );

    if (!moved) return;

    setTimeout(async () => {
        try {
            const fresh = await GameRoom.findById(_id);
            if (!fresh || fresh.currentTurn !== currentTurn || fresh.round !== round) return;
            await advanceTurn(io, fresh, { turnRolled: true });
        } catch (err) {
            console.log("Ending the turn failed:", err);
        }
    }, delay).unref();
}

module.exports = { NO_CHALLENGE, NO_DECISION, newTurnDeadline, advanceTurn, endTurnSoon, finishGame };
