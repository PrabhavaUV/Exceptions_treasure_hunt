import { Router } from 'express';
import { getDbStatus } from '../config/db.js';
import GameState from '../models/GameState.js';
import { getConnectedSocketsCount } from '../sockets/index.js';

const router = Router();

/**
 * GET /api/health
 * Public connectivity, database, event status, and Socket.IO telemetry endpoint.
 */
router.get('/', async (_req, res, next) => {
  try {
    const { dbState, dbStatus } = getDbStatus();
    const isConnected = dbState === 1;

    let eventName = 'The Golden Ticket';
    let eventTagline = "This time it's not a scam, it's a surprise.";
    let eventStatus = 'waiting';

    if (isConnected) {
      const gameState = await GameState.findOne({ key: 'global' }).lean();
      if (gameState) {
        eventName = gameState.eventName;
        eventTagline = gameState.eventTagline;
        eventStatus = gameState.eventStatus;
      }
    }

    res.json({
      ok: isConnected,
      eventName,
      eventTagline,
      dbState,
      dbStatus,
      connectedSockets: getConnectedSocketsCount(),
      eventStatus,
      serverTime: new Date().toISOString(),
      uptimeSec: Math.floor(process.uptime()),
    });
  } catch (err) {
    next(err);
  }
});

export default router;
