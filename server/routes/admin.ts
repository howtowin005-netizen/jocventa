import { Router } from 'express';
import { db } from '../db';
import { requireAdmin, uploadImage, type AuthenticatedRequest } from '../middleware';
import {
  activateMembershipTx,
  createNotification,
  getSettingsMap,
  logAdminAction,
  type UserRow,
} from '../helpers';
import {
  isValidExternalUrl,
  parseNonNegativeNumber,
  parsePositiveNumber,
  sanitizeString,
} from '../security';

const router = Router();
router.use(requireAdmin);

// Analytics & Reports
router.get('/analytics', (_req, res) => {
  const totalCustomers = (
    db.prepare(`SELECT COUNT(*) as c FROM users WHERE role = 'customer'`).get() as { c: number }
  ).c;
  const activeCustomers = (
    db
      .prepare(`SELECT COUNT(DISTINCT user_id) as c FROM user_memberships WHERE status = 'active'`)
      .get() as { c: number }
  ).c;
  const membershipPurchases = (
    db.prepare(`SELECT COUNT(*) as c FROM user_memberships WHERE status = 'active'`).get() as { c: number }
  ).c;
  const membershipRevenue = Number(
    (
      db
        .prepare(`SELECT COALESCE(SUM(payment_amount), 0) as total FROM user_memberships WHERE status = 'active'`)
        .get() as { total: number }
    ).total || 0
  );
  const totalDeposits = Number(
    (
      db.prepare(`SELECT COALESCE(SUM(amount), 0) as total FROM deposits WHERE status = 'approved'`).get() as {
        total: number;
      }
    ).total || 0
  );
  const totalApprovedWithdrawals = Number(
    (
      db
        .prepare(`SELECT COALESCE(SUM(amount), 0) as total FROM withdrawals WHERE status IN ('approved', 'paid')`)
        .get() as { total: number }
    ).total || 0
  );
  const totalPaidWithdrawals = Number(
    (
      db.prepare(`SELECT COALESCE(SUM(amount), 0) as total FROM withdrawals WHERE status = 'paid'`).get() as {
        total: number;
      }
    ).total || 0
  );
  const totalReferralCommissions = Number(
    (
      db
        .prepare(`SELECT COALESCE(SUM(commission_amount), 0) as total FROM referral_rewards WHERE status = 'approved'`)
        .get() as { total: number }
    ).total || 0
  );
  const totalDailyRewards = Number(
    (
      db
        .prepare(`SELECT COALESCE(SUM(amount), 0) as total FROM daily_reward_claims WHERE status = 'credited'`)
        .get() as { total: number }
    ).total || 0
  );
  const totalTaskRewards = Number(
    (
      db
        .prepare(`SELECT COALESCE(SUM(reward_usd_snapshot), 0) as total FROM task_submissions WHERE status = 'approved'`)
        .get() as { total: number }
    ).total || 0
  );

  const pendingCounts = {
    memberships: (
      db.prepare(`SELECT COUNT(*) as c FROM user_memberships WHERE status = 'pending'`).get() as { c: number }
    ).c,
    deposits: (db.prepare(`SELECT COUNT(*) as c FROM deposits WHERE status = 'pending'`).get() as { c: number }).c,
    withdrawals: (
      db.prepare(`SELECT COUNT(*) as c FROM withdrawals WHERE status IN ('pending', 'approved')`).get() as { c: number }
    ).c,
    taskSubmissions: (
      db
        .prepare(`SELECT COUNT(*) as c FROM task_submissions WHERE status IN ('submitted', 'pending_review')`)
        .get() as { c: number }
    ).c,
    referrals: (db.prepare(`SELECT COUNT(*) as c FROM referral_rewards WHERE status = 'pending'`).get() as { c: number }).c,
  };

  // Daily activity over last 14 days
  const activitySeries = db
    .prepare(
      `
      WITH RECURSIVE dates(d) AS (
        SELECT date('now', '-13 days')
        UNION ALL
        SELECT date(d, '+1 day') FROM dates WHERE d < date('now')
      )
      SELECT
        d as date,
        (SELECT COUNT(*) FROM users WHERE role = 'customer' AND substr(created_at, 1, 10) = d) as registrations,
        (SELECT COUNT(*) FROM task_submissions WHERE status = 'approved' AND substr(reviewed_at, 1, 10) = d) as tasksApproved,
        (SELECT COALESCE(SUM(amount), 0) FROM deposits WHERE status = 'approved' AND substr(reviewed_at, 1, 10) = d) as depositsUsd,
        (SELECT COALESCE(SUM(amount), 0) FROM daily_reward_claims WHERE status = 'credited' AND substr(claimed_at, 1, 10) = d) as dailyRewardsUsd
      FROM dates
      ORDER BY d ASC
    `
    )
    .all();

  const categoryStats = db
    .prepare(
      `
      SELECT
        tc.name,
        COUNT(DISTINCT t.id) as taskCount,
        SUM(CASE WHEN ts.status = 'approved' THEN 1 ELSE 0 END) as approvedCount,
        SUM(CASE WHEN ts.status IN ('submitted', 'pending_review') THEN 1 ELSE 0 END) as pendingCount
      FROM task_categories tc
      LEFT JOIN tasks t ON t.category_id = tc.id
      LEFT JOIN task_submissions ts ON ts.task_id = t.id
      GROUP BY tc.id
      ORDER BY tc.display_order ASC
    `
    )
    .all();

  res.json({
    metrics: {
      totalCustomers,
      activeCustomers,
      membershipPurchases,
      membershipRevenue: Math.round(membershipRevenue * 100) / 100,
      totalDeposits: Math.round(totalDeposits * 100) / 100,
      totalApprovedWithdrawals: Math.round(totalApprovedWithdrawals * 100) / 100,
      totalPaidWithdrawals: Math.round(totalPaidWithdrawals * 100) / 100,
      totalReferralCommissions: Math.round(totalReferralCommissions * 100) / 100,
      totalDailyRewards: Math.round(totalDailyRewards * 100) / 100,
      totalTaskRewards: Math.round(totalTaskRewards * 100) / 100,
    },
    pendingCounts,
    activitySeries,
    categoryStats,
  });
});

// Membership Plans CRUD & Verification
router.get('/memberships', (_req, res) => {
  const plans = db
    .prepare(
      `
      SELECT mp.*,
        (SELECT COUNT(*) FROM user_memberships um WHERE um.plan_id = mp.id AND um.status = 'active') as active_users_count
      FROM membership_plans mp
      ORDER BY mp.sort_order ASC, mp.id ASC
    `
    )
    .all() as any[];

  const mappedPlans = plans.map((p) => {
    let benefits: string[] = [];
    try {
      benefits = JSON.parse(p.benefits_json || '[]');
    } catch {
      benefits = [];
    }
    return { ...p, benefits };
  });

  const purchases = db
    .prepare(
      `
      SELECT um.*, u.full_name as user_name, u.email as user_email, mp.name as plan_name
      FROM user_memberships um
      JOIN users u ON u.id = um.user_id
      JOIN membership_plans mp ON mp.id = um.plan_id
      ORDER BY um.id DESC
      LIMIT 100
    `
    )
    .all();

  res.json({ plans: mappedPlans, purchases });
});

