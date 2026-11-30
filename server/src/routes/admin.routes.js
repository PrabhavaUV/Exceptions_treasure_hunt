import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { Router } from 'express';
import { authenticateJWT, requireAdmin, requireSuperAdmin } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import Challenge from '../models/Challenge.js';
import GameState from '../models/GameState.js';
import Round from '../models/Round.js';
import Submission from '../models/Submission.js';
import Team from '../models/Team.js';
import {
  broadcastLeaderboard,
  buildRankedEntries,
} from '../services/leaderboard.service.js';
import { normalizeAcceptedAnswers } from '../services/normalize.util.js';
import { getIO } from '../sockets/index.js';

const router = Router();

router.use(authenticateJWT, requireAdmin);

function serializeChallenge(ch) {
  return {
    id: ch._id.toString(),
    roundId: ch.roundId.toString(),
    order: ch.order,
    title: ch.title,
    clueText: ch.clueText,
    puzzleText: ch.puzzleText || '',
    mediaUrl: ch.mediaUrl || '',
    type: ch.type,
    qrToken: ch.qrToken,
    acceptedAnswers: ch.acceptedAnswers || [],
    points: ch.points,
    hintText: ch.hintText || '',
    hintCost: ch.hintCost,
    locationNote: ch.locationNote || '',
    isActive: ch.isActive,
    createdAt: ch.createdAt,
    updatedAt: ch.updatedAt,
  };
}

function serializeRound(round, challenges = [], teamCount = 0) {
  return {
    id: round._id.toString(),
    roundNumber: round.roundNumber,
    title: round.title,
    description: round.description || '',
    status: round.status,
    qualificationLimit: round.qualificationLimit ?? null,
    rulesConfig: round.rulesConfig || {},
    teamCount,
    challenges: challenges.map(serializeChallenge),
    createdAt: round.createdAt,
    updatedAt: round.updatedAt,
  };
}

function serializeTeamAdmin(team) {
  return {
    id: team._id.toString(),
    teamName: team.teamName,
    teamCode: team.teamCode,
    currentRoundNumber: team.currentRoundNumber,
    currentChallengeOrder: team.currentChallengeOrder,
    schruteBucks: team.schruteBucks,
    hintsUsed: team.hintsUsed,
    lastSolvedAt: team.lastSolvedAt,
    lastActiveAt: team.lastActiveAt,
    status: team.status,
    isTestTeam: Boolean(team.isTestTeam),
    createdAt: team.createdAt,
    updatedAt: team.updatedAt,
  };
}

// ---------------------------------------------------------------------------
// Game State, Announcements & Milestones
// ---------------------------------------------------------------------------

router.get('/game-state', async (_req, res, next) => {
  try {
    const gameState = await GameState.findOne({ key: 'global' }).lean();
    res.json({ gameState });
  } catch (err) {
    next(err);
  }
});

router.patch('/game-state', requireSuperAdmin, async (req, res, next) => {
  try {
    const { eventStatus, eventName, eventTagline } = req.body || {};
    const updates = {};

    if (eventStatus !== undefined) {
      if (!['waiting', 'live', 'paused', 'ended'].includes(eventStatus)) {
        throw new AppError('Invalid eventStatus value', 400, 'VALIDATION_ERROR');
      }
      updates.eventStatus = eventStatus;
    }

    if (eventName !== undefined) {
      if (typeof eventName !== 'string' || !eventName.trim()) {
        throw new AppError('eventName cannot be empty', 400, 'VALIDATION_ERROR');
      }
      updates.eventName = eventName.trim();
    }

    if (eventTagline !== undefined) {
      if (typeof eventTagline !== 'string') {
        throw new AppError('eventTagline must be a string', 400, 'VALIDATION_ERROR');
      }
      updates.eventTagline = eventTagline.trim();
    }

    const gameState = await GameState.findOneAndUpdate(
      { key: 'global' },
      { $set: updates },
      { new: true }
    );

    const io = getIO();
    io?.emit('game:statusChanged', {
      eventStatus: gameState.eventStatus,
      eventName: gameState.eventName,
      eventTagline: gameState.eventTagline,
      updatedAt: new Date().toISOString(),
    });

    res.json({ gameState });
  } catch (err) {
    next(err);
  }
});

