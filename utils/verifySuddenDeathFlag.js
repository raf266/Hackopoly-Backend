const mongoose = require('mongoose');
const GameRoom = require('../models/GameRoom');
const Challenge = require('../models/Challenge');
const { verifyFlag } = require('./flags');

const verifySuddenDeathFlag = async (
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
    if (!mongoose.isValidObjectId(challengeId)) {
        return {
            valid: false,
            status: 400,
            message: 'Invalid challenge ID'
        };
    }
    const room = await GameRoom.findById(gameId);
    if (!room) {
        return {
            valid: false,
            status: 404,
            message: 'Game not found'
        };
    }
    const sd = room.suddenDeath;
    if (room.status !== 'suddenDeath' || !sd?.active || sd.winner) {
        return {
            valid: false,
            status: 409,
            message: 'Sudden Death is not active'
        };
    }
    const eligible = sd.eligiblePlayers.some(
        (playerId) => String(playerId) === String(userId)
    );
    if (!eligible) {
        return {
            valid: false,
            status: 403,
            message: 'You are not eligible for Sudden Death'
        };
    }
    if (String(sd.challengeId) !== String(challengeId)) {
        return {
            valid: false,
            status: 400,
            message: 'Invalid Sudden Death challenge'
        };
    }
    if (!sd.expiresAt || Date.now() >= new Date(sd.expiresAt).getTime()) {
        return {
            valid: false,
            status: 410,
            message: 'Sudden Death challenge has expired'
        };
    }
    const challenge = await Challenge.findById(challengeId)
        .select('+flagHash');
    if (
        !challenge ||
        challenge.mode === 'practice' ||
        challenge.category !== 'Advanced CTF' ||
        challenge.difficulty !== 5 ||
        challenge.dynamicFlag ||
        !challenge.flagHash
    ) {
        return {
            valid: false,
            status: 404,
            message: 'Sudden Death challenge not found'
        };
    }
    const correct = await verifyFlag(
        flag,
        challenge.flagHash
    );
    const updatedRoom = await GameRoom.findOne({
        _id: gameId,
        status: 'suddenDeath',
        'suddenDeath.active': true,
        'suddenDeath.winner': null,
        'suddenDeath.challengeId': challengeId,
        'suddenDeath.eligiblePlayers': userId,
        'suddenDeath.attempt': sd.attempt,
        'suddenDeath.expiresAt': { $gt: new Date() }
    });
    if (!updatedRoom) {
        return {
            valid: false,
            status: 409,
            message: 'Sudden Death has ended or changed'
        };
    }
    return {
        valid: true,
        correct,
        room: updatedRoom,
        attempt: sd.attempt,
        challengeId: challenge._id,
        message: correct
            ? 'Correct flag!'
            : 'Incorrect flag. Try again.'
    };
};

module.exports = verifySuddenDeathFlag;