router.post('/memberships', (req: AuthenticatedRequest, res) => {
  const name = sanitizeString(req.body?.name, 80);
  const description = sanitizeString(req.body?.description, 500);
  const price = parsePositiveNumber(req.body?.price);
  const durationDays = Math.floor(Number(req.body?.durationDays || 30));
  const benefits = Array.isArray(req.body?.benefits)
    ? req.body.benefits.map((b: unknown) => sanitizeString(b, 200)).filter(Boolean)
    : [];

  if (!name || !price || durationDays < 1) {
    return res.status(400).json({ error: 'Plan name, valid price, and duration (days) are required.' });
  }

  const slugBase = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'plan';
  const slug = `${slugBase}-${Date.now().toString(36)}`;

  const taskAccessEnabled = req.body?.taskAccessEnabled ? 1 : 0;
  const dailyTaskLimit = Math.max(0, Math.floor(Number(req.body?.dailyTaskLimit ?? 10)));
  const referralCommissionEnabled = req.body?.referralCommissionEnabled ? 1 : 0;
  const referralCommissionType = req.body?.referralCommissionType === 'fixed' ? 'fixed' : 'percentage';
  const referralCommissionRate = parseNonNegativeNumber(req.body?.referralCommissionRate) ?? 0;
  const referralFixedAmount = parseNonNegativeNumber(req.body?.referralFixedAmount) ?? 0;
  const minQualifyingPurchase = parseNonNegativeNumber(req.body?.minQualifyingPurchase) ?? 0;
  const maxReferralCommission = parseNonNegativeNumber(req.body?.maxReferralCommission) ?? 500;
  const dailyRewardEnabled = req.body?.dailyRewardEnabled ? 1 : 0;
  const dailyRewardAmount = parseNonNegativeNumber(req.body?.dailyRewardAmount) ?? 0;
  const dailyRewardMaxLimit = parseNonNegativeNumber(req.body?.dailyRewardMaxLimit) ?? dailyRewardAmount;
  const dailyRewardTotalCap = parseNonNegativeNumber(req.body?.dailyRewardTotalCap) ?? 30;
  const isActive = req.body?.isActive === false ? 0 : 1;
  const sortOrder = Math.floor(Number(req.body?.sortOrder ?? 0));

  const info = db
    .prepare(
      `
      INSERT INTO membership_plans (
        name, slug, description, price, duration_days, benefits_json,
        task_access_enabled, daily_task_limit,
        referral_commission_enabled, referral_commission_type, referral_commission_rate,
        referral_fixed_amount, min_qualifying_purchase, max_referral_commission,
        daily_reward_enabled, daily_reward_amount, daily_reward_max_limit, daily_reward_total_cap,
        is_active, sort_order
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `
    )
    .run(
      name,
      slug,
      description,
      price,
      durationDays,
      JSON.stringify(benefits),
      taskAccessEnabled,
      dailyTaskLimit,
      referralCommissionEnabled,
      referralCommissionType,
      referralCommissionRate,
      referralFixedAmount,
      minQualifyingPurchase,
      maxReferralCommission,
      dailyRewardEnabled,
      dailyRewardAmount,
      dailyRewardMaxLimit,
      dailyRewardTotalCap,
      isActive,
      sortOrder
    );

  const planId = Number(info.lastInsertRowid);
  db.prepare(
    `
    INSERT OR IGNORE INTO daily_reward_programs (
      plan_id, name, description, reward_amount, max_reward_limit, total_reward_cap, is_active, is_paused
    ) VALUES (?, ?, ?, ?, ?, ?, ?, 0)
  `
  ).run(
    planId,
    `${name} Daily Reward Pool`,
    `Daily engagement reward allocation for ${name}`,
    dailyRewardAmount,
    dailyRewardMaxLimit,
    dailyRewardTotalCap,
    dailyRewardEnabled
  );

  logAdminAction(req.user!.id, 'membership_plan_created', 'membership_plans', planId, { name, price }, req.ip || '');
  res.status(201).json({ ok: true, id: planId });
});

router.patch('/memberships/:id', (req: AuthenticatedRequest, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare(`SELECT * FROM membership_plans WHERE id = ?`).get(id) as any;
  if (!existing) {
    return res.status(404).json({ error: 'Membership plan not found.' });
  }

  const name = sanitizeString(req.body?.name, 80) || existing.name;
  const description = req.body?.description !== undefined ? sanitizeString(req.body.description, 500) : existing.description;
  const price = req.body?.price !== undefined ? parsePositiveNumber(req.body.price) || existing.price : existing.price;
  const durationDays =
    req.body?.durationDays !== undefined ? Math.max(1, Math.floor(Number(req.body.durationDays))) : existing.duration_days;
  const benefitsJson = Array.isArray(req.body?.benefits)
    ? JSON.stringify(req.body.benefits.map((b: unknown) => sanitizeString(b, 200)).filter(Boolean))
    : existing.benefits_json;

  const taskAccessEnabled =
    req.body?.taskAccessEnabled !== undefined ? (req.body.taskAccessEnabled ? 1 : 0) : existing.task_access_enabled;
  const dailyTaskLimit =
    req.body?.dailyTaskLimit !== undefined ? Math.max(0, Math.floor(Number(req.body.dailyTaskLimit))) : existing.daily_task_limit;
  const referralCommissionEnabled =
    req.body?.referralCommissionEnabled !== undefined
      ? req.body.referralCommissionEnabled
        ? 1
        : 0
      : existing.referral_commission_enabled;
  const referralCommissionType =
    req.body?.referralCommissionType === 'fixed' || req.body?.referralCommissionType === 'percentage'
      ? req.body.referralCommissionType
      : existing.referral_commission_type;
  const referralCommissionRate =
    req.body?.referralCommissionRate !== undefined
      ? parseNonNegativeNumber(req.body.referralCommissionRate) ?? existing.referral_commission_rate
      : existing.referral_commission_rate;
  const referralFixedAmount =
    req.body?.referralFixedAmount !== undefined
      ? parseNonNegativeNumber(req.body.referralFixedAmount) ?? existing.referral_fixed_amount
      : existing.referral_fixed_amount;
  const minQualifyingPurchase =
    req.body?.minQualifyingPurchase !== undefined
      ? parseNonNegativeNumber(req.body.minQualifyingPurchase) ?? existing.min_qualifying_purchase
      : existing.min_qualifying_purchase;
  const maxReferralCommission =
    req.body?.maxReferralCommission !== undefined
      ? parseNonNegativeNumber(req.body.maxReferralCommission) ?? existing.max_referral_commission
      : existing.max_referral_commission;

  const dailyRewardEnabled =
    req.body?.dailyRewardEnabled !== undefined ? (req.body.dailyRewardEnabled ? 1 : 0) : existing.daily_reward_enabled;
  const dailyRewardAmount =
    req.body?.dailyRewardAmount !== undefined
      ? parseNonNegativeNumber(req.body.dailyRewardAmount) ?? existing.daily_reward_amount
      : existing.daily_reward_amount;
  const dailyRewardMaxLimit =
    req.body?.dailyRewardMaxLimit !== undefined
      ? parseNonNegativeNumber(req.body.dailyRewardMaxLimit) ?? existing.daily_reward_max_limit
      : existing.daily_reward_max_limit;
  const dailyRewardTotalCap =
    req.body?.dailyRewardTotalCap !== undefined
      ? parseNonNegativeNumber(req.body.dailyRewardTotalCap) ?? existing.daily_reward_total_cap
      : existing.daily_reward_total_cap;
  const isActive = req.body?.isActive !== undefined ? (req.body.isActive ? 1 : 0) : existing.is_active;
  const sortOrder = req.body?.sortOrder !== undefined ? Math.floor(Number(req.body.sortOrder)) : existing.sort_order;

  db.prepare(
    `
    UPDATE membership_plans
    SET name = ?, description = ?, price = ?, duration_days = ?, benefits_json = ?,
        task_access_enabled = ?, daily_task_limit = ?,
        referral_commission_enabled = ?, referral_commission_type = ?, referral_commission_rate = ?,
        referral_fixed_amount = ?, min_qualifying_purchase = ?, max_referral_commission = ?,
        daily_reward_enabled = ?, daily_reward_amount = ?, daily_reward_max_limit = ?, daily_reward_total_cap = ?,
        is_active = ?, sort_order = ?, updated_at = ?
    WHERE id = ?
  `
  ).run(
    name,
    description,
    price,
    durationDays,
    benefitsJson,
    taskAccessEnabled,
    dailyTaskLimit,
    referralCommissionEnabled,
    referralCommissionType,
    referralCommissionRate,
    referralFixedAmount,
    minQualifyingPurchase,
    maxReferralCommission,
    dailyRewardEnabled,
    dailyRewardAmount,
    dailyRewardMaxLimit,
    dailyRewardTotalCap,
    isActive,
    sortOrder,
    new Date().toISOString(),
    id
  );

  // Sync linked daily reward program values
  db.prepare(
    `
    UPDATE daily_reward_programs
    SET reward_amount = ?, max_reward_limit = ?, total_reward_cap = ?, is_active = ?, updated_at = ?
    WHERE plan_id = ?
  `
  ).run(dailyRewardAmount, dailyRewardMaxLimit, dailyRewardTotalCap, dailyRewardEnabled, new Date().toISOString(), id);

  logAdminAction(req.user!.id, 'membership_plan_updated', 'membership_plans', id, { name, price, isActive }, req.ip || '');
  res.json({ ok: true });
});

