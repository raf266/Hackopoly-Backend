
const validateChallenge = (gameRoom, userId, challengeId) => {

    if (gameRoom.status !== 'active') {
        return {
            valid: false,
            status: 400,
            message: 'Game is not active'
        };
    }

    const pendingChallenge = gameRoom.pendingChallenge;

    if (!pendingChallenge || !pendingChallenge.challengeId) {
        return {
            valid: false,
            status: 400,
            message: 'No active challenge'
        };
    }

    if (String(pendingChallenge.player) !== String(userId)) {
        return {
            valid: false,
            status: 403,
            message: 'This challenge is not assigned to you'
        };
    }

    if (String(pendingChallenge.challengeId) !== String(challengeId)) {
        return {
            valid: false,
            status: 400,
            message: 'Invalid challenge for this turn'
        };
    }

    if (
        !pendingChallenge.expiresAt ||
        Date.now() >= new Date(pendingChallenge.expiresAt).getTime()
    ) {
        return {
            valid: false,
            status: 410,
            message: 'Challenge time has expired'
        };
    }

    return {
        valid: true
    };
};

module.exports = validateChallenge;
