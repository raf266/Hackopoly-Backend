
const router = require('express').Router();
const mongoose = require('mongoose');

const Challenge = require('../models/Challenge');
const Submission = require('../models/Submission');

const getChallengeFor = require('../utils/getChallengeFor');
const { verifyFlag } = require('../utils/flags');
const { flagLimiter } = require('../middleware/rateLimiters');

const verifyToken = require('../middleware/verifyToken');

router.use(verifyToken);


router.get('/', async (req, res) => {
    try {
        const challenges = await Challenge.find().select('-flagHash');

        res.status(200).json(challenges);

    } catch (error) {
        res.status(500).json({message: 'Failed to retrieve challenges'});
    }
});



router.get('/random', async (req, res) => {
    try {
        const { category, difficulty } = req.query;
        const level = Number(difficulty);

        if (
            typeof category !== 'string' ||
            !category.trim() ||
            !Number.isInteger(level) ||
            level < 1 ||
            level > 5
        ) {
            return res.status(400).json({
                message: 'Valid category and difficulty are required'
            });
        }

        const challenge = await getChallengeFor(
            category,
            level
        );

        if (!challenge) {
            return res.status(404).json({
                message: 'No matching challenge found'
            });
        }

        res.status(200).json(challenge);

    } catch (error) {
        res.status(500).json({
            message: 'Failed to retrieve challenge'
        });
    }
});



router.get('/:challengeId', async (req, res) => {
    try {
        const { challengeId } = req.params;

        if (!mongoose.isValidObjectId(challengeId)) {
            return res.status(400).json({
                message: 'Invalid challenge ID'
            });
        }

        const challenge = await Challenge.findById(
            challengeId
        ).select('-flagHash');

        if (!challenge) {
            return res.status(404).json({
                message: 'Challenge not found'
            });
        }

        res.status(200).json(challenge);

    } catch (error) {
        res.status(500).json({
            message: 'Failed to retrieve challenge'
        });
    }
});


router.post('/:challengeId/submit', flagLimiter, async (req, res) => {
    try {
        const { challengeId } = req.params;
        const { flag, gameId } = req.body;

        if (gameId != null) {
            return res.status(400).json({
                message: 'Multiplayer submissions are not supported yet'
            });
        }

        if (!mongoose.isValidObjectId(challengeId)) {
            return res.status(400).json({
                message: 'Invalid challenge ID'
            });
        }

        if (typeof flag !== 'string' || !flag.trim()) {
            return res.status(400).json({
                message: 'A valid flag is required'
            });
        }

        const challenge = await Challenge.findById(
            challengeId
        ).select('+flagHash');

        if (!challenge) {
            return res.status(404).json({
                message: 'Challenge not found'
            });
        }

        if (challenge.dynamicFlag) {
            return res.status(400).json({
                message: 'Dynamic flags are not supported yet'
            });
        }

        const correct = await verifyFlag(
            flag,
            challenge.flagHash
        );

        await Submission.create({
            userId: req.user._id,
            challengeId: challenge._id,
            gameId: null,
            correct: correct
        });

        res.status(200).json({
            correct: correct,
            message: correct
                ? 'Correct flag!'
                : 'Incorrect flag. Try again.'
        });

    } catch (error) {
        res.status(500).json({
            message: 'Failed to submit flag'
        });
    }
});

module.exports = router;