router.delete('/memberships/:id', (req: AuthenticatedRequest, res) => {
  const id = Number(req.params.id);
  const refs = (
    db.prepare(`SELECT COUNT(*) as c FROM user_memberships WHERE plan_id = ?`).get(id) as { c: number }
  ).c;

  if (refs > 0) {
    // Safe deactivation when historical purchases exist
    db.prepare(`UPDATE membership_plans SET is_active = 0, updated_at = ? WHERE id = ?`).run(
      new Date().toISOString(),
      id
    );
    logAdminAction(req.user!.id, 'membership_plan_deactivated', 'membership_plans', id, { refs }, req.ip || '');
    return res.json({
      ok: true,
      deactivatedOnly: true,
      message: 'Plan has existing member records so it was safely deactivated instead of deleted.',
    });
  }

  db.prepare(`DELETE FROM membership_plans WHERE id = ?`).run(id);
  logAdminAction(req.user!.id, 'membership_plan_deleted', 'membership_plans', id, {}, req.ip || '');
  res.json({ ok: true, deactivatedOnly: false });
});

router.post('/membership-purchases/:id/verify', (req: AuthenticatedRequest, res) => {
  const id = Number(req.params.id);
  const action = sanitizeString(req.body?.action, 20);
  const adminNotes = sanitizeString(req.body?.adminNotes, 400);

  if (action !== 'approve' && action !== 'reject') {
    return res.status(400).json({ error: 'Action must be approve or reject.' });
  }

  const membership = db.prepare(`SELECT * FROM user_memberships WHERE id = ?`).get(id) as any;
  if (!membership) {
    return res.status(404).json({ error: 'Membership purchase not found.' });
  }
  if (membership.status !== 'pending') {
    return res.status(400).json({ error: 'Only pending membership purchases can be verified.' });
  }

  if (action === 'approve') {
    try {
      activateMembershipTx(id, req.user!.id, adminNotes, req.ip || '');
      return res.json({ ok: true, message: 'Membership verified and activated.' });
    } catch (err: any) {
      return res.status(400).json({ error: err?.message || 'Unable to activate membership.' });
    }
  } else {
    db.prepare(
      `UPDATE user_memberships SET status = 'rejected', admin_notes = ?, verified_by = ?, verified_at = ? WHERE id = ?`
    ).run(adminNotes, req.user!.id, new Date().toISOString(), id);

    createNotification(
      membership.user_id,
      'Membership Verification Declined',
      `Your membership payment verification was declined.${adminNotes ? ` Note: ${adminNotes}` : ''}`,
      'membership'
    );
    logAdminAction(req.user!.id, 'membership_rejected', 'user_memberships', id, { adminNotes }, req.ip || '');
    return res.json({ ok: true, message: 'Membership purchase rejected.' });
  }
});

// Customer Management & Wallet Adjustments
router.get('/customers', (_req, res) => {
  const customers = db
    .prepare(
      `
      SELECT
        u.id, u.full_name, u.email, u.phone, u.role, u.status, u.referral_code,
        u.referred_by_user_id, u.wallet_balance, u.points_balance, u.pending_reward_balance, u.created_at,
        (
          SELECT mp.name
          FROM user_memberships um
          JOIN membership_plans mp ON mp.id = um.plan_id
          WHERE um.user_id = u.id AND um.status = 'active'
          ORDER BY um.id DESC LIMIT 1
        ) as active_plan_name,
        (SELECT COUNT(*) FROM users r WHERE r.referred_by_user_id = u.id) as referrals_count,
        (SELECT COUNT(*) FROM task_submissions ts WHERE ts.user_id = u.id AND ts.status = 'approved') as approved_tasks_count
      FROM users u
      WHERE u.role = 'customer'
      ORDER BY u.id DESC
    `
    )
    .all();
  res.json({ customers });
});

router.patch('/customers/:id/status', (req: AuthenticatedRequest, res) => {
  const id = Number(req.params.id);
  const status = req.body?.status === 'suspended' ? 'suspended' : 'active';
  const info = db
    .prepare(`UPDATE users SET status = ?, updated_at = ? WHERE id = ? AND role = 'customer'`)
    .run(status, new Date().toISOString(), id);
  if (info.changes === 0) {
    return res.status(404).json({ error: 'Customer not found.' });
  }
  logAdminAction(req.user!.id, 'customer_status_changed', 'users', id, { status }, req.ip || '');
  res.json({ ok: true });
});

router.post('/customers/:id/wallet-adjust', (req: AuthenticatedRequest, res) => {
  const customerId = Number(req.params.id);
  const amountDelta = Number(req.body?.amountDelta || 0);
  const pointsDelta = Math.trunc(Number(req.body?.pointsDelta || 0));
  const reason = sanitizeString(req.body?.reason, 300);

  if ((!Number.isFinite(amountDelta) || amountDelta === 0) && pointsDelta === 0) {
    return res.status(400).json({ error: 'Provide a non-zero wallet amount or points adjustment.' });
  }
  if (!reason) {
    return res.status(400).json({ error: 'Adjustment reason is required for audit logs.' });
  }

  try {
    db.transaction(() => {
      const customer = db
        .prepare(`SELECT * FROM users WHERE id = ? AND role = 'customer'`)
        .get(customerId) as UserRow | undefined;
      if (!customer) throw new Error('Customer not found.');

      const nextBalance = Math.round((Number(customer.wallet_balance) + amountDelta) * 100) / 100;
      const nextPoints = customer.points_balance + pointsDelta;
      if (nextBalance < 0 || nextPoints < 0) {
        throw new Error('Adjustment would result in a negative wallet or points balance.');
      }

      db.prepare(`UPDATE users SET wallet_balance = ?, points_balance = ?, updated_at = ? WHERE id = ?`).run(
        nextBalance,
        nextPoints,
        new Date().toISOString(),
        customerId
      );

      db.prepare(
        `
        INSERT INTO wallet_transactions (user_id, type, amount, points_delta, balance_after, reference_type, reference_id, description)
        VALUES (?, 'admin_adjustment', ?, ?, ?, 'admin_logs', ?, ?)
      `
      ).run(customerId, amountDelta, pointsDelta, nextBalance, req.user!.id, reason);

      createNotification(
        customerId,
        'Wallet Adjusted',
        `Administrator updated your account (${amountDelta !== 0 ? `$${amountDelta.toFixed(2)}` : ''} ${
          pointsDelta !== 0 ? `${pointsDelta} pts` : ''
        }). Reason: ${reason}`,
        'wallet'
      );

      logAdminAction(
        req.user!.id,
        'wallet_adjusted',
        'users',
        customerId,
        { amountDelta, pointsDelta, reason },
        req.ip || ''
      );
    })();
    res.json({ ok: true });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Failed to adjust balance.' });
  }
});

