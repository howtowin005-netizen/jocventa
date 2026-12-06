import React, { useEffect, useMemo, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  ArrowRight,
  Check,
  Clock,
  Film,
  Gamepad2,
  Globe,
  Heart,
  Layers,
  Lock,
  Menu,
  MessageSquareQuote,
  MonitorPlay,
  ShieldCheck,
  Unlock,
  UserPlus,
  Users,
  X,
  Youtube,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { ThemeToggleButton } from '../lib/theme';
import {
  LuxuryCard,
  LuxurySkeleton,
  RevealText,
  StaggerGrid,
  StaggerItem,
  formatMoney,
} from './MotionPrimitives';
import { JocventaLogo } from './JocventaLogo';
import type { AuthUser, MembershipPlan, TaskCategory, TaskItem } from '../types';

interface PublicOverviewResponse {
  platform: {
    name: string;
    supportEmail: string;
    companyIntro: string;
    membershipTerms: string;
    pointsPerDollar: number;
    minDepositAmount: number;
    minWithdrawalAmount: number;
    referralProgramActive: boolean;
    dailyRewardsGlobalActive: boolean;
  };
  plans: MembershipPlan[];
  categories: TaskCategory[];
}

interface CustomerTasksOverviewResponse {
  categories: TaskCategory[];
  tasks: TaskItem[];
  dailyProgress: {
    usedToday: number;
    dailyLimit: number;
    hasTaskAccess: boolean;
  };
}

const LUXURY_EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];

function normalizeJocventaText(value: string | undefined | null, fallback: string): string {
  const raw = (value || '').trim();
  if (!raw) return fallback;
  return raw
    .replace(/support@fogypay\.com/gi, 'support@jocventa.com')
    .replace(/fogypay/gi, 'Jocventa');
}

