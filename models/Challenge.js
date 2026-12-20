
const mongoose = require('mongoose');

const challengeSchema = new mongoose.Schema({
    title: {
        type: String,
        required: true,
        trim: true
    },

    description: {
        type: String,
        required: true
    },

    category: {
        type: String,
        required: true,
        enum: [
            'Phishing Analysis',
            'Web Security',
            'Digital Forensics',
            'Cryptography',
            'OSINT',
            'Networking',
            'Cloud Security',
            'Log Analysis',
            'Mixed',
            'Advanced CTF',
            'Prompt Injection',
            'Secrets Exposure'
        ]
    },

    difficulty: {
        type: Number,
        required: true,
        min: 1,
        max: 5
    },

    mode: {
    type: String,
    enum: ['game', 'practice'],
    default: 'game',
    required: true
    },

    flagHash: {
        type: String,
        required: function () {
            return !this.dynamicFlag;
        },
        select: false
    },

    dynamicFlag: {
        type: Boolean,
        default: false
    },

    hints: {
        type: [String],
        default: []
    },

    files: {
        type: [String],
        default: []
    }
});

const Challenge = mongoose.model('Challenge', challengeSchema);

module.exports = Challenge;