// Referral Management
router.get('/referrals', (_req, res) => {
  const rewards = db
    .prepare(
      `
      SELECT
        rr.*,
        inv.full_name as inviter_name,
        inv.email as inviter_email,
        ref.full_name as referred_name,
        ref.email as referred_email,
        mp_inv.name as inviter_plan_name,
        mp_ref.name as referred_plan_name
      FROM referral_rewards rr
      JOIN users inv ON inv.id = rr.inviter_user_id
      JOIN users ref ON ref.id = rr.referred_user_id
      JOIN membership_plans mp_inv ON mp_inv.id = rr.inviter_plan_id
      JOIN membership_plans mp_ref ON mp_ref.id = rr.referred_plan_id
      ORDER BY rr.id DESC
    `
    )
    .all();

  const relationships = db
    .prepare(
      `
      SELECT
        u.id as referred_user_id,
        u.full_name as referred_name,
        u.email as referred_email,
        u.created_at as registered_at,
        inv.id as inviter_id,
        inv.full_name as inviter_name,
        inv.email as inviter_email,
        (
          SELECT mp.name FROM user_memberships um
          JOIN membership_plans mp ON mp.id = um.plan_id
          WHERE um.user_id = u.id AND um.status = 'active'
          ORDER BY um.id DESC LIMIT 1
        ) as referred_active_plan
      FROM users u
      JOIN users inv ON inv.id = u.referred_by_user_id
      ORDER BY u.id DESC
    `
    )
    .all();

  res.json({ rewards, relationships });
});

router.post('/referrals/:id/review', (req: AuthenticatedRequest, res) => {
  const id = Number(req.params.id);
  const action = sanitizeString(req.body?.action, 20);
  const adminNotes = sanitizeString(req.body?.adminNotes, 400);

  if (action !== 'approve' && action !== 'reject') {
    return res.status(400).json({ error: 'Action must be approve or reject.' });
  }

  try {
    db.transaction(() => {
      const reward = db.prepare(`SELECT * FROM referral_rewards WHERE id = ?`).get(id) as any;
      if (!reward) throw new Error('Referral commission record not found.');
      if (reward.status !== 'pending') throw new Error('This commission has already been processed.');

      const nowIso = new Date().toISOString();
      if (action === 'approve') {
        const inviter = db.prepare(`SELECT * FROM users WHERE id = ?`).get(reward.inviter_user_id) as UserRow;
        const amount = Math.round(Number(reward.commission_amount) * 100) / 100;
        const nextBalance = Math.round((Number(inviter.wallet_balance) + amount) * 100) / 100;

        db.prepare(`UPDATE users SET wallet_balance = ?, updated_at = ? WHERE id = ?`).run(
          nextBalance,
          nowIso,
          inviter.id
        );

        db.prepare(
          `
          UPDATE referral_rewards
          SET status = 'approved', admin_notes = ?, reviewed_by = ?, reviewed_at = ?
          WHERE id = ?
        `
        ).run(adminNotes, req.user!.id, nowIso, id);

        db.prepare(
          `
          INSERT INTO wallet_transactions (user_id, type, amount, points_delta, balance_after, reference_type, reference_id, description)
          VALUES (?, 'referral_commission', ?, 0, ?, 'referral_rewards', ?, ?)
        `
        ).run(
          inviter.id,
          amount,
          nextBalance,
          id,
          `Approved referral commission (${reward.commission_rate_snapshot}${
            reward.commission_type === 'percentage' ? '%' : ' USD fixed'
          })`
        );

        createNotification(
          inviter.id,
          'Referral Commission Approved',
          `$${amount.toFixed(2)} referral commission has been credited to your wallet.`,
          'referral'
        );
      } else {
        db.prepare(
          `
          UPDATE referral_rewards
          SET status = 'rejected', admin_notes = ?, reviewed_by = ?, reviewed_at = ?
          WHERE id = ?
        `
        ).run(adminNotes, req.user!.id, nowIso, id);

        createNotification(
          reward.inviter_user_id,
          'Referral Commission Rejected',
          `A pending referral commission was declined.${adminNotes ? ` Reason: ${adminNotes}` : ''}`,
          'referral'
        );
      }

      logAdminAction(req.user!.id, `referral_${action}`, 'referral_rewards', id, { adminNotes }, req.ip || '');
    })();

    res.json({ ok: true });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Unable to process referral review.' });
  }
});

// Daily Rewards Management
router.get('/daily-rewards', (_req, res) => {
  const programs = db
    .prepare(
      `
      SELECT drp.*, mp.name as plan_name, mp.price as plan_price, mp.is_active as plan_active
      FROM daily_reward_programs drp
      LEFT JOIN membership_plans mp ON mp.id = drp.plan_id
      ORDER BY mp.sort_order ASC, drp.id ASC
    `
    )
    .all();

  const claims = db
    .prepare(
      `
      SELECT drc.*, u.full_name as user_name, u.email as user_email, mp.name as plan_name
      FROM daily_reward_claims drc
      JOIN users u ON u.id = drc.user_id
      JOIN membership_plans mp ON mp.id = drc.plan_id
      ORDER BY drc.id DESC
      LIMIT 150
    `
    )
    .all();

  res.json({ programs, claims });
});

router.patch('/daily-rewards/programs/:id', (req: AuthenticatedRequest, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare(`SELECT * FROM daily_reward_programs WHERE id = ?`).get(id) as any;
  if (!existing) {
    return res.status(404).json({ error: 'Daily reward program not found.' });
  }

  const rewardAmount =
    req.body?.rewardAmount !== undefined
      ? parseNonNegativeNumber(req.body.rewardAmount) ?? existing.reward_amount
      : existing.reward_amount;
  const maxRewardLimit =
    req.body?.maxRewardLimit !== undefined
      ? parseNonNegativeNumber(req.body.maxRewardLimit) ?? existing.max_reward_limit
      : existing.max_reward_limit;
  const totalRewardCap =
    req.body?.totalRewardCap !== undefined
      ? parseNonNegativeNumber(req.body.totalRewardCap) ?? existing.total_reward_cap
      : existing.total_reward_cap;
  const isActive = req.body?.isActive !== undefined ? (req.body.isActive ? 1 : 0) : existing.is_active;
  const isPaused = req.body?.isPaused !== undefined ? (req.body.isPaused ? 1 : 0) : existing.is_paused;
  const fundingSourceNote =
    req.body?.fundingSourceNote !== undefined
      ? sanitizeString(req.body.fundingSourceNote, 400)
      : existing.funding_source_note;
  const termsText =
    req.body?.termsText !== undefined ? sanitizeString(req.body.termsText, 800) : existing.terms_text;

  db.prepare(
    `
    UPDATE daily_reward_programs
    SET reward_amount = ?, max_reward_limit = ?, total_reward_cap = ?, is_active = ?, is_paused = ?,
        funding_source_note = ?, terms_text = ?, updated_at = ?
    WHERE id = ?
  `
  ).run(
    rewardAmount,
    maxRewardLimit,
    totalRewardCap,
    isActive,
    isPaused,
    fundingSourceNote,
    termsText,
    new Date().toISOString(),
    id
  );

  if (existing.plan_id) {
    db.prepare(
      `
      UPDATE membership_plans
      SET daily_reward_enabled = ?, daily_reward_amount = ?, daily_reward_max_limit = ?, daily_reward_total_cap = ?, updated_at = ?
      WHERE id = ?
    `
    ).run(isActive, rewardAmount, maxRewardLimit, totalRewardCap, new Date().toISOString(), existing.plan_id);
  }

  logAdminAction(req.user!.id, 'daily_reward_program_updated', 'daily_reward_programs', id, { isActive, isPaused }, req.ip || '');
  res.json({ ok: true });
});

