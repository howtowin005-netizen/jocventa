import { Router } from 'express';
import { db } from '../db';
import {
  clearSessionCookie,
  requireAuth,
  setSessionCookie,
  type AuthenticatedRequest,
} from '../middleware';
import {
  generateReferralCode,
  generateSessionToken,
  hashPassword,
  hashToken,
  sanitizeString,
  verifyPassword,
} from '../security';
import {
  createNotification,
  getActiveMembershipForUser,
  getReservedWithdrawalTotal,
  type UserRow,
} from '../helpers';

const router = Router();
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function createSessionForUser(req: any, res: any, userId: number): string {
  const rawToken = generateSessionToken();
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS).toISOString();
  const ip = req.ip || '';
  const ua = sanitizeString(req.headers['user-agent'], 250);

  db.prepare(
    `INSERT INTO sessions (user_id, token_hash, expires_at, ip_address, user_agent) VALUES (?, ?, ?, ?, ?)`
  ).run(userId, tokenHash, expiresAt, ip, ua);

  setSessionCookie(req, res, rawToken, SESSION_TTL_MS);
  return rawToken;
}

function serializeUser(user: UserRow) {
  const activeMembership = getActiveMembershipForUser(user.id);
  const reservedWithdrawals = getReservedWithdrawalTotal(user.id);
  const unreadNotifications = (
    db.prepare(`SELECT COUNT(*) as c FROM notifications WHERE user_id = ? AND is_read = 0`).get(user.id) as {
      c: number;
    }
  ).c;

  return {
    id: user.id,
    fullName: user.full_name,
    email: user.email,
    phone: user.phone,
    role: user.role,
    status: user.status,
    referralCode: user.referral_code,
    walletBalance: Math.round(Number(user.wallet_balance) * 100) / 100,
    pointsBalance: Number(user.points_balance),
    pendingRewardBalance: Math.round(Number(user.pending_reward_balance || 0) * 100) / 100,
    reservedWithdrawals,
    availableToWithdraw: Math.max(0, Math.round((Number(user.wallet_balance) - reservedWithdrawals) * 100) / 100),
    activeMembership,
    unreadNotifications,
    createdAt: user.created_at,
  };
}

router.get('/status', (_req, res) => {
  const adminCount = (db.prepare(`SELECT COUNT(*) as c FROM users WHERE role = 'admin'`).get() as { c: number }).c;
  const envAdminConfigured = Boolean(process.env.ADMIN_PASSWORD && process.env.ADMIN_PASSWORD.trim().length >= 8);
  res.json({
    adminInitialized: adminCount > 0 || envAdminConfigured,
    envAdminConfigured,
  });
});

router.post('/admin-setup', (req, res) => {
  if (process.env.ADMIN_PASSWORD && process.env.ADMIN_PASSWORD.trim().length > 0) {
    return res.status(403).json({ error: 'Admin access is managed via environment configuration.' });
  }

  const fullName = sanitizeString(req.body?.fullName, 80) || 'Platform Administrator';
  const email = sanitizeString(req.body?.email, 120).toLowerCase();
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ error: 'Enter a valid administrator email address.' });
  }
  if (password.length < 8) {
    return res.status(400).json({ error: 'Administrator password must be at least 8 characters.' });
  }

  try {
    const setupTx = db.transaction(() => {
      const existingAdmins = (db.prepare(`SELECT COUNT(*) as c FROM users WHERE role = 'admin'`).get() as { c: number }).c;
      if (existingAdmins > 0) {
        throw new Error('ADMIN_ALREADY_CLAIMED');
      }
      const existingEmail = db.prepare(`SELECT id FROM users WHERE email = ?`).get(email);
      if (existingEmail) {
        throw new Error('EMAIL_EXISTS');
      }
      const passwordHash = hashPassword(password);
      let refCode = generateReferralCode('ADM');
      while (db.prepare(`SELECT id FROM users WHERE referral_code = ?`).get(refCode)) {
        refCode = generateReferralCode('ADM');
      }

      const info = db
        .prepare(
          `INSERT INTO users (full_name, email, phone, password_hash, role, status, referral_code) VALUES (?, ?, '', ?, 'admin', 'active', ?)`
        )
        .run(fullName, email, passwordHash, refCode);

      return db.prepare(`SELECT * FROM users WHERE id = ?`).get(info.lastInsertRowid) as UserRow;
    });

    const adminUser = setupTx();
    const token = createSessionForUser(req, res, adminUser.id);
    res.status(201).json({
      token,
      user: serializeUser(adminUser),
    });
  } catch (err: any) {
    if (err?.message === 'ADMIN_ALREADY_CLAIMED') {
      return res.status(403).json({ error: 'An administrator account has already been initialized.' });
    }
    if (err?.message === 'EMAIL_EXISTS') {
      return res.status(409).json({ error: 'This email is already registered.' });
    }
    res.status(500).json({ error: 'Failed to initialize administrator account.' });
  }
});

