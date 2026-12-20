
const GameRoom = require('../models/GameRoom');
const getChallengeFor = require('./getChallengeFor');
const { AFTER_CHALLENGE_MS } = require('../constants/gameRules');

const CHALLENGE_DURATION = 120 * 1000;

const assignChallenge = async (
    room,
    playerIndex,
    territoryIndex,
    category,
    difficulty
) => {

    const player = room.players[playerIndex];

    if (
        room.status !== 'active' ||
        !player ||
        player.turnOrder !== room.currentTurn ||
        !room.turnRolled ||
        player.position !== territoryIndex
    ) {
        return null;
    }

    const challenge = await getChallengeFor(
        category,
        difficulty,
        'game',
        room.assignedChallengeIds || []
    );

    if (!challenge) {
        return null;
    }

    const expiresAt = new Date(
        Date.now() + CHALLENGE_DURATION
    );

    const updatedRoom = await GameRoom.findOneAndUpdate(
        {
            _id: room._id,
            status: 'active',
            currentTurn: room.currentTurn,
            round: room.round,
            turnRolled: true,
            'pendingChallenge.challengeId': null,
            [`players.${playerIndex}.user`]: player.user,
            [`players.${playerIndex}.position`]: territoryIndex
        },
        {
            $set: {
                pendingChallenge: {
                    challengeId: challenge._id,
                    player: player.user,
                    territoryIndex,
                    expiresAt
                },
                turnEndsAt: new Date(
                    expiresAt.getTime() + AFTER_CHALLENGE_MS
                )
            },
            $addToSet: {
            assignedChallengeIds: challenge._id
            }
        },
        {
            returnDocument: 'after'
        }
    );

    if (!updatedRoom) {
        return null;
    }

    return {
        challenge,
        expiresAt
    };
};

module.exports = assignChallenge;
