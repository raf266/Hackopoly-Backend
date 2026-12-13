
const bcrypt = require('bcrypt');

const SALT_ROUNDS = 10;

const hashFlag = async (flag) => {
    if (typeof flag !== 'string' || !flag.trim()) {
        throw new Error('Invalid flag');
    }

    if (Buffer.byteLength(flag.trim(), 'utf8') > 72) {
        throw new Error('Flag is too long');
    }

    return await bcrypt.hash(flag.trim(), SALT_ROUNDS);
};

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

module.exports = {
    hashFlag,
    verifyFlag
};
