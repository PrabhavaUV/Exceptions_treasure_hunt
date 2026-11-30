import rateLimit from 'express-rate-limit';

/**
 * Protects login endpoints against credential brute-force attempts (20 req / 15 min per IP).
 */
export const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: 'Too many authentication attempts. Please wait a few minutes and try again.',
    code: 'RATE_LIMITED',
  },
});

/**
 * Limits answer guessing on /api/game/submit-answer (1 request per 3 seconds per team).
 * Keying by team ID avoids blocking multiple teams behind shared venue Wi-Fi NAT.
 */
export const answerRateLimiter = rateLimit({
  windowMs: 3 * 1000,
  max: 1,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => {
    if (req.team?._id) {
      return `team:${req.team._id.toString()}`;
    }
    return `ip:${req.ip}`;
  },
  message: {
    error: 'Slow down! Please wait a moment before submitting another answer.',
    code: 'RATE_LIMITED',
  },
});
