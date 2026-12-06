import { Router } from 'express';
import { db } from '../db';
import { requireAuth, uploadImage, type AuthenticatedRequest } from '../middleware';
import {
  activateMembershipTx,
  createNotification,
  getActiveMembershipForUser,
  getReservedWithdrawalTotal,
  getSettingsMap,
  type UserRow,
} from '../helpers';
import { parsePositiveNumber, sanitizeString } from '../security';

const router = Router();
router.use(requireAuth);

function getDepositPaymentAccounts(settings: Record<string, string>) {
  return {
    easypaisa: {
      method: 'easypaisa',
      label: 'Easypaisa',
      enabled: settings.easypaisa_enabled === '1',
      accountName: settings.easypaisa_account_name || '',
      accountNumber: settings.easypaisa_account_number || '',
      instructions: settings.easypaisa_instructions || '',
      qrUrl: settings.easypaisa_qr_url || '',
    },
    jazzcash: {
      method: 'jazzcash',
      label: 'JazzCash',
      enabled: settings.jazzcash_enabled === '1',
      accountName: settings.jazzcash_account_name || '',
      accountNumber: settings.jazzcash_account_number || '',
      instructions: settings.jazzcash_instructions || '',
      qrUrl: settings.jazzcash_qr_url || '',
    },
  };
}

function computeDailyRewardState(userId: number) {
  const settings = getSettingsMap();
  const activeMembership = getActiveMembershipForUser(userId);
  const serverNowMs = Date.now();
  const serverNow = new Date(serverNowMs).toISOString();

  const claims = db
    .prepare(
      `
      SELECT drc.*, mp.name as plan_name
      FROM daily_reward_claims drc
      JOIN membership_plans mp ON mp.id = drc.plan_id
      WHERE drc.user_id = ?
      ORDER BY drc.claimed_at DESC
      LIMIT 50
    `
    )
    .all(userId) as any[];

  const totalClaimedAllTime = Number(
    (
      db
        .prepare(`SELECT COALESCE(SUM(amount), 0) as total FROM daily_reward_claims WHERE user_id = ? AND status = 'credited'`)
        .get(userId) as { total: number }
    ).total || 0
  );

  const lastClaim = claims[0] || null;
  const globalActive = settings.daily_rewards_global_active === '1';

  if (!activeMembership) {
    return {
      serverNow,
      eligible: false,
      reason: 'An active membership plan is required to claim daily rewards.',
      activeMembership: null,
      program: null,
      availableReward: 0,
      totalClaimedAllTime: Math.round(totalClaimedAllTime * 100) / 100,
      cycleClaimed: 0,
      cycleCap: 0,
      lastClaimAt: lastClaim ? lastClaim.claimed_at : null,
      nextEligibleAt: null,
      remainingSeconds: 0,
      claims,
    };
  }

  const program = db
    .prepare(`SELECT * FROM daily_reward_programs WHERE plan_id = ?`)
    .get(activeMembership.plan_id) as any;

  const cycleClaimed = Number(
    (
      db
        .prepare(
          `SELECT COALESCE(SUM(amount), 0) as total FROM daily_reward_claims WHERE user_id = ? AND membership_id = ? AND status = 'credited'`
        )
        .get(userId, activeMembership.membership_id) as { total: number }
    ).total || 0
  );

  const rewardAmount = program ? Number(program.reward_amount) : activeMembership.daily_reward_amount;
  const maxLimit = program ? Number(program.max_reward_limit) : activeMembership.daily_reward_max_limit;
  const effectiveAmount = Math.min(rewardAmount, maxLimit > 0 ? maxLimit : rewardAmount);
  const cycleCap = program ? Number(program.total_reward_cap) : activeMembership.daily_reward_total_cap;

  let nextEligibleAt: string | null = null;
  let remainingSeconds = 0;

  if (lastClaim) {
    const lastClaimMs = Date.parse(lastClaim.claimed_at);
    const nextMs = lastClaimMs + 24 * 60 * 60 * 1000;
    nextEligibleAt = new Date(nextMs).toISOString();
    if (nextMs > serverNowMs) {
      remainingSeconds = Math.ceil((nextMs - serverNowMs) / 1000);
    }
  }

  let eligible = true;
  let reason = 'Eligible to claim your daily reward.';

  if (!globalActive) {
    eligible = false;
    reason = 'The Daily Rewards program is currently paused platform-wide.';
  } else if (!activeMembership.daily_reward_enabled) {
    eligible = false;
    reason = 'Your current membership plan does not include daily rewards.';
  } else if (program && (!program.is_active || program.is_paused)) {
    eligible = false;
    reason = 'The Daily Rewards program for this tier is temporarily paused.';
  } else if (cycleCap > 0 && cycleClaimed + effectiveAmount > cycleCap + 0.0001) {
    eligible = false;
    reason = `You have reached the maximum $${cycleCap.toFixed(2)} reward cap for this membership cycle.`;
  } else if (remainingSeconds > 0) {
    eligible = false;
    reason = 'You have already claimed your daily reward for this 24-hour window.';
  }

  return {
    serverNow,
    eligible,
    reason,
    activeMembership,
    program: program
      ? {
          id: program.id,
          name: program.name,
          description: program.description,
          rewardAmount: effectiveAmount,
          maxRewardLimit: maxLimit,
          totalRewardCap: cycleCap,
          isActive: Boolean(program.is_active),
          isPaused: Boolean(program.is_paused),
          fundingSourceNote: program.funding_source_note,
          termsText: program.terms_text,
        }
      : {
          name: `${activeMembership.plan_name} Daily Reward`,
          description: 'Membership daily engagement reward',
          rewardAmount: effectiveAmount,
          maxRewardLimit: maxLimit,
          totalRewardCap: cycleCap,
          isActive: true,
          isPaused: false,
          fundingSourceNote: 'Funded from verified platform engagement allocations.',
          termsText: 'One claim allowed every 24 hours on active memberships.',
        },
    availableReward: eligible ? Math.round(effectiveAmount * 100) / 100 : 0,
    configuredRewardAmount: Math.round(effectiveAmount * 100) / 100,
    totalClaimedAllTime: Math.round(totalClaimedAllTime * 100) / 100,
    cycleClaimed: Math.round(cycleClaimed * 100) / 100,
    cycleCap: Math.round(cycleCap * 100) / 100,
    lastClaimAt: lastClaim ? lastClaim.claimed_at : null,
    nextEligibleAt,
    remainingSeconds,
    claims,
  };
}