router.post('/register', (req, res) => {
  const fullName = sanitizeString(req.body?.fullName, 80);
  const email = sanitizeString(req.body?.email, 120).toLowerCase();
  const phone = sanitizeString(req.body?.phone, 30);
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const referralCodeInput = sanitizeString(req.body?.referralCode, 30).toUpperCase();

  if (fullName.length < 2) {
    return res.status(400).json({ error: 'Please enter your full name.' });
  }
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ error: 'Please enter a valid email address.' });
  }
  if (password.length < 8) {
    return res.status(400).json({ error: 'Password must be at least 8 characters long.' });
  }

  const existing = db.prepare(`SELECT id FROM users WHERE email = ?`).get(email);
  if (existing) {
    return res.status(409).json({ error: 'An account with this email already exists.' });
  }

  let referredByUserId: number | null = null;
  if (referralCodeInput) {
    const inviter = db
      .prepare(`SELECT id, email, status FROM users WHERE referral_code = ?`)
      .get(referralCodeInput) as { id: number; email: string; status: string } | undefined;
    if (!inviter) {
      return res.status(400).json({ error: 'The provided referral code was not found.' });
    }
    if (inviter.email === email) {
      return res.status(400).json({ error: 'Self-referrals are not permitted.' });
    }
    if (inviter.status === 'active') {
      referredByUserId = inviter.id;
    }
  }

  let newRefCode = generateReferralCode(fullName);
  while (db.prepare(`SELECT id FROM users WHERE referral_code = ?`).get(newRefCode)) {
    newRefCode = generateReferralCode(fullName);
  }

  const passwordHash = hashPassword(password);
  const info = db
    .prepare(
      `
      INSERT INTO users (full_name, email, phone, password_hash, role, status, referral_code, referred_by_user_id)
      VALUES (?, ?, ?, ?, 'customer', 'active', ?, ?)
    `
    )
    .run(fullName, email, phone, passwordHash, newRefCode, referredByUserId);

  const userId = Number(info.lastInsertRowid);
  createNotification(
    userId,
    'Welcome to FOGYPAY',
    'Your account has been created. Choose a membership plan to unlock verified tasks, daily rewards, and referral commissions.',
    'system'
  );

  if (referredByUserId) {
    createNotification(
      referredByUserId,
      'New Referred Registration',
      `${fullName} registered using your referral link. Commission qualifies once they activate an eligible membership plan.`,
      'referral'
    );
  }

  const user = db.prepare(`SELECT * FROM users WHERE id = ?`).get(userId) as UserRow;
  const token = createSessionForUser(req, res, user.id);
  res.status(201).json({ token, user: serializeUser(user) });
});

router.post('/login', (req, res) => {
  const email = sanitizeString(req.body?.email, 120).toLowerCase();
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required.' });
  }

  // Optional environment-configured admin override
  const envAdminEmail = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const envAdminPassword = process.env.ADMIN_PASSWORD || '';
  if (envAdminPassword && (!envAdminEmail || email === envAdminEmail) && password === envAdminPassword) {
    let adminUser = db.prepare(`SELECT * FROM users WHERE email = ?`).get(email) as UserRow | undefined;
    if (!adminUser) {
      let refCode = generateReferralCode('ADM');
      while (db.prepare(`SELECT id FROM users WHERE referral_code = ?`).get(refCode)) {
        refCode = generateReferralCode('ADM');
      }
      const info = db
        .prepare(
          `INSERT INTO users (full_name, email, phone, password_hash, role, status, referral_code) VALUES (?, ?, '', ?, 'admin', 'active', ?)`
        )
        .run('Platform Administrator', email, hashPassword(password), refCode);
      adminUser = db.prepare(`SELECT * FROM users WHERE id = ?`).get(info.lastInsertRowid) as UserRow;
    } else if (adminUser.role !== 'admin') {
      db.prepare(`UPDATE users SET role = 'admin', status = 'active' WHERE id = ?`).run(adminUser.id);
      adminUser = db.prepare(`SELECT * FROM users WHERE id = ?`).get(adminUser.id) as UserRow;
    }
    const token = createSessionForUser(req, res, adminUser.id);
    return res.json({ token, user: serializeUser(adminUser) });
  }

  const user = db.prepare(`SELECT * FROM users WHERE email = ?`).get(email) as UserRow | undefined;
  if (!user || !verifyPassword(password, user.password_hash)) {
    return res.status(401).json({ error: 'Invalid email or password.' });
  }

  if (user.status !== 'active') {
    return res.status(403).json({ error: 'This account is suspended. Please contact support.' });
  }

  const token = createSessionForUser(req, res, user.id);
  res.json({ token, user: serializeUser(user) });
});

router.post('/logout', requireAuth, (req: AuthenticatedRequest, res) => {
  if (req.sessionTokenHash) {
    db.prepare(`DELETE FROM sessions WHERE token_hash = ?`).run(req.sessionTokenHash);
  }
  clearSessionCookie(req, res);
  res.json({ ok: true });
});

router.get('/me', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = db.prepare(`SELECT * FROM users WHERE id = ?`).get(req.user!.id) as UserRow;
  res.json({ user: serializeUser(user) });
});

router.patch('/profile', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  const fullName = sanitizeString(req.body?.fullName, 80);
  const phone = sanitizeString(req.body?.phone, 30);
  const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
  const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

  if (fullName && fullName.length < 2) {
    return res.status(400).json({ error: 'Full name must be at least 2 characters.' });
  }

  let nextPasswordHash = user.password_hash;
  if (newPassword) {
    if (!currentPassword || !verifyPassword(currentPassword, user.password_hash)) {
      return res.status(400).json({ error: 'Current password is incorrect.' });
    }
    if (newPassword.length < 8) {
      return res.status(400).json({ error: 'New password must be at least 8 characters.' });
    }
    nextPasswordHash = hashPassword(newPassword);
  }

  db.prepare(
    `UPDATE users SET full_name = ?, phone = ?, password_hash = ?, updated_at = ? WHERE id = ?`
  ).run(
    fullName || user.full_name,
    phone !== undefined ? phone : user.phone,
    nextPasswordHash,
    new Date().toISOString(),
    user.id
  );

  const updated = db.prepare(`SELECT * FROM users WHERE id = ?`).get(user.id) as UserRow;
  res.json({ user: serializeUser(updated) });
});

export default router;
