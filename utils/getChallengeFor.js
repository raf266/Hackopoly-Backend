
const Challenge = require('../models/Challenge');

const getChallengeFor = async (category, difficulty) => {

    // Find challenges matching category and difficulty
    let challenges = await Challenge.find({
        category,
        difficulty
    }).select('-flagHash');

    // Fallback to any difficulty within the same category
    if (challenges.length === 0) {
        challenges = await Challenge.find({
            category
        }).select('-flagHash');
    }

    // Mixed territory can use any category
    if (challenges.length === 0 && category === 'Mixed') {
        challenges = await Challenge.find({
            dynamicFlag: false
        }).select('-flagHash');
    }

    // No available challenges
    if (challenges.length === 0) {
        return null;
    }

    // Select a random challenge
    const randomIndex = Math.floor(
        Math.random() * challenges.length
    );

    return challenges[randomIndex];
};

module.exports = getChallengeFor;
