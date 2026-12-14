/**
 * ShopSphere - Authentication Middleware
 * Validates JWT in Authorization: Bearer <token> and attaches user to req.user
 */

const jwt = require('jsonwebtoken');
const pool = require('../config/db');

async function authMiddleware(req, res, next) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({
        success: false,
        message: 'Access denied. No authorization token provided.'
      });
    }

    const token = authHeader.split(' ')[1];
    if (!token) {
      return res.status(401).json({
        success: false,
        message: 'Invalid authorization token format.'
      });
    }

    const secret = process.env.JWT_SECRET || 'shopsphere_secure_jwt_dev_key_2026_987654321';
    let decoded;
    try {
      decoded = jwt.verify(token, secret);
    } catch (err) {
      return res.status(401).json({
        success: false,
        message: 'Session expired or invalid token. Please log in again.'
      });
    }

    // Retrieve fresh user info from MySQL
    const [rows] = await pool.query(
      'SELECT id, name, email, role, avatar, phone, status FROM users WHERE id = ?',
      [decoded.id]
    );

    if (rows.length === 0) {
      return res.status(401).json({
        success: false,
        message: 'User account not found.'
      });
    }

    const user = rows[0];
    if (user.status !== 'active') {
      return res.status(403).json({
        success: false,
        message: 'Your account is suspended or inactive. Please contact support.'
      });
    }

    req.user = user;
    next();
  } catch (error) {
    console.error('[authMiddleware Error]', error);
    return res.status(500).json({
      success: false,
      message: 'Internal authentication error.'
    });
  }
}

/**
 * Optional auth middleware: sets req.user if token is present, continues without error if absent
 */
async function optionalAuthMiddleware(req, res, next) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      req.user = null;
      return next();
    }

    const token = authHeader.split(' ')[1];
    if (!token) {
      req.user = null;
      return next();
    }

    const secret = process.env.JWT_SECRET || 'shopsphere_secure_jwt_dev_key_2026_987654321';
    const decoded = jwt.verify(token, secret);
    const [rows] = await pool.query(
      'SELECT id, name, email, role, avatar, phone, status FROM users WHERE id = ?',
      [decoded.id]
    );

    if (rows.length > 0 && rows[0].status === 'active') {
      req.user = rows[0];
    } else {
      req.user = null;
    }
    next();
  } catch {
    req.user = null;
    next();
  }
}

module.exports = {
  authMiddleware,
  optionalAuthMiddleware
};
