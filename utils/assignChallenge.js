
const GameRoom = require('../models/GameRoom');
const getChallengeFor = require('./getChallengeFor');
const { AFTER_CHALLENGE_MS } = require('../constants/gameRules');

const CHALLENGE_DURATION = 120 * 1000;

const assignChallenge = async (
    room,
    playerIndex,
    territoryIndex,
    category,
    difficulty,
    square, // the board square the player is on (not the same as territoryIndex)
    // a hack (Pay or Hack) passes kind "hack", who owns it, the toll, its own time,
    // and extra conditions/changes for the same update
    { kind = 'capture', owner = null, toll = null, durationMs = CHALLENGE_DURATION, guard = {}, set = {} } = {}
) => {

    const player = room.players[playerIndex];

    if (
        room.status !== 'active' ||
        !player ||
        player.turnOrder !== room.currentTurn ||
        !room.turnRolled ||
        player.position !== square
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

    // an Insider Tip card adds its seconds to this challenge, then is used up
    const bonusTime = player.bonusTime || 0;

    const expiresAt = new Date(
        Date.now() + durationMs + bonusTime * 1000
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
            [`players.${playerIndex}.position`]: square,
            ...(bonusTime && { [`players.${playerIndex}.bonusTime`]: bonusTime }),
            ...guard
        },
        {
            $set: {
                pendingChallenge: {
                    challengeId: challenge._id,
                    player: player.user,
                    territoryIndex,
                    expiresAt,
                    kind,
                    owner,
                    toll
                },
                turnEndsAt: new Date(
                    expiresAt.getTime() + AFTER_CHALLENGE_MS
                ),
                ...(bonusTime && { [`players.${playerIndex}.bonusTime`]: 0 }),
                ...set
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
