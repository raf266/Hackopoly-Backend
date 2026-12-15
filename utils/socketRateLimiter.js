
const attempts = new Map();

const MAX_ATTEMPTS = 5;
const WINDOW_MS = 60 * 1000;

const checkFlagRateLimit = (userId) => {
    const key = String(userId);
    const now = Date.now();

    const previousAttempts = attempts.get(key) || [];

    const recentAttempts = previousAttempts.filter(
        timestamp => now - timestamp < WINDOW_MS
    );

    if (recentAttempts.length >= MAX_ATTEMPTS) {
        return {
            allowed: false,
            status: 429,
            message: 'Too many flag attempts. Please try again later.',
            retryAfter: Math.ceil(
                (recentAttempts[0] + WINDOW_MS - now) / 1000
            )
        };
    }

    recentAttempts.push(now);
    attempts.set(key, recentAttempts);

    return {
        allowed: true,
        remaining: MAX_ATTEMPTS - recentAttempts.length
    };
};

const cleanup = setInterval(() => {
    const now = Date.now();

    for (const [key, timestamps] of attempts) {
        const recent = timestamps.filter(
            timestamp => now - timestamp < WINDOW_MS
        );

        if (recent.length === 0) {
            attempts.delete(key);
        } else {
            attempts.set(key, recent);
        }
    }
}, WINDOW_MS);

cleanup.unref();

module.exports = checkFlagRateLimit;
