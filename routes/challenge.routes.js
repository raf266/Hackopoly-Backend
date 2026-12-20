const router = require('express').Router();
const mongoose = require('mongoose');
const Challenge = require('../models/Challenge');
const Submission = require('../models/Submission');
const getChallengeFor = require('../utils/getChallengeFor');
const { verifyFlag } = require('../utils/flags');
const { flagLimiter } = require('../middleware/rateLimiters');
const verifyToken = require('../middleware/verifyToken');

router.use(verifyToken);

// Get all practice challenges
router.get('/', async (req, res) => {
    try {
        const challenges = await Challenge.find({
            mode: 'practice',
            dynamicFlag: false
        }).select('-flagHash');

        res.status(200).json(challenges);
    } catch (error) {
        console.error('Failed to retrieve practice challenges:', error);
        res.status(500).json({
            message: 'Failed to retrieve challenges'
        });
    }
});

// Get a random practice challenge
router.get('/random', async (req, res) => {
    try {
        const { category, difficulty, exclude = '' } = req.query;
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

        if (typeof exclude !== 'string') {
            return res.status(400).json({
                message: 'Invalid excluded challenge IDs'
            });
        }

        const excludedChallengeIds = exclude
            .split(',')
            .map((id) => id.trim())
            .filter(Boolean);

        if (
            excludedChallengeIds.length > 100 ||
            !excludedChallengeIds.every(
                (id) => mongoose.isValidObjectId(id)
            )
        ) {
            return res.status(400).json({
                message: 'Invalid excluded challenge IDs'
            });
        }

        const challenge = await getChallengeFor(
            category,
            level,
            'practice',
            excludedChallengeIds
        );

        if (!challenge) {
            return res.status(404).json({
                message: 'No matching challenge found'
            });
        }

        res.status(200).json(challenge);
    } catch (error) {
        console.error('Failed to retrieve random challenge:', error);
        res.status(500).json({
            message: 'Failed to retrieve challenge'
        });
    }
});

// Get a specific practice challenge
router.get('/:challengeId', async (req, res) => {
    try {
        const { challengeId } = req.params;

        if (!mongoose.isValidObjectId(challengeId)) {
            return res.status(400).json({
                message: 'Invalid challenge ID'
            });
        }

        const challenge = await Challenge.findOne({
            _id: challengeId,
            mode: 'practice',
            dynamicFlag: false
        }).select('-flagHash');

        if (!challenge) {
            return res.status(404).json({
                message: 'Challenge not found'
            });
        }

        res.status(200).json(challenge);
    } catch (error) {
        console.error('Failed to retrieve challenge:', error);
        res.status(500).json({
            message: 'Failed to retrieve challenge'
        });
    }
});

// Submit a practice flag
router.post('/:challengeId/submit', flagLimiter, async (req, res) => {
    try {
        const { challengeId } = req.params;
        const { flag, gameId } = req.body;

        if (gameId != null) {
            return res.status(400).json({
                message: 'Multiplayer submissions are not supported through this endpoint'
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

        const challenge = await Challenge.findOne({
            _id: challengeId,
            mode: 'practice',
            dynamicFlag: false
        }).select('+flagHash');

        if (!challenge) {
            return res.status(404).json({
                message: 'Challenge not found'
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
        console.error('Failed to submit flag:', error);
        res.status(500).json({
            message: 'Failed to submit flag'
        });
    }
});

module.exports = router;