router.post('/announcements', requireSuperAdmin, async (req, res, next) => {
  try {
    const { message = '', active = false } = req.body || {};
    const trimmed = String(message).trim();
    const isActive = Boolean(active);

    if (isActive && !trimmed) {
      throw new AppError(
        'Announcement message is required when active is true',
        400,
        'VALIDATION_ERROR'
      );
    }

    const announcement = {
      message: isActive ? trimmed : '',
      active: isActive,
      sentAt: isActive ? new Date() : null,
    };

    const gameState = await GameState.findOneAndUpdate(
      { key: 'global' },
      { $set: { activeAnnouncement: announcement } },
      { new: true }
    );

    const io = getIO();
    io?.emit('game:announcement', {
      message: announcement.message,
      active: announcement.active,
      sentAt: announcement.sentAt ? announcement.sentAt.toISOString() : null,
    });

    res.json({ gameState });
  } catch (err) {
    next(err);
  }
});

router.post('/milestones/trigger', requireSuperAdmin, async (req, res, next) => {
  try {
    const { title, subtitle = '', teamName = '' } = req.body || {};
    if (typeof title !== 'string' || !title.trim()) {
      throw new AppError('Milestone title is required', 400, 'VALIDATION_ERROR');
    }

    const milestone = {
      id: crypto.randomUUID(),
      title: title.trim(),
      subtitle: String(subtitle || '').trim(),
      teamName: String(teamName || '').trim(),
      timestamp: new Date().toISOString(),
    };

    const io = getIO();
    io?.to('leaderboard').to('admin').emit('event:milestone', milestone);

    res.json({ ok: true, milestone });
  } catch (err) {
    next(err);
  }
});

// ---------------------------------------------------------------------------
// Rounds (3 Fixed Rounds)
// ---------------------------------------------------------------------------

router.get('/rounds', async (_req, res, next) => {
  try {
    const [rounds, challenges, teams] = await Promise.all([
      Round.find().sort({ roundNumber: 1 }).lean(),
      Challenge.find().sort({ order: 1 }).lean(),
      Team.find({ status: { $ne: 'disqualified' } })
        .select('currentRoundNumber')
        .lean(),
    ]);

    const challengesByRound = new Map();
    for (const ch of challenges) {
      const key = ch.roundId.toString();
      if (!challengesByRound.has(key)) challengesByRound.set(key, []);
      challengesByRound.get(key).push(ch);
    }

    const teamCounts = new Map();
    for (const t of teams) {
      teamCounts.set(t.currentRoundNumber, (teamCounts.get(t.currentRoundNumber) || 0) + 1);
    }

    const payload = rounds.map((r) =>
      serializeRound(
        r,
        challengesByRound.get(r._id.toString()) || [],
        teamCounts.get(r.roundNumber) || 0
      )
    );

    res.json({ rounds: payload });
  } catch (err) {
    next(err);
  }
});