router.post('/daily-rewards/claims/:id/flag', (req: AuthenticatedRequest, res) => {
  const id = Number(req.params.id);
  const flaggedReason = sanitizeString(req.body?.reason, 300) || 'Flagged for manual review.';
  const status = req.body?.unflag ? 'credited' : 'flagged';
  const info = db
    .prepare(`UPDATE daily_reward_claims SET status = ?, flagged_reason = ? WHERE id = ?`)
    .run(status, req.body?.unflag ? '' : flaggedReason, id);
  if (info.changes === 0) return res.status(404).json({ error: 'Claim record not found.' });
  logAdminAction(req.user!.id, 'daily_reward_claim_flagged', 'daily_reward_claims', id, { status, flaggedReason }, req.ip || '');
  res.json({ ok: true });
});

// Task Categories CRUD
router.get('/task-categories', (_req, res) => {
  const categories = db
    .prepare(
      `
      SELECT tc.*, (SELECT COUNT(*) FROM tasks t WHERE t.category_id = tc.id) as tasks_count
      FROM task_categories tc
      ORDER BY tc.display_order ASC, tc.id ASC
    `
    )
    .all();
  res.json({ categories });
});

router.post('/task-categories', uploadImage.single('image'), (req: AuthenticatedRequest, res) => {
  const name = sanitizeString(req.body?.name, 80);
  const description = sanitizeString(req.body?.description, 300);
  const iconName = sanitizeString(req.body?.iconName, 40) || 'Layers';
  const displayOrder = Math.floor(Number(req.body?.displayOrder ?? 10));
  const isActive = req.body?.isActive === 'false' || req.body?.isActive === false ? 0 : 1;

  if (!name) {
    return res.status(400).json({ error: 'Category name is required.' });
  }

  const slugBase = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'category';
  const slug = `${slugBase}-${Date.now().toString(36)}`;
  const imageUrl = req.file ? `/uploads/${req.file.filename}` : '';

  const info = db
    .prepare(
      `
      INSERT INTO task_categories (name, slug, description, icon_name, image_url, display_order, is_active)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `
    )
    .run(name, slug, description, iconName, imageUrl, displayOrder, isActive);

  logAdminAction(req.user!.id, 'task_category_created', 'task_categories', Number(info.lastInsertRowid), { name }, req.ip || '');
  res.status(201).json({ ok: true, id: Number(info.lastInsertRowid) });
});

router.patch('/task-categories/:id', uploadImage.single('image'), (req: AuthenticatedRequest, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare(`SELECT * FROM task_categories WHERE id = ?`).get(id) as any;
  if (!existing) return res.status(404).json({ error: 'Category not found.' });

  const name = sanitizeString(req.body?.name, 80) || existing.name;
  const description = req.body?.description !== undefined ? sanitizeString(req.body.description, 300) : existing.description;
  const iconName = sanitizeString(req.body?.iconName, 40) || existing.icon_name;
  const displayOrder =
    req.body?.displayOrder !== undefined ? Math.floor(Number(req.body.displayOrder)) : existing.display_order;
  const isActive =
    req.body?.isActive !== undefined
      ? req.body.isActive === true || req.body.isActive === 'true' || req.body.isActive === 1
        ? 1
        : 0
      : existing.is_active;
  const imageUrl = req.file ? `/uploads/${req.file.filename}` : existing.image_url;

  db.prepare(
    `
    UPDATE task_categories
    SET name = ?, description = ?, icon_name = ?, image_url = ?, display_order = ?, is_active = ?, updated_at = ?
    WHERE id = ?
  `
  ).run(name, description, iconName, imageUrl, displayOrder, isActive, new Date().toISOString(), id);

  logAdminAction(req.user!.id, 'task_category_updated', 'task_categories', id, { name, isActive }, req.ip || '');
  res.json({ ok: true });
});

router.delete('/task-categories/:id', (req: AuthenticatedRequest, res) => {
  const id = Number(req.params.id);
  const dependentCount = (
    db.prepare(`SELECT COUNT(*) as c FROM tasks WHERE category_id = ?`).get(id) as { c: number }
  ).c;

  if (dependentCount > 0) {
    return res.status(409).json({
      error: `Cannot delete category while ${dependentCount} task(s) are assigned to it. Deactivate it or reassign tasks first.`,
    });
  }

  const info = db.prepare(`DELETE FROM task_categories WHERE id = ?`).run(id);
  if (info.changes === 0) return res.status(404).json({ error: 'Category not found.' });
  logAdminAction(req.user!.id, 'task_category_deleted', 'task_categories', id, {}, req.ip || '');
  res.json({ ok: true });
});

// Multi-Category Tasks CRUD
router.get('/tasks', (_req, res) => {
  const tasks = db
    .prepare(
      `
      SELECT
        t.*,
        tc.name as category_name,
        mp.name as min_plan_name,
        (SELECT COUNT(*) FROM task_submissions ts WHERE ts.task_id = t.id AND ts.status = 'approved') as approved_count,
        (SELECT COUNT(*) FROM task_submissions ts WHERE ts.task_id = t.id AND ts.status IN ('submitted', 'pending_review')) as pending_count
      FROM tasks t
      JOIN task_categories tc ON tc.id = t.category_id
      LEFT JOIN membership_plans mp ON mp.id = t.min_plan_id
      ORDER BY t.id DESC
    `
    )
    .all();
  res.json({ tasks });
});