router.get('/dashboard', (req: AuthenticatedRequest, res) => {
  const user = db.prepare(`SELECT * FROM users WHERE id = ?`).get(req.user!.id) as UserRow;
  const activeMembership = getActiveMembershipForUser(user.id);
  const pendingMembership = db
    .prepare(
      `
      SELECT um.*, mp.name as plan_name
      FROM user_memberships um
      JOIN membership_plans mp ON mp.id = um.plan_id
      WHERE um.user_id = ? AND um.status = 'pending'
      ORDER BY um.id DESC LIMIT 1
    `
    )
    .get(user.id);

  const reservedWithdrawals = getReservedWithdrawalTotal(user.id);
  const totalReferralCommission = Number(
    (
      db
        .prepare(`SELECT COALESCE(SUM(commission_amount), 0) as total FROM referral_rewards WHERE inviter_user_id = ? AND status = 'approved'`)
        .get(user.id) as { total: number }
    ).total || 0
  );
  const pendingReferralCommission = Number(
    (
      db
        .prepare(`SELECT COALESCE(SUM(commission_amount), 0) as total FROM referral_rewards WHERE inviter_user_id = ? AND status = 'pending'`)
        .get(user.id) as { total: number }
    ).total || 0
  );
  const totalDailyRewards = Number(
    (
      db
        .prepare(`SELECT COALESCE(SUM(amount), 0) as total FROM daily_reward_claims WHERE user_id = ? AND status = 'credited'`)
        .get(user.id) as { total: number }
    ).total || 0
  );
  const totalTaskRewards = Number(
    (
      db
        .prepare(`SELECT COALESCE(SUM(reward_usd_snapshot), 0) as total FROM task_submissions WHERE user_id = ? AND status = 'approved'`)
        .get(user.id) as { total: number }
    ).total || 0
  );
  const completedTasksCount = (
    db.prepare(`SELECT COUNT(*) as c FROM task_submissions WHERE user_id = ? AND status = 'approved'`).get(user.id) as {
      c: number;
    }
  ).c;
  const pendingSubmissionsCount = (
    db
      .prepare(`SELECT COUNT(*) as c FROM task_submissions WHERE user_id = ? AND status IN ('submitted', 'pending_review')`)
      .get(user.id) as { c: number }
  ).c;
  const availableTasksCount = (
    db.prepare(`SELECT COUNT(*) as c FROM tasks WHERE status = 'active'`).get() as { c: number }
  ).c;
  const totalReferralsCount = (
    db.prepare(`SELECT COUNT(*) as c FROM users WHERE referred_by_user_id = ?`).get(user.id) as { c: number }
  ).c;
  const activatedReferralsCount = (
    db
      .prepare(
        `
        SELECT COUNT(DISTINCT u.id) as c
        FROM users u
        JOIN user_memberships um ON um.user_id = u.id AND um.status = 'active'
        WHERE u.referred_by_user_id = ?
      `
      )
      .get(user.id) as { c: number }
  ).c;

  const dailyRewardState = computeDailyRewardState(user.id);
  const recentTransactions = db
    .prepare(`SELECT * FROM wallet_transactions WHERE user_id = ? ORDER BY id DESC LIMIT 8`)
    .all(user.id);

  res.json({
    overview: {
      walletBalance: Math.round(Number(user.wallet_balance) * 100) / 100,
      pendingWithdrawals: reservedWithdrawals,
      availableToWithdraw: Math.max(0, Math.round((Number(user.wallet_balance) - reservedWithdrawals) * 100) / 100),
      pointsBalance: Number(user.points_balance),
      pendingRewardBalance: Math.round(Number(user.pending_reward_balance || 0) * 100) / 100,
      totalReferralCommission: Math.round(totalReferralCommission * 100) / 100,
      pendingReferralCommission: Math.round(pendingReferralCommission * 100) / 100,
      totalDailyRewards: Math.round(totalDailyRewards * 100) / 100,
      totalTaskRewards: Math.round(totalTaskRewards * 100) / 100,
      completedTasksCount,
      pendingSubmissionsCount,
      availableTasksCount,
      totalReferralsCount,
      activatedReferralsCount,
    },
    activeMembership,
    pendingMembership: pendingMembership || null,
    referralSummary: {
      unlocked: Boolean(activeMembership),
      referralCode: activeMembership ? user.referral_code : null,
      lockMessage: activeMembership ? '' : 'Activate a Membership Plan to Unlock Referral Rewards.',
    },
    dailyRewardState,
    recentTransactions,
  });
});

// Memberships
router.get('/memberships', (req: AuthenticatedRequest, res) => {
  const settings = getSettingsMap();
  const plansRaw = db
    .prepare(`SELECT * FROM membership_plans WHERE is_active = 1 ORDER BY sort_order ASC, price ASC`)
    .all() as any[];

  const plans = plansRaw.map((p) => {
    let benefits: string[] = [];
    try {
      benefits = JSON.parse(p.benefits_json || '[]');
    } catch {
      benefits = [];
    }
    return {
      ...p,
      benefits,
      taskAccessEnabled: Boolean(p.task_access_enabled),
      referralCommissionEnabled: Boolean(p.referral_commission_enabled),
      dailyRewardEnabled: Boolean(p.daily_reward_enabled),
    };
  });

  const activeMembership = getActiveMembershipForUser(req.user!.id);
  const history = db
    .prepare(
      `
      SELECT um.*, mp.name as plan_name, mp.duration_days
      FROM user_memberships um
      JOIN membership_plans mp ON mp.id = um.plan_id
      WHERE um.user_id = ?
      ORDER BY um.id DESC
    `
    )
    .all(req.user!.id);

  res.json({
    plans,
    activeMembership,
    history,
    membershipTerms: settings.membership_terms || '',
    paymentAccounts: getDepositPaymentAccounts(settings),
  });
});

