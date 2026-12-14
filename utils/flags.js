
const bcrypt = require('bcrypt');
const crypto = require('crypto');

const SALT_ROUNDS = 10;


// Hash static flags
const hashFlag = async (flag) => {
    if (typeof flag !== 'string' || !flag.trim()) {
        throw new Error('Invalid flag');
    }

    if (Buffer.byteLength(flag.trim(), 'utf8') > 72) {
        throw new Error('Flag is too long');
    }

    return await bcrypt.hash(flag.trim(), SALT_ROUNDS);
};


// Verify static flags
const verifyFlag = async (submittedFlag, flagHash) => {
    if (typeof submittedFlag !== 'string' || !flagHash) {
        return false;
    }

    if (Buffer.byteLength(submittedFlag.trim(), 'utf8') > 72) {
        return false;
    }

    return await bcrypt.compare(
        submittedFlag.trim(),
        flagHash
    );
};


// Generate a unique flag for each player
const generateDynamicFlag = (flagSeed, userId, challengeId) => {

// Generate player-specific dynamic flags
const generateDynamicFlag = (flagSeed, userId, challengeId) => {
    if (!flagSeed || !userId || !challengeId) {
        throw new Error('Missing flag generation parameters');
    }

    const data = `${userId}:${challengeId}`;

    const hash = crypto
        .createHmac('sha256', flagSeed)
        .update(data)
        .digest('hex')
        .slice(0, 24);

    return `FLAG{${hash}}`;
};


// Verify dynamic flags
const verifyDynamicFlag = (
    submittedFlag,
    flagSeed,
    userId,
    challengeId
) => {

    if (typeof submittedFlag !== 'string') {
        return false;
    }

    const expectedFlag = generateDynamicFlag(
        flagSeed,
        userId,
        challengeId
    );

    const submitted = Buffer.from(submittedFlag.trim());
    const expected = Buffer.from(expectedFlag);

    if (submitted.length !== expected.length) {
        return false;
    }

    return crypto.timingSafeEqual(submitted, expected);
};


module.exports = {
    hashFlag,
    verifyFlag,
    generateDynamicFlag,
    verifyDynamicFlag
};
