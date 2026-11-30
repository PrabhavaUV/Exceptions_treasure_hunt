import { Router } from 'express';
import { authenticateJWT, requireTeam } from '../middleware/auth.js';
import { answerRateLimiter } from '../middleware/rateLimiter.js';
import {
  getPlayerGameState,
  submitChallengeAnswer,
  unlockChallengeHint,
  verifyChallengeQr,
} from '../services/progression.service.js';

const router = Router();

router.use(authenticateJWT, requireTeam);

/**
 * GET /api/game/state
 * Returns sanitized event state, team progress, round gate status, and active challenge only.
 */
router.get('/state', async (req, res, next) => {
  try {
    const state = await getPlayerGameState(req.team, { touchActivity: true });
    res.json(state);
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/game/verify-qr
 * Verifies scanned QR token against team's exact active challenge.
 */
router.post('/verify-qr', async (req, res, next) => {
  try {
    const result = await verifyChallengeQr(req.team._id, req.body?.qrToken);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/game/submit-answer
 * Validates normalized text answer for active text_puzzle or unlocked qr_then_text challenge.
 */
router.post('/submit-answer', answerRateLimiter, async (req, res, next) => {
  try {
    const result = await submitChallengeAnswer(req.team._id, req.body?.answer);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/game/hint
 * Unlocks hintText for the active challenge and deducts hintCost once (floor 0).
 */
router.post('/hint', async (req, res, next) => {
  try {
    const result = await unlockChallengeHint(req.team._id);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

export default router;
