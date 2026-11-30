import jwt from 'jsonwebtoken';
import AdminUser from '../models/AdminUser.js';
import Team from '../models/Team.js';

function getJwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error('JWT_SECRET environment variable is not configured');
  }
  return secret;
}

/**
 * Verifies Bearer JWT token and loads the corresponding AdminUser or Team.
 */
export async function authenticateJWT(req, res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      return res.status(401).json({
        error: 'Authentication token required',
        code: 'AUTH_REQUIRED',
      });
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      return res.status(401).json({
        error: 'Authentication token required',
        code: 'AUTH_REQUIRED',
      });
    }

    const decoded = jwt.verify(token, getJwtSecret());

    if (decoded.subjectType === 'admin') {
      const admin = await AdminUser.findById(decoded.sub);
      if (!admin) {
        return res.status(401).json({
          error: 'Admin account no longer exists',
          code: 'INVALID_TOKEN',
        });
      }
      req.auth = { sub: admin._id.toString(), subjectType: 'admin', role: admin.role };
      req.admin = admin;
      return next();
    }

    if (decoded.subjectType === 'team') {
      const team = await Team.findById(decoded.sub);
      if (!team) {
        return res.status(401).json({
          error: 'Team account no longer exists',
          code: 'INVALID_TOKEN',
        });
      }
      req.auth = { sub: team._id.toString(), subjectType: 'team' };
      req.team = team;
      return next();
    }

    return res.status(401).json({
      error: 'Unsupported token subject',
      code: 'INVALID_TOKEN',
    });
  } catch (err) {
    if (err?.name === 'JsonWebTokenError' || err?.name === 'TokenExpiredError') {
      return res.status(401).json({
        error: 'Invalid or expired authentication token',
        code: 'INVALID_TOKEN',
      });
    }
    return next(err);
  }
}

/**
 * Allows either super_admin or volunteer admin users.
 */
export function requireAdmin(req, res, next) {
  if (
    req.auth?.subjectType !== 'admin' ||
    !req.admin ||
    !['super_admin', 'volunteer'].includes(req.admin.role)
  ) {
    return res.status(403).json({
      error: 'Admin access required',
      code: 'FORBIDDEN',
    });
  }
  return next();
}

/**
 * Restricts destructive/configuration routes to super_admin only.
 */
export function requireSuperAdmin(req, res, next) {
  if (req.auth?.subjectType !== 'admin' || req.admin?.role !== 'super_admin') {
    return res.status(403).json({
      error: 'Super admin privileges required',
      code: 'FORBIDDEN',
    });
  }
  return next();
}

/**
 * Ensures the caller is authenticated as a player Team.
 */
export function requireTeam(req, res, next) {
  if (req.auth?.subjectType !== 'team' || !req.team) {
    return res.status(403).json({
      error: 'Team access required',
      code: 'FORBIDDEN',
    });
  }
  return next();
}
