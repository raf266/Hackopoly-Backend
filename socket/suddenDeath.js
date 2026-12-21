
const GameRoom = require("../models/GameRoom");
const Challenge = require("../models/Challenge");
const { SUDDEN_DEATH_MS } = require("../constants/gameRules");
const { gameChannel, emitGameState } = require("./helpers");

// Create the first Sudden Death attempt.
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

// Send the Sudden Death challenge to players.
async function emitSuddenDeath(to, room, challenge) {
    const sd = room.suddenDeath;

    const shown =
        challenge ||
        (await Challenge.findById(sd.challengeId).select("-flagHash"));

    if (!shown) return;

    const payload = {
        challenge: {
            _id: shown._id,
            id: shown._id,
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
        suddenDeath: true,
        territoryIndex: null,
    };

    // Preserve the shared event used by the team.
    to.emit("suddenDeath:start", payload);

    // Notify the frontend using its existing challenge listener.
    to.emit("challenge:open", payload);
}

// Start the second attempt when the first challenge expires.
async function startSecondAttempt(io, room, challenge) {
    const updated = await GameRoom.findOneAndUpdate(
        {
            _id: room._id,
            status: "suddenDeath",
            "suddenDeath.attempt": 1,
            "suddenDeath.winner": null, // someone already won: no second attempt
        },
        {
            $set: {
                "suddenDeath.attempt": 2,
                "suddenDeath.challengeId": challenge._id,
                "suddenDeath.expiresAt": new Date(
                    Date.now() + SUDDEN_DEATH_MS
                ),
            },
            $push: {
                "suddenDeath.usedChallengeIds": challenge._id,
            },
        },
        {
            returnDocument: "after",
        }
    );

    if (!updated) return null;

    await emitSuddenDeath(
        io.to(gameChannel(room.code)),
        updated,
        challenge
    );

    await emitGameState(io, room.code);

    return updated;
}

module.exports = {
    firstAttempt,
    emitSuddenDeath,
    startSecondAttempt,
};
