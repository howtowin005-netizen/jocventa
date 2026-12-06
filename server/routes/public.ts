import { Router } from 'express';
import { db } from '../db';
import { getSettingsMap } from '../helpers';

const router = Router();

router.get('/overview', (_req, res) => {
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
    const program = db.prepare(`SELECT * FROM daily_reward_programs WHERE plan_id = ?`).get(p.id) as any;
    return {
      id: p.id,
      name: p.name,
      slug: p.slug,
      description: p.description,
      price: Number(p.price),
      durationDays: Number(p.duration_days),
      benefits,
      taskAccessEnabled: Boolean(p.task_access_enabled),
      dailyTaskLimit: Number(p.daily_task_limit),
      referralCommissionEnabled: Boolean(p.referral_commission_enabled),
      referralCommissionType: p.referral_commission_type,
      referralCommissionRate: Number(p.referral_commission_rate),
      referralFixedAmount: Number(p.referral_fixed_amount),
      minQualifyingPurchase: Number(p.min_qualifying_purchase),
      maxReferralCommission: Number(p.max_referral_commission),
      dailyRewardEnabled: Boolean(p.daily_reward_enabled),
      dailyRewardAmount: Number(p.daily_reward_amount),
      dailyRewardMaxLimit: Number(p.daily_reward_max_limit),
      dailyRewardTotalCap: Number(p.daily_reward_total_cap),
      rewardProgram: program
        ? {
            isActive: Boolean(program.is_active),
            isPaused: Boolean(program.is_paused),
            fundingSourceNote: program.funding_source_note,
            termsText: program.terms_text,
          }
        : null,
    };
  });

  const categories = db
    .prepare(
      `
      SELECT tc.id, tc.name, tc.slug, tc.description, tc.icon_name, tc.image_url,
        (SELECT COUNT(*) FROM tasks t WHERE t.category_id = tc.id AND t.status = 'active') as active_task_count
      FROM task_categories tc
      WHERE tc.is_active = 1
      ORDER BY tc.display_order ASC, tc.id ASC
    `
    )
    .all();

  const featuredTasks = db
    .prepare(
      `
      SELECT t.id, t.title, t.description, t.task_type, t.reward_points, t.reward_usd, t.estimated_minutes,
             t.verification_method, c.name as category_name, c.slug as category_slug
      FROM tasks t
      JOIN task_categories c ON c.id = t.category_id
      WHERE t.status = 'active' AND c.is_active = 1
      ORDER BY t.id DESC
      LIMIT 9
    `
    )
    .all();

  const activeMembersCount = (
    db.prepare(`SELECT COUNT(DISTINCT user_id) as c FROM user_memberships WHERE status = 'active'`).get() as { c: number }
  ).c;
  const activeTasksCount = (
    db.prepare(`SELECT COUNT(*) as c FROM tasks WHERE status = 'active'`).get() as { c: number }
  ).c;
  const approvedTasksCount = (
    db.prepare(`SELECT COUNT(*) as c FROM task_submissions WHERE status = 'approved'`).get() as { c: number }
  ).c;
  const totalRewardsPaid = (
    db
      .prepare(
        `
        SELECT COALESCE(SUM(amount), 0) as total
        FROM wallet_transactions
        WHERE type IN ('task_reward', 'daily_reward', 'referral_commission') AND amount > 0
      `
      )
      .get() as { total: number }
  ).total;

  res.json({
    platform: {
      name: settings.platform_name || 'FOGYPAY',
      supportEmail: settings.support_email || 'support@fogypay.com',
      companyIntro: settings.company_intro || '',
      membershipTerms: settings.membership_terms || '',
      pointsPerDollar: Number(settings.points_per_dollar || 100),
      minDepositAmount: Number(settings.min_deposit_amount || 10),
      minWithdrawalAmount: Number(settings.min_withdrawal_amount || 5),
      referralProgramActive: settings.referral_program_active === '1',
      dailyRewardsGlobalActive: settings.daily_rewards_global_active === '1',
    },
    stats: {
      activeMembersCount,
      activeTasksCount,
      approvedTasksCount,
      totalRewardsPaid: Math.round(Number(totalRewardsPaid || 0) * 100) / 100,
    },
    plans,
    categories,
    featuredTasks,
  });
});

export default router;