router.post('/memberships/purchase', uploadImage.single('screenshot'), (req: AuthenticatedRequest, res) => {
  const userId = req.user!.id;
  const planId = Number(req.body?.planId);
  const paymentMethod = sanitizeString(req.body?.paymentMethod, 30);
  const transactionRef = sanitizeString(req.body?.transactionRef, 100);

  if (!Number.isInteger(planId) || planId <= 0) {
    return res.status(400).json({ error: 'Select a valid membership plan.' });
  }
  if (!['wallet', 'easypaisa', 'jazzcash'].includes(paymentMethod)) {
    return res.status(400).json({ error: 'Only Wallet, Easypaisa, or JazzCash payment methods are supported.' });
  }

  const plan = db.prepare(`SELECT * FROM membership_plans WHERE id = ? AND is_active = 1`).get(planId) as any;
  if (!plan) {
    return res.status(404).json({ error: 'Selected membership plan is not available.' });
  }

  const price = Math.round(Number(plan.price) * 100) / 100;

  if (paymentMethod === 'wallet') {
    try {
      const result = db.transaction(() => {
        const freshUser = db.prepare(`SELECT * FROM users WHERE id = ?`).get(userId) as UserRow;
        const reserved = getReservedWithdrawalTotal(userId);
        const available = Number(freshUser.wallet_balance) - reserved;
        if (available < price) {
          throw new Error('INSUFFICIENT_BALANCE');
        }

        const newBalance = Math.round((Number(freshUser.wallet_balance) - price) * 100) / 100;
        db.prepare(`UPDATE users SET wallet_balance = ?, updated_at = ? WHERE id = ?`).run(
          newBalance,
          new Date().toISOString(),
          userId
        );

        const mInfo = db
          .prepare(
            `
            INSERT INTO user_memberships (user_id, plan_id, status, payment_method, payment_amount, transaction_ref)
            VALUES (?, ?, 'pending', 'wallet', ?, 'WALLET-INSTANT')
          `
          )
          .run(userId, planId, price);

        const membershipId = Number(mInfo.lastInsertRowid);

        db.prepare(
          `
          INSERT INTO wallet_transactions (user_id, type, amount, points_delta, balance_after, reference_type, reference_id, description)
          VALUES (?, 'membership_purchase', ?, 0, ?, 'user_memberships', ?, ?)
        `
        ).run(userId, -price, newBalance, membershipId, `Purchased ${plan.name} membership from wallet balance`);

        return membershipId;
      })();

      activateMembershipTx(result, null, 'Instant wallet settlement', req.ip || '');
      return res.status(201).json({
        ok: true,
        activated: true,
        membershipId: result,
        message: `${plan.name} membership purchased and activated.`,
      });
    } catch (err: any) {
      if (err?.message === 'INSUFFICIENT_BALANCE') {
        return res.status(400).json({ error: 'Insufficient available wallet balance (after pending withdrawals).' });
      }
      return res.status(500).json({ error: 'Failed to process membership purchase.' });
    }
  }

  // Manual payment (Easypaisa / JazzCash)
  const settings = getSettingsMap();
  if (paymentMethod === 'easypaisa' && settings.easypaisa_enabled !== '1') {
    return res.status(400).json({ error: 'Easypaisa payments are currently disabled.' });
  }
  if (paymentMethod === 'jazzcash' && settings.jazzcash_enabled !== '1') {
    return res.status(400).json({ error: 'JazzCash payments are currently disabled.' });
  }

  if (!transactionRef || transactionRef.length < 4) {
    return res.status(400).json({ error: 'Enter the payment transaction reference ID.' });
  }
  if (!req.file) {
    return res.status(400).json({ error: 'Please upload a payment confirmation screenshot.' });
  }

  const screenshotPath = `/uploads/${req.file.filename}`;
  const info = db
    .prepare(
      `
      INSERT INTO user_memberships (user_id, plan_id, status, payment_method, payment_amount, transaction_ref, screenshot_path)
      VALUES (?, ?, 'pending', ?, ?, ?, ?)
    `
    )
    .run(userId, planId, paymentMethod, price, transactionRef, screenshotPath);

  createNotification(
    userId,
    'Membership Payment Submitted',
    `Your ${plan.name} payment (${paymentMethod.toUpperCase()} Ref: ${transactionRef}) is pending verification.`,
    'membership'
  );

  res.status(201).json({
    ok: true,
    activated: false,
    membershipId: Number(info.lastInsertRowid),
    message: 'Payment proof submitted. Membership will activate once verified by an administrator.',
  });
});

// Referrals
router.get('/referrals', (req: AuthenticatedRequest, res) => {
  const user = db.prepare(`SELECT * FROM users WHERE id = ?`).get(req.user!.id) as UserRow;
  const activeMembership = getActiveMembershipForUser(user.id);
  const settings = getSettingsMap();

  if (!activeMembership) {
    return res.json({
      unlocked: false,
      lockMessage: 'Activate a Membership Plan to Unlock Referral Rewards.',
      referralProgramActive: settings.referral_program_active === '1',
      referralCode: null,
      referralLink: null,
      planCommissionConfig: null,
      stats: {
        totalInvitations: 0,
        registeredReferrals: 0,
        activatedMemberships: 0,
        pendingCommissions: 0,
        approvedCommissions: 0,
        rejectedCommissions: 0,
        totalCommissionCount: 0,
      },
      referralsList: [],
      commissionHistory: [],
    });
  }

  const invitedUsers = db
    .prepare(
      `
      SELECT
        u.id,
        u.full_name,
        u.email,
        u.status as account_status,
        u.created_at,
        (
          SELECT mp.name
          FROM user_memberships um
          JOIN membership_plans mp ON mp.id = um.plan_id
          WHERE um.user_id = u.id AND um.status = 'active'
          ORDER BY um.id DESC LIMIT 1
        ) as active_plan_name,
        (
          SELECT um.status
          FROM user_memberships um
          WHERE um.user_id = u.id
          ORDER BY um.id DESC LIMIT 1
        ) as latest_membership_status
      FROM users u
      WHERE u.referred_by_user_id = ?
      ORDER BY u.id DESC
    `
    )
    .all(user.id) as any[];

  const commissionHistory = db
    .prepare(
      `
      SELECT
        rr.*,
        u.full_name as referred_user_name,
        u.email as referred_user_email,
        mp_inv.name as inviter_plan_name,
        mp_ref.name as referred_plan_name
      FROM referral_rewards rr
      JOIN users u ON u.id = rr.referred_user_id
      JOIN membership_plans mp_inv ON mp_inv.id = rr.inviter_plan_id
      JOIN membership_plans mp_ref ON mp_ref.id = rr.referred_plan_id
      WHERE rr.inviter_user_id = ?
      ORDER BY rr.id DESC
    `
    )
    .all(user.id) as any[];

  const pendingCommissions = commissionHistory
    .filter((c) => c.status === 'pending')
    .reduce((acc, c) => acc + Number(c.commission_amount), 0);
  const approvedCommissions = commissionHistory
    .filter((c) => c.status === 'approved')
    .reduce((acc, c) => acc + Number(c.commission_amount), 0);
  const rejectedCommissions = commissionHistory
    .filter((c) => c.status === 'rejected')
    .reduce((acc, c) => acc + Number(c.commission_amount), 0);

  const activatedCount = invitedUsers.filter((u) => Boolean(u.active_plan_name)).length;

  const hostOrigin = `${req.protocol}://${req.get('host')}`;
  const referralLink = `${hostOrigin}/?ref=${encodeURIComponent(user.referral_code)}`;

  res.json({
    unlocked: true,
    lockMessage: '',
    referralProgramActive: settings.referral_program_active === '1',
    referralCode: user.referral_code,
    referralLink,
    planCommissionConfig: {
      planName: activeMembership.plan_name,
      enabled: activeMembership.referral_commission_enabled,
      type: activeMembership.referral_commission_type,
      rate: activeMembership.referral_commission_rate,
      fixedAmount: activeMembership.referral_fixed_amount,
      minQualifyingPurchase: activeMembership.min_qualifying_purchase,
      maxCommission: activeMembership.max_referral_commission,
    },
    stats: {
      totalInvitations: invitedUsers.length,
      registeredReferrals: invitedUsers.length,
      activatedMemberships: activatedCount,
      pendingCommissions: Math.round(pendingCommissions * 100) / 100,
      approvedCommissions: Math.round(approvedCommissions * 100) / 100,
      rejectedCommissions: Math.round(rejectedCommissions * 100) / 100,
      totalCommissionCount: commissionHistory.length,
    },
    referralsList: invitedUsers.map((u) => ({
      id: u.id,
      fullName: u.full_name,
      email: u.email,
      accountStatus: u.account_status,
      activePlanName: u.active_plan_name || null,
      latestMembershipStatus: u.latest_membership_status || 'none',
      createdAt: u.created_at,
    })),
    commissionHistory,
  });
});

