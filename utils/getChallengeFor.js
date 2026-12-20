const Challenge = require('../models/Challenge');

const getChallengeFor = async (
    category,
    difficulty,
    mode = 'game',
    excludedChallengeIds = []
) => {
    if (!['game', 'practice'].includes(mode)) {
        throw new Error('Invalid challenge mode');
    }

    const modeFilter = mode === 'practice'
        ? { mode: 'practice', dynamicFlag: false }
        : { mode: { $in: ['game', null] } };

    const findChallenges = async (excludedIds) => {
        const exclusionFilter = {
            _id: { $nin: excludedIds }
        };

        let challenges = await Challenge.find({
            ...modeFilter,
            ...exclusionFilter,
            category,
            difficulty
        }).select('-flagHash');

        if (challenges.length === 0) {
            challenges = await Challenge.find({
                ...modeFilter,
                ...exclusionFilter,
                category
            }).select('-flagHash');
        }

        if (challenges.length === 0 && category === 'Mixed') {
            challenges = await Challenge.find({
                ...modeFilter,
                ...exclusionFilter,
                dynamicFlag: false
            }).select('-flagHash');
        }

        return challenges;
    };

    let challenges = await findChallenges(excludedChallengeIds);

    if (challenges.length === 0 && excludedChallengeIds.length > 0) {
        challenges = await findChallenges([]);
    }

    if (challenges.length === 0) {
        return null;
    }

    const randomIndex = Math.floor(
        Math.random() * challenges.length
    );

    return challenges[randomIndex];
};

module.exports = getChallengeFor;