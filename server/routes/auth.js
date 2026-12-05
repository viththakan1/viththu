import express from 'express';
import mongoose from 'mongoose';
import { OAuth2Client } from 'google-auth-library';
import { connectDB } from '../config/db.js';
import { Customer } from '../models/Customer.js';
import { generateToken } from '../utils/auth.js';
import { authLimiter } from '../utils/rateLimiter.js';

const router = express.Router();

const ensureDbConnected = async () => {
  if (mongoose.connection.readyState !== 1) {
    await connectDB();
  }
};

/**
 * POST /api/auth/google
 * Verifies Google OAuth credential (idToken) via google-auth-library.
 * Find-or-link-or-create flow:
 * - Matches existing user by googleId OR email (attaching googleId without overwriting password)
 * - Creates new Customer document if none exists
 * - Issues the same JWT token used by standard customer login
 */
router.post('/google', authLimiter, async (req, res) => {
  try {
    await ensureDbConnected();
    const { credential } = req.body;
    const googleClientId =
      process.env.GOOGLE_CLIENT_ID ||
      process.env.VITE_GOOGLE_CLIENT_ID ||
      '921177904004-kfulqas1agf7bnm57t85s5m0vgtv8v17.apps.googleusercontent.com';

    if (!credential) {
      return res.status(400).json({ error: 'Google credential token is required' });
    }
    if (!googleClientId) {
      return res.status(503).json({ error: 'Google OAuth is not configured on the server (missing GOOGLE_CLIENT_ID).' });
    }

    const client = new OAuth2Client(googleClientId);
    const ticket = await client.verifyIdToken({
      idToken: credential,
      audience: googleClientId
    });
    const payload = ticket.getPayload();
    if (!payload || !payload.email) {
      return res.status(401).json({ error: 'Invalid Google account payload' });
    }

    const normalizedEmail = String(payload.email).trim().toLowerCase();
    const googleId = String(payload.sub);
    const displayName = String(payload.name || normalizedEmail.split('@')[0]).trim();
    const avatarUrl = String(payload.picture || '').trim();

    let customer = await Customer.findOne({
      $or: [{ googleId }, { email: normalizedEmail }]
    });

    if (customer) {
      if (customer.status === 'Suspended') {
        return res.status(403).json({ error: 'Your account has been suspended. Please contact customer support.' });
      }
      let dirty = false;
      if (!customer.googleId) {
        customer.googleId = googleId;
        dirty = true;
      }
      if (!customer.avatar && avatarUrl) {
        customer.avatar = avatarUrl;
        dirty = true;
      }
      if (!customer.name && displayName) {
        customer.name = displayName;
        dirty = true;
      }
      if (dirty) {
        await customer.save();
      }
    } else {
      const customerId = `cust-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
      customer = new Customer({
        id: customerId,
        name: displayName,
        email: normalizedEmail,
        googleId,
        avatar: avatarUrl,
        status: 'Active'
      });
      await customer.save();
    }

    const customerObj = customer.toObject();
    delete customerObj.password;

    const token = generateToken({
      id: customer.id,
      email: customer.email,
      role: 'customer',
      name: customer.name
    }, '7d');

    res.json({
      success: true,
      token,
      message: 'Signed in with Google successfully',
      customer: customerObj
    });
  } catch (err) {
    console.error('❌ Google OAuth error:', err.message);
    res.status(401).json({ error: 'Google sign-in verification failed. Please try again.' });
  }
});

export default router;
