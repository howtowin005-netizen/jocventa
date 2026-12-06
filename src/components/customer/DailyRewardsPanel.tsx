import React, { useEffect, useState } from 'react';
import { Clock, Gift, ShieldCheck } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import {
  AnimatedNumber,
  FadeSection,
  LuxuryCard,
  LuxurySkeleton,
  RevealText,
  StatusText,
  formatDateTime,
  formatMoney,
} from '../MotionPrimitives';

export interface DailyRewardState {
  serverNow: string;
  eligible: boolean;
  reason: string;
  activeMembership: any;
  program: {
    name: string;
    description: string;
    rewardAmount: number;
    maxRewardLimit: number;
    totalRewardCap: number;
    isActive: boolean;
    isPaused: boolean;
    fundingSourceNote: string;
    termsText: string;
  } | null;
  availableReward: number;
  configuredRewardAmount?: number;
  totalClaimedAllTime: number;
  cycleClaimed: number;
  cycleCap: number;
  lastClaimAt: string | null;
  nextEligibleAt: string | null;
  remainingSeconds: number;
  claims: Array<{
    id: number;
    plan_name: string;
    amount: number;
    claimed_at: string;
    next_eligible_at: string;
    status: string;
  }>;
}

export function useServerSyncedCountdown(serverNow: string | undefined, nextEligibleAt: string | null | undefined) {
  const [secondsLeft, setSecondsLeft] = useState(0);

  useEffect(() => {
    if (!serverNow || !nextEligibleAt) {
      setSecondsLeft(0);
      return;
    }
    const serverMs = Date.parse(serverNow);
    const targetMs = Date.parse(nextEligibleAt);
    if (Number.isNaN(serverMs) || Number.isNaN(targetMs)) {
      setSecondsLeft(0);
      return;
    }

    const clockOffsetMs = serverMs - Date.now();

    const computeRemaining = () => {
      const estimatedServerNow = Date.now() + clockOffsetMs;
      const diffSec = Math.max(0, Math.ceil((targetMs - estimatedServerNow) / 1000));
      setSecondsLeft(diffSec);
    };

    computeRemaining();
    const timer = window.setInterval(computeRemaining, 1000);
    return () => window.clearInterval(timer);
  }, [serverNow, nextEligibleAt]);

  const hours = Math.floor(secondsLeft / 3600);
  const minutes = Math.floor((secondsLeft % 3600) / 60);
  const seconds = secondsLeft % 60;
  const pad = (n: number) => String(n).padStart(2, '0');

  return {
    secondsLeft,
    formatted: `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`,
    hours,
    minutes,
    seconds,
  };
}

