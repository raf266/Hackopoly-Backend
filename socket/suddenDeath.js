const GameRoom = require("../models/GameRoom");
const Challenge = require("../models/Challenge");
const { SUDDEN_DEATH_MS } = require("../constants/gameRules");
const { gameChannel, emitGameState } = require("./helpers");

// Sudden Death: when the last round ends in a tie, the tied players race to solve one
// challenge. Nobody solves it in time: a second one. Nobody solves that: a draw.
// advanceTurn (turnFlow.js) starts it, gameTimers.js runs out the clock,
// and finishGame (turnFlow.js) ends it.

// The room's suddenDeath field for a first attempt
function firstAttempt(challenge, tiedPlayers) {
    return {
        active: true,
        challengeId: challenge._id,
        eligiblePlayers: tiedPlayers,
        expiresAt: new Date(Date.now() + SUDDEN_DEATH_MS),
        attempt: 1,
        usedChallengeIds: [challenge._id],
        winner: null,
    };
}

// Tell players about the current attempt. `to` is a socket (one player coming back)
// or io.to(channel) (everyone). Pass the challenge if it is already loaded.
async function emitSuddenDeath(to, room, challenge) {
    const sd = room.suddenDeath;
    const shown = challenge || (await Challenge.findById(sd.challengeId).select("-flagHash"));
    if (!shown) return;

    to.emit("suddenDeath:start", {
        challenge: {
            _id: shown._id,
            title: shown.title,
            description: shown.description,
            category: shown.category,
            difficulty: shown.difficulty,
            hints: shown.hints,
            files: shown.files,
        },
        eligiblePlayers: sd.eligiblePlayers,
        expiresAt: sd.expiresAt,
        attempt: sd.attempt,
    });
}

// Nobody solved the first challenge in time: open a second one.
// Returns null if the first attempt had already been handled.
async function startSecondAttempt(io, room, challenge) {
    const updated = await GameRoom.findOneAndUpdate(
        { _id: room._id, status: "suddenDeath", "suddenDeath.attempt": 1 },
        {
            $set: {
                "suddenDeath.attempt": 2,
                "suddenDeath.challengeId": challenge._id,
                "suddenDeath.expiresAt": new Date(Date.now() + SUDDEN_DEATH_MS),
            },
            $push: { "suddenDeath.usedChallengeIds": challenge._id },
        },
        { returnDocument: "after" }
    );
    if (!updated) return null;

    await emitSuddenDeath(io.to(gameChannel(room.code)), updated, challenge);
    await emitGameState(io, room.code);
    return updated;
}

module.exports = { firstAttempt, emitSuddenDeath, startSecondAttempt };