// Daily Rewards
router.get('/daily-rewards', (req: AuthenticatedRequest, res) => {
  res.json(computeDailyRewardState(req.user!.id));
});

router.post('/daily-rewards/claim', (req: AuthenticatedRequest, res) => {
  const userId = req.user!.id;
  const ip = req.ip || '';
  const ua = sanitizeString(req.headers['user-agent'], 250);

  try {
    const claimResult = db.transaction(() => {
      const settings = getSettingsMap();
      if (settings.daily_rewards_global_active !== '1') {
        throw new Error('Daily Rewards are currently paused platform-wide.');
      }

      const activeMembership = getActiveMembershipForUser(userId);
      if (!activeMembership) {
        throw new Error('An active membership plan is required to claim daily rewards.');
      }
      if (!activeMembership.daily_reward_enabled) {
        throw new Error('Your current membership plan is not eligible for daily rewards.');
      }

      const program = db
        .prepare(`SELECT * FROM daily_reward_programs WHERE plan_id = ?`)
        .get(activeMembership.plan_id) as any;

      if (program && (!program.is_active || program.is_paused)) {
        throw new Error('Daily Rewards for this membership tier are currently paused.');
      }

      const nowMs = Date.now();
      const nowIso = new Date(nowMs).toISOString();
      const nextEligibleIso = new Date(nowMs + 24 * 60 * 60 * 1000).toISOString();

      // Lock-safe latest claim verification
      const lastClaim = db
        .prepare(`SELECT * FROM daily_reward_claims WHERE user_id = ? ORDER BY claimed_at DESC LIMIT 1`)
        .get(userId) as any;

      if (lastClaim) {
        const lastMs = Date.parse(lastClaim.claimed_at);
        if (nowMs - lastMs < 24 * 60 * 60 * 1000) {
          const nextIso = new Date(lastMs + 24 * 60 * 60 * 1000).toISOString();
          const err: any = new Error('24-hour cooldown is still active.');
          err.code = 'COOLDOWN_ACTIVE';
          err.nextEligibleAt = nextIso;
          throw err;
        }
      }

      const rewardAmount = program ? Number(program.reward_amount) : activeMembership.daily_reward_amount;
      const maxLimit = program ? Number(program.max_reward_limit) : activeMembership.daily_reward_max_limit;
      const amount = Math.round(Math.min(rewardAmount, maxLimit > 0 ? maxLimit : rewardAmount) * 100) / 100;
      const cycleCap = program ? Number(program.total_reward_cap) : activeMembership.daily_reward_total_cap;

      const cycleClaimed = Number(
        (
          db
            .prepare(
              `SELECT COALESCE(SUM(amount), 0) as total FROM daily_reward_claims WHERE user_id = ? AND membership_id = ? AND status = 'credited'`
            )
            .get(userId, activeMembership.membership_id) as { total: number }
        ).total || 0
      );

      if (cycleCap > 0 && cycleClaimed + amount > cycleCap + 0.0001) {
        throw new Error(`Maximum cycle reward cap of $${cycleCap.toFixed(2)} has been reached.`);
      }

      const userRow = db.prepare(`SELECT * FROM users WHERE id = ?`).get(userId) as UserRow;
      const newBalance = Math.round((Number(userRow.wallet_balance) + amount) * 100) / 100;

      db.prepare(`UPDATE users SET wallet_balance = ?, updated_at = ? WHERE id = ?`).run(
        newBalance,
        nowIso,
        userId
      );

      const claimInfo = db
        .prepare(
          `
          INSERT INTO daily_reward_claims (
            user_id, membership_id, plan_id, amount, claimed_at, next_eligible_at, status, ip_address, user_agent
          ) VALUES (?, ?, ?, ?, ?, ?, 'credited', ?, ?)
        `
        )
        .run(
          userId,
          activeMembership.membership_id,
          activeMembership.plan_id,
          amount,
          nowIso,
          nextEligibleIso,
          ip,
          ua
        );

      db.prepare(
        `
        INSERT INTO wallet_transactions (user_id, type, amount, points_delta, balance_after, reference_type, reference_id, description)
        VALUES (?, 'daily_reward', ?, 0, ?, 'daily_reward_claims', ?, ?)
      `
      ).run(
        userId,
        amount,
        newBalance,
        Number(claimInfo.lastInsertRowid),
        `Daily reward claimed (${activeMembership.plan_name})`
      );

      createNotification(
        userId,
        'Daily Reward Credited',
        `$${amount.toFixed(2)} has been credited to your wallet. Next claim opens in 24 hours.`,
        'reward'
      );

      return { amount, claimedAt: nowIso, nextEligibleAt: nextEligibleIso };
    })();

    return res.json({
      ok: true,
      claim: claimResult,
      state: computeDailyRewardState(userId),
    });
  } catch (err: any) {
    if (err?.code === 'COOLDOWN_ACTIVE') {
      return res.status(409).json({
        error: err.message,
        nextEligibleAt: err.nextEligibleAt,
        state: computeDailyRewardState(userId),
      });
    }
    return res.status(400).json({ error: err?.message || 'Unable to claim daily reward.' });
  }
});

