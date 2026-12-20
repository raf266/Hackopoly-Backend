const GameRoom = require('../models/GameRoom');
const Submission = require('../models/Submission');
const verifySuddenDeathFlag = require('../utils/verifySuddenDeathFlag');
const checkFlagRateLimit = require('../utils/socketRateLimiter');
const { finishGame } = require('./turnFlow');

function registerSuddenDeathHandlers(io, socket) {
    socket.on('suddenDeath:submit', async ({ challengeId, flag } = {}, callback) => {
        const reply = (result) => {
            if (typeof callback === 'function') {
                callback({
                    ...result,
                    error: result.ok ? undefined : result.message
                });
            }
        };
        try {
            const gameCode = socket.data.code;
            const userId = socket.user._id;
            if (!gameCode || !challengeId || typeof flag !== 'string' || !flag.trim()) {
                return reply({
                    ok: false,
                    correct: false,
                    message: 'Game, challenge ID and flag are required'
                });
            }
            const room = await GameRoom.findOne({
                code: String(gameCode).toUpperCase()
            });
            if (!room) {
                return reply({
                    ok: false,
                    correct: false,
                    message: 'Game not found'
                });
            }
            const eligible = room.suddenDeath?.eligiblePlayers?.some(
                (playerId) => String(playerId) === String(userId)
            );
            if (!eligible || room.status !== 'suddenDeath') {
                return reply({
                    ok: false,
                    correct: false,
                    message: 'You are not eligible for an active Sudden Death challenge'
                });
            }
            const rateLimit = checkFlagRateLimit(userId);
            if (!rateLimit.allowed) {
                return reply({
                    ok: false,
                    correct: false,
                    status: rateLimit.status,
                    message: rateLimit.message,
                    retryAfter: rateLimit.retryAfter
                });
            }
            const result = await verifySuddenDeathFlag(
                room._id,
                userId,
                challengeId,
                flag
            );
            if (!result.valid) {
                return reply({
                    ok: false,
                    correct: false,
                    status: result.status,
                    message: result.message
                });
            }
            if (!result.correct) {
                await Submission.create({
                    userId,
                    challengeId: result.challengeId,
                    gameId: room._id,
                    correct: false
                });
                return reply({
                    ok: true,
                    correct: false,
                    message: result.message
                });
            }
            const finishedRoom = await finishGame(
                io,
                result.room,
                'suddenDeath',
                {
                    winners: [userId],
                    guard: {
                        'suddenDeath.active': true,
                        'suddenDeath.winner': null,
                        'suddenDeath.challengeId': result.challengeId,
                        'suddenDeath.eligiblePlayers': userId,
                        'suddenDeath.attempt': result.attempt,
                        'suddenDeath.expiresAt': { $gt: new Date() }
                    },
                    beforeAnnounce: async () => {
                        await Submission.create({
                            userId,
                            challengeId: result.challengeId,
                            gameId: room._id,
                            correct: true
                        });
                    }
                }
            );
            if (!finishedRoom) {
                return reply({
                    ok: false,
                    correct: false,
                    message: 'Sudden Death has already ended or changed'
                });
            }
            return reply({
                ok: true,
                correct: true,
                message: 'Correct flag! You won Sudden Death!'
            });
        } catch (error) {
            console.error('Sudden Death submission error:', error);
            return reply({
                ok: false,
                correct: false,
                message: 'Failed to submit Sudden Death flag'
            });
        }
    });
}

module.exports = registerSuddenDeathHandlers;