router.post('/tasks', uploadImage.single('thumbnail'), (req: AuthenticatedRequest, res) => {
  const categoryId = Number(req.body?.categoryId);
  const title = sanitizeString(req.body?.title, 140);
  const description = sanitizeString(req.body?.description, 1200);
  const externalUrl = sanitizeString(req.body?.externalUrl, 500);
  const instructions = sanitizeString(req.body?.instructions, 2000);
  const requiredActivity = sanitizeString(req.body?.requiredActivity, 300);
  const taskType = sanitizeString(req.body?.taskType, 40) || 'custom';
  const rewardPoints = Math.max(1, Math.floor(Number(req.body?.rewardPoints || 50)));
  const settings = getSettingsMap();
  const pointsPerDollar = Math.max(1, Number(settings.points_per_dollar || 100));
  const rewardUsd =
    req.body?.rewardUsd !== undefined && req.body?.rewardUsd !== ''
      ? parsePositiveNumber(req.body.rewardUsd) || Math.round((rewardPoints / pointsPerDollar) * 100) / 100
      : Math.round((rewardPoints / pointsPerDollar) * 100) / 100;
  const estimatedMinutes = Math.max(1, Math.floor(Number(req.body?.estimatedMinutes || 5)));
  const maxParticipants = Math.max(0, Math.floor(Number(req.body?.maxParticipants || 0)));
  const perUserLimit = Math.max(1, Math.floor(Number(req.body?.perUserLimit || 1)));
  const dailyLimit = Math.max(1, Math.floor(Number(req.body?.dailyLimit || 1)));
  const deadlineAt = sanitizeString(req.body?.deadlineAt, 60);
  const minPlanId = req.body?.minPlanId ? Number(req.body.minPlanId) : null;
  const verificationMethod = ['manual_admin', 'screenshot_proof', 'external_provider', 'rule_verified'].includes(
    req.body?.verificationMethod
  )
    ? req.body.verificationMethod
    : 'screenshot_proof';
  const proofRequired = req.body?.proofRequired === false || req.body?.proofRequired === 'false' ? 0 : 1;
  const proofInstructions =
    sanitizeString(req.body?.proofInstructions, 400) ||
    'Upload a clear screenshot or confirmation reference proving completion.';
  const status = ['active', 'paused', 'archived'].includes(req.body?.status) ? req.body.status : 'active';

  if (!categoryId || !title) {
    return res.status(400).json({ error: 'Category and task title are required.' });
  }
  if (externalUrl && !isValidExternalUrl(externalUrl)) {
    return res.status(400).json({ error: 'External URL must be a valid public http(s) address.' });
  }

  const thumbnailUrl = req.file ? `/uploads/${req.file.filename}` : '';

  const info = db
    .prepare(
      `
      INSERT INTO tasks (
        category_id, task_type, title, description, thumbnail_url, external_url,
        instructions, required_activity, reward_points, reward_usd, estimated_minutes,
        max_participants, per_user_limit, daily_limit, deadline_at, min_plan_id,
        verification_method, proof_required, proof_instructions, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `
    )
    .run(
      categoryId,
      taskType,
      title,
      description,
      thumbnailUrl,
      externalUrl,
      instructions,
      requiredActivity,
      rewardPoints,
      rewardUsd,
      estimatedMinutes,
      maxParticipants,
      perUserLimit,
      dailyLimit,
      deadlineAt,
      minPlanId,
      verificationMethod,
      proofRequired,
      proofInstructions,
      status
    );

  logAdminAction(req.user!.id, 'task_created', 'tasks', Number(info.lastInsertRowid), { title, categoryId }, req.ip || '');
  res.status(201).json({ ok: true, id: Number(info.lastInsertRowid) });
});

router.patch('/tasks/:id', uploadImage.single('thumbnail'), (req: AuthenticatedRequest, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare(`SELECT * FROM tasks WHERE id = ?`).get(id) as any;
  if (!existing) return res.status(404).json({ error: 'Task not found.' });

  const externalUrl =
    req.body?.externalUrl !== undefined ? sanitizeString(req.body.externalUrl, 500) : existing.external_url;
  if (externalUrl && !isValidExternalUrl(externalUrl)) {
    return res.status(400).json({ error: 'External URL must be a valid public http(s) address.' });
  }

  const categoryId = req.body?.categoryId ? Number(req.body.categoryId) : existing.category_id;
  const title = sanitizeString(req.body?.title, 140) || existing.title;
  const description = req.body?.description !== undefined ? sanitizeString(req.body.description, 1200) : existing.description;
  const instructions = req.body?.instructions !== undefined ? sanitizeString(req.body.instructions, 2000) : existing.instructions;
  const requiredActivity =
    req.body?.requiredActivity !== undefined ? sanitizeString(req.body.requiredActivity, 300) : existing.required_activity;
  const rewardPoints =
    req.body?.rewardPoints !== undefined ? Math.max(1, Math.floor(Number(req.body.rewardPoints))) : existing.reward_points;
  const rewardUsd =
    req.body?.rewardUsd !== undefined ? parsePositiveNumber(req.body.rewardUsd) || existing.reward_usd : existing.reward_usd;
  const estimatedMinutes =
    req.body?.estimatedMinutes !== undefined
      ? Math.max(1, Math.floor(Number(req.body.estimatedMinutes)))
      : existing.estimated_minutes;
  const maxParticipants =
    req.body?.maxParticipants !== undefined
      ? Math.max(0, Math.floor(Number(req.body.maxParticipants)))
      : existing.max_participants;
  const perUserLimit =
    req.body?.perUserLimit !== undefined ? Math.max(1, Math.floor(Number(req.body.perUserLimit))) : existing.per_user_limit;
  const dailyLimit =
    req.body?.dailyLimit !== undefined ? Math.max(1, Math.floor(Number(req.body.dailyLimit))) : existing.daily_limit;
  const deadlineAt = req.body?.deadlineAt !== undefined ? sanitizeString(req.body.deadlineAt, 60) : existing.deadline_at;
  const minPlanId =
    req.body?.minPlanId !== undefined ? (req.body.minPlanId ? Number(req.body.minPlanId) : null) : existing.min_plan_id;
  const verificationMethod = ['manual_admin', 'screenshot_proof', 'external_provider', 'rule_verified'].includes(
    req.body?.verificationMethod
  )
    ? req.body.verificationMethod
    : existing.verification_method;
  const proofRequired =
    req.body?.proofRequired !== undefined
      ? req.body.proofRequired === true || req.body.proofRequired === 'true' || req.body.proofRequired === 1
        ? 1
        : 0
      : existing.proof_required;
  const proofInstructions =
    req.body?.proofInstructions !== undefined
      ? sanitizeString(req.body.proofInstructions, 400)
      : existing.proof_instructions;
  const status = ['active', 'paused', 'archived'].includes(req.body?.status) ? req.body.status : existing.status;
  const thumbnailUrl = req.file ? `/uploads/${req.file.filename}` : existing.thumbnail_url;

  db.prepare(
    `
    UPDATE tasks
    SET category_id = ?, title = ?, description = ?, thumbnail_url = ?, external_url = ?,
        instructions = ?, required_activity = ?, reward_points = ?, reward_usd = ?, estimated_minutes = ?,
        max_participants = ?, per_user_limit = ?, daily_limit = ?, deadline_at = ?, min_plan_id = ?,
        verification_method = ?, proof_required = ?, proof_instructions = ?, status = ?, updated_at = ?
    WHERE id = ?
  `
  ).run(
    categoryId,
    title,
    description,
    thumbnailUrl,
    externalUrl,
    instructions,
    requiredActivity,
    rewardPoints,
    rewardUsd,
    estimatedMinutes,
    maxParticipants,
    perUserLimit,
    dailyLimit,
    deadlineAt,
    minPlanId,
    verificationMethod,
    proofRequired,
    proofInstructions,
    status,
    new Date().toISOString(),
    id
  );

  logAdminAction(req.user!.id, 'task_updated', 'tasks', id, { title, status }, req.ip || '');
  res.json({ ok: true });
});

router.delete('/tasks/:id', (req: AuthenticatedRequest, res) => {
  const id = Number(req.params.id);
  const subsCount = (
    db.prepare(`SELECT COUNT(*) as c FROM task_submissions WHERE task_id = ?`).get(id) as { c: number }
  ).c;

  if (subsCount > 0) {
    db.prepare(`UPDATE tasks SET status = 'archived', updated_at = ? WHERE id = ?`).run(new Date().toISOString(), id);
    logAdminAction(req.user!.id, 'task_archived', 'tasks', id, { subsCount }, req.ip || '');
    return res.json({ ok: true, archivedOnly: true });
  }

  db.prepare(`DELETE FROM tasks WHERE id = ?`).run(id);
  logAdminAction(req.user!.id, 'task_deleted', 'tasks', id, {}, req.ip || '');
  res.json({ ok: true, archivedOnly: false });
});

// Task Submissions Review
router.get('/task-submissions', (_req, res) => {
  const submissions = db
    .prepare(
      `
      SELECT
        ts.*,
        t.title as task_title,
        tc.name as category_name,
        u.full_name as user_name,
        u.email as user_email
      FROM task_submissions ts
      JOIN tasks t ON t.id = ts.task_id
      JOIN task_categories tc ON tc.id = t.category_id
      JOIN users u ON u.id = ts.user_id
      ORDER BY
        CASE WHEN ts.status IN ('submitted', 'pending_review') THEN 0 ELSE 1 END,
        ts.id DESC
      LIMIT 200
    `
    )
    .all();
  res.json({ submissions });
});

router.post('/task-submissions/:id/review', (req: AuthenticatedRequest, res) => {
  const id = Number(req.params.id);
  const action = sanitizeString(req.body?.action, 20);
  const adminNotes = sanitizeString(req.body?.adminNotes, 400);

  if (action !== 'approve' && action !== 'reject') {
    return res.status(400).json({ error: 'Action must be approve or reject.' });
  }

  try {
    db.transaction(() => {
      const sub = db
        .prepare(
          `
          SELECT ts.*, t.title as task_title
          FROM task_submissions ts
          JOIN tasks t ON t.id = ts.task_id
          WHERE ts.id = ?
        `
        )
        .get(id) as any;

      if (!sub) throw new Error('Submission not found.');
      if (sub.status !== 'pending_review' && sub.status !== 'submitted') {
        throw new Error('This submission has already been reviewed.');
      }
      if (sub.reward_credited === 1) {
        throw new Error('Reward has already been credited for this submission.');
      }

      const nowIso = new Date().toISOString();
      const user = db.prepare(`SELECT * FROM users WHERE id = ?`).get(sub.user_id) as UserRow;
      const usdAmount = Math.round(Number(sub.reward_usd_snapshot) * 100) / 100;
      const pointsAmount = Number(sub.reward_points_snapshot);
      const nextPending = Math.max(0, Math.round((Number(user.pending_reward_balance || 0) - usdAmount) * 100) / 100);

      if (action === 'approve') {
        const nextBalance = Math.round((Number(user.wallet_balance) + usdAmount) * 100) / 100;
        const nextPoints = Number(user.points_balance) + pointsAmount;

        db.prepare(
          `
          UPDATE users
          SET wallet_balance = ?, points_balance = ?, pending_reward_balance = ?, updated_at = ?
          WHERE id = ?
        `
        ).run(nextBalance, nextPoints, nextPending, nowIso, user.id);

        db.prepare(
          `
          UPDATE task_submissions
          SET status = 'approved', reward_credited = 1, admin_notes = ?, reviewed_by = ?, reviewed_at = ?
          WHERE id = ?
        `
        ).run(adminNotes, req.user!.id, nowIso, id);

        db.prepare(
          `
          INSERT INTO wallet_transactions (user_id, type, amount, points_delta, balance_after, reference_type, reference_id, description)
          VALUES (?, 'task_reward', ?, ?, ?, 'task_submissions', ?, ?)
        `
        ).run(
          user.id,
          usdAmount,
          pointsAmount,
          nextBalance,
          id,
          `Approved task reward: ${sub.task_title}`
        );

        createNotification(
          user.id,
          'Task Reward Credited',
          `Your submission for "${sub.task_title}" was approved! $${usdAmount.toFixed(2)} and ${pointsAmount} points credited.`,
          'task'
        );
      } else {
        db.prepare(`UPDATE users SET pending_reward_balance = ?, updated_at = ? WHERE id = ?`).run(
          nextPending,
          nowIso,
          user.id
        );

        db.prepare(
          `
          UPDATE task_submissions
          SET status = 'rejected', admin_notes = ?, reviewed_by = ?, reviewed_at = ?
          WHERE id = ?
        `
        ).run(adminNotes, req.user!.id, nowIso, id);

        createNotification(
          user.id,
          'Task Submission Rejected',
          `Your submission for "${sub.task_title}" was declined.${adminNotes ? ` Note: ${adminNotes}` : ''}`,
          'task'
        );
      }

      logAdminAction(req.user!.id, `task_submission_${action}`, 'task_submissions', id, { adminNotes }, req.ip || '');
    })();

    res.json({ ok: true });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Unable to review submission.' });
  }
});

// Deposits Management
router.get('/deposits', (_req, res) => {
  const deposits = db
    .prepare(
      `
      SELECT d.*, u.full_name as user_name, u.email as user_email
      FROM deposits d
      JOIN users u ON u.id = d.user_id
      ORDER BY CASE WHEN d.status = 'pending' THEN 0 ELSE 1 END, d.id DESC
    `
    )
    .all();
  res.json({ deposits });
});

router.post('/deposits/:id/review', (req: AuthenticatedRequest, res) => {
  const id = Number(req.params.id);
  const action = sanitizeString(req.body?.action, 20);
  const adminNotes = sanitizeString(req.body?.adminNotes, 400);

  if (action !== 'approve' && action !== 'reject') {
    return res.status(400).json({ error: 'Action must be approve or reject.' });
  }

  try {
    db.transaction(() => {
      const dep = db.prepare(`SELECT * FROM deposits WHERE id = ?`).get(id) as any;
      if (!dep) throw new Error('Deposit not found.');
      if (dep.status !== 'pending') throw new Error('Deposit has already been processed.');

      const nowIso = new Date().toISOString();
      if (action === 'approve') {
        const user = db.prepare(`SELECT * FROM users WHERE id = ?`).get(dep.user_id) as UserRow;
        const amount = Math.round(Number(dep.amount) * 100) / 100;
        const nextBalance = Math.round((Number(user.wallet_balance) + amount) * 100) / 100;

        db.prepare(`UPDATE users SET wallet_balance = ?, updated_at = ? WHERE id = ?`).run(
          nextBalance,
          nowIso,
          user.id
        );

        db.prepare(
          `UPDATE deposits SET status = 'approved', admin_notes = ?, reviewed_by = ?, reviewed_at = ? WHERE id = ?`
        ).run(adminNotes, req.user!.id, nowIso, id);

        db.prepare(
          `
          INSERT INTO wallet_transactions (user_id, type, amount, points_delta, balance_after, reference_type, reference_id, description)
          VALUES (?, 'deposit_credit', ?, 0, ?, 'deposits', ?, ?)
        `
        ).run(
          user.id,
          amount,
          nextBalance,
          id,
          `Approved ${dep.method.toUpperCase()} deposit (Ref: ${dep.transaction_ref})`
        );

        createNotification(
          user.id,
          'Deposit Approved',
          `Your $${amount.toFixed(2)} ${dep.method.toUpperCase()} deposit has been verified and credited to your wallet.`,
          'wallet'
        );
      } else {
        db.prepare(
          `UPDATE deposits SET status = 'rejected', admin_notes = ?, reviewed_by = ?, reviewed_at = ? WHERE id = ?`
        ).run(adminNotes, req.user!.id, nowIso, id);

        createNotification(
          dep.user_id,
          'Deposit Rejected',
          `Your $${Number(dep.amount).toFixed(2)} deposit (Ref: ${dep.transaction_ref}) was declined.${
            adminNotes ? ` Reason: ${adminNotes}` : ''
          }`,
          'wallet'
        );
      }

      logAdminAction(req.user!.id, `deposit_${action}`, 'deposits', id, { adminNotes }, req.ip || '');
    })();

    res.json({ ok: true });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Unable to process deposit.' });
  }
});

