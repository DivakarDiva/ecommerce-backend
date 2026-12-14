/**
 * ShopSphere - Google OAuth 2.0 Helper
 * Handles Google ID token verification and OAuth2 code exchange flow.
 */

const { OAuth2Client } = require('google-auth-library');
const dotenv = require('dotenv');

dotenv.config();

const googleClientId = process.env.GOOGLE_CLIENT_ID || '';
const googleClientSecret = process.env.GOOGLE_CLIENT_SECRET || '';
const googleCallbackUrl = process.env.GOOGLE_CALLBACK_URL || 'http://localhost:5000/api/auth/google/callback';

let oauth2Client = null;
if (googleClientId) {
  oauth2Client = new OAuth2Client(
    googleClientId,
    googleClientSecret,
    googleCallbackUrl
  );
}

/**
 * Verify a Google ID token from frontend Google Identity Services
 * @param {string} idToken 
 * @returns {Promise<object>} User payload { email, name, picture, sub }
 */
async function verifyGoogleIdToken(idToken) {
  if (!googleClientId) {
    throw new Error('GOOGLE_CLIENT_ID is not configured in backend/.env');
  }

  const client = oauth2Client || new OAuth2Client(googleClientId);
  const ticket = await client.verifyIdToken({
    idToken,
    audience: googleClientId
  });

  const payload = ticket.getPayload();
  if (!payload || !payload.email) {
    throw new Error('Invalid Google user profile payload');
  }

  return {
    googleId: payload.sub,
    email: payload.email.toLowerCase(),
    name: payload.name || payload.email.split('@')[0],
    picture: payload.picture || null,
    emailVerified: payload.email_verified || false
  };
}

/**
 * Generate Google OAuth 2.0 consent URL for redirect flow
 * @returns {string} Auth URL
 */
function getGoogleAuthUrl() {
  if (!oauth2Client) {
    throw new Error('Google OAuth credentials not configured in backend/.env');
  }

  return oauth2Client.generateAuthUrl({
    access_type: 'offline',
    scope: [
      'https://www.googleapis.com/auth/userinfo.profile',
      'https://www.googleapis.com/auth/userinfo.email'
    ],
    prompt: 'consent'
  });
}

/**
 * Exchange OAuth authorization code for Google user profile
 * @param {string} code 
 * @returns {Promise<object>} User payload
 */
async function getGoogleUserFromCode(code) {
  if (!oauth2Client) {
    throw new Error('Google OAuth credentials not configured in backend/.env');
  }

  const { tokens } = await oauth2Client.getToken(code);
  oauth2Client.setCredentials(tokens);

  const ticket = await oauth2Client.verifyIdToken({
    idToken: tokens.id_token,
    audience: googleClientId
  });

  const payload = ticket.getPayload();
  return {
    googleId: payload.sub,
    email: payload.email.toLowerCase(),
    name: payload.name || payload.email.split('@')[0],
    picture: payload.picture || null
  };
}

module.exports = {
  verifyGoogleIdToken,
  getGoogleAuthUrl,
  getGoogleUserFromCode,
  isGoogleConfigured: () => Boolean(googleClientId)
};