// Multi-Category Tasks
router.get('/tasks', (req: AuthenticatedRequest, res) => {
  const userId = req.user!.id;
  const activeMembership = getActiveMembershipForUser(userId);
  const categorySlug = sanitizeString(req.query.category, 80);
  const search = sanitizeString(req.query.search, 120).toLowerCase();

  const categories = db
    .prepare(
      `
      SELECT tc.*, (
        SELECT COUNT(*) FROM tasks t WHERE t.category_id = tc.id AND t.status = 'active'
      ) as active_task_count
      FROM task_categories tc
      WHERE tc.is_active = 1
      ORDER BY tc.display_order ASC, tc.id ASC
    `
    )
    .all();

  const todayPrefix = new Date().toISOString().slice(0, 10);
  const todayTaskSubmissionsCount = (
    db
      .prepare(
        `SELECT COUNT(*) as c FROM task_submissions WHERE user_id = ? AND status IN ('submitted', 'pending_review', 'approved') AND created_at LIKE ?`
      )
      .get(userId, `${todayPrefix}%`) as { c: number }
  ).c;

  let tasksQuery = `
    SELECT
      t.*,
      tc.name as category_name,
      tc.slug as category_slug,
      tc.icon_name as category_icon,
      mp.name as min_plan_name,
      mp.sort_order as min_plan_order,
      (SELECT COUNT(*) FROM task_submissions ts WHERE ts.task_id = t.id AND ts.status IN ('submitted', 'pending_review', 'approved')) as total_participants
    FROM tasks t
    JOIN task_categories tc ON tc.id = t.category_id
    LEFT JOIN membership_plans mp ON mp.id = t.min_plan_id
    WHERE t.status = 'active' AND tc.is_active = 1
  `;
  const params: any[] = [];
  if (categorySlug && categorySlug !== 'all') {
    tasksQuery += ` AND tc.slug = ?`;
    params.push(categorySlug);
  }
  tasksQuery += ` ORDER BY t.id DESC`;

  const rawTasks = db.prepare(tasksQuery).all(...params) as any[];
  const userSubmissions = db
    .prepare(`SELECT * FROM task_submissions WHERE user_id = ? ORDER BY id DESC`)
    .all(userId) as any[];

  const nowIso = new Date().toISOString();
  const activePlanSort = activeMembership
    ? Number((db.prepare(`SELECT sort_order FROM membership_plans WHERE id = ?`).get(activeMembership.plan_id) as any)?.sort_order || 0)
    : 0;

  const tasks = rawTasks
    .filter((t) => {
      if (!search) return true;
      return (
        t.title.toLowerCase().includes(search) ||
        t.description.toLowerCase().includes(search) ||
        t.category_name.toLowerCase().includes(search)
      );
    })
    .map((t) => {
      const mySubs = userSubmissions.filter((s) => s.task_id === t.id);
      const latestSub = mySubs[0] || null;
      const completedOrPendingSubs = mySubs.filter((s) => s.status !== 'rejected' && s.status !== 'in_progress').length;
      const todaySubsForTask = mySubs.filter(
        (s) => s.status !== 'rejected' && s.status !== 'in_progress' && String(s.created_at).startsWith(todayPrefix)
      ).length;

      let canParticipate = true;
      let eligibilityNote = '';

      if (!activeMembership || !activeMembership.task_access_enabled) {
        canParticipate = false;
        eligibilityNote = 'Activate an eligible membership plan to submit tasks.';
      } else if (t.min_plan_id && activePlanSort < Number(t.min_plan_order || 0)) {
        canParticipate = false;
        eligibilityNote = `Requires ${t.min_plan_name || 'higher'} membership tier.`;
      } else if (t.deadline_at && t.deadline_at <= nowIso) {
        canParticipate = false;
        eligibilityNote = 'Task deadline has ended.';
      } else if (t.max_participants > 0 && t.total_participants >= t.max_participants) {
        canParticipate = false;
        eligibilityNote = 'Maximum participant capacity reached.';
      } else if (t.per_user_limit > 0 && completedOrPendingSubs >= t.per_user_limit) {
        canParticipate = false;
        eligibilityNote = 'Per-user completion limit reached.';
      } else if (t.daily_limit > 0 && todaySubsForTask >= t.daily_limit) {
        canParticipate = false;
        eligibilityNote = 'Daily limit for this task reached.';
      } else if (
        activeMembership.daily_task_limit > 0 &&
        todayTaskSubmissionsCount >= activeMembership.daily_task_limit
      ) {
        canParticipate = false;
        eligibilityNote = `Daily membership limit (${activeMembership.daily_task_limit} tasks/day) reached.`;
      }

      return {
        ...t,
        proofRequired: Boolean(t.proof_required),
        latestSubmission: latestSub,
        userSubmissionStatus: latestSub ? latestSub.status : 'available',
        canParticipate,
        eligibilityNote,
      };
    });

  res.json({
    categories,
    tasks,
    dailyProgress: {
      usedToday: todayTaskSubmissionsCount,
      dailyLimit: activeMembership ? activeMembership.daily_task_limit : 0,
      hasTaskAccess: Boolean(activeMembership && activeMembership.task_access_enabled),
    },
  });
});

