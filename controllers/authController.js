/**
 * ShopSphere - Auth Controller
 * Handles user registration, email/password login, Google OAuth 2.0, profile, and address management.
 */

const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const pool = require('../config/db');
const {
  verifyGoogleIdToken,
  getGoogleAuthUrl,
  getGoogleUserFromCode,
  isGoogleConfigured
} = require('../config/googleAuth');

const JWT_SECRET = process.env.JWT_SECRET || 'shopsphere_secure_jwt_dev_key_2026_987654321';
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '7d';

/**
 * Generate standard JWT token for user
 */
function generateToken(user) {
  return jwt.sign(
    {
      id: user.id,
      email: user.email,
      role: user.role
    },
    JWT_SECRET,
    { expiresIn: JWT_EXPIRES_IN }
  );
}

/**
 * Ensure user has an active cart entry
 */
async function ensureUserCart(userId) {
  try {
    const [existing] = await pool.query('SELECT id FROM carts WHERE user_id = ?', [userId]);
    if (existing.length === 0) {
      await pool.query('INSERT INTO carts (user_id) VALUES (?)', [userId]);
    }
  } catch (err) {
    console.error('[ensureUserCart Error]', err);
  }
}

/**
 * Register with Email & Password
 * POST /api/auth/register
 */
exports.register = async (req, res, next) => {
  try {
    const { name, email, password, phone } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({
        success: false,
        message: 'Name, email, and password are required.'
      });
    }

    const cleanEmail = email.trim().toLowerCase();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(cleanEmail)) {
      return res.status(400).json({
        success: false,
        message: 'Please provide a valid email address.'
      });
    }

    if (password.length < 6) {
      return res.status(400).json({
        success: false,
        message: 'Password must be at least 6 characters long.'
      });
    }

    // Check existing email
    const [existing] = await pool.query('SELECT id FROM users WHERE email = ?', [cleanEmail]);
    if (existing.length > 0) {
      return res.status(409).json({
        success: false,
        message: 'An account with this email address already exists. Please log in.'
      });
    }

    // Hash password
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    // Insert user
    const [result] = await pool.query(
      `INSERT INTO users (name, email, password, phone, role, status)
       VALUES (?, ?, ?, ?, 'user', 'active')`,
      [name.trim(), cleanEmail, hashedPassword, phone ? phone.trim() : null]
    );

    const userId = result.insertId;
    await ensureUserCart(userId);

    const user = {
      id: userId,
      name: name.trim(),
      email: cleanEmail,
      role: 'user',
      avatar: null,
      phone: phone ? phone.trim() : null,
      status: 'active'
    };

    const token = generateToken(user);

    return res.status(201).json({
      success: true,
      message: 'Account created successfully!',
      token,
      user
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Traditional Email/Password Login
 * POST /api/auth/login
 */
exports.login = async (req, res, next) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: 'Please provide both email and password.'
      });
    }

    const cleanEmail = email.trim().toLowerCase();
    const [rows] = await pool.query(
      'SELECT id, name, email, password, google_id, role, avatar, phone, status FROM users WHERE email = ?',
      [cleanEmail]
    );

    if (rows.length === 0) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password.'
      });
    }

    const user = rows[0];

    if (!user.password) {
      return res.status(400).json({
        success: false,
        message: 'This account was registered using Google Sign-In. Please click "Continue with Google".'
      });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password.'
      });
    }

    if (user.status !== 'active') {
      return res.status(403).json({
        success: false,
        message: 'Your account has been deactivated or suspended.'
      });
    }

    await ensureUserCart(user.id);

    const safeUser = {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      avatar: user.avatar,
      phone: user.phone,
      status: user.status
    };

    const token = generateToken(safeUser);

    return res.status(200).json({
      success: true,
      message: 'Logged in successfully!',
      token,
      user: safeUser
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Google Sign-In via ID Token (Google Identity Services / One Tap)
 * POST /api/auth/google
 */
exports.googleAuth = async (req, res, next) => {
  try {
    const { credential, code } = req.body;

    if (!credential && !code) {
      return res.status(400).json({
        success: false,
        message: 'Google credential token or code is required.'
      });
    }

    let googleProfile;

    if (credential) {
      googleProfile = await verifyGoogleIdToken(credential);
    } else if (code) {
      googleProfile = await getGoogleUserFromCode(code);
    }

    const { googleId, email, name, picture } = googleProfile;

    // 1. Check if user with this google_id already exists
    let [rows] = await pool.query('SELECT * FROM users WHERE google_id = ?', [googleId]);

    // 2. If not found by google_id, check if user with this email exists
    if (rows.length === 0) {
      [rows] = await pool.query('SELECT * FROM users WHERE email = ?', [email]);
      if (rows.length > 0) {
        // Link Google ID to existing user account
        await pool.query(
          'UPDATE users SET google_id = ?, avatar = COALESCE(avatar, ?) WHERE id = ?',
          [googleId, picture, rows[0].id]
        );
      }
    }

    let user;
    if (rows.length > 0) {
      user = rows[0];
      if (user.status !== 'active') {
        return res.status(403).json({
          success: false,
          message: 'Your account has been deactivated or suspended.'
        });
      }
      // Update avatar if not set
      if (!user.avatar && picture) {
        await pool.query('UPDATE users SET avatar = ? WHERE id = ?', [picture, user.id]);
        user.avatar = picture;
      }
    } else {
      // 3. Create new user for first-time Google sign-in
      const [insertResult] = await pool.query(
        `INSERT INTO users (name, email, google_id, avatar, role, status)
         VALUES (?, ?, ?, ?, 'user', 'active')`,
        [name, email, googleId, picture]
      );

      user = {
        id: insertResult.insertId,
        name,
        email,
        role: 'user',
        avatar: picture,
        phone: null,
        status: 'active'
      };
    }

    await ensureUserCart(user.id);

    const safeUser = {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      avatar: user.avatar,
      phone: user.phone,
      status: user.status
    };

    const token = generateToken(safeUser);

    return res.status(200).json({
      success: true,
      message: 'Google authentication successful!',
      token,
      user: safeUser
    });
  } catch (error) {
    console.error('[Google Auth Error]', error);
    return res.status(400).json({
      success: false,
      message: error.message || 'Google authentication failed. Please check your Google OAuth credentials.'
    });
  }
};

/**
 * Get Google OAuth 2.0 Redirect URL
 * GET /api/auth/google/url
 */
exports.getGoogleAuthUrl = (req, res) => {
  try {
    if (!isGoogleConfigured()) {
      return res.status(503).json({
        success: false,
        message: 'Google OAuth is not configured. Please add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to backend/.env'
      });
    }

    const url = getGoogleAuthUrl();
    return res.status(200).json({ success: true, url });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * Google OAuth 2.0 Callback (for full browser redirect flow)
 * GET /api/auth/google/callback
 */
exports.googleCallback = async (req, res) => {
  const clientUrl = process.env.CLIENT_URL || 'http://localhost:3000';
  try {
    const { code } = req.query;
    if (!code) {
      return res.redirect(`${clientUrl}/login?error=Google_authentication_failed`);
    }

    const googleProfile = await getGoogleUserFromCode(code);
    const { googleId, email, name, picture } = googleProfile;

    let [rows] = await pool.query('SELECT * FROM users WHERE google_id = ?', [googleId]);
    if (rows.length === 0) {
      [rows] = await pool.query('SELECT * FROM users WHERE email = ?', [email]);
      if (rows.length > 0) {
        await pool.query(
          'UPDATE users SET google_id = ?, avatar = COALESCE(avatar, ?) WHERE id = ?',
          [googleId, picture, rows[0].id]
        );
      }
    }

    let user;
    if (rows.length > 0) {
      user = rows[0];
    } else {
      const [insertResult] = await pool.query(
        `INSERT INTO users (name, email, google_id, avatar, role, status)
         VALUES (?, ?, ?, ?, 'user', 'active')`,
        [name, email, googleId, picture]
      );
      user = { id: insertResult.insertId, name, email, role: 'user', avatar: picture };
    }

    await ensureUserCart(user.id);
    const token = generateToken(user);

    return res.redirect(`${clientUrl}/oauth/callback?token=${token}`);
  } catch (error) {
    console.error('[Google Callback Error]', error);
    return res.redirect(`${clientUrl}/login?error=Google_authentication_error`);
  }
};

/**
 * Get current authenticated user profile
 * GET /api/auth/me
 */
exports.getMe = async (req, res) => {
  return res.status(200).json({
    success: true,
    user: req.user
  });
};

/**
 * Update authenticated user profile
 * PUT /api/auth/profile
 */
exports.updateProfile = async (req, res, next) => {
  try {
    const { name, phone, avatar } = req.body;
    const userId = req.user.id;

    await pool.query(
      `UPDATE users SET
         name = COALESCE(?, name),
         phone = COALESCE(?, phone),
         avatar = COALESCE(?, avatar)
       WHERE id = ?`,
      [name ? name.trim() : null, phone ? phone.trim() : null, avatar || null, userId]
    );

    const [rows] = await pool.query(
      'SELECT id, name, email, role, avatar, phone, status FROM users WHERE id = ?',
      [userId]
    );

    return res.status(200).json({
      success: true,
      message: 'Profile updated successfully!',
      user: rows[0]
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Get user saved addresses
 * GET /api/auth/addresses
 */
exports.getAddresses = async (req, res, next) => {
  try {
    const [rows] = await pool.query(
      'SELECT * FROM addresses WHERE user_id = ? ORDER BY is_default DESC, id DESC',
      [req.user.id]
    );
    return res.status(200).json({ success: true, addresses: rows });
  } catch (error) {
    next(error);
  }
};

/**
 * Add a new address
 * POST /api/auth/addresses
 */
exports.addAddress = async (req, res, next) => {
  try {
    const { full_name, phone, address_line, city, state, pin_code, is_default } = req.body;

    if (!full_name || !phone || !address_line || !city || !state || !pin_code) {
      return res.status(400).json({
        success: false,
        message: 'All address fields are required.'
      });
    }

    if (is_default) {
      // Unset previous defaults
      await pool.query('UPDATE addresses SET is_default = 0 WHERE user_id = ?', [req.user.id]);
    }

    const [result] = await pool.query(
      `INSERT INTO addresses (user_id, full_name, phone, address_line, city, state, pin_code, is_default)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [req.user.id, full_name.trim(), phone.trim(), address_line.trim(), city.trim(), state.trim(), pin_code.trim(), is_default ? 1 : 0]
    );

    return res.status(201).json({
      success: true,
      message: 'Address added successfully!',
      addressId: result.insertId
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Update an existing address
 * PUT /api/auth/addresses/:id
 */
exports.updateAddress = async (req, res, next) => {
  try {
    const addressId = req.params.id;
    const { full_name, phone, address_line, city, state, pin_code, is_default } = req.body;

    if (is_default) {
      await pool.query('UPDATE addresses SET is_default = 0 WHERE user_id = ?', [req.user.id]);
    }

    const [result] = await pool.query(
      `UPDATE addresses SET
         full_name = COALESCE(?, full_name),
         phone = COALESCE(?, phone),
         address_line = COALESCE(?, address_line),
         city = COALESCE(?, city),
         state = COALESCE(?, state),
         pin_code = COALESCE(?, pin_code),
         is_default = COALESCE(?, is_default)
       WHERE id = ? AND user_id = ?`,
      [full_name, phone, address_line, city, state, pin_code, is_default !== undefined ? (is_default ? 1 : 0) : null, addressId, req.user.id]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ success: false, message: 'Address not found.' });
    }

    return res.status(200).json({ success: true, message: 'Address updated successfully!' });
  } catch (error) {
    next(error);
  }
};

/**
 * Delete an address
 * DELETE /api/auth/addresses/:id
 */
exports.deleteAddress = async (req, res, next) => {
  try {
    const addressId = req.params.id;
    const [result] = await pool.query('DELETE FROM addresses WHERE id = ? AND user_id = ?', [addressId, req.user.id]);
    if (result.affectedRows === 0) {
      return res.status(404).json({ success: false, message: 'Address not found.' });
    }
    return res.status(200).json({ success: true, message: 'Address deleted successfully!' });
  } catch (error) {
    next(error);
  }
};
