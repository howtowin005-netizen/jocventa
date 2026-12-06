import { db } from './db';

export interface UserRow {
  id: number;
  full_name: string;
  email: string;
  phone: string;
  password_hash: string;
  role: 'customer' | 'admin';
  status: 'active' | 'suspended';
  referral_code: string;
  referred_by_user_id: number | null;
  wallet_balance: number;
  points_balance: number;
  pending_reward_balance: number;
  created_at: string;
  updated_at: string;
}

export interface MembershipPlanRow {
  id: number;
  name: string;
  slug: string;
  description: string;
  price: number;
  duration_days: number;
  benefits_json: string;
  task_access_enabled: number;
  daily_task_limit: number;
  referral_commission_enabled: number;
  referral_commission_type: 'percentage' | 'fixed';
  referral_commission_rate: number;
  referral_fixed_amount: number;
  min_qualifying_purchase: number;
  max_referral_commission: number;
  daily_reward_enabled: number;
  daily_reward_amount: number;
  daily_reward_max_limit: number;
  daily_reward_total_cap: number;
  is_active: number;
  sort_order: number;
}

export interface ActiveMembershipInfo {
  membership_id: number;
  user_id: number;
  plan_id: number;
  status: string;
  payment_amount: number;
  started_at: string;
  expires_at: string;
  plan_name: string;
  plan_slug: string;
  benefits: string[];
  task_access_enabled: boolean;
  daily_task_limit: number;
  referral_commission_enabled: boolean;
  referral_commission_type: 'percentage' | 'fixed';
  referral_commission_rate: number;
  referral_fixed_amount: number;
  min_qualifying_purchase: number;
  max_referral_commission: number;
  daily_reward_enabled: boolean;
  daily_reward_amount: number;
  daily_reward_max_limit: number;
  daily_reward_total_cap: number;
}

export function getSettingsMap(): Record<string, string> {
  const rows = db.prepare(`SELECT key, value FROM platform_settings`).all() as Array<{ key: string; value: string }>;
  const map: Record<string, string> = {};
  for (const r of rows) {
    map[r.key] = r.value;
  }
  return map;
}

export function expireOverdueMemberships(userId?: number) {
  const nowIso = new Date().toISOString();
  if (userId) {
    db.prepare(`
      UPDATE user_memberships
      SET status = 'expired'
      WHERE user_id = ? AND status = 'active' AND expires_at IS NOT NULL AND expires_at <= ?
    `).run(userId, nowIso);
  } else {
    db.prepare(`
      UPDATE user_memberships
      SET status = 'expired'
      WHERE status = 'active' AND expires_at IS NOT NULL AND expires_at <= ?
    `).run(nowIso);
  }
}

export function getActiveMembershipForUser(userId: number): ActiveMembershipInfo | null {
  expireOverdueMemberships(userId);
  const nowIso = new Date().toISOString();
  const row = db
    .prepare(
      `
      SELECT
        um.id as membership_id,
        um.user_id,
        um.plan_id,
        um.status,
        um.payment_amount,
        um.started_at,
        um.expires_at,
        mp.name as plan_name,
        mp.slug as plan_slug,
        mp.benefits_json,
        mp.task_access_enabled,
        mp.daily_task_limit,
        mp.referral_commission_enabled,
        mp.referral_commission_type,
        mp.referral_commission_rate,
        mp.referral_fixed_amount,
        mp.min_qualifying_purchase,
        mp.max_referral_commission,
        mp.daily_reward_enabled,
        mp.daily_reward_amount,
        mp.daily_reward_max_limit,
        mp.daily_reward_total_cap
      FROM user_memberships um
      JOIN membership_plans mp ON mp.id = um.plan_id
      WHERE um.user_id = ?
        AND um.status = 'active'
        AND (um.expires_at IS NULL OR um.expires_at > ?)
      ORDER BY um.id DESC
      LIMIT 1
    `
    )
    .get(userId, nowIso) as any;

  if (!row) return null;

  let benefits: string[] = [];
  try {
    benefits = JSON.parse(row.benefits_json || '[]');
  } catch {
    benefits = [];
  }

  return {
    membership_id: row.membership_id,
    user_id: row.user_id,
    plan_id: row.plan_id,
    status: row.status,
    payment_amount: Number(row.payment_amount),
    started_at: row.started_at,
    expires_at: row.expires_at,
    plan_name: row.plan_name,
    plan_slug: row.plan_slug,
    benefits,
    task_access_enabled: Boolean(row.task_access_enabled),
    daily_task_limit: Number(row.daily_task_limit),
    referral_commission_enabled: Boolean(row.referral_commission_enabled),
    referral_commission_type: row.referral_commission_type,
    referral_commission_rate: Number(row.referral_commission_rate),
    referral_fixed_amount: Number(row.referral_fixed_amount),
    min_qualifying_purchase: Number(row.min_qualifying_purchase),
    max_referral_commission: Number(row.max_referral_commission),
    daily_reward_enabled: Boolean(row.daily_reward_enabled),
    daily_reward_amount: Number(row.daily_reward_amount),
    daily_reward_max_limit: Number(row.daily_reward_max_limit),
    daily_reward_total_cap: Number(row.daily_reward_total_cap),
  };
}

export function getReservedWithdrawalTotal(userId: number): number {
  const row = db
    .prepare(
      `
      SELECT COALESCE(SUM(amount), 0) as total
      FROM withdrawals
      WHERE user_id = ? AND status IN ('pending', 'approved')
    `
    )
    .get(userId) as { total: number };
  return Math.round(Number(row.total || 0) * 100) / 100;
}