router.post('/tasks/:taskId/start', (req: AuthenticatedRequest, res) => {
  const userId = req.user!.id;
  const taskId = Number(req.params.taskId);
  const task = db.prepare(`SELECT * FROM tasks WHERE id = ? AND status = 'active'`).get(taskId) as any;
  if (!task) {
    return res.status(404).json({ error: 'Task not found or inactive.' });
  }

  const activeMembership = getActiveMembershipForUser(userId);
  if (!activeMembership || !activeMembership.task_access_enabled) {
    return res.status(403).json({ error: 'Active membership with task access is required.' });
  }

  const existingInProgress = db
    .prepare(`SELECT * FROM task_submissions WHERE task_id = ? AND user_id = ? AND status = 'in_progress' ORDER BY id DESC LIMIT 1`)
    .get(taskId, userId);

  if (existingInProgress) {
    return res.json({ submission: existingInProgress });
  }

  const info = db
    .prepare(
      `
      INSERT INTO task_submissions (task_id, user_id, status, reward_points_snapshot, reward_usd_snapshot)
      VALUES (?, ?, 'in_progress', ?, ?)
    `
    )
    .run(taskId, userId, task.reward_points, task.reward_usd);

  const sub = db.prepare(`SELECT * FROM task_submissions WHERE id = ?`).get(info.lastInsertRowid);
  res.status(201).json({ submission: sub });
});

router.post('/tasks/:taskId/submit', uploadImage.single('screenshot'), (req: AuthenticatedRequest, res) => {
  const userId = req.user!.id;
  const taskId = Number(req.params.taskId);
  const proofText = sanitizeString(req.body?.proofText, 1000);
  const submissionNotes = sanitizeString(req.body?.submissionNotes, 1000);
  const externalReference = sanitizeString(req.body?.externalReference, 200);

  const task = db
    .prepare(
      `
      SELECT t.*, mp.sort_order as min_plan_order, mp.name as min_plan_name
      FROM tasks t
      LEFT JOIN membership_plans mp ON mp.id = t.min_plan_id
      WHERE t.id = ? AND t.status = 'active'
    `
    )
    .get(taskId) as any;

  if (!task) {
    return res.status(404).json({ error: 'Task not found or no longer active.' });
  }

  const activeMembership = getActiveMembershipForUser(userId);
  if (!activeMembership || !activeMembership.task_access_enabled) {
    return res.status(403).json({ error: 'An active membership plan is required to submit tasks.' });
  }

  const activePlanSort = Number(
    (db.prepare(`SELECT sort_order FROM membership_plans WHERE id = ?`).get(activeMembership.plan_id) as any)
      ?.sort_order || 0
  );
  if (task.min_plan_id && activePlanSort < Number(task.min_plan_order || 0)) {
    return res.status(403).json({ error: `This task requires ${task.min_plan_name || 'a higher'} tier membership.` });
  }

  if (task.deadline_at && task.deadline_at <= new Date().toISOString()) {
    return res.status(400).json({ error: 'This task has passed its deadline.' });
  }

  if (task.proof_required && !req.file && !proofText) {
    return res.status(400).json({ error: 'Verification proof (screenshot or proof details) is required for this task.' });
  }

  const todayPrefix = new Date().toISOString().slice(0, 10);

  try {
    const submission = db.transaction(() => {
      const todayCount = (
        db
          .prepare(
            `SELECT COUNT(*) as c FROM task_submissions WHERE user_id = ? AND status IN ('submitted', 'pending_review', 'approved') AND created_at LIKE ?`
          )
          .get(userId, `${todayPrefix}%`) as { c: number }
      ).c;

      if (activeMembership.daily_task_limit > 0 && todayCount >= activeMembership.daily_task_limit) {
        throw new Error(`Daily membership task limit (${activeMembership.daily_task_limit}) reached.`);
      }

      const existingCount = (
        db
          .prepare(
            `SELECT COUNT(*) as c FROM task_submissions WHERE task_id = ? AND user_id = ? AND status IN ('submitted', 'pending_review', 'approved')`
          )
          .get(taskId, userId) as { c: number }
      ).c;

      if (task.per_user_limit > 0 && existingCount >= task.per_user_limit) {
        throw new Error('You have already reached the completion limit for this task.');
      }

      const totalParticipants = (
        db
          .prepare(
            `SELECT COUNT(*) as c FROM task_submissions WHERE task_id = ? AND status IN ('submitted', 'pending_review', 'approved')`
          )
          .get(taskId) as { c: number }
      ).c;

      if (task.max_participants > 0 && totalParticipants >= task.max_participants) {
        throw new Error('This task has reached its maximum participant limit.');
      }

      const screenshotPath = req.file ? `/uploads/${req.file.filename}` : '';
      const nowIso = new Date().toISOString();
      const rewardUsd = Math.round(Number(task.reward_usd) * 100) / 100;
      const rewardPoints = Number(task.reward_points);

      const inProgress = db
        .prepare(
          `SELECT id FROM task_submissions WHERE task_id = ? AND user_id = ? AND status = 'in_progress' ORDER BY id DESC LIMIT 1`
        )
        .get(taskId, userId) as { id: number } | undefined;

      let submissionId: number;
      if (inProgress) {
        db.prepare(
          `
          UPDATE task_submissions
          SET status = 'pending_review',
              proof_screenshot_path = ?,
              proof_text = ?,
              submission_notes = ?,
              external_reference = ?,
              reward_points_snapshot = ?,
              reward_usd_snapshot = ?,
              submitted_at = ?
          WHERE id = ?
        `
        ).run(
          screenshotPath,
          proofText,
          submissionNotes,
          externalReference,
          rewardPoints,
          rewardUsd,
          nowIso,
          inProgress.id
        );
        submissionId = inProgress.id;
      } else {
        const info = db
          .prepare(
            `
            INSERT INTO task_submissions (
              task_id, user_id, status, proof_screenshot_path, proof_text,
              submission_notes, external_reference, reward_points_snapshot, reward_usd_snapshot, submitted_at
            ) VALUES (?, ?, 'pending_review', ?, ?, ?, ?, ?, ?, ?)
          `
          )
          .run(
            taskId,
            userId,
            screenshotPath,
            proofText,
            submissionNotes,
            externalReference,
            rewardPoints,
            rewardUsd,
            nowIso
          );
        submissionId = Number(info.lastInsertRowid);
      }

      // Separate pending rewards from available wallet_balance!
      db.prepare(`UPDATE users SET pending_reward_balance = pending_reward_balance + ?, updated_at = ? WHERE id = ?`).run(
        rewardUsd,
        nowIso,
        userId
      );

      createNotification(
        userId,
        'Task Submission Received',
        `Your submission for "${task.title}" ($${rewardUsd.toFixed(2)} / ${rewardPoints} pts) is pending verification.`,
        'task'
      );

      return db.prepare(`SELECT * FROM task_submissions WHERE id = ?`).get(submissionId);
    })();

    res.status(201).json({ ok: true, submission });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Unable to submit task.' });
  }
});

