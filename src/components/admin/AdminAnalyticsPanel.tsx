import React, { useEffect, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiRequest } from '../../lib/api';
import { useTheme } from '../../lib/theme';
import {
  AnimatedNumber,
  FadeSection,
  LuxuryCard,
  LuxurySkeleton,
  RevealText,
  StaggerGrid,
  StaggerItem,
  formatMoney,
} from '../MotionPrimitives';

export function AdminAnalyticsPanel({
  onNavigateTab,
}: {
  onNavigateTab: (tab: any) => void;
}) {
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiRequest('/api/admin/analytics')
      .then((res) => setData(res))
      .finally(() => setLoading(false));
  }, []);

  if (loading || !data) {
    return (
      <div className="space-y-6">
        <LuxurySkeleton className="h-24" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <LuxurySkeleton className="h-28" />
          <LuxurySkeleton className="h-28" />
          <LuxurySkeleton className="h-28" />
          <LuxurySkeleton className="h-28" />
        </div>
        <LuxurySkeleton className="h-72" />
      </div>
    );
  }

  const m = data.metrics;
  const p = data.pendingCounts;

  const gridStroke = isDark ? '#27272a' : '#e4e4e7';
  const axisTickColor = isDark ? '#a1a1aa' : '#52525b';
  const primaryStroke = isDark ? '#fafafa' : '#09090b';
  const secondaryStroke = isDark ? '#71717a' : '#71717a';
  const tooltipStyle = {
    backgroundColor: isDark ? '#0c0c0e' : '#ffffff',
    borderColor: isDark ? '#27272a' : '#e4e4e7',
    borderRadius: '0.5rem',
    fontSize: '12px',
    color: isDark ? '#fafafa' : '#09090b',
  };

  return (
    <FadeSection className="space-y-6">
      <div>
        <RevealText as="h1" className="font-display text-2xl font-bold tracking-tight text-zinc-950 dark:text-white">
          Analytics &amp; Platform Reports
        </RevealText>
        <RevealText as="p" delay={0.05} className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
          Real-time financial, membership, referral, daily reward, and multi-category task performance.
        </RevealText>
      </div>

      {/* Pending Action Queue Strip */}
      <StaggerGrid className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        <StaggerItem>
          <LuxuryCard interactive className="h-full">
            <button
              type="button"
              onClick={() => onNavigateTab('memberships')}
              className="w-full p-4 text-left"
            >
              <p className="text-xs text-zinc-500 dark:text-zinc-400">Pending Memberships</p>
              <p className="mt-1 font-mono-tabular text-xl font-bold text-amber-700 dark:text-amber-400">
                {p.memberships}
              </p>
            </button>
          </LuxuryCard>
        </StaggerItem>
        <StaggerItem>
          <LuxuryCard interactive className="h-full">
            <button
              type="button"
              onClick={() => onNavigateTab('deposits')}
              className="w-full p-4 text-left"
            >
              <p className="text-xs text-zinc-500 dark:text-zinc-400">Pending Deposits</p>
              <p className="mt-1 font-mono-tabular text-xl font-bold text-amber-700 dark:text-amber-400">
                {p.deposits}
              </p>
            </button>
          </LuxuryCard>
        </StaggerItem>
        <StaggerItem>
          <LuxuryCard interactive className="h-full">
            <button
              type="button"
              onClick={() => onNavigateTab('withdrawals')}
              className="w-full p-4 text-left"
            >
              <p className="text-xs text-zinc-500 dark:text-zinc-400">Open Withdrawals</p>
              <p className="mt-1 font-mono-tabular text-xl font-bold text-amber-700 dark:text-amber-400">
                {p.withdrawals}
              </p>
            </button>
          </LuxuryCard>
        </StaggerItem>
        <StaggerItem>
          <LuxuryCard interactive className="h-full">
            <button
              type="button"
              onClick={() => onNavigateTab('submissions')}
              className="w-full p-4 text-left"
            >
              <p className="text-xs text-zinc-500 dark:text-zinc-400">Task Submissions</p>
              <p className="mt-1 font-mono-tabular text-xl font-bold text-amber-700 dark:text-amber-400">
                {p.taskSubmissions}
              </p>
            </button>
          </LuxuryCard>
        </StaggerItem>
        <StaggerItem>
          <LuxuryCard interactive className="h-full">
            <button
              type="button"
              onClick={() => onNavigateTab('referrals')}
              className="w-full p-4 text-left"
            >
              <p className="text-xs text-zinc-500 dark:text-zinc-400">Referral Reviews</p>
              <p className="mt-1 font-mono-tabular text-xl font-bold text-amber-700 dark:text-amber-400">
                {p.referrals}
              </p>
            </button>
          </LuxuryCard>
        </StaggerItem>
      </StaggerGrid>

      {/* Main Analytics Metrics */}
      <StaggerGrid className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StaggerItem>
          <LuxuryCard className="p-5 h-full">
            <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Registered Customers</p>
            <p className="mt-1 text-2xl font-bold text-zinc-950 dark:text-white">
              <AnimatedNumber value={m.totalCustomers} decimals={0} />
            </p>
            <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
              Active memberships: {m.activeCustomers}
            </p>
          </LuxuryCard>
        </StaggerItem>

        <StaggerItem>
          <LuxuryCard className="p-5 h-full">
            <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Membership Revenue</p>
            <p className="mt-1 text-2xl font-bold text-zinc-950 dark:text-white">
              <AnimatedNumber value={m.membershipRevenue} prefix="$" />
            </p>
            <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">{m.membershipPurchases} verified plans</p>
          </LuxuryCard>
        </StaggerItem>

        <StaggerItem>
          <LuxuryCard className="p-5 h-full">
            <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Approved Deposits</p>
            <p className="mt-1 text-2xl font-bold text-emerald-700 dark:text-emerald-400">
              <AnimatedNumber value={m.totalDeposits} prefix="$" />
            </p>
            <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">Verified Easypaisa &amp; JazzCash</p>
          </LuxuryCard>
        </StaggerItem>

        <StaggerItem>
          <LuxuryCard className="p-5 h-full">
            <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Paid Withdrawals</p>
            <p className="mt-1 text-2xl font-bold text-zinc-950 dark:text-white">
              <AnimatedNumber value={m.totalPaidWithdrawals} prefix="$" />
            </p>
            <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
              Approved queue incl.: {formatMoney(m.totalApprovedWithdrawals)}
            </p>
          </LuxuryCard>
        </StaggerItem>

        <StaggerItem>
          <LuxuryCard className="p-5 h-full">
            <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Total Referral Commissions</p>
            <p className="mt-1 text-2xl font-bold text-zinc-950 dark:text-white">
              <AnimatedNumber value={m.totalReferralCommissions} prefix="$" />
            </p>
          </LuxuryCard>
        </StaggerItem>

        <StaggerItem>
          <LuxuryCard className="p-5 h-full">
            <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Total Daily Rewards</p>
            <p className="mt-1 text-2xl font-bold text-zinc-950 dark:text-white">
              <AnimatedNumber value={m.totalDailyRewards} prefix="$" />
            </p>
          </LuxuryCard>
        </StaggerItem>

        <StaggerItem>
          <LuxuryCard className="p-5 h-full">
            <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Total Task Rewards</p>
            <p className="mt-1 text-2xl font-bold text-zinc-950 dark:text-white">
              <AnimatedNumber value={m.totalTaskRewards} prefix="$" />
            </p>
          </LuxuryCard>
        </StaggerItem>

        <StaggerItem>
          <LuxuryCard className="p-5 h-full">
            <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Total Rewards Distributed</p>
            <p className="mt-1 text-2xl font-bold text-emerald-700 dark:text-emerald-400">
              <AnimatedNumber
                value={m.totalReferralCommissions + m.totalDailyRewards + m.totalTaskRewards}
                prefix="$"
              />
            </p>
          </LuxuryCard>
        </StaggerItem>
      </StaggerGrid>

      {/* Monochrome Black + White Recharts */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <LuxuryCard className="p-6">
          <h3 className="font-display text-base font-bold text-zinc-950 dark:text-white">
            14-Day Deposits &amp; Daily Rewards (USD)
          </h3>
          <div className="mt-4 h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.activitySeries}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                <XAxis dataKey="date" tick={{ fontSize: 11, fill: axisTickColor }} stroke={gridStroke} />
                <YAxis tick={{ fontSize: 11, fill: axisTickColor }} stroke={gridStroke} />
                <Tooltip contentStyle={tooltipStyle} />
                <Area
                  type="monotone"
                  dataKey="depositsUsd"
                  name="Deposits ($)"
                  stroke={primaryStroke}
                  strokeWidth={2}
                  fill={primaryStroke}
                  fillOpacity={isDark ? 0.14 : 0.1}
                />
                <Area
                  type="monotone"
                  dataKey="dailyRewardsUsd"
                  name="Daily Rewards ($)"
                  stroke={secondaryStroke}
                  strokeWidth={1.75}
                  fill={secondaryStroke}
                  fillOpacity={isDark ? 0.18 : 0.14}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </LuxuryCard>

        <LuxuryCard className="p-6">
          <h3 className="font-display text-base font-bold text-zinc-950 dark:text-white">
            Task Performance by Category
          </h3>
          <div className="mt-4 h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.categoryStats}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                <XAxis
                  dataKey="name"
                  tick={{ fontSize: 10, fill: axisTickColor }}
                  stroke={gridStroke}
                  interval={0}
                  angle={-18}
                  textAnchor="end"
                  height={60}
                />
                <YAxis tick={{ fontSize: 11, fill: axisTickColor }} stroke={gridStroke} />
                <Tooltip contentStyle={tooltipStyle} />
                <Bar dataKey="taskCount" name="Tasks" fill={primaryStroke} radius={[4, 4, 0, 0]} />
                <Bar
                  dataKey="approvedCount"
                  name="Approved Submissions"
                  fill={isDark ? '#52525b' : '#a1a1aa'}
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </LuxuryCard>
      </div>
    </FadeSection>
  );
}