// Withdrawals Management
router.get('/withdrawals', (_req, res) => {
  const withdrawals = db
    .prepare(
      `
      SELECT w.*, u.full_name as user_name, u.email as user_email, u.wallet_balance as user_wallet_balance
      FROM withdrawals w
      JOIN users u ON u.id = w.user_id
      ORDER BY CASE WHEN w.status IN ('pending', 'approved') THEN 0 ELSE 1 END, w.id DESC
    `
    )
    .all();
  res.json({ withdrawals });
});

router.post('/withdrawals/:id/review', (req: AuthenticatedRequest, res) => {
  const id = Number(req.params.id);
  const action = sanitizeString(req.body?.action, 20);
  const paymentReference = sanitizeString(req.body?.paymentReference, 120);
  const adminNotes = sanitizeString(req.body?.adminNotes, 400);

  if (!['approve', 'reject', 'mark_paid'].includes(action)) {
    return res.status(400).json({ error: 'Action must be approve, reject, or mark_paid.' });
  }

  try {
    db.transaction(() => {
      const w = db.prepare(`SELECT * FROM withdrawals WHERE id = ?`).get(id) as any;
      if (!w) throw new Error('Withdrawal request not found.');

      const nowIso = new Date().toISOString();

      if (action === 'approve') {
        if (w.status !== 'pending') throw new Error('Only pending withdrawals can be approved.');
        // Balance NOT deducted yet; deducted only when marked as paid!
        db.prepare(
          `UPDATE withdrawals SET status = 'approved', admin_notes = ?, reviewed_by = ?, reviewed_at = ? WHERE id = ?`
        ).run(adminNotes, req.user!.id, nowIso, id);

        createNotification(
          w.user_id,
          'Withdrawal Approved for Payout',
          `Your $${Number(w.amount).toFixed(2)} withdrawal request has been approved and queued for payout.`,
          'wallet'
        );
      } else if (action === 'reject') {
        if (w.status !== 'pending' && w.status !== 'approved') {
          throw new Error('Completed or rejected withdrawals cannot be rejected.');
        }
        // No balance deducted!
        db.prepare(
          `UPDATE withdrawals SET status = 'rejected', admin_notes = ?, reviewed_by = ?, reviewed_at = ? WHERE id = ?`
        ).run(adminNotes, req.user!.id, nowIso, id);

        createNotification(
          w.user_id,
          'Withdrawal Request Rejected',
          `Your $${Number(w.amount).toFixed(2)} withdrawal request was declined. No funds were deducted.${
            adminNotes ? ` Reason: ${adminNotes}` : ''
          }`,
          'wallet'
        );
      } else if (action === 'mark_paid') {
        if (w.status !== 'pending' && w.status !== 'approved') {
          throw new Error('Withdrawal is already paid or rejected.');
        }
        if (!paymentReference) {
          throw new Error('Provide the payout transaction reference before marking as paid.');
        }

        const user = db.prepare(`SELECT * FROM users WHERE id = ?`).get(w.user_id) as UserRow;
        const amount = Math.round(Number(w.amount) * 100) / 100;
        if (Number(user.wallet_balance) < amount) {
          throw new Error('Customer wallet balance is lower than withdrawal amount.');
        }

        const nextBalance = Math.round((Number(user.wallet_balance) - amount) * 100) / 100;
        db.prepare(`UPDATE users SET wallet_balance = ?, updated_at = ? WHERE id = ?`).run(
          nextBalance,
          nowIso,
          user.id
        );

        db.prepare(
          `
          UPDATE withdrawals
          SET status = 'paid', payment_reference = ?, admin_notes = COALESCE(NULLIF(?, ''), admin_notes),
              reviewed_by = COALESCE(reviewed_by, ?), reviewed_at = COALESCE(reviewed_at, ?), paid_at = ?
          WHERE id = ?
        `
        ).run(paymentReference, adminNotes, req.user!.id, nowIso, nowIso, id);

        db.prepare(
          `
          INSERT INTO wallet_transactions (user_id, type, amount, points_delta, balance_after, reference_type, reference_id, description)
          VALUES (?, 'withdrawal_debit', ?, 0, ?, 'withdrawals', ?, ?)
        `
        ).run(
          user.id,
          -amount,
          nextBalance,
          id,
          `Paid withdrawal via ${w.method.toUpperCase()} (Ref: ${paymentReference})`
        );

        createNotification(
          user.id,
          'Withdrawal Paid',
          `Your $${amount.toFixed(2)} payout via ${w.method.toUpperCase()} has been sent (Ref: ${paymentReference}).`,
          'wallet'
        );
      }

      logAdminAction(
        req.user!.id,
        `withdrawal_${action}`,
        'withdrawals',
        id,
        { paymentReference, adminNotes },
        req.ip || ''
      );
    })();

    res.json({ ok: true });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Unable to process withdrawal.' });
  }
});

// Platform & Payment Account Settings
router.get('/settings', (_req, res) => {
  res.json({ settings: getSettingsMap() });
});

router.patch('/settings', (req: AuthenticatedRequest, res) => {
  const allowedKeys = [
    'platform_name',
    'support_email',
    'company_intro',
    'membership_terms',
    'points_per_dollar',
    'min_deposit_amount',
    'min_withdrawal_amount',
    'referral_program_active',
    'daily_rewards_global_active',
    'easypaisa_enabled',
    'easypaisa_account_name',
    'easypaisa_account_number',
    'easypaisa_instructions',
    'jazzcash_enabled',
    'jazzcash_account_name',
    'jazzcash_account_number',
    'jazzcash_instructions',
  ];

  const updates = req.body?.settings;
  if (!updates || typeof updates !== 'object') {
    return res.status(400).json({ error: 'Invalid settings payload.' });
  }

  const upsert = db.prepare(
    `
    INSERT INTO platform_settings (key, value, updated_at) VALUES (?, ?, ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
  `
  );
  const nowIso = new Date().toISOString();

  db.transaction(() => {
    for (const key of allowedKeys) {
      if (updates[key] !== undefined) {
        upsert.run(key, sanitizeString(String(updates[key]), 2000), nowIso);
      }
    }
    logAdminAction(req.user!.id, 'settings_updated', 'platform_settings', null, { keys: Object.keys(updates) }, req.ip || '');
  })();

  res.json({ ok: true, settings: getSettingsMap() });
});

router.post('/settings/qr/:method', uploadImage.single('qr'), (req: AuthenticatedRequest, res) => {
  const method = req.params.method;
  if (method !== 'easypaisa' && method !== 'jazzcash') {
    return res.status(400).json({ error: 'QR upload only supported for easypaisa or jazzcash.' });
  }
  if (!req.file) {
    return res.status(400).json({ error: 'Upload a QR code image.' });
  }

  const key = `${method}_qr_url`;
  const url = `/uploads/${req.file.filename}`;
  db.prepare(
    `
    INSERT INTO platform_settings (key, value, updated_at) VALUES (?, ?, ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
  `
  ).run(key, url, new Date().toISOString());

  logAdminAction(req.user!.id, 'payment_qr_updated', 'platform_settings', null, { method, url }, req.ip || '');
  res.json({ ok: true, qrUrl: url });
});

// Audit Logs
router.get('/logs', (_req, res) => {
  const logs = db
    .prepare(
      `
      SELECT al.*, u.full_name as admin_name, u.email as admin_email
      FROM admin_logs al
      LEFT JOIN users u ON u.id = al.admin_user_id
      ORDER BY al.id DESC
      LIMIT 200
    `
    )
    .all();
  res.json({ logs });
});

export default router;