router.get('/submissions', (req: AuthenticatedRequest, res) => {
  const submissions = db
    .prepare(
      `
      SELECT ts.*, t.title as task_title, tc.name as category_name
      FROM task_submissions ts
      JOIN tasks t ON t.id = ts.task_id
      JOIN task_categories tc ON tc.id = t.category_id
      WHERE ts.user_id = ?
      ORDER BY ts.id DESC
    `
    )
    .all(req.user!.id);
  res.json({ submissions });
});

// Wallet & Transactions
router.get('/wallet', (req: AuthenticatedRequest, res) => {
  const user = db.prepare(`SELECT * FROM users WHERE id = ?`).get(req.user!.id) as UserRow;
  const settings = getSettingsMap();
  const reservedWithdrawals = getReservedWithdrawalTotal(user.id);
  const transactions = db
    .prepare(`SELECT * FROM wallet_transactions WHERE user_id = ? ORDER BY id DESC LIMIT 100`)
    .all(user.id);

  res.json({
    walletBalance: Math.round(Number(user.wallet_balance) * 100) / 100,
    pendingRewardBalance: Math.round(Number(user.pending_reward_balance || 0) * 100) / 100,
    pointsBalance: Number(user.points_balance),
    pointsPerDollar: Number(settings.points_per_dollar || 100),
    reservedWithdrawals,
    availableToWithdraw: Math.max(0, Math.round((Number(user.wallet_balance) - reservedWithdrawals) * 100) / 100),
    transactions,
  });
});

router.post('/wallet/convert-points', (req: AuthenticatedRequest, res) => {
  const userId = req.user!.id;
  const pointsRequested = Math.floor(Number(req.body?.points));
  if (!Number.isInteger(pointsRequested) || pointsRequested <= 0) {
    return res.status(400).json({ error: 'Enter a valid positive integer number of points to convert.' });
  }

  try {
    const result = db.transaction(() => {
      const settings = getSettingsMap();
      const pointsPerDollar = Math.max(1, Number(settings.points_per_dollar || 100));
      const user = db.prepare(`SELECT * FROM users WHERE id = ?`).get(userId) as UserRow;
      if (user.points_balance < pointsRequested) {
        throw new Error('Insufficient points balance.');
      }

      const usdCredit = Math.round((pointsRequested / pointsPerDollar) * 100) / 100;
      if (usdCredit <= 0) {
        throw new Error(`Minimum ${Math.ceil(pointsPerDollar * 0.01)} points required for conversion.`);
      }

      const newPoints = user.points_balance - pointsRequested;
      const newBalance = Math.round((Number(user.wallet_balance) + usdCredit) * 100) / 100;

      db.prepare(
        `UPDATE users SET points_balance = ?, wallet_balance = ?, updated_at = ? WHERE id = ?`
      ).run(newPoints, newBalance, new Date().toISOString(), userId);

      db.prepare(
        `
        INSERT INTO wallet_transactions (user_id, type, amount, points_delta, balance_after, reference_type, description)
        VALUES (?, 'points_conversion', ?, ?, ?, 'users', ?, ?)
      `
      ).run(
        userId,
        usdCredit,
        -pointsRequested,
        newBalance,
        `Converted ${pointsRequested} points to $${usdCredit.toFixed(2)}`
      );

      return { pointsConverted: pointsRequested, usdCredit, newBalance, newPoints };
    })();

    res.json({ ok: true, ...result });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Failed to convert points.' });
  }
});

// Deposits (Easypaisa & JazzCash only)
router.get('/deposits', (req: AuthenticatedRequest, res) => {
  const settings = getSettingsMap();
  const deposits = db
    .prepare(`SELECT * FROM deposits WHERE user_id = ? ORDER BY id DESC`)
    .all(req.user!.id);
  res.json({
    deposits,
    minDepositAmount: Number(settings.min_deposit_amount || 10),
    paymentAccounts: getDepositPaymentAccounts(settings),
  });
});

router.post('/deposits', uploadImage.single('screenshot'), (req: AuthenticatedRequest, res) => {
  const userId = req.user!.id;
  const method = sanitizeString(req.body?.method, 30);
  const amount = parsePositiveNumber(req.body?.amount);
  const transactionRef = sanitizeString(req.body?.transactionRef, 100);
  const settings = getSettingsMap();
  const minDeposit = Number(settings.min_deposit_amount || 10);

  if (method !== 'easypaisa' && method !== 'jazzcash') {
    return res.status(400).json({ error: 'Only Easypaisa and JazzCash deposits are supported.' });
  }
  if (method === 'easypaisa' && settings.easypaisa_enabled !== '1') {
    return res.status(400).json({ error: 'Easypaisa deposits are currently unavailable.' });
  }
  if (method === 'jazzcash' && settings.jazzcash_enabled !== '1') {
    return res.status(400).json({ error: 'JazzCash deposits are currently unavailable.' });
  }
  if (!amount || amount < minDeposit) {
    return res.status(400).json({ error: `Minimum deposit amount is $${minDeposit.toFixed(2)}.` });
  }
  if (!transactionRef || transactionRef.length < 4) {
    return res.status(400).json({ error: 'Enter a valid transaction reference ID.' });
  }
  if (!req.file) {
    return res.status(400).json({ error: 'Upload a payment confirmation screenshot.' });
  }

  const screenshotPath = `/uploads/${req.file.filename}`;
  const info = db
    .prepare(
      `
      INSERT INTO deposits (user_id, method, amount, transaction_ref, screenshot_path, status)
      VALUES (?, ?, ?, ?, ?, 'pending')
    `
    )
    .run(userId, method, amount, transactionRef, screenshotPath);

  createNotification(
    userId,
    'Deposit Request Submitted',
    `Your $${amount.toFixed(2)} ${method.toUpperCase()} deposit (Ref: ${transactionRef}) is pending verification.`,
    'wallet'
  );

  res.status(201).json({
    ok: true,
    depositId: Number(info.lastInsertRowid),
    message: 'Deposit submitted for admin verification. Funds will be credited once approved.',
  });
});