router.patch('/rounds/:id', requireSuperAdmin, async (req, res, next) => {
  try {
    const round = await Round.findById(req.params.id);
    if (!round) {
      throw new AppError('Round not found', 404, 'ROUND_NOT_FOUND');
    }

    const { title, description, status, qualificationLimit, rulesConfig } = req.body || {};

    if (title !== undefined) {
      if (typeof title !== 'string' || !title.trim()) {
        throw new AppError('Round title cannot be empty', 400, 'VALIDATION_ERROR');
      }
      round.title = title.trim();
    }

    if (description !== undefined) {
      if (typeof description !== 'string') {
        throw new AppError('Round description must be a string', 400, 'VALIDATION_ERROR');
      }
      round.description = description.trim();
    }

    if (status !== undefined) {
      if (!['locked', 'active', 'completed'].includes(status)) {
        throw new AppError('Invalid round status', 400, 'VALIDATION_ERROR');
      }
      round.status = status;
    }

    if (qualificationLimit !== undefined) {
      if (qualificationLimit === null || qualificationLimit === '') {
        round.qualificationLimit = null;
      } else {
        const parsed = Number(qualificationLimit);
        if (!Number.isInteger(parsed) || parsed < 1) {
          throw new AppError(
            'qualificationLimit must be null or a positive integer',
            400,
            'VALIDATION_ERROR'
          );
        }
        round.qualificationLimit = parsed;
      }
    }

    if (rulesConfig !== undefined) {
      if (typeof rulesConfig !== 'object' || rulesConfig === null || Array.isArray(rulesConfig)) {
        throw new AppError('rulesConfig must be a JSON object', 400, 'VALIDATION_ERROR');
      }
      round.rulesConfig = rulesConfig;
      round.markModified('rulesConfig');
    }

    await round.save();

    const challenges = await Challenge.find({ roundId: round._id }).sort({ order: 1 }).lean();
    const teamCount = await Team.countDocuments({
      currentRoundNumber: round.roundNumber,
      status: { $ne: 'disqualified' },
    });

    const io = getIO();
    io?.emit('round:statusChanged', {
      roundId: round._id.toString(),
      roundNumber: round.roundNumber,
      status: round.status,
      title: round.title,
    });
    io?.to('admin').emit('rounds:updated', {
      roundId: round._id.toString(),
      updatedAt: new Date().toISOString(),
    });

    res.json({ round: serializeRound(round, challenges, teamCount) });
  } catch (err) {
    next(err);
  }
});

router.post('/rounds/:id/apply-qualification', requireSuperAdmin, async (req, res, next) => {
  try {
    const round = await Round.findById(req.params.id);
    if (!round) {
      throw new AppError('Round not found', 404, 'ROUND_NOT_FOUND');
    }

    const rawLimit =
      req.body?.qualificationLimit !== undefined
        ? req.body.qualificationLimit
        : round.qualificationLimit;

    const limit = Number(rawLimit);
    if (!Number.isInteger(limit) || limit < 1) {
      throw new AppError(
        'Set a valid positive qualificationLimit before applying qualification.',
        400,
        'VALIDATION_ERROR'
      );
    }

    if (req.body?.qualificationLimit !== undefined && round.qualificationLimit !== limit) {
      round.qualificationLimit = limit;
      await round.save();
    }

    const activeTeams = await Team.find({ status: 'active' }).lean();
    const ranked = buildRankedEntries(activeTeams, new Map([[1, []], [2, []], [3, []]]));

    const qualifiedIds = ranked.slice(0, limit).map((t) => t.id);
    const eliminatedIds = ranked.slice(limit).map((t) => t.id);

    if (eliminatedIds.length > 0) {
      await Team.updateMany(
        { _id: { $in: eliminatedIds } },
        { $set: { status: 'eliminated' } }
      );
    }

    await broadcastLeaderboard();

    res.json({
      roundNumber: round.roundNumber,
      qualificationLimit: limit,
      qualifiedCount: qualifiedIds.length,
      eliminatedCount: eliminatedIds.length,
    });
  } catch (err) {
    next(err);
  }
});

// ---------------------------------------------------------------------------
// Challenges
// ---------------------------------------------------------------------------

