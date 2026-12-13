
require('dotenv').config();

const mongoose = require('mongoose');
const Challenge = require('../models/Challenge');
const { hashFlag } = require('../utils/flags');

const seedChallenges = async () => {
    try {
        await mongoose.connect(process.env.MONGODB_URI);

        const challenges = [
            {
                title: 'Caesar Cipher',
                description:
                    'Decode VHFUHW using a Caesar cipher with a shift of 3. Submit your answer in the format FLAG{ANSWER}.',
                category: 'Cryptography',
                difficulty: 1,
                flagHash: await hashFlag('FLAG{SECRET}'),
                dynamicFlag: false,
                hints: [
                    'Move each letter three positions backwards.'
                ],
                files: []
            },
            {
                title: 'Suspicious Email',
                description:
                    'A suspicious email was received from support@bank-verify.example asking you to confirm your banking password. Identify the sender domain and submit it in the format FLAG{domain}.',
                category: 'Phishing Analysis',
                difficulty: 1,
                flagHash: await hashFlag('FLAG{bank-verify.example}'),
                dynamicFlag: false,
                hints: [
                    'Look at the part after the @ symbol.'
                ],
                files: []
            }
        ];

        for (const challenge of challenges) {
            await Challenge.updateOne(
                { title: challenge.title },
                { $setOnInsert: challenge },
                { upsert: true }
            );
        }

        console.log('Challenges seeded successfully');

    } catch (error) {
        console.error('Error seeding challenges:', error);
        process.exitCode = 1;
    } finally {
        await mongoose.disconnect();
    }
};

seedChallenges();