// Withdrawals (Easypaisa, JazzCash, Binance)
router.get('/withdrawals', (req: AuthenticatedRequest, res) => {
  const user = db.prepare(`SELECT * FROM users WHERE id = ?`).get(req.user!.id) as UserRow;
  const settings = getSettingsMap();
  const reservedWithdrawals = getReservedWithdrawalTotal(user.id);
  const accounts = db
    .prepare(`SELECT * FROM withdrawal_accounts WHERE user_id = ? ORDER BY is_default DESC, id DESC`)
    .all(user.id);
  const withdrawals = db
    .prepare(`SELECT * FROM withdrawals WHERE user_id = ? ORDER BY id DESC`)
    .all(user.id);

  res.json({
    walletBalance: Math.round(Number(user.wallet_balance) * 100) / 100,
    reservedWithdrawals,
    availableToWithdraw: Math.max(0, Math.round((Number(user.wallet_balance) - reservedWithdrawals) * 100) / 100),
    minWithdrawalAmount: Number(settings.min_withdrawal_amount || 5),
    accounts,
    withdrawals,
  });
});

router.post('/withdrawal-accounts', (req: AuthenticatedRequest, res) => {
  const userId = req.user!.id;
  const method = sanitizeString(req.body?.method, 30);
  const accountTitle = sanitizeString(req.body?.accountTitle, 100);
  const accountNumberOrAddress = sanitizeString(req.body?.accountNumberOrAddress, 150);
  const networkOrDetails = sanitizeString(req.body?.networkOrDetails, 100);

  if (!['easypaisa', 'jazzcash', 'binance'].includes(method)) {
    return res.status(400).json({ error: 'Withdrawal method must be Easypaisa, JazzCash, or Binance.' });
  }
  if (!accountTitle || !accountNumberOrAddress) {
    return res.status(400).json({ error: 'Account title and account number or wallet address are required.' });
  }

  const info = db
    .prepare(
      `
      INSERT INTO withdrawal_accounts (user_id, method, account_title, account_number_or_address, network_or_details)
      VALUES (?, ?, ?, ?, ?)
    `
    )
    .run(userId, method, accountTitle, accountNumberOrAddress, networkOrDetails);

  const account = db.prepare(`SELECT * FROM withdrawal_accounts WHERE id = ?`).get(info.lastInsertRowid);
  res.status(201).json({ account });
});

router.delete('/withdrawal-accounts/:id', (req: AuthenticatedRequest, res) => {
  const id = Number(req.params.id);
  const info = db.prepare(`DELETE FROM withdrawal_accounts WHERE id = ? AND user_id = ?`).run(id, req.user!.id);
  if (info.changes === 0) {
    return res.status(404).json({ error: 'Withdrawal account not found.' });
  }
  res.json({ ok: true });
});

router.post('/withdrawals', (req: AuthenticatedRequest, res) => {
  const userId = req.user!.id;
  const amount = parsePositiveNumber(req.body?.amount);
  const method = sanitizeString(req.body?.method, 30);
  const accountTitle = sanitizeString(req.body?.accountTitle, 100);
  const accountNumberOrAddress = sanitizeString(req.body?.accountNumberOrAddress, 150);
  const withdrawalAccountId = req.body?.withdrawalAccountId ? Number(req.body.withdrawalAccountId) : null;

  if (!['easypaisa', 'jazzcash', 'binance'].includes(method)) {
    return res.status(400).json({ error: 'Select Easypaisa, JazzCash, or Binance.' });
  }

  const settings = getSettingsMap();
  const minWithdrawal = Number(settings.min_withdrawal_amount || 5);
  if (!amount || amount < minWithdrawal) {
    return res.status(400).json({ error: `Minimum withdrawal amount is $${minWithdrawal.toFixed(2)}.` });
  }

  try {
    const withdrawal = db.transaction(() => {
      const user = db.prepare(`SELECT * FROM users WHERE id = ?`).get(userId) as UserRow;
      const reserved = getReservedWithdrawalTotal(userId);
      const available = Math.round((Number(user.wallet_balance) - reserved) * 100) / 100;

      if (amount > available) {
        throw new Error(
          `Requested amount exceeds your available balance ($${available.toFixed(2)} after pending withdrawals).`
        );
      }

      let finalTitle = accountTitle;
      let finalAddress = accountNumberOrAddress;

      if (withdrawalAccountId) {
        const savedAcc = db
          .prepare(`SELECT * FROM withdrawal_accounts WHERE id = ? AND user_id = ?`)
          .get(withdrawalAccountId, userId) as any;
        if (!savedAcc) {
          throw new Error('Selected payout account was not found.');
        }
        finalTitle = savedAcc.account_title;
        finalAddress = savedAcc.account_number_or_address;
      }

      if (!finalTitle || !finalAddress) {
        throw new Error('Account title and account number / Binance address are required.');
      }

      // IMPORTANT (Part 11): Wallet balance MUST remain unchanged while pending!
      const info = db
        .prepare(
          `
          INSERT INTO withdrawals (
            user_id, withdrawal_account_id, method, account_title, account_number_or_address, amount, status
          ) VALUES (?, ?, ?, ?, ?, ?, 'pending')
        `
        )
        .run(userId, withdrawalAccountId, method, finalTitle, finalAddress, amount);

      createNotification(
        userId,
        'Withdrawal Request Submitted',
        `Your $${amount.toFixed(2)} withdrawal to ${method.toUpperCase()} (${finalAddress}) is pending review. Balance remains held until paid.`,
        'wallet'
      );

      return db.prepare(`SELECT * FROM withdrawals WHERE id = ?`).get(info.lastInsertRowid);
    })();

    res.status(201).json({
      ok: true,
      withdrawal,
      message: 'Withdrawal request submitted. Your wallet balance will be deducted once payment is confirmed as paid.',
    });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Unable to submit withdrawal request.' });
  }
});

// Notifications
router.get('/notifications', (req: AuthenticatedRequest, res) => {
  const notifications = db
    .prepare(`SELECT * FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT 100`)
    .all(req.user!.id);
  res.json({ notifications });
});

router.post('/notifications/read', (req: AuthenticatedRequest, res) => {
  const id = req.body?.id ? Number(req.body.id) : null;
  if (id) {
    db.prepare(`UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?`).run(id, req.user!.id);
  } else {
    db.prepare(`UPDATE notifications SET is_read = 1 WHERE user_id = ?`).run(req.user!.id);
  }
  res.json({ ok: true });
});

export default router;