export function PublicWebsite({
  currentUser,
  onNavigateAuth,
  onOpenDashboard,
  onSelectPlanToJoin,
}: {
  currentUser: AuthUser | null;
  onNavigateAuth: (mode: 'login' | 'register') => void;
  onOpenDashboard: (targetTab?: 'overview' | 'membership' | 'tasks') => void;
  onSelectPlanToJoin: (planId: number) => void;
}) {
  const [data, setData] = useState<PublicOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Membership-gated Explore Tasks state for authenticated customers
  const [memberTasksData, setMemberTasksData] = useState<CustomerTasksOverviewResponse | null>(null);
  const [loadingMemberTasks, setLoadingMemberTasks] = useState(false);
  const [selectedCategorySlug, setSelectedCategorySlug] = useState<string>('all');

  const prefersReduced = useReducedMotion();

  useEffect(() => {
    apiRequest<PublicOverviewResponse>('/api/public/overview')
      .then((res) => setData(res))
      .catch((err) => console.error('Failed to load overview:', err))
      .finally(() => setLoading(false));
  }, []);

  const hasActiveTaskMembership = Boolean(
    currentUser &&
      currentUser.activeMembership &&
      currentUser.activeMembership.task_access_enabled
  );

  useEffect(() => {
    if (!currentUser || currentUser.role !== 'customer' || !hasActiveTaskMembership) {
      setMemberTasksData(null);
      return;
    }
    setLoadingMemberTasks(true);
    apiRequest<CustomerTasksOverviewResponse>('/api/customer/tasks')
      .then((res) => setMemberTasksData(res))
      .catch(() => setMemberTasksData(null))
      .finally(() => setLoadingMemberTasks(false));
  }, [currentUser?.id, hasActiveTaskMembership]);

  const brandName = normalizeJocventaText(data?.platform.name, 'Jocventa');
  const supportEmail = normalizeJocventaText(data?.platform.supportEmail, 'support@jocventa.com');
  const companyIntro = normalizeJocventaText(
    data?.platform.companyIntro,
    'Jocventa unifies tiered memberships, verified multi-category tasks, 24-hour server-tracked daily rewards, and accountable partner referrals in a single transparent ledger.'
  );
  const membershipTerms = normalizeJocventaText(
    data?.platform.membershipTerms,
    'Memberships provide access to eligible tasks, daily reward cycles, and referral commissions under explicit tier limits.'
  );

  const navLinks = [
    { href: '#overview', label: 'Overview' },
    { href: '#memberships', label: 'Memberships' },
    { href: '#tasks-rewards', label: 'Explore Tasks' },
    { href: '#terms', label: 'Terms' },
  ];

  const renderCategoryIcon = (iconName: string) => {
    const cls = 'h-4 w-4 shrink-0 text-zinc-800 dark:text-zinc-200';
    switch (iconName) {
      case 'Gamepad2':
        return <Gamepad2 className={cls} />;
      case 'MonitorPlay':
        return <MonitorPlay className={cls} />;
      case 'Globe':
        return <Globe className={cls} />;
      case 'Youtube':
        return <Youtube className={cls} />;
      case 'Heart':
        return <Heart className={cls} />;
      case 'UserPlus':
        return <UserPlus className={cls} />;
      case 'Film':
        return <Film className={cls} />;
      case 'MessageSquareQuote':
        return <MessageSquareQuote className={cls} />;
      default:
        return <Layers className={cls} />;
    }
  };

  // Dynamic categories from database (prefers live customer-task counts when available, else public overview)
  const categories = useMemo(() => {
    if (memberTasksData?.categories?.length) return memberTasksData.categories;
    return data?.categories || [];
  }, [memberTasksData, data]);

  // Split authenticated member tasks strictly into unlocked/eligible vs higher-tier locked
  const { eligibleTasks, lockedTierCount } = useMemo(() => {
    if (!memberTasksData?.tasks?.length || !hasActiveTaskMembership) {
      return { eligibleTasks: [] as TaskItem[], lockedTierCount: 0 };
    }
    const filteredByCat =
      selectedCategorySlug === 'all'
        ? memberTasksData.tasks
        : memberTasksData.tasks.filter((t) => t.category_slug === selectedCategorySlug);

    const unlocked = filteredByCat.filter((t) => Boolean(t.canParticipate));
    const lockedCount = filteredByCat.filter((t) => !t.canParticipate).length;
    return { eligibleTasks: unlocked, lockedTierCount: lockedCount };
  }, [memberTasksData, hasActiveTaskMembership, selectedCategorySlug]);

  return (
    <div className="min-h-screen bg-[#FAFAFA] text-zinc-950 transition-colors duration-200 dark:bg-[#050506] dark:text-zinc-50">
      {/* Three-Zone Top Bar */}
      <header className="sticky top-0 z-40 border-b border-zinc-200 bg-white/90 backdrop-blur-md dark:border-zinc-800/80 dark:bg-[#050506]/90">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-4 py-3.5 sm:px-6 lg:px-8">
          <a
            href="#overview"
            className="inline-flex items-center whitespace-nowrap shrink-0"
          >
            <JocventaLogo size="md" showText text={brandName} />
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-zinc-600 dark:text-zinc-400">
            {navLinks.map((item) => (
              <a
                key={item.href}
                href={item.href}
                className="transition-colors hover:text-zinc-950 hover:underline underline-offset-4 dark:hover:text-white whitespace-nowrap shrink-0"
              >
                {item.label}
              </a>
            ))}
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            <ThemeToggleButton compact />

            {currentUser ? (
              <button
                type="button"
                onClick={() => onOpenDashboard('overview')}
                className="inline-flex items-center gap-2 rounded-lg bg-zinc-950 px-4 py-2 text-sm font-medium text-white transition-all hover:bg-zinc-800 active:scale-[0.98] dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200 whitespace-nowrap shrink-0"
              >
                <span>Open Dashboard</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onNavigateAuth('login')}
                className="inline-flex items-center gap-2 rounded-lg bg-zinc-950 px-4 py-2 text-sm font-medium text-white transition-all hover:bg-zinc-800 active:scale-[0.98] dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200 whitespace-nowrap shrink-0"
              >
                <span>Sign In / Register</span>
              </button>
            )}

            <button
              type="button"
              aria-label="Toggle navigation menu"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-200 text-zinc-700 dark:border-zinc-800 dark:text-zinc-300 md:hidden"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div className="border-t border-zinc-200 bg-white px-4 py-3 dark:border-zinc-800 dark:bg-[#0A0A0C] md:hidden">
            <div className="mb-2 flex items-center justify-between border-b border-zinc-100 pb-2.5 dark:border-zinc-800/80">
              <JocventaLogo size="sm" showText text={brandName} />
            </div>
            <nav className="flex flex-col gap-1">
              {navLinks.map((item) => (
                <a
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className="rounded-lg px-3 py-2.5 text-sm font-medium text-zinc-700 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-900"
                >
                  {item.label}
                </a>
              ))}
            </nav>
          </div>
        )}
      </header>

      {/* Top-Center Welcome Hero Section & Clean Monochrome Architecture Visual */}
      <section
        id="overview"
        className="relative overflow-hidden border-b border-zinc-200 bg-white dark:border-zinc-800/80 dark:bg-[#08080A]"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 fintech-grid-light dark:fintech-grid-dark opacity-70"
        />

        {/* Subtle ambient monochrome glow behind the top-center welcome heading */}
        {!prefersReduced ? (
          <motion.div
            aria-hidden="true"
            initial={{ opacity: 0, scale: 0.92 }}
            animate={{ opacity: [0.35, 0.65, 0.42], scale: [0.96, 1.04, 0.98] }}
            transition={{ duration: 9, repeat: Infinity, ease: 'easeInOut' }}
            className="pointer-events-none absolute left-1/2 top-4 h-[340px] w-[min(90vw,740px)] -translate-x-1/2 rounded-full bg-zinc-200/75 blur-3xl dark:bg-white/[0.06]"
          />
        ) : (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute left-1/2 top-4 h-[300px] w-[min(90vw,700px)] -translate-x-1/2 rounded-full bg-zinc-200/60 blur-3xl dark:bg-white/[0.05]"
          />
        )}

        <div className="relative mx-auto max-w-7xl px-4 pb-14 pt-12 sm:px-6 sm:pb-20 sm:pt-16 lg:px-8 lg:pb-24 lg:pt-20">
          {/* Top-Center Welcome Animation */}
          <div className="mx-auto flex max-w-3xl flex-col items-center text-center">
            <motion.h1
              initial={prefersReduced ? false : 'hidden'}
              animate="visible"
              variants={{
                hidden: {},
                visible: {
                  transition: {
                    staggerChildren: 0.11,
                    delayChildren: 0.05,
                  },
                },
              }}
              className="relative font-display font-bold tracking-tight text-zinc-950 dark:text-white text-balance"
              style={{ fontSize: 'clamp(2.35rem, 4.8vw, 4.1rem)', lineHeight: 1.06 }}
            >
              {['Welcome', 'to', 'Jocventa'].map((word, idx) => (
                <motion.span
                  key={word}
                  variants={
                    prefersReduced
                      ? undefined
                      : {
                          hidden: { opacity: 0, y: 20, scale: 0.97 },
                          visible: {
                            opacity: 1,
                            y: 0,
                            scale: 1,
                            transition: { duration: 0.65, ease: LUXURY_EASE },
                          },
                        }
                  }
                  className={`inline-block ${idx < 2 ? 'mr-[0.26em]' : ''}`}
                >
                  {word}
                </motion.span>
              ))}
            </motion.h1>

            <motion.div
              aria-hidden="true"
              initial={prefersReduced ? false : { scaleX: 0, opacity: 0 }}
              animate={{ scaleX: 1, opacity: 1 }}
              transition={{ duration: 0.65, delay: 0.34, ease: LUXURY_EASE }}
              className="mt-5 h-[2px] w-24 origin-center bg-zinc-950 dark:bg-white"
            />

            <motion.p
              initial={prefersReduced ? false : { opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.32, ease: LUXURY_EASE }}
              className="mt-6 max-w-2xl text-base leading-relaxed text-zinc-600 dark:text-zinc-400 sm:text-lg"
            >
              {companyIntro}
            </motion.p>

            <motion.div
              initial={prefersReduced ? false : { opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, delay: 0.42, ease: LUXURY_EASE }}
              className="mt-8 flex flex-wrap items-center justify-center gap-3.5"
            >
              {currentUser ? (
                <button
                  type="button"
                  onClick={() => onOpenDashboard('overview')}
                  className="inline-flex items-center gap-2 rounded-lg bg-zinc-950 px-6 py-3 text-sm font-semibold text-white transition-all hover:bg-zinc-800 active:scale-[0.98] dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200 whitespace-nowrap"
                >
                  <span>Go to Dashboard</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onNavigateAuth('register')}
                  className="inline-flex items-center gap-2 rounded-lg bg-zinc-950 px-6 py-3 text-sm font-semibold text-white transition-all hover:bg-zinc-800 active:scale-[0.98] dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200 whitespace-nowrap"
                >
                  <span>Create Account</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              )}
              <a
                href="#memberships"
                className="inline-flex items-center rounded-lg border border-zinc-300 bg-white px-5 py-3 text-sm font-medium text-zinc-900 transition-all hover:bg-zinc-50 active:scale-[0.98] dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800 whitespace-nowrap"
              >
                Explore Membership Tiers
              </a>
            </motion.div>
          </div>

          {/* Clean, Faceless, Text-Free Hero Visual */}
          <motion.div
            initial={prefersReduced ? false : { opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.75, delay: 0.3, ease: LUXURY_EASE }}
            className="mx-auto mt-10 max-w-6xl sm:mt-14"
          >
            <div className="relative aspect-[16/9] w-full overflow-hidden rounded-2xl border border-zinc-200/90 bg-zinc-100 shadow-[0_24px_60px_-24px_rgba(0,0,0,0.12)] dark:border-zinc-800 dark:bg-zinc-950 dark:shadow-[0_24px_60px_-24px_rgba(0,0,0,0.75)]">
              <motion.img
                src="/src/assets/images/jocventa_hero_architecture_1796539837846.jpg"
                alt="Minimalist monochrome glass and stone financial architecture interior"
                referrerPolicy="no-referrer"
                animate={
                  prefersReduced
                    ? undefined
                    : {
                        scale: [1, 1.025, 1],
                      }
                }
                transition={
                  prefersReduced
                    ? undefined
                    : {
                        duration: 18,
                        repeat: Infinity,
                        ease: 'easeInOut',
                      }
                }
                className="h-full w-full object-cover"
              />
            </div>
          </motion.div>
        </div>
      </section>

      {/* Membership Plans Section */}
      <section id="memberships" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 items-end gap-8 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <RevealText as="p" className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
              Jocventa Membership Architecture
            </RevealText>
            <RevealText
              as="h2"
              delay={0.05}
              className="mt-2 font-display text-3xl font-bold tracking-tight text-zinc-950 dark:text-white text-balance"
            >
              Transparent tier limits, verifiable rewards, and referral eligibility.
            </RevealText>
            <RevealText
              as="p"
              delay={0.1}
              className="mt-3 max-w-2xl text-sm leading-relaxed text-zinc-600 dark:text-zinc-400"
            >
              Every Jocventa membership specifies exact daily task quotas, referral commission rates, and capped daily reward cycles. Memberships activate only after verified wallet settlement or administrator payment approval.
            </RevealText>
          </div>
          <div className="lg:col-span-5">
            <LuxuryCard className="overflow-hidden">
              <img
                src="/src/assets/images/jocventa_monochrome_vault_1796539838110.jpg"
                alt="Minimalist obsidian and brushed platinum geometric prism on travertine stone"
                referrerPolicy="no-referrer"
                className="h-44 w-full object-cover"
              />
            </LuxuryCard>
          </div>
        </div>

        {loading ? (
          <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-3">
            {[1, 2, 3].map((i) => (
              <LuxurySkeleton key={i} className="h-80" />
            ))}
          </div>
        ) : (
          <StaggerGrid className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-3">
            {(data?.plans || []).map((plan) => (
              <StaggerItem key={plan.id} className="flex">
                <LuxuryCard interactive className="flex w-full flex-col justify-between p-6">
                  <div>
                    <div className="flex items-baseline justify-between gap-2">
                      <h3 className="font-display text-lg font-bold text-zinc-950 dark:text-white">
                        {plan.name}
                      </h3>
                      <span className="font-mono-tabular text-xs text-zinc-500 dark:text-zinc-400">
                        {plan.durationDays} days
                      </span>
                    </div>
                    <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">{plan.description}</p>

                    <div className="mt-5 flex items-baseline gap-1.5 border-b border-zinc-100 pb-5 dark:border-zinc-800">
                      <span className="font-mono-tabular text-3xl font-bold text-zinc-950 dark:text-white">
                        {formatMoney(plan.price)}
                      </span>
                      <span className="text-xs text-zinc-500 dark:text-zinc-400">
                        / {plan.durationDays}-day cycle
                      </span>
                    </div>

                    <dl className="mt-5 grid grid-cols-2 gap-3 text-xs">
                      <div>
                        <dt className="text-zinc-500 dark:text-zinc-400">Daily Task Quota</dt>
                        <dd className="mt-0.5 font-mono-tabular font-semibold text-zinc-950 dark:text-zinc-100">
                          {plan.taskAccessEnabled ? `${plan.dailyTaskLimit} tasks/day` : 'Disabled'}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-zinc-500 dark:text-zinc-400">Referral Commission</dt>
                        <dd className="mt-0.5 font-mono-tabular font-semibold text-zinc-950 dark:text-zinc-100">
                          {plan.referralCommissionEnabled
                            ? plan.referralCommissionType === 'fixed'
                              ? `${formatMoney(plan.referralFixedAmount || 0)} fixed`
                              : `${plan.referralCommissionRate}%`
                            : 'Locked'}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-zinc-500 dark:text-zinc-400">Daily Reward</dt>
                        <dd className="mt-0.5 font-mono-tabular font-semibold text-zinc-950 dark:text-zinc-100">
                          {plan.dailyRewardEnabled ? `${formatMoney(plan.dailyRewardAmount || 0)} / 24h` : 'None'}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-zinc-500 dark:text-zinc-400">Cycle Reward Cap</dt>
                        <dd className="mt-0.5 font-mono-tabular font-semibold text-zinc-950 dark:text-zinc-100">
                          {plan.dailyRewardEnabled ? formatMoney(plan.dailyRewardTotalCap || 0) : '—'}
                        </dd>
                      </div>
                    </dl>

                    <ul className="mt-5 space-y-2 border-t border-zinc-100 pt-4 text-sm text-zinc-700 dark:border-zinc-800 dark:text-zinc-300">
                      {plan.benefits.map((b, i) => (
                        <li key={i} className="flex items-start gap-2">
                          <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400" />
                          <span>{b}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="mt-6 border-t border-zinc-100 pt-4 dark:border-zinc-800">
                    <button
                      type="button"
                      onClick={() => onSelectPlanToJoin(plan.id)}
                      className="w-full rounded-lg bg-zinc-950 px-4 py-2.5 text-sm font-semibold text-white transition-all hover:bg-zinc-800 active:scale-[0.98] dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200 whitespace-nowrap"
                    >
                      {currentUser ? 'Select Plan in Dashboard' : 'Join With This Plan'}
                    </button>
                    {plan.rewardProgram?.termsText && (
                      <p className="mt-2.5 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
                        {plan.rewardProgram.termsText}
                      </p>
                    )}
                  </div>
                </LuxuryCard>
              </StaggerItem>
            ))}
          </StaggerGrid>
        )}
      </section>

      {/* Explore Tasks Section (Dynamic Categories + Membership-Based Access) */}
      <section
        id="tasks-rewards"
        className="border-y border-zinc-200 bg-white dark:border-zinc-800/80 dark:bg-[#08080A]"
      >
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 items-stretch gap-10 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <div className="h-full overflow-hidden rounded-xl border border-zinc-200 bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900">
                <img
                  src="/src/assets/images/jocventa_desk_workspace_1796539838724.jpg"
                  alt="Minimalist monochrome executive desk setup with closed matte black laptop"
                  referrerPolicy="no-referrer"
                  className="h-full min-h-[280px] w-full object-cover"
                />
              </div>
            </div>

            <div className="flex flex-col justify-center lg:col-span-7">
              <RevealText as="p" className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                Jocventa Multi-Category Tasks
              </RevealText>
              <RevealText
                as="h2"
                delay={0.05}
                className="mt-2 font-display text-3xl font-bold tracking-tight text-zinc-950 dark:text-white text-balance"
              >
                Explore Tasks
              </RevealText>
              <RevealText
                as="p"
                delay={0.1}
                className="mt-3 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400"
              >
                Your available tasks depend on your active membership. Activate a membership to unlock the tasks available with your plan.
              </RevealText>

              {loading ? (
                <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {[1, 2, 3, 4, 5, 6].map((i) => (
                    <LuxurySkeleton key={i} className="h-24" />
                  ))}
                </div>
              ) : categories.length > 0 ? (
                <StaggerGrid className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {categories.map((cat) => {
                    const isSelected = hasActiveTaskMembership && selectedCategorySlug === cat.slug;
                    return (
                      <StaggerItem key={cat.id}>
                        <div
                          onClick={
                            hasActiveTaskMembership
                              ? () =>
                                  setSelectedCategorySlug((prev) =>
                                    prev === cat.slug ? 'all' : cat.slug
                                  )
                              : undefined
                          }
                          className={`h-full rounded-lg border p-3.5 transition-all duration-150 ${
                            hasActiveTaskMembership ? 'cursor-pointer hover:-translate-y-0.5' : ''
                          } ${
                            isSelected
                              ? 'border-zinc-950 bg-zinc-100/80 dark:border-white dark:bg-zinc-900'
                              : 'border-zinc-200 bg-[#FAFAFA] hover:border-zinc-300 dark:border-zinc-800 dark:bg-[#0F0F12] dark:hover:border-zinc-700'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex min-w-0 items-center gap-2">
                              {renderCategoryIcon(cat.icon_name)}
                              <h3 className="truncate text-sm font-semibold text-zinc-950 dark:text-white">
                                {cat.name}
                              </h3>
                            </div>
                            {hasActiveTaskMembership ? (
                              <span className="font-mono-tabular text-[11px] font-medium text-zinc-500 dark:text-zinc-400 shrink-0">
                                {cat.active_task_count ?? 0}
                              </span>
                            ) : (
                              <Lock
                                aria-label="Membership required"
                                className="h-3.5 w-3.5 shrink-0 text-zinc-400 dark:text-zinc-500"
                              />
                            )}
                          </div>
                          <p className="mt-1.5 line-clamp-2 text-xs text-zinc-600 dark:text-zinc-400">
                            {cat.description}
                          </p>
                        </div>
                      </StaggerItem>
                    );
                  })}
                </StaggerGrid>
              ) : null}
            </div>
          </div>

          {/* Membership-Based Task Access View */}
          <div className="mt-10 border-t border-zinc-200 pt-10 dark:border-zinc-800">
            {hasActiveTaskMembership ? (
              <div className="space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-zinc-200 bg-[#FAFAFA] dark:border-zinc-800 dark:bg-zinc-900">
                      <Unlock className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />
                    </div>
                    <div>
                      <h3 className="font-display text-lg font-bold text-zinc-950 dark:text-white">
                        Eligible Tasks for {currentUser?.activeMembership?.plan_name}
                      </h3>
                      <p className="mt-0.5 text-sm text-zinc-600 dark:text-zinc-400">
                        Daily quota:{' '}
                        <span className="font-mono-tabular font-semibold text-zinc-950 dark:text-white">
                          {memberTasksData?.dailyProgress?.usedToday ?? 0} /{' '}
                          {memberTasksData?.dailyProgress?.dailyLimit ??
                            currentUser?.activeMembership?.daily_task_limit ??
                            0}
                        </span>{' '}
                        tasks used today · Showing only tasks unlocked for your membership.
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {selectedCategorySlug !== 'all' && (
                      <button
                        type="button"
                        onClick={() => setSelectedCategorySlug('all')}
                        className="rounded-lg border border-zinc-300 bg-white px-3.5 py-2 text-xs font-medium text-zinc-800 transition-colors hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
                      >
                        Show All Categories
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onOpenDashboard('tasks')}
                      className="inline-flex items-center gap-2 rounded-lg bg-zinc-950 px-4 py-2 text-sm font-medium text-white transition-all hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200 whitespace-nowrap"
                    >
                      <span>Open Tasks Workspace</span>
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {loadingMemberTasks ? (
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                    {[1, 2, 3].map((i) => (
                      <LuxurySkeleton key={i} className="h-44" />
                    ))}
                  </div>
                ) : eligibleTasks.length > 0 ? (
                  <StaggerGrid className="grid grid-cols-1 gap-4 md:grid-cols-3">
                    {eligibleTasks.map((task) => (
                      <StaggerItem key={task.id}>
                        <LuxuryCard interactive className="flex h-full flex-col justify-between p-5">
                          <div>
                            <div className="flex items-center justify-between gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                              <span className="truncate">{task.category_name}</span>
                              <span className="font-mono-tabular shrink-0">{task.estimated_minutes} min</span>
                            </div>
                            <h4 className="mt-2 font-display text-base font-semibold text-zinc-950 dark:text-white">
                              {task.title}
                            </h4>
                            <p className="mt-1.5 line-clamp-2 text-sm text-zinc-600 dark:text-zinc-400">
                              {task.description}
                            </p>
                          </div>

                          <div className="mt-4 space-y-3 border-t border-zinc-100 pt-3 dark:border-zinc-800">
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-mono-tabular font-semibold text-emerald-700 dark:text-emerald-400">
                                {formatMoney(task.reward_usd)} ({task.reward_points} pts)
                              </span>
                              <span className="capitalize text-zinc-500 dark:text-zinc-400">
                                {task.verification_method.replace(/_/g, ' ')}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => onOpenDashboard('tasks')}
                              className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-xs font-semibold text-zinc-900 transition-colors hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800"
                            >
                              Start &amp; Submit in Dashboard
                            </button>
                          </div>
                        </LuxuryCard>
                      </StaggerItem>
                    ))}
                  </StaggerGrid>
                ) : (
                  <LuxuryCard className="p-6 text-center">
                    <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                      No additional eligible tasks available in this view right now.
                    </p>
                    <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                      Visit your dashboard tasks panel to review completed submissions or daily quota progress.
                    </p>
                  </LuxuryCard>
                )}

                {lockedTierCount > 0 && (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-[#FAFAFA] px-5 py-3.5 text-xs text-zinc-600 dark:border-zinc-800 dark:bg-[#0F0F12] dark:text-zinc-400">
                    <span className="flex items-center gap-2">
                      <Lock className="h-3.5 w-3.5 shrink-0 text-zinc-500 dark:text-zinc-400" />
                      <span>
                        {lockedTierCount} additional task{lockedTierCount === 1 ? '' : 's'} remain locked by higher membership tier or completion limits.
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => onOpenDashboard('membership')}
                      className="font-semibold text-zinc-950 hover:underline dark:text-white"
                    >
                      View Membership Upgrades →
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <LuxuryCard className="p-6 sm:p-8">
                <div className="flex flex-col items-start justify-between gap-6 md:flex-row md:items-center">
                  <div className="flex items-start gap-4">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-zinc-200 bg-[#FAFAFA] dark:border-zinc-800 dark:bg-zinc-900">
                      <Lock className="h-5 w-5 text-zinc-900 dark:text-zinc-100" />
                    </div>
                    <div>
                      <h3 className="font-display text-lg font-bold text-zinc-950 dark:text-white">
                        Activate a membership to unlock eligible tasks.
                      </h3>
                      <p className="mt-1 max-w-2xl text-sm text-zinc-600 dark:text-zinc-400">
                        Task access is strictly governed by your verified Jocventa membership tier. Locked tasks remain inaccessible until an eligible membership plan is active on your account.
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 shrink-0">
                    {currentUser ? (
                      <button
                        type="button"
                        onClick={() => onOpenDashboard('membership')}
                        className="inline-flex items-center gap-2 rounded-lg bg-zinc-950 px-5 py-2.5 text-sm font-semibold text-white transition-all hover:bg-zinc-800 active:scale-[0.98] dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200 whitespace-nowrap"
                      >
                        <span>Activate Membership</span>
                        <ArrowRight className="h-4 w-4" />
                      </button>
                    ) : (
                      <>
                        <a
                          href="#memberships"
                          className="inline-flex items-center rounded-lg border border-zinc-300 bg-white px-4 py-2.5 text-sm font-medium text-zinc-900 transition-colors hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800 whitespace-nowrap"
                        >
                          Compare Plans
                        </a>
                        <button
                          type="button"
                          onClick={() => onNavigateAuth('register')}
                          className="inline-flex items-center gap-2 rounded-lg bg-zinc-950 px-5 py-2.5 text-sm font-semibold text-white transition-all hover:bg-zinc-800 active:scale-[0.98] dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200 whitespace-nowrap"
                        >
                          <span>Register to Unlock</span>
                          <ArrowRight className="h-4 w-4" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </LuxuryCard>
            )}
          </div>
        </div>
      </section>

      {/* Three Pillars & Clear Membership Terms */}
      <section id="terms" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          <div className="space-y-5 lg:col-span-5">
            <LuxuryCard className="p-6">
              <div className="flex items-center gap-2.5">
                <Clock className="h-5 w-5 text-zinc-800 dark:text-zinc-200" />
                <h3 className="font-display text-base font-bold text-zinc-950 dark:text-white">
                  24-Hour Daily Reward Cycle
                </h3>
              </div>
              <p className="mt-2 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                Daily rewards are backed by membership engagement allocations and capped per billing cycle. A server-enforced 24-hour countdown runs between verified claims and persists across devices and sessions.
              </p>
            </LuxuryCard>

            <LuxuryCard className="p-6">
              <div className="flex items-center gap-2.5">
                <Users className="h-5 w-5 text-zinc-800 dark:text-zinc-200" />
                <h3 className="font-display text-base font-bold text-zinc-950 dark:text-white">
                  Membership-Qualified Referrals
                </h3>
              </div>
              <p className="mt-2 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                Referral links unlock only after activating a membership plan. Commissions qualify strictly after an invited member completes and verifies a qualifying membership purchase—never from registrations alone.
              </p>
            </LuxuryCard>

            <LuxuryCard className="p-6">
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="h-5 w-5 text-zinc-800 dark:text-zinc-200" />
                <h3 className="font-display text-base font-bold text-zinc-950 dark:text-white">
                  Manual Financial Safeguards
                </h3>
              </div>
              <p className="mt-2 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                Deposits via Easypaisa and JazzCash require payment proof before crediting. Withdrawals via Easypaisa, JazzCash, and Binance remain reserved and are deducted only after manual payout confirmation.
              </p>
            </LuxuryCard>
          </div>

          <LuxuryCard className="p-6 sm:p-8 lg:col-span-7">
            <RevealText as="h2" className="font-display text-2xl font-bold text-zinc-950 dark:text-white">
              Membership Terms &amp; Program Disclosures
            </RevealText>
            <p className="mt-3 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
              {membershipTerms}
            </p>

            <div className="mt-6 space-y-4 border-t border-zinc-100 pt-6 text-sm text-zinc-700 dark:border-zinc-800 dark:text-zinc-300">
              <div>
                <h4 className="font-semibold text-zinc-950 dark:text-white">1. Verification Before Crediting</h4>
                <p className="mt-1 text-zinc-600 dark:text-zinc-400">
                  Deposits, manual membership payments, task submissions, and referral commissions undergo verification prior to becoming available in your wallet balance.
                </p>
              </div>
              <div>
                <h4 className="font-semibold text-zinc-950 dark:text-white">2. Sustainable Reward Allocation</h4>
                <p className="mt-1 text-zinc-600 dark:text-zinc-400">
                  Daily rewards and task payouts are funded by sponsor campaigns and platform membership allocations subject to per-tier caps. {brandName} does not promise guaranteed investment returns or multiplied money.
                </p>
              </div>
              <div>
                <h4 className="font-semibold text-zinc-950 dark:text-white">3. Anti-Abuse &amp; Platform Compliance</h4>
                <p className="mt-1 text-zinc-600 dark:text-zinc-400">
                  Self-referrals, duplicate accounts, fabricated screenshots, and automated bot submissions are rejected and subject to account suspension. Third-party task instructions strictly prohibit fake traffic or artificial engagement.
                </p>
              </div>
              <div>
                <h4 className="font-semibold text-zinc-950 dark:text-white">4. Withdrawal Accounting</h4>
                <p className="mt-1 text-zinc-600 dark:text-zinc-400">
                  Minimum deposit: {formatMoney(data?.platform.minDepositAmount ?? 10)} · Minimum withdrawal:{' '}
                  {formatMoney(data?.platform.minWithdrawalAmount ?? 5)}. Pending withdrawals hold available funds against new requests and deduct from wallet balance upon confirmed payout.
                </p>
              </div>
            </div>
          </LuxuryCard>
        </div>
      </section>

      {/* Quiet Footer */}
      <footer className="border-t border-zinc-200 bg-white dark:border-zinc-800/80 dark:bg-[#08080A]">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-4 px-4 py-8 text-sm text-zinc-500 dark:text-zinc-400 sm:flex-row sm:items-center sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-center gap-2.5">
            <JocventaLogo size="sm" showText text={brandName} />
            <span className="text-zinc-400" aria-hidden="true">·</span>
            <span>Support: {supportEmail}</span>
          </div>
          <div className="flex items-center gap-6">
            <a href="#memberships" className="hover:text-zinc-950 dark:hover:text-white">Memberships</a>
            <a href="#tasks-rewards" className="hover:text-zinc-950 dark:hover:text-white">Explore Tasks</a>
            <a href="#terms" className="hover:text-zinc-950 dark:hover:text-white">Terms</a>
            <button
              type="button"
              onClick={() => (currentUser ? onOpenDashboard('overview') : onNavigateAuth('login'))}
              className="font-medium text-zinc-900 hover:underline dark:text-zinc-100"
            >
              {currentUser ? 'Dashboard' : 'Sign In'}
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
