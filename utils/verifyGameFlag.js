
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

    if (
        !player ||
        player.turnOrder !== room.currentTurn ||
        !room.turnRolled
    ) {
        return {
            valid: false,
            status: 403,
            message: 'It is not your turn'
        };
    }

    const validation = validateChallenge(
        room,
        userId,
        challengeId
    );

    if (!validation.valid) {
        return validation;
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

    // Recheck the timer after flag verification
    if (
        Date.now() >=
        new Date(room.pendingChallenge.expiresAt).getTime()
    ) {
        return {
            valid: false,
            status: 410,
            message: 'Challenge time has expired'
        };
    }

    // Record the flag submission
    await Submission.create({
        userId: userId,
        challengeId: challenge._id,
        gameId: room._id,
        correct: correct
    });

    return {
        valid: true,
        correct,
        expiresAt: room.pendingChallenge.expiresAt,
        territoryIndex: room.pendingChallenge.territoryIndex,
        round: room.round,
        currentTurn: room.currentTurn,
        message: correct
            ? 'Correct flag!'
            : 'Incorrect flag. Try again.'
    };
};

module.exports = verifyGameFlag;
