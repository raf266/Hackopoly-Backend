
const GameRoom = require('../models/GameRoom');
const Challenge = require('../models/Challenge');
const Submission = require('../models/Submission');
const validateChallenge = require('./validateChallenge');

const {
    verifyFlag,
    verifyDynamicFlag
} = require('./flags');

const verifyGameFlag = async (
    gameId,
    userId,
    challengeId,
    flag
) => {

    if (typeof flag !== 'string' || !flag.trim()) {
        return {
            valid: false,
            status: 400,
            message: 'A flag is required'
        };
    }

    const room = await GameRoom.findById(gameId)
        .select('+flagSeed');

    if (!room) {
        return {
            valid: false,
            status: 404,
            message: 'Game not found'
        };
    }

    const player = room.players.find(
        (player) => String(player.user) === String(userId)
    );

    if (!player) {
        return {
            valid: false,
            status: 403,
            message: 'Player not found in this game'
        };
    }

    // Normal games require the active player to submit.
    // Sudden Death allows any eligible contender to submit.
    if (
        room.status === 'active' &&
        (
            player.turnOrder !== room.currentTurn ||
            !room.turnRolled
        )
    ) {
        return {
            valid: false,
            status: 403,
            message: 'It is not your turn'
        };
    }

    if (
        room.status !== 'active' &&
        room.status !== 'suddenDeath'
    ) {
        return {
            valid: false,
            status: 400,
            message: 'Game is not accepting challenge submissions'
        };
    }

    // Validate normal or Sudden Death challenge ownership.
    const validation = validateChallenge(
        room,
        userId,
        challengeId
    );

    if (!validation.valid) {
        return validation;
    }

    // One try per challenge. A normal or hack challenge closes after
    // its one flag; Sudden Death stays open, so check past submissions.
    if (validation.suddenDeath) {
        const tried = await Submission.exists({
            gameId: room._id,
            userId: userId,
            challengeId: challengeId
        });

        if (tried) {
            return {
                valid: false,
                status: 409,
                message: 'You already used your one try on this challenge'
            };
        }
    }

    const challenge = await Challenge.findById(challengeId)
        .select('+flagHash');

    if (!challenge) {
        return {
            valid: false,
            status: 404,
            message: 'Challenge not found'
        };
    }

    let correct;

    // Dynamic flags are generated separately for each player.
    if (challenge.dynamicFlag) {
        correct = verifyDynamicFlag(
            flag,
            room.flagSeed,
            userId,
            challengeId
        );
    } else {
        correct = await verifyFlag(
            flag,
            challenge.flagHash
        );
    }

    // Use the correct timer depending on the challenge type.
    const expiresAt = validation.suddenDeath
        ? room.suddenDeath.expiresAt
        : room.pendingChallenge.expiresAt;

    // Recheck the timer after flag verification.
    if (
        !expiresAt ||
        Date.now() >= new Date(expiresAt).getTime()
    ) {
        return {
            valid: false,
            status: 410,
            message: 'Challenge time has expired'
        };
    }

    // Record the flag submission.
    await Submission.create({
        userId: userId,
        challengeId: challenge._id,
        gameId: room._id,
        correct: correct
    });

    return {
        valid: true,
        correct,
        suddenDeath: validation.suddenDeath,
        expiresAt,
        territoryIndex: validation.suddenDeath
            ? null
            : room.pendingChallenge.territoryIndex,
        round: room.round,
        currentTurn: room.currentTurn,
        message: correct
            ? 'Correct flag!'
            : 'Wrong flag.'
    };
};

module.exports = verifyGameFlag;
