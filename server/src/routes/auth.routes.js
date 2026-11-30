import bcrypt from 'bcryptjs';
import { Router } from 'express';
import jwt from 'jsonwebtoken';
import { authenticateJWT } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import { authRateLimiter } from '../middleware/rateLimiter.js';
import AdminUser from '../models/AdminUser.js';
import Team from '../models/Team.js';

const router = Router();

function signToken(payload) {
  return jwt.sign(payload, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '12h',
  });
}

function serializeAdmin(admin) {
  return {
    id: admin._id.toString(),
    name: admin.name,
    email: admin.email,
    role: admin.role,
  };
}

function serializeTeam(team) {
  return {
    id: team._id.toString(),
    teamName: team.teamName,
    teamCode: team.teamCode,
    currentRoundNumber: team.currentRoundNumber,
    currentChallengeOrder: team.currentChallengeOrder,
    schruteBucks: team.schruteBucks,
    status: team.status,
    isTestTeam: team.isTestTeam,
  };
}

/**
 * POST /api/auth/admin/login
 * Authenticates super_admin or volunteer accounts.
 */
router.post('/admin/login', authRateLimiter, async (req, res, next) => {
  try {
    const { email, password } = req.body || {};

    if (typeof email !== 'string' || typeof password !== 'string' || !email.trim() || !password) {
      throw new AppError('Email and password are required', 400, 'VALIDATION_ERROR');
    }

    const admin = await AdminUser.findOne({ email: email.trim().toLowerCase() });
    if (!admin) {
      throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
    }

    const isMatch = await bcrypt.compare(password, admin.passwordHash);
    if (!isMatch) {
      throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
    }

    const token = signToken({
      sub: admin._id.toString(),
      subjectType: 'admin',
      role: admin.role,
    });

    res.json({
      token,
      user: serializeAdmin(admin),
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/auth/team/login
 * Authenticates player teams (used by Simulator in Phase 1 and Mobile App in Phase 2).
 */
router.post('/team/login', authRateLimiter, async (req, res, next) => {
  try {
    const { teamCode, password } = req.body || {};

    if (
      typeof teamCode !== 'string' ||
      typeof password !== 'string' ||
      !teamCode.trim() ||
      !password
    ) {
      throw new AppError('Team code and password are required', 400, 'VALIDATION_ERROR');
    }

    const team = await Team.findOne({ teamCode: teamCode.trim().toUpperCase() });
    if (!team) {
      throw new AppError('Invalid team code or password', 401, 'INVALID_CREDENTIALS');
    }

    const isMatch = await bcrypt.compare(password, team.passwordHash);
    if (!isMatch) {
      throw new AppError('Invalid team code or password', 401, 'INVALID_CREDENTIALS');
    }

    team.lastActiveAt = new Date();
    await team.save();

    const token = signToken({
      sub: team._id.toString(),
      subjectType: 'team',
    });

    res.json({
      token,
      team: serializeTeam(team),
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/auth/me
 * Returns the currently authenticated admin or team profile.
 */
router.get('/me', authenticateJWT, (req, res) => {
  if (req.auth.subjectType === 'admin') {
    return res.json({
      subjectType: 'admin',
      user: serializeAdmin(req.admin),
    });
  }

  return res.json({
    subjectType: 'team',
    team: serializeTeam(req.team),
  });
});

export default router;