router.post('/rounds/:roundId/challenges', requireSuperAdmin, async (req, res, next) => {
  try {
    const round = await Round.findById(req.params.roundId);
    if (!round) {
      throw new AppError('Round not found', 404, 'ROUND_NOT_FOUND');
    }

    const {
      title,
      clueText,
      puzzleText = '',
      mediaUrl = '',
      type = 'qr_then_text',
      acceptedAnswers = [],
      points = 100,
      hintText = '',
      hintCost = 25,
      locationNote = '',
      isActive = true,
    } = req.body || {};

    if (typeof title !== 'string' || !title.trim()) {
      throw new AppError('Challenge title is required', 400, 'VALIDATION_ERROR');
    }
    if (typeof clueText !== 'string' || !clueText.trim()) {
      throw new AppError('Clue text is required', 400, 'VALIDATION_ERROR');
    }
    if (!['qr_only', 'text_puzzle', 'qr_then_text'].includes(type)) {
      throw new AppError('Invalid challenge type', 400, 'VALIDATION_ERROR');
    }

    const normalizedAnswers = normalizeAcceptedAnswers(acceptedAnswers);
    if (type !== 'qr_only' && normalizedAnswers.length === 0) {
      throw new AppError(
        'At least one accepted answer is required for text puzzle challenges',
        400,
        'VALIDATION_ERROR'
      );
    }

    const lastChallenge = await Challenge.findOne({ roundId: round._id })
      .sort({ order: -1 })
      .select('order')
      .lean();
    const nextOrder = (lastChallenge?.order || 0) + 1;

    const challenge = await Challenge.create({
      roundId: round._id,
      order: nextOrder,
      title: title.trim(),
      clueText: clueText.trim(),
      puzzleText: String(puzzleText || '').trim(),
      mediaUrl: String(mediaUrl || '').trim(),
      type,
      acceptedAnswers: type === 'qr_only' ? [] : normalizedAnswers,
      points: Math.max(0, Number(points) || 0),
      hintText: String(hintText || '').trim(),
      hintCost: Math.max(0, Number(hintCost) || 0),
      locationNote: String(locationNote || '').trim(),
      isActive: Boolean(isActive),
    });

    const io = getIO();
    io?.to('admin').emit('rounds:updated', {
      roundId: round._id.toString(),
      updatedAt: new Date().toISOString(),
    });
    await broadcastLeaderboard();

    res.status(201).json({ challenge: serializeChallenge(challenge) });
  } catch (err) {
    next(err);
  }
});

router.patch('/challenges/:id', requireSuperAdmin, async (req, res, next) => {
  try {
    const challenge = await Challenge.findById(req.params.id);
    if (!challenge) {
      throw new AppError('Challenge not found', 404, 'CHALLENGE_NOT_FOUND');
    }

    const {
      title,
      clueText,
      puzzleText,
      mediaUrl,
      type,
      acceptedAnswers,
      points,
      hintText,
      hintCost,
      locationNote,
      isActive,
    } = req.body || {};

    if (title !== undefined) {
      if (typeof title !== 'string' || !title.trim()) {
        throw new AppError('Challenge title cannot be empty', 400, 'VALIDATION_ERROR');
      }
      challenge.title = title.trim();
    }

    if (clueText !== undefined) {
      if (typeof clueText !== 'string' || !clueText.trim()) {
        throw new AppError('Clue text cannot be empty', 400, 'VALIDATION_ERROR');
      }
      challenge.clueText = clueText.trim();
    }

    if (puzzleText !== undefined) challenge.puzzleText = String(puzzleText || '').trim();
    if (mediaUrl !== undefined) challenge.mediaUrl = String(mediaUrl || '').trim();
    if (hintText !== undefined) challenge.hintText = String(hintText || '').trim();
    if (locationNote !== undefined) challenge.locationNote = String(locationNote || '').trim();
    if (points !== undefined) challenge.points = Math.max(0, Number(points) || 0);
    if (hintCost !== undefined) challenge.hintCost = Math.max(0, Number(hintCost) || 0);
    if (isActive !== undefined) challenge.isActive = Boolean(isActive);

    if (type !== undefined) {
      if (!['qr_only', 'text_puzzle', 'qr_then_text'].includes(type)) {
        throw new AppError('Invalid challenge type', 400, 'VALIDATION_ERROR');
      }
      challenge.type = type;
    }

    if (acceptedAnswers !== undefined) {
      challenge.acceptedAnswers = normalizeAcceptedAnswers(acceptedAnswers);
    }

    if (challenge.type === 'qr_only') {
      challenge.acceptedAnswers = [];
    } else if (challenge.acceptedAnswers.length === 0) {
      throw new AppError(
        'At least one accepted answer is required for text puzzle challenges',
        400,
        'VALIDATION_ERROR'
      );
    }

    await challenge.save();

    const io = getIO();
    io?.to('admin').emit('rounds:updated', {
      roundId: challenge.roundId.toString(),
      updatedAt: new Date().toISOString(),
    });
    await broadcastLeaderboard();

    res.json({ challenge: serializeChallenge(challenge) });
  } catch (err) {
    next(err);
  }
});

router.delete('/challenges/:id', requireSuperAdmin, async (req, res, next) => {
  try {
    const challenge = await Challenge.findById(req.params.id);
    if (!challenge) {
      throw new AppError('Challenge not found', 404, 'CHALLENGE_NOT_FOUND');
    }

    const { roundId, order: deletedOrder } = challenge;
    const round = await Round.findById(roundId).lean();

    await Challenge.deleteOne({ _id: challenge._id });

    await Team.updateMany(
      {},
      {
        $pull: {
          qrUnlockedChallenges: challenge._id,
          hintsUnlockedChallenges: challenge._id,
        },
      }
    );

    const remaining = await Challenge.find({ roundId }).sort({ order: 1 }).select('_id').lean();
    if (remaining.length > 0) {
      await Challenge.bulkWrite(
        remaining.map((item, idx) => ({
          updateOne: {
            filter: { _id: item._id },
            update: { $set: { order: idx + 1 } },
          },
        }))
      );
    }

    if (round) {
      await Team.updateMany(
        {
          currentRoundNumber: round.roundNumber,
          currentChallengeOrder: { $gt: deletedOrder },
        },
        { $inc: { currentChallengeOrder: -1 } }
      );
    }

    const io = getIO();
    io?.to('admin').emit('rounds:updated', {
      roundId: roundId.toString(),
      updatedAt: new Date().toISOString(),
    });
    await broadcastLeaderboard();

    res.json({
      deletedId: challenge._id.toString(),
      remainingCount: remaining.length,
    });
  } catch (err) {
    next(err);
  }
});

router.patch('/rounds/:roundId/reorder', requireSuperAdmin, async (req, res, next) => {
  try {
    const round = await Round.findById(req.params.roundId);
    if (!round) {
      throw new AppError('Round not found', 404, 'ROUND_NOT_FOUND');
    }

    const { orderedIds } = req.body || {};
    if (!Array.isArray(orderedIds) || orderedIds.length === 0) {
      throw new AppError('orderedIds must be a non-empty array', 400, 'VALIDATION_ERROR');
    }

    const existing = await Challenge.find({ roundId: round._id }).select('_id').lean();
    const existingSet = new Set(existing.map((c) => c._id.toString()));
    const requestedSet = new Set(orderedIds.map(String));

    if (existingSet.size !== requestedSet.size || existingSet.size !== orderedIds.length) {
      throw new AppError(
        'orderedIds must include every challenge in the round exactly once',
        400,
        'VALIDATION_ERROR'
      );
    }

    for (const id of requestedSet) {
      if (!existingSet.has(id)) {
        throw new AppError(`Challenge ${id} does not belong to this round`, 400, 'VALIDATION_ERROR');
      }
    }

    await Challenge.bulkWrite(
      orderedIds.map((id, index) => ({
        updateOne: {
          filter: { _id: id, roundId: round._id },
          update: { $set: { order: index + 1 } },
        },
      }))
    );

    const io = getIO();
    io?.to('admin').emit('rounds:updated', {
      roundId: round._id.toString(),
      updatedAt: new Date().toISOString(),
    });
    await broadcastLeaderboard();

    res.json({ ok: true, orderedIds });
  } catch (err) {
    next(err);
  }
});

router.post('/challenges/:id/regenerate-qr', requireSuperAdmin, async (req, res, next) => {
  try {
    const challenge = await Challenge.findById(req.params.id);
    if (!challenge) {
      throw new AppError('Challenge not found', 404, 'CHALLENGE_NOT_FOUND');
    }

    challenge.qrToken = crypto.randomBytes(16).toString('hex');
    await challenge.save();

    await Team.updateMany({}, { $pull: { qrUnlockedChallenges: challenge._id } });

    const io = getIO();
    io?.to('admin').emit('rounds:updated', {
      roundId: challenge.roundId.toString(),
      updatedAt: new Date().toISOString(),
    });

    res.json({ challenge: serializeChallenge(challenge) });
  } catch (err) {
    next(err);
  }
});

// ---------------------------------------------------------------------------
// Teams
// ---------------------------------------------------------------------------

router.get('/teams', async (_req, res, next) => {
  try {
    const teams = await Team.find().lean();
    const ranked = buildRankedEntries(teams, new Map([[1, []], [2, []], [3, []]]));
    const rankById = new Map(ranked.map((r) => [r.id, r.rank]));

    const sortedTeams = teams
      .map((t) => ({
        ...serializeTeamAdmin(t),
        rank: rankById.get(t._id.toString()) || null,
      }))
      .sort((a, b) => (a.rank ?? Number.MAX_SAFE_INTEGER) - (b.rank ?? Number.MAX_SAFE_INTEGER));

    res.json({ teams: sortedTeams });
  } catch (err) {
    next(err);
  }
});

router.post('/teams', requireSuperAdmin, async (req, res, next) => {
  try {
    const { teamName, teamCode, password, isTestTeam = false } = req.body || {};

    if (typeof teamName !== 'string' || !teamName.trim()) {
      throw new AppError('teamName is required', 400, 'VALIDATION_ERROR');
    }
    if (typeof teamCode !== 'string' || !teamCode.trim()) {
      throw new AppError('teamCode is required', 400, 'VALIDATION_ERROR');
    }
    if (typeof password !== 'string' || !password) {
      throw new AppError('password is required', 400, 'VALIDATION_ERROR');
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const team = await Team.create({
      teamName: teamName.trim(),
      teamCode: teamCode.trim().toUpperCase(),
      passwordHash,
      isTestTeam: Boolean(isTestTeam),
    });

    await broadcastLeaderboard();
    res.status(201).json({ team: serializeTeamAdmin(team) });
  } catch (err) {
    next(err);
  }
});

router.post('/teams/bulk', requireSuperAdmin, async (req, res, next) => {
  try {
    const rawList = Array.isArray(req.body) ? req.body : req.body?.teams;
    if (!Array.isArray(rawList) || rawList.length === 0) {
      throw new AppError('Provide a non-empty array of teams', 400, 'VALIDATION_ERROR');
    }

    const docs = [];
    const seenNames = new Set();
    const seenCodes = new Set();

    for (let i = 0; i < rawList.length; i += 1) {
      const entry = rawList[i] || {};
      const teamName = typeof entry.teamName === 'string' ? entry.teamName.trim() : '';
      const teamCode = typeof entry.teamCode === 'string' ? entry.teamCode.trim().toUpperCase() : '';
      const password = typeof entry.password === 'string' ? entry.password : '';

      if (!teamName || !teamCode || !password) {
        throw new AppError(
          `Row ${i + 1}: teamName, teamCode, and password are required`,
          400,
          'VALIDATION_ERROR'
        );
      }

      if (seenNames.has(teamName.toLowerCase()) || seenCodes.has(teamCode)) {
        throw new AppError(
          `Row ${i + 1}: Duplicate teamName or teamCode in bulk payload (${teamCode})`,
          400,
          'VALIDATION_ERROR'
        );
      }
      seenNames.add(teamName.toLowerCase());
      seenCodes.add(teamCode);

      const passwordHash = await bcrypt.hash(password, 10);
      docs.push({
        teamName,
        teamCode,
        passwordHash,
        isTestTeam: Boolean(entry.isTestTeam),
      });
    }

    const created = await Team.insertMany(docs);
    await broadcastLeaderboard();

    res.status(201).json({
      createdCount: created.length,
      teams: created.map(serializeTeamAdmin),
    });
  } catch (err) {
    next(err);
  }
});

// Registered BEFORE /teams/:id so Express does not treat "test-cleanup" as an ID
router.delete('/teams/test-cleanup', requireSuperAdmin, async (_req, res, next) => {
  try {
    const testTeams = await Team.find({ isTestTeam: true }).select('_id').lean();
    const ids = testTeams.map((t) => t._id);

    let deletedSubmissionsCount = 0;
    if (ids.length > 0) {
      const subRes = await Submission.deleteMany({ teamId: { $in: ids } });
      deletedSubmissionsCount = subRes.deletedCount || 0;
      await Round.updateMany(
        { firstCompletedBy: { $in: ids } },
        { $set: { firstCompletedBy: null } }
      );
      await Team.deleteMany({ _id: { $in: ids } });
    }

    await broadcastLeaderboard();

    res.json({
      deletedTeamsCount: ids.length,
      deletedSubmissionsCount,
    });
  } catch (err) {
    next(err);
  }
});

router.patch('/teams/:id', requireSuperAdmin, async (req, res, next) => {
  try {
    const team = await Team.findById(req.params.id);
    if (!team) {
      throw new AppError('Team not found', 404, 'TEAM_NOT_FOUND');
    }

    const {
      teamName,
      teamCode,
      schruteBucks,
      schruteBucksDelta,
      currentRoundNumber,
      currentChallengeOrder,
      status,
    } = req.body || {};

    if (teamName !== undefined) {
      if (typeof teamName !== 'string' || !teamName.trim()) {
        throw new AppError('teamName cannot be empty', 400, 'VALIDATION_ERROR');
      }
      team.teamName = teamName.trim();
    }

    if (teamCode !== undefined) {
      if (typeof teamCode !== 'string' || !teamCode.trim()) {
        throw new AppError('teamCode cannot be empty', 400, 'VALIDATION_ERROR');
      }
      team.teamCode = teamCode.trim().toUpperCase();
    }

    if (schruteBucksDelta !== undefined) {
      const delta = Number(schruteBucksDelta);
      if (!Number.isFinite(delta)) {
        throw new AppError('schruteBucksDelta must be a valid number', 400, 'VALIDATION_ERROR');
      }
      team.schruteBucks = Math.max(0, team.schruteBucks + delta);
    } else if (schruteBucks !== undefined) {
      const absolute = Number(schruteBucks);
      if (!Number.isFinite(absolute) || absolute < 0) {
        throw new AppError('schruteBucks must be a non-negative number', 400, 'VALIDATION_ERROR');
      }
      team.schruteBucks = absolute;
    }

    if (currentRoundNumber !== undefined) {
      const rNum = Number(currentRoundNumber);
      if (!Number.isInteger(rNum) || rNum < 1 || rNum > 4) {
        throw new AppError('currentRoundNumber must be between 1 and 4', 400, 'VALIDATION_ERROR');
      }
      team.currentRoundNumber = rNum;
    }

    if (currentChallengeOrder !== undefined) {
      const orderNum = Number(currentChallengeOrder);
      if (!Number.isInteger(orderNum) || orderNum < 1) {
        throw new AppError('currentChallengeOrder must be >= 1', 400, 'VALIDATION_ERROR');
      }
      team.currentChallengeOrder = orderNum;
    }

    if (status !== undefined) {
      if (!['active', 'eliminated', 'disqualified'].includes(status)) {
        throw new AppError('Invalid team status', 400, 'VALIDATION_ERROR');
      }
      team.status = status;
    }

    await team.save();
    await broadcastLeaderboard();

    res.json({ team: serializeTeamAdmin(team) });
  } catch (err) {
    next(err);
  }
});

router.delete('/teams/:id', requireSuperAdmin, async (req, res, next) => {
  try {
    const team = await Team.findById(req.params.id);
    if (!team) {
      throw new AppError('Team not found', 404, 'TEAM_NOT_FOUND');
    }

    await Submission.deleteMany({ teamId: team._id });
    await Round.updateMany(
      { firstCompletedBy: team._id },
      { $set: { firstCompletedBy: null } }
    );
    await Team.deleteOne({ _id: team._id });
    await broadcastLeaderboard();

    res.json({ deletedId: team._id.toString() });
  } catch (err) {
    next(err);
  }
});

export default router;
