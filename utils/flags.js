const bcrypt = require('bcrypt');
const crypto = require('crypto');

const SALT_ROUNDS = 10;

const normalizeFlag = (flag) => {
    return flag.trim().toLowerCase();
};

// Hash static flags
const hashFlag = async (flag) => {
    if (typeof flag !== 'string' || !flag.trim()) {
        throw new Error('Invalid flag');
    }
    const normalized = normalizeFlag(flag);
    if (Buffer.byteLength(normalized, 'utf8') > 72) {
        throw new Error('Flag is too long');
    }
    return await bcrypt.hash(normalized, SALT_ROUNDS);
};

// Verify static flags
const verifyFlag = async (submittedFlag, flagHash) => {
    if (typeof submittedFlag !== 'string' || !submittedFlag.trim() || !flagHash) {
        return false;
    }
    const normalized = normalizeFlag(submittedFlag);
    if (Buffer.byteLength(normalized, 'utf8') > 72) {
        return false;
    }
    const correct = await bcrypt.compare(normalized, flagHash);
    if (correct) {
        return true;
    }

    // Preserve exact-case verification for older hashes
    const original = submittedFlag.trim();
    if (
        original !== normalized &&
        Buffer.byteLength(original, 'utf8') <= 72
    ) {
        return await bcrypt.compare(original, flagHash);
    }
    return false;
};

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
    const submitted = Buffer.from(normalizeFlag(submittedFlag));
    const expected = Buffer.from(normalizeFlag(expectedFlag));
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