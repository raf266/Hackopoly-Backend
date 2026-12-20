const Challenge = require('../models/Challenge');

const getSuddenDeathChallenge = async (excludedChallengeIds = []) => {
    const challenges = await Challenge.find({
        mode: { $in: ['game', null] },
        category: 'Advanced CTF',
        difficulty: 5,
        dynamicFlag: false,
        _id: { $nin: excludedChallengeIds }
    }).select('-flagHash');

    if (challenges.length === 0) {
        return null;
    }

    const randomIndex = Math.floor(
        Math.random() * challenges.length
    );

    return challenges[randomIndex];
};

module.exports = getSuddenDeathChallenge;