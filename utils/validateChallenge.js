
const validateChallenge = (gameRoom, userId, challengeId) => {
    // Sudden Death validation
    if (gameRoom.status === "suddenDeath") {
        const suddenDeath = gameRoom.suddenDeath;

        if (!suddenDeath || !suddenDeath.active || !suddenDeath.challengeId) {
            return {
                valid: false,
                status: 400,
                message: "No Sudden Death challenge is available",
            };
        }

        if (suddenDeath.winner) {
            return {
                valid: false,
                status: 409,
                message: "Sudden Death already has a winner",
            };
        }

        const eligiblePlayers = suddenDeath.eligiblePlayers || [];

        const isEligible = eligiblePlayers.some(
            (player) => String(player) === String(userId)
        );

        if (!isEligible) {
            return {
                valid: false,
                status: 403,
                message: "You are not eligible for Sudden Death",
            };
        }

        if (String(suddenDeath.challengeId) !== String(challengeId)) {
            return {
                valid: false,
                status: 400,
                message: "Invalid Sudden Death challenge",
            };
        }

        if (
            !suddenDeath.expiresAt ||
            Date.now() >= new Date(suddenDeath.expiresAt).getTime()
        ) {
            return {
                valid: false,
                status: 410,
                message: "Sudden Death challenge time has expired",
            };
        }

        return {
            valid: true,
            suddenDeath: true,
        };
    }

    // Normal challenge validation
    if (gameRoom.status !== "active") {
        return {
            valid: false,
            status: 400,
            message: "Game is not active",
        };
    }

    const pendingChallenge = gameRoom.pendingChallenge;

    if (!pendingChallenge || !pendingChallenge.challengeId) {
        return {
            valid: false,
            status: 400,
            message: "No active challenge",
        };
    }

    if (String(pendingChallenge.player) !== String(userId)) {
        return {
            valid: false,
            status: 403,
            message: "This challenge is not assigned to you",
        };
    }

    if (String(pendingChallenge.challengeId) !== String(challengeId)) {
        return {
            valid: false,
            status: 400,
            message: "Invalid challenge for this turn",
        };
    }

    if (
        !pendingChallenge.expiresAt ||
        Date.now() >= new Date(pendingChallenge.expiresAt).getTime()
    ) {
        return {
            valid: false,
            status: 410,
            message: "Challenge time has expired",
        };
    }

    return {
        valid: true,
        suddenDeath: false,
    };
};

module.exports = validateChallenge;
