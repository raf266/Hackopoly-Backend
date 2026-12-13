
const Challenge = require('../models/Challenge');

const getChallengeFor = async (category, difficulty) => {

    const challenges = await Challenge.find({
        category: category,
        difficulty: difficulty
    });

    if (challenges.length === 0) {
        return null;
    }

    const randomIndex = Math.floor(
        Math.random() * challenges.length
    );

    return challenges[randomIndex];
};

module.exports = getChallengeFor;
