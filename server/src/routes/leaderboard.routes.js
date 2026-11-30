import { Router } from 'express';
import { getLeaderboardSnapshot } from '../services/leaderboard.service.js';

const router = Router();

/**
 * GET /api/leaderboard
 * Public main-screen leaderboard snapshot. Use ?includeTest=true to include simulator teams.
 */
router.get('/', async (req, res, next) => {
  try {
    const includeTest = req.query.includeTest === 'true';
    const snapshot = await getLeaderboardSnapshot({ includeTest });
    res.json(snapshot);
  } catch (err) {
    next(err);
  }
});

export default router;