export function createNotification(
  userId: number,
  title: string,
  message: string,
  category: 'membership' | 'referral' | 'reward' | 'task' | 'wallet' | 'system' = 'system'
) {
  db.prepare(`INSERT INTO notifications (user_id, title, message, category) VALUES (?, ?, ?, ?)`).run(
    userId,
    title,
    message,
    category
  );
}

export function logAdminAction(
  adminUserId: number | null,
  action: string,
  targetType = '',
  targetId: number | null = null,
  details: Record<string, unknown> = {},
  ipAddress = ''
) {
  db.prepare(
    `INSERT INTO admin_logs (admin_user_id, action, target_type, target_id, details_json, ip_address) VALUES (?, ?, ?, ?, ?, ?)`
  ).run(adminUserId, action, targetType, targetId, JSON.stringify(details), ipAddress);
}

export function activateMembershipTx(
  membershipId: number,
  verifiedByAdminId: number | null,
  adminNotes = '',
  ipAddress = ''
) {
  const tx = db.transaction(() => {
    const membership = db
      .prepare(
        `
        SELECT um.*, mp.duration_days, mp.name as plan_name
        FROM user_memberships um
        JOIN membership_plans mp ON mp.id = um.plan_id
        WHERE um.id = ?
      `
      )
      .get(membershipId) as any;

    if (!membership) {
      throw new Error('Membership record not found.');
    }
    if (membership.status === 'active') {
      throw new Error('Membership is already active.');
    }

    const now = new Date();
    const expires = new Date(now.getTime() + Number(membership.duration_days || 30) * 24 * 60 * 60 * 1000);

    // Expire any previous active memberships for this user before activating the new one
    db.prepare(`UPDATE user_memberships SET status = 'expired' WHERE user_id = ? AND status = 'active'`).run(
      membership.user_id
    );

    db.prepare(
      `
      UPDATE user_memberships
      SET status = 'active',
          started_at = ?,
          expires_at = ?,
          verified_by = ?,
          verified_at = ?,
          admin_notes = COALESCE(NULLIF(?, ''), admin_notes)
      WHERE id = ?
    `
    ).run(
      now.toISOString(),
      expires.toISOString(),
      verifiedByAdminId,
      now.toISOString(),
      adminNotes,
      membershipId
    );

    createNotification(
      membership.user_id,
      'Membership Activated',
      `Your ${membership.plan_name} membership is now active through ${expires.toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      })}.`,
      'membership'
    );

    // Check referral qualification for inviter
    const buyer = db.prepare(`SELECT * FROM users WHERE id = ?`).get(membership.user_id) as UserRow | undefined;
    if (buyer && buyer.referred_by_user_id && buyer.referred_by_user_id !== buyer.id) {
      const settings = getSettingsMap();
      if (settings.referral_program_active === '1') {
        const inviter = db.prepare(`SELECT * FROM users WHERE id = ?`).get(buyer.referred_by_user_id) as UserRow | undefined;
        if (inviter && inviter.status === 'active') {
          const inviterMembership = getActiveMembershipForUser(inviter.id);
          if (
            inviterMembership &&
            inviterMembership.referral_commission_enabled &&
            Number(membership.payment_amount) >= inviterMembership.min_qualifying_purchase
          ) {
            let commission = 0;
            let rateSnapshot = 0;
            if (inviterMembership.referral_commission_type === 'fixed') {
              commission = inviterMembership.referral_fixed_amount;
              rateSnapshot = inviterMembership.referral_fixed_amount;
            } else {
              rateSnapshot = inviterMembership.referral_commission_rate;
              commission = (Number(membership.payment_amount) * rateSnapshot) / 100;
            }
            if (inviterMembership.max_referral_commission > 0) {
              commission = Math.min(commission, inviterMembership.max_referral_commission);
            }
            commission = Math.round(commission * 100) / 100;

            if (commission > 0) {
              // Check for potential duplicate or suspicious markers
              const existingReward = db
                .prepare(`SELECT id FROM referral_rewards WHERE referred_user_id = ? AND membership_id = ?`)
                .get(buyer.id, membershipId);

              if (!existingReward) {
                const previousRewardFromSameBuyer = db
                  .prepare(`SELECT COUNT(*) as c FROM referral_rewards WHERE inviter_user_id = ? AND referred_user_id = ?`)
                  .get(inviter.id, buyer.id) as { c: number };

                const isSuspicious = previousRewardFromSameBuyer.c > 0 ? 1 : 0;
                const suspiciousReason = isSuspicious
                  ? 'Multiple membership commission claims from the same referred user.'
                  : '';

                db.prepare(
                  `
                  INSERT INTO referral_rewards (
                    inviter_user_id, referred_user_id, membership_id,
                    inviter_plan_id, referred_plan_id, purchase_amount,
                    commission_type, commission_rate_snapshot, commission_amount,
                    status, is_suspicious, suspicious_reason
                  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?)
                `
                ).run(
                  inviter.id,
                  buyer.id,
                  membershipId,
                  inviterMembership.plan_id,
                  membership.plan_id,
                  membership.payment_amount,
                  inviterMembership.referral_commission_type,
                  rateSnapshot,
                  commission,
                  isSuspicious,
                  suspiciousReason
                );

                createNotification(
                  inviter.id,
                  'Referral Commission Qualified',
                  `${buyer.full_name} activated ${membership.plan_name}. A $${commission.toFixed(
                    2
                  )} referral commission is pending review.`,
                  'referral'
                );
              }
            }
          }
        }
      }
    }

    if (verifiedByAdminId) {
      logAdminAction(
        verifiedByAdminId,
        'membership_verified_activated',
        'user_memberships',
        membershipId,
        { userId: membership.user_id, planId: membership.plan_id, amount: membership.payment_amount },
        ipAddress
      );
    }
  });

  tx();
}