export function DailyRewardsPanel({
  onBalanceUpdated,
  onGoMemberships,
}: {
  onBalanceUpdated: () => void;
  onGoMemberships: () => void;
}) {
  const [state, setState] = useState<DailyRewardState | null>(null);
  const [loading, setLoading] = useState(true);
  const [claiming, setClaiming] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const loadState = async () => {
    try {
      const res = await apiRequest<DailyRewardState>('/api/customer/daily-rewards');
      setState(res);
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Failed to load daily rewards.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadState();
  }, []);

  const countdown = useServerSyncedCountdown(state?.serverNow, state?.nextEligibleAt);
  const effectiveEligible = Boolean(state?.eligible && countdown.secondsLeft === 0);

  const handleClaim = async () => {
    setFeedback(null);
    setClaiming(true);
    try {
      const res = await apiRequest<{ ok: boolean; claim: { amount: number }; state: DailyRewardState }>(
        '/api/customer/daily-rewards/claim',
        { method: 'POST' }
      );
      setState(res.state);
      setFeedback({
        type: 'success',
        text: `${formatMoney(res.claim.amount)} daily reward credited to your wallet. 24-hour countdown started.`,
      });
      onBalanceUpdated();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Unable to claim daily reward.' });
      await loadState();
    } finally {
      setClaiming(false);
    }
  };

  if (loading) {
    return <LuxurySkeleton className="h-64" />;
  }

  return (
    <FadeSection className="space-y-6">
      <div>
        <RevealText as="h2" className="font-display text-2xl font-bold text-zinc-950 dark:text-white">
          Daily Rewards
        </RevealText>
        <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
          Membership-backed daily engagement rewards on a strict 24-hour server-verified cycle.
        </p>
      </div>

      {feedback && (
        <div
          className={`rounded-lg border px-4 py-3 text-sm ${
            feedback.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-300'
              : 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-300'
          }`}
        >
          {feedback.text}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <LuxuryCard className="p-6 lg:col-span-7">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-zinc-100 pb-5 dark:border-zinc-800">
            <div>
              <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Active Membership Tier</p>
              <h3 className="mt-1 font-display text-xl font-bold text-zinc-950 dark:text-white">
                {state?.activeMembership ? state.activeMembership.plan_name : 'No Active Membership'}
              </h3>
              <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">{state?.reason}</p>
            </div>
            <div className="text-right">
              <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Available Claim</p>
              <p className="mt-1 text-2xl font-bold text-zinc-950 dark:text-white">
                <AnimatedNumber value={effectiveEligible ? state?.configuredRewardAmount || 0 : 0} prefix="$" />
              </p>
            </div>
          </div>

          <div className="mt-6 grid grid-cols-1 items-center gap-6 sm:grid-cols-2">
            <div className="rounded-lg border border-zinc-200 bg-[#FAFAFA] p-4 dark:border-zinc-800 dark:bg-[#050506]">
              <div className="flex items-center gap-2 text-xs font-medium text-zinc-600 dark:text-zinc-400">
                <Clock className="h-4 w-4 text-zinc-800 dark:text-zinc-200" />
                <span>Next Claim Countdown</span>
              </div>
              <p className="mt-2 font-mono-tabular text-3xl font-bold tracking-tight text-zinc-950 dark:text-white">
                {state?.activeMembership ? (countdown.secondsLeft > 0 ? countdown.formatted : '00:00:00') : '—'}
              </p>
              <p className="mt-1.5 text-xs text-zinc-500 dark:text-zinc-400">
                {countdown.secondsLeft > 0
                  ? `Eligible at ${formatDateTime(state?.nextEligibleAt)}`
                  : state?.activeMembership
                  ? 'Window open now'
                  : 'Activate a plan to unlock'}
              </p>
            </div>

            <div className="space-y-3">
              {!state?.activeMembership ? (
                <button
                  type="button"
                  onClick={onGoMemberships}
                  className="w-full rounded-lg bg-zinc-950 px-5 py-3 text-sm font-semibold text-white transition-all hover:bg-zinc-800 active:scale-[0.98] dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
                >
                  Activate Membership Plan
                </button>
              ) : (
                <button
                  type="button"
                  disabled={!effectiveEligible || claiming}
                  onClick={handleClaim}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-zinc-950 px-5 py-3 text-sm font-semibold text-white transition-all hover:bg-zinc-800 active:scale-[0.98] disabled:cursor-not-allowed disabled:bg-zinc-200 disabled:text-zinc-500 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200 dark:disabled:bg-zinc-800 dark:disabled:text-zinc-500"
                >
                  <Gift className="h-4 w-4" />
                  <span>
                    {claiming
                      ? 'Processing Claim...'
                      : countdown.secondsLeft > 0
                      ? `Locked (${countdown.formatted})`
                      : effectiveEligible
                      ? `Claim Daily Reward (${formatMoney(state?.configuredRewardAmount || 0)})`
                      : 'Currently Unavailable'}
                  </span>
                </button>
              )}

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="rounded-lg border border-zinc-200 p-3 dark:border-zinc-800">
                  <span className="text-zinc-500 dark:text-zinc-400">Cycle Claimed</span>
                  <p className="mt-0.5 font-mono-tabular font-semibold text-zinc-950 dark:text-white">
                    {formatMoney(state?.cycleClaimed || 0)} / {formatMoney(state?.cycleCap || 0)}
                  </p>
                </div>
                <div className="rounded-lg border border-zinc-200 p-3 dark:border-zinc-800">
                  <span className="text-zinc-500 dark:text-zinc-400">Total All-Time</span>
                  <p className="mt-0.5 font-mono-tabular font-semibold text-zinc-950 dark:text-white">
                    {formatMoney(state?.totalClaimedAllTime || 0)}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </LuxuryCard>

        <LuxuryCard className="flex flex-col justify-between p-6 lg:col-span-5">
          <div>
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-zinc-800 dark:text-zinc-200" />
              <h3 className="font-display text-base font-bold text-zinc-950 dark:text-white">
                Program Rules &amp; Funding Source
              </h3>
            </div>
            <p className="mt-3 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
              {state?.program?.fundingSourceNote ||
                'Daily rewards are allocated from verified sponsor campaign pools and membership engagement budgets.'}
            </p>
            <p className="mt-3 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
              {state?.program?.termsText ||
                'One claim per 24 hours based on authoritative server UTC timestamps.'}
            </p>
          </div>

          <dl className="mt-5 grid grid-cols-2 gap-3 border-t border-zinc-100 pt-4 text-xs dark:border-zinc-800">
            <div>
              <dt className="text-zinc-500 dark:text-zinc-400">Last Claim Date</dt>
              <dd className="mt-0.5 font-medium text-zinc-950 dark:text-zinc-100">
                {formatDateTime(state?.lastClaimAt)}
              </dd>
            </div>
            <div>
              <dt className="text-zinc-500 dark:text-zinc-400">Daily Tier Rate</dt>
              <dd className="mt-0.5 font-mono-tabular font-semibold text-zinc-950 dark:text-zinc-100">
                {formatMoney(state?.configuredRewardAmount || 0)}
              </dd>
            </div>
          </dl>
        </LuxuryCard>
      </div>

      <LuxuryCard>
        <div className="border-b border-zinc-200 px-6 py-4 dark:border-zinc-800">
          <h3 className="font-display text-base font-bold text-zinc-950 dark:text-white">
            Daily Reward Claim History
          </h3>
        </div>
        {!state?.claims?.length ? (
          <div className="px-6 py-10 text-center text-sm text-zinc-500 dark:text-zinc-400">
            No daily reward claims recorded yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-zinc-200 text-xs font-semibold text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
                  <th className="px-6 py-3">Claimed At</th>
                  <th className="px-6 py-3">Membership Plan</th>
                  <th className="px-6 py-3 text-right">Amount</th>
                  <th className="px-6 py-3">Next Eligibility</th>
                  <th className="px-6 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                {state.claims.map((c) => (
                  <tr key={c.id} className="hover:bg-zinc-50 dark:hover:bg-zinc-900/50">
                    <td className="px-6 py-3 font-mono-tabular text-xs text-zinc-700 dark:text-zinc-300">
                      {formatDateTime(c.claimed_at)}
                    </td>
                    <td className="px-6 py-3 font-medium text-zinc-950 dark:text-white">{c.plan_name}</td>
                    <td className="px-6 py-3 text-right font-mono-tabular font-semibold text-emerald-700 dark:text-emerald-400">
                      +{formatMoney(c.amount)}
                    </td>
                    <td className="px-6 py-3 font-mono-tabular text-xs text-zinc-600 dark:text-zinc-400">
                      {formatDateTime(c.next_eligible_at)}
                    </td>
                    <td className="px-6 py-3">
                      <StatusText status={c.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </LuxuryCard>
    </FadeSection>
  );
}
