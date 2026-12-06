export interface ActiveMembership {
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

export interface AuthUser {
  id: number;
  fullName: string;
  email: string;
  phone: string;
  role: 'customer' | 'admin';
  status: 'active' | 'suspended';
  referralCode: string;
  walletBalance: number;
  pointsBalance: number;
  pendingRewardBalance: number;
  reservedWithdrawals: number;
  availableToWithdraw: number;
  activeMembership: ActiveMembership | null;
  unreadNotifications: number;
  createdAt: string;
}

export interface MembershipPlan {
  id: number;
  name: string;
  slug: string;
  description: string;
  price: number;
  durationDays?: number;
  duration_days?: number;
  benefits: string[];
  taskAccessEnabled: boolean;
  dailyTaskLimit?: number;
  daily_task_limit?: number;
  referralCommissionEnabled: boolean;
  referralCommissionType?: 'percentage' | 'fixed';
  referral_commission_type?: 'percentage' | 'fixed';
  referralCommissionRate?: number;
  referral_commission_rate?: number;
  referralFixedAmount?: number;
  referral_fixed_amount?: number;
  minQualifyingPurchase?: number;
  min_qualifying_purchase?: number;
  maxReferralCommission?: number;
  max_referral_commission?: number;
  dailyRewardEnabled: boolean;
  dailyRewardAmount?: number;
  daily_reward_amount?: number;
  dailyRewardMaxLimit?: number;
  daily_reward_max_limit?: number;
  dailyRewardTotalCap?: number;
  daily_reward_total_cap?: number;
  is_active?: number;
  sort_order?: number;
  active_users_count?: number;
  rewardProgram?: {
    isActive: boolean;
    isPaused: boolean;
    fundingSourceNote: string;
    termsText: string;
  } | null;
}

export interface TaskCategory {
  id: number;
  name: string;
  slug: string;
  description: string;
  icon_name: string;
  image_url: string;
  display_order: number;
  is_active: number;
  active_task_count?: number;
  tasks_count?: number;
}

export interface TaskItem {
  id: number;
  category_id: number;
  category_name: string;
  category_slug: string;
  category_icon?: string;
  task_type: string;
  title: string;
  description: string;
  thumbnail_url: string;
  external_url: string;
  instructions: string;
  required_activity: string;
  reward_points: number;
  reward_usd: number;
  estimated_minutes: number;
  max_participants: number;
  per_user_limit: number;
  daily_limit: number;
  deadline_at: string;
  min_plan_id: number | null;
  min_plan_name?: string | null;
  verification_method: string;
  proofRequired?: boolean;
  proof_required: number;
  proof_instructions: string;
  status: string;
  userSubmissionStatus?: string;
  latestSubmission?: any;
  canParticipate?: boolean;
  eligibilityNote?: string;
  approved_count?: number;
  pending_count?: number;
}
