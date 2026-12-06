import React, { useEffect, useState } from 'react';
import { Check, Flag, Pause, Play, Plus, Trash2, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { apiRequest } from '../../lib/api';
import {
  FadeSection,
  LuxuryCard,
  LuxurySkeleton,
  RevealText,
  StaggerGrid,
  StaggerItem,
  StatusText,
  formatDateTime,
  formatMoney,
} from '../MotionPrimitives';

const inputCls =
  'mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-950 placeholder:text-zinc-400 focus:border-zinc-950 focus:outline-none dark:border-zinc-800 dark:bg-[#050506] dark:text-zinc-100 dark:placeholder:text-zinc-600 dark:focus:border-zinc-400 transition-colors';

const subInputCls =
  'mt-1 w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs text-zinc-950 placeholder:text-zinc-400 focus:border-zinc-950 focus:outline-none dark:border-zinc-800 dark:bg-[#050506] dark:text-zinc-100 dark:placeholder:text-zinc-600 dark:focus:border-zinc-400 transition-colors';

export function AdminMembershipsPanel({ onUpdated }: { onUpdated: () => void }) {
  const [data, setData] = useState<any>(null);
  const [showModal, setShowModal] = useState(false);
  const [editingPlan, setEditingPlan] = useState<any>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [previewImg, setPreviewImg] = useState<string | null>(null);

  // Plan form fields
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [price, setPrice] = useState('25');
  const [durationDays, setDurationDays] = useState('30');
  const [benefitsText, setBenefitsText] = useState('');
  const [taskAccessEnabled, setTaskAccessEnabled] = useState(true);
  const [dailyTaskLimit, setDailyTaskLimit] = useState('10');
  const [referralCommissionEnabled, setReferralCommissionEnabled] = useState(true);
  const [referralCommissionType, setReferralCommissionType] = useState<'percentage' | 'fixed'>('percentage');
  const [referralCommissionRate, setReferralCommissionRate] = useState('10');
  const [referralFixedAmount, setReferralFixedAmount] = useState('0');
  const [minQualifyingPurchase, setMinQualifyingPurchase] = useState('20');
  const [maxReferralCommission, setMaxReferralCommission] = useState('500');
  const [dailyRewardEnabled, setDailyRewardEnabled] = useState(true);
  const [dailyRewardAmount, setDailyRewardAmount] = useState('0.50');
  const [dailyRewardMaxLimit, setDailyRewardMaxLimit] = useState('0.50');
  const [dailyRewardTotalCap, setDailyRewardTotalCap] = useState('15');
  const [isActive, setIsActive] = useState(true);

  const loadData = async () => {
    const res = await apiRequest('/api/admin/memberships');
    setData(res);
  };

  useEffect(() => {
    loadData();
  }, []);

  const openCreateModal = () => {
    setEditingPlan(null);
    setName('');
    setDescription('');
    setPrice('50');
    setDurationDays('30');
    setBenefitsText('Up to 10 verified tasks daily\n10% referral commission\nDaily engagement reward');
    setTaskAccessEnabled(true);
    setDailyTaskLimit('10');
    setReferralCommissionEnabled(true);
    setReferralCommissionType('percentage');
    setReferralCommissionRate('10');
    setReferralFixedAmount('0');
    setMinQualifyingPurchase('20');
    setMaxReferralCommission('500');
    setDailyRewardEnabled(true);
    setDailyRewardAmount('0.75');
    setDailyRewardMaxLimit('0.75');
    setDailyRewardTotalCap('22.5');
    setIsActive(true);
    setShowModal(true);
  };

  const openEditModal = (plan: any) => {
    setEditingPlan(plan);
    setName(plan.name);
    setDescription(plan.description || '');
    setPrice(String(plan.price));
    setDurationDays(String(plan.duration_days));
    setBenefitsText((plan.benefits || []).join('\n'));
    setTaskAccessEnabled(Boolean(plan.task_access_enabled));
    setDailyTaskLimit(String(plan.daily_task_limit));
    setReferralCommissionEnabled(Boolean(plan.referral_commission_enabled));
    setReferralCommissionType(plan.referral_commission_type || 'percentage');
    setReferralCommissionRate(String(plan.referral_commission_rate));
    setReferralFixedAmount(String(plan.referral_fixed_amount || 0));
    setMinQualifyingPurchase(String(plan.min_qualifying_purchase || 0));
    setMaxReferralCommission(String(plan.max_referral_commission || 500));
    setDailyRewardEnabled(Boolean(plan.daily_reward_enabled));
    setDailyRewardAmount(String(plan.daily_reward_amount));
    setDailyRewardMaxLimit(String(plan.daily_reward_max_limit));
    setDailyRewardTotalCap(String(plan.daily_reward_total_cap));
    setIsActive(Boolean(plan.is_active));
    setShowModal(true);
  };

  const handleSavePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const payload = {
      name,
      description,
      price: Number(price),
      durationDays: Number(durationDays),
      benefits: benefitsText.split('\n').map((s) => s.trim()).filter(Boolean),
      taskAccessEnabled,
      dailyTaskLimit: Number(dailyTaskLimit),
      referralCommissionEnabled,
      referralCommissionType,
      referralCommissionRate: Number(referralCommissionRate),
      referralFixedAmount: Number(referralFixedAmount),
      minQualifyingPurchase: Number(minQualifyingPurchase),
      maxReferralCommission: Number(maxReferralCommission),
      dailyRewardEnabled,
      dailyRewardAmount: Number(dailyRewardAmount),
      dailyRewardMaxLimit: Number(dailyRewardMaxLimit),
      dailyRewardTotalCap: Number(dailyRewardTotalCap),
      isActive,
    };

    try {
      if (editingPlan) {
        await apiRequest(`/api/admin/memberships/${editingPlan.id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        setFeedback({ type: 'success', text: `Updated "${name}" plan.` });
      } else {
        await apiRequest('/api/admin/memberships', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        setFeedback({ type: 'success', text: `Created "${name}" plan.` });
      }
      setShowModal(false);
      await loadData();
      onUpdated();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Save failed.' });
    }
  };

  const handleDeletePlan = async (id: number) => {
    setFeedback(null);
    try {
      const res = await apiRequest<{ deactivatedOnly: boolean; message?: string }>(`/api/admin/memberships/${id}`, {
        method: 'DELETE',
      });
      setFeedback({
        type: 'success',
        text: res.message || (res.deactivatedOnly ? 'Plan deactivated safely.' : 'Plan deleted.'),
      });
      await loadData();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message });
    }
  };

  const handleVerifyPurchase = async (id: number, action: 'approve' | 'reject') => {
    setFeedback(null);
    try {
      await apiRequest(`/api/admin/membership-purchases/${id}/verify`, {
        method: 'POST',
        body: JSON.stringify({ action }),
      });
      setFeedback({
        type: 'success',
        text: action === 'approve' ? 'Membership verified and activated.' : 'Membership purchase rejected.',
      });
      await loadData();
      onUpdated();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message });
    }
  };

  if (!data) return <LuxurySkeleton className="h-72" />;

  return (
    <FadeSection className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <RevealText as="h2" className="font-display text-2xl font-bold tracking-tight text-zinc-950 dark:text-white">
            Membership Management
          </RevealText>
          <RevealText as="p" delay={0.05} className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
            Configure unlimited tiers, referral commissions, daily rewards, and verify manual membership payments.
          </RevealText>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-2 rounded-lg bg-zinc-950 px-4 py-2 text-xs font-semibold text-white transition-all hover:bg-zinc-800 active:scale-[0.98] dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
        >
          <Plus className="h-4 w-4" />
          <span>Create Plan</span>
        </button>
      </div>

      {feedback && (
        <div
          className={`rounded-lg border px-4 py-3 text-sm ${
            feedback.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300'
              : 'border-rose-200 bg-rose-50 text-rose-900 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Plans Grid */}
      <StaggerGrid className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {data.plans.map((p: any) => (
          <StaggerItem key={p.id}>
            <LuxuryCard className="p-5 flex h-full flex-col justify-between">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display text-lg font-bold text-zinc-950 dark:text-white">{p.name}</h3>
                  <StatusText status={p.is_active ? 'active' : 'paused'} />
                </div>
                <p className="mt-1 font-mono-tabular text-2xl font-bold text-zinc-950 dark:text-white">
                  {formatMoney(p.price)}{' '}
                  <span className="text-xs font-normal text-zinc-500 dark:text-zinc-400">/ {p.duration_days}d</span>
                </p>
                <div className="mt-3 space-y-1 text-xs text-zinc-600 dark:text-zinc-400">
                  <p>
                    Active members:{' '}
                    <strong className="font-mono-tabular text-zinc-950 dark:text-zinc-100">{p.active_users_count}</strong>
                  </p>
                  <p>
                    Daily task limit:{' '}
                    <strong className="font-mono-tabular text-zinc-950 dark:text-zinc-100">{p.daily_task_limit}</strong>
                  </p>
                  <p>
                    Referral:{' '}
                    <strong className="font-mono-tabular text-zinc-950 dark:text-zinc-100">
                      {p.referral_commission_enabled
                        ? p.referral_commission_type === 'fixed'
                          ? `${formatMoney(p.referral_fixed_amount)} fixed`
                          : `${p.referral_commission_rate}%`
                        : 'Disabled'}
                    </strong>
                  </p>
                  <p>
                    Daily reward:{' '}
                    <strong className="font-mono-tabular text-zinc-950 dark:text-zinc-100">
                      {p.daily_reward_enabled
                        ? `${formatMoney(p.daily_reward_amount)}/day (cap ${formatMoney(p.daily_reward_total_cap)})`
                        : 'Disabled'}
                    </strong>
                  </p>
                </div>
              </div>

              <div className="mt-4 flex items-center gap-2 border-t border-zinc-100 pt-3 dark:border-zinc-800/80">
                <button
                  type="button"
                  onClick={() => openEditModal(p)}
                  className="flex-1 rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-800 transition-colors hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800"
                >
                  Edit Plan
                </button>
                <button
                  type="button"
                  aria-label="Delete or deactivate plan"
                  onClick={() => handleDeletePlan(p.id)}
                  className="rounded-lg border border-zinc-200 p-1.5 text-zinc-500 transition-colors hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700 dark:border-zinc-800 dark:text-zinc-400 dark:hover:border-rose-900 dark:hover:bg-rose-950/40 dark:hover:text-rose-400"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </LuxuryCard>
          </StaggerItem>
        ))}
      </StaggerGrid>

      {/* Membership Purchases Verification Queue */}
      <LuxuryCard className="overflow-hidden">
        <div className="border-b border-zinc-200 px-6 py-4 dark:border-zinc-800/90">
          <h3 className="font-display text-base font-bold text-zinc-950 dark:text-white">
            Membership Purchases &amp; Verification
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-zinc-200 text-xs font-semibold text-zinc-500 dark:border-zinc-800/90 dark:text-zinc-400">
                <th className="px-6 py-3">Customer</th>
                <th className="px-6 py-3">Plan</th>
                <th className="px-6 py-3">Method / Ref</th>
                <th className="px-6 py-3 text-right">Amount</th>
                <th className="px-6 py-3">Proof</th>
                <th className="px-6 py-3">Status</th>
                <th className="px-6 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
              {data.purchases.map((m: any) => (
                <tr key={m.id} className="hover:bg-zinc-50 dark:hover:bg-zinc-900/50 transition-colors">
                  <td className="px-6 py-3">
                    <p className="font-medium text-zinc-950 dark:text-zinc-100">{m.user_name}</p>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">{m.user_email}</p>
                  </td>
                  <td className="px-6 py-3 font-medium text-zinc-800 dark:text-zinc-200">{m.plan_name}</td>
                  <td className="px-6 py-3 text-xs">
                    <span className="capitalize font-semibold text-zinc-900 dark:text-zinc-100">
                      {m.payment_method}
                    </span>
                    {m.transaction_ref && (
                      <p className="font-mono-tabular text-zinc-500 dark:text-zinc-400">{m.transaction_ref}</p>
                    )}
                  </td>
                  <td className="px-6 py-3 text-right font-mono-tabular font-semibold text-zinc-950 dark:text-zinc-100">
                    {formatMoney(m.payment_amount)}
                  </td>
                  <td className="px-6 py-3 text-xs">
                    {m.screenshot_path ? (
                      <button
                        type="button"
                        onClick={() => setPreviewImg(m.screenshot_path)}
                        className="font-semibold text-zinc-950 underline dark:text-zinc-100"
                      >
                        View Receipt
                      </button>
                    ) : (
                      <span className="text-zinc-400">—</span>
                    )}
                  </td>
                  <td className="px-6 py-3">
                    <StatusText status={m.status} />
                  </td>
                  <td className="px-6 py-3 text-right">
                    {m.status === 'pending' ? (
                      <div className="inline-flex gap-2">
                        <button
                          type="button"
                          onClick={() => handleVerifyPurchase(m.id, 'approve')}
                          className="rounded-lg bg-emerald-700 px-3 py-1 text-xs font-semibold text-white hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500"
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => handleVerifyPurchase(m.id, 'reject')}
                          className="rounded-lg border border-rose-300 px-3 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-50 dark:border-rose-800 dark:text-rose-400 dark:hover:bg-rose-950/40"
                        >
                          Reject
                        </button>
                      </div>
                    ) : (
                      <span className="text-xs text-zinc-400 dark:text-zinc-500">
                        {formatDateTime(m.verified_at || m.created_at)}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </LuxuryCard>

      {/* Create/Edit Plan Modal */}
      <AnimatePresence>
        {showModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
          >
            <motion.form
              initial={{ opacity: 0, scale: 0.98, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.98, y: 8 }}
              transition={{ duration: 0.18 }}
              onSubmit={handleSavePlan}
              className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-zinc-200 bg-white p-6 space-y-4 dark:border-zinc-800 dark:bg-[#0C0C0E]"
            >
              <div className="flex items-center justify-between border-b border-zinc-200 pb-3 dark:border-zinc-800">
                <h3 className="font-display text-lg font-bold text-zinc-950 dark:text-white">
                  {editingPlan ? `Edit ${editingPlan.name}` : 'Create Membership Plan'}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="p-1 text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">Plan Name</label>
                  <input type="text" required value={name} onChange={(e) => setName(e.target.value)} className={inputCls} />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">Price ($)</label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
                    className={`${inputCls} font-mono-tabular`}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">Duration (Days)</label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={durationDays}
                    onChange={(e) => setDurationDays(e.target.value)}
                    className={`${inputCls} font-mono-tabular`}
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">Description</label>
                <input type="text" value={description} onChange={(e) => setDescription(e.target.value)} className={inputCls} />
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                  Benefits (one per line)
                </label>
                <textarea
                  rows={3}
                  value={benefitsText}
                  onChange={(e) => setBenefitsText(e.target.value)}
                  className={inputCls}
                />
              </div>

              <div className="grid grid-cols-1 gap-4 rounded-lg border border-zinc-200 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-900/50 sm:grid-cols-2">
                <label className="flex items-center gap-2 text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                  <input
                    type="checkbox"
                    checked={taskAccessEnabled}
                    onChange={(e) => setTaskAccessEnabled(e.target.checked)}
                    className="accent-zinc-950 dark:accent-white"
                  />
                  Task Access Enabled
                </label>
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">Daily Task Limit</label>
                  <input
                    type="number"
                    min={0}
                    value={dailyTaskLimit}
                    onChange={(e) => setDailyTaskLimit(e.target.value)}
                    className={`${subInputCls} font-mono-tabular`}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 rounded-lg border border-zinc-200 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-900/50 sm:grid-cols-4">
                <label className="sm:col-span-4 flex items-center gap-2 text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                  <input
                    type="checkbox"
                    checked={referralCommissionEnabled}
                    onChange={(e) => setReferralCommissionEnabled(e.target.checked)}
                    className="accent-zinc-950 dark:accent-white"
                  />
                  Referral Commission Eligible
                </label>
                <div>
                  <label className="block text-xs text-zinc-600 dark:text-zinc-400">Type</label>
                  <select
                    value={referralCommissionType}
                    onChange={(e) => setReferralCommissionType(e.target.value as any)}
                    className={subInputCls}
                  >
                    <option value="percentage">Percentage (%)</option>
                    <option value="fixed">Fixed ($)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-zinc-600 dark:text-zinc-400">Rate (%) / Fixed ($)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={referralCommissionType === 'fixed' ? referralFixedAmount : referralCommissionRate}
                    onChange={(e) =>
                      referralCommissionType === 'fixed'
                        ? setReferralFixedAmount(e.target.value)
                        : setReferralCommissionRate(e.target.value)
                    }
                    className={`${subInputCls} font-mono-tabular`}
                  />
                </div>
                <div>
                  <label className="block text-xs text-zinc-600 dark:text-zinc-400">Min Purchase ($)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={minQualifyingPurchase}
                    onChange={(e) => setMinQualifyingPurchase(e.target.value)}
                    className={`${subInputCls} font-mono-tabular`}
                  />
                </div>
                <div>
                  <label className="block text-xs text-zinc-600 dark:text-zinc-400">Max Comm. ($)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={maxReferralCommission}
                    onChange={(e) => setMaxReferralCommission(e.target.value)}
                    className={`${subInputCls} font-mono-tabular`}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 rounded-lg border border-zinc-200 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-900/50 sm:grid-cols-3">
                <label className="sm:col-span-3 flex items-center gap-2 text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                  <input
                    type="checkbox"
                    checked={dailyRewardEnabled}
                    onChange={(e) => setDailyRewardEnabled(e.target.checked)}
                    className="accent-zinc-950 dark:accent-white"
                  />
                  Daily Reward Eligible
                </label>
                <div>
                  <label className="block text-xs text-zinc-600 dark:text-zinc-400">Daily Amount ($)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={dailyRewardAmount}
                    onChange={(e) => setDailyRewardAmount(e.target.value)}
                    className={`${subInputCls} font-mono-tabular`}
                  />
                </div>
                <div>
                  <label className="block text-xs text-zinc-600 dark:text-zinc-400">Max Per Claim ($)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={dailyRewardMaxLimit}
                    onChange={(e) => setDailyRewardMaxLimit(e.target.value)}
                    className={`${subInputCls} font-mono-tabular`}
                  />
                </div>
                <div>
                  <label className="block text-xs text-zinc-600 dark:text-zinc-400">Total Cycle Cap ($)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={dailyRewardTotalCap}
                    onChange={(e) => setDailyRewardTotalCap(e.target.value)}
                    className={`${subInputCls} font-mono-tabular`}
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="accent-zinc-950 dark:accent-white"
                />
                Plan Active and Visible to Customers
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="rounded-lg border border-zinc-300 bg-white px-4 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-zinc-950 px-5 py-2 text-xs font-semibold text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
                >
                  Save Membership Plan
                </button>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>

      {previewImg && (
        <div
          onClick={() => setPreviewImg(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
        >
          <img
            src={previewImg}
            alt="Payment receipt"
            className="max-h-[85vh] max-w-full rounded-lg border border-zinc-200 bg-white p-2 dark:border-zinc-800 dark:bg-[#0C0C0E]"
          />
        </div>
      )}
    </FadeSection>
  );
}

export function AdminReferralsPanel({ onUpdated }: { onUpdated: () => void }) {
  const [data, setData] = useState<any>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const loadData = async () => {
    const res = await apiRequest('/api/admin/referrals');
    setData(res);
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleReview = async (id: number, action: 'approve' | 'reject') => {
    setFeedback(null);
    try {
      await apiRequest(`/api/admin/referrals/${id}/review`, {
        method: 'POST',
        body: JSON.stringify({ action }),
      });
      setFeedback({ type: 'success', text: `Referral commission ${action}d.` });
      await loadData();
      onUpdated();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message });
    }
  };

  if (!data) return <LuxurySkeleton className="h-64" />;

  return (
    <FadeSection className="space-y-6">
      <div>
        <RevealText as="h2" className="font-display text-2xl font-bold tracking-tight text-zinc-950 dark:text-white">
          Referral Management
        </RevealText>
        <RevealText as="p" delay={0.05} className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
          Review membership-qualified referral commissions, inspect suspicious flags, and audit invited customer status.
        </RevealText>
      </div>

      {feedback && (
        <div
          className={`rounded-lg border px-4 py-3 text-sm ${
            feedback.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300'
              : 'border-rose-200 bg-rose-50 text-rose-900 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300'
          }`}
        >
          {feedback.text}
        </div>
      )}

      <LuxuryCard className="overflow-hidden">
        <div className="border-b border-zinc-200 px-6 py-4 dark:border-zinc-800/90">
          <h3 className="font-display text-base font-bold text-zinc-950 dark:text-white">Commission Review Queue</h3>
        </div>
        {!data.rewards.length ? (
          <div className="px-6 py-8 text-center text-sm text-zinc-500 dark:text-zinc-400">
            No referral commissions yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-zinc-200 text-xs font-semibold text-zinc-500 dark:border-zinc-800/90 dark:text-zinc-400">
                  <th className="px-6 py-3">Inviter</th>
                  <th className="px-6 py-3">Referred Member</th>
                  <th className="px-6 py-3">Plan / Purchase</th>
                  <th className="px-6 py-3 text-right">Commission</th>
                  <th className="px-6 py-3">Flags</th>
                  <th className="px-6 py-3">Status</th>
                  <th className="px-6 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                {data.rewards.map((r: any) => (
                  <tr key={r.id} className="hover:bg-zinc-50 dark:hover:bg-zinc-900/50 transition-colors">
                    <td className="px-6 py-3">
                      <p className="font-medium text-zinc-950 dark:text-zinc-100">{r.inviter_name}</p>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400">{r.inviter_plan_name}</p>
                    </td>
                    <td className="px-6 py-3">
                      <p className="font-medium text-zinc-950 dark:text-zinc-100">{r.referred_name}</p>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400">{r.referred_email}</p>
                    </td>
                    <td className="px-6 py-3 text-xs">
                      <p className="text-zinc-800 dark:text-zinc-200">{r.referred_plan_name}</p>
                      <p className="font-mono-tabular text-zinc-500 dark:text-zinc-400">
                        {formatMoney(r.purchase_amount)}
                      </p>
                    </td>
                    <td className="px-6 py-3 text-right font-mono-tabular font-semibold text-emerald-700 dark:text-emerald-400">
                      {formatMoney(r.commission_amount)}
                    </td>
                    <td className="px-6 py-3 text-xs">
                      {r.is_suspicious ? (
                        <span className="font-semibold text-rose-700 dark:text-rose-400">
                          {r.suspicious_reason || 'Flagged'}
                        </span>
                      ) : (
                        <span className="text-zinc-400 dark:text-zinc-500">Clear</span>
                      )}
                    </td>
                    <td className="px-6 py-3">
                      <StatusText status={r.status} />
                    </td>
                    <td className="px-6 py-3 text-right">
                      {r.status === 'pending' ? (
                        <div className="inline-flex gap-2">
                          <button
                            type="button"
                            onClick={() => handleReview(r.id, 'approve')}
                            className="rounded-lg bg-emerald-700 px-3 py-1 text-xs font-semibold text-white hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500"
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => handleReview(r.id, 'reject')}
                            className="rounded-lg border border-rose-300 px-3 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-50 dark:border-rose-800 dark:text-rose-400 dark:hover:bg-rose-950/40"
                          >
                            Reject
                          </button>
                        </div>
                      ) : (
                        <span className="text-xs text-zinc-400 dark:text-zinc-500">
                          {formatDateTime(r.reviewed_at || r.created_at)}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </LuxuryCard>

      <LuxuryCard className="overflow-hidden">
        <div className="border-b border-zinc-200 px-6 py-4 dark:border-zinc-800/90">
          <h3 className="font-display text-base font-bold text-zinc-950 dark:text-white">
            Invited Customer Directory
          </h3>
        </div>
        {!data.relationships.length ? (
          <div className="px-6 py-8 text-center text-sm text-zinc-500 dark:text-zinc-400">
            No referred registrations yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-zinc-200 text-xs font-semibold text-zinc-500 dark:border-zinc-800/90 dark:text-zinc-400">
                  <th className="px-6 py-3">Invited Customer</th>
                  <th className="px-6 py-3">Invited By</th>
                  <th className="px-6 py-3">Registered At</th>
                  <th className="px-6 py-3">Active Membership</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                {data.relationships.map((rel: any) => (
                  <tr key={rel.referred_user_id} className="hover:bg-zinc-50 dark:hover:bg-zinc-900/50 transition-colors">
                    <td className="px-6 py-3">
                      <p className="font-medium text-zinc-950 dark:text-zinc-100">{rel.referred_name}</p>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400">{rel.referred_email}</p>
                    </td>
                    <td className="px-6 py-3 text-zinc-700 dark:text-zinc-300">{rel.inviter_name}</td>
                    <td className="px-6 py-3 font-mono-tabular text-xs text-zinc-600 dark:text-zinc-400">
                      {formatDateTime(rel.registered_at)}
                    </td>
                    <td className="px-6 py-3 text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                      {rel.referred_active_plan || 'Not activated'}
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

export function AdminDailyRewardsPanel() {
  const [data, setData] = useState<any>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadData = async () => {
    const res = await apiRequest('/api/admin/daily-rewards');
    setData(res);
  };

  useEffect(() => {
    loadData();
  }, []);

  const togglePause = async (prog: any) => {
    await apiRequest(`/api/admin/daily-rewards/programs/${prog.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ isPaused: !prog.is_paused }),
    });
    setFeedback(`${prog.name} ${prog.is_paused ? 'resumed' : 'paused'}.`);
    await loadData();
  };

  const updateProgramValues = async (prog: any, rewardAmount: number, totalRewardCap: number) => {
    await apiRequest(`/api/admin/daily-rewards/programs/${prog.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ rewardAmount, maxRewardLimit: rewardAmount, totalRewardCap }),
    });
    setFeedback(`Updated limits for ${prog.name}.`);
    await loadData();
  };

  const toggleFlagClaim = async (claim: any) => {
    await apiRequest(`/api/admin/daily-rewards/claims/${claim.id}/flag`, {
      method: 'POST',
      body: JSON.stringify({
        unflag: claim.status === 'flagged',
        reason: 'Flagged by administrator for audit',
      }),
    });
    await loadData();
  };

  if (!data) return <LuxurySkeleton className="h-64" />;

  return (
    <FadeSection className="space-y-6">
      <div>
        <RevealText as="h2" className="font-display text-2xl font-bold tracking-tight text-zinc-950 dark:text-white">
          Daily Rewards Management
        </RevealText>
        <RevealText as="p" delay={0.05} className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
          Configure tier daily reward rates, cycle caps, pause programs, and inspect claim audit trails.
        </RevealText>
      </div>

      {feedback && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300">
          {feedback}
        </div>
      )}

      <StaggerGrid className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {data.programs.map((prog: any) => (
          <StaggerItem key={prog.id}>
            <ProgramEditorCard
              prog={prog}
              onTogglePause={() => togglePause(prog)}
              onSave={(amt, cap) => updateProgramValues(prog, amt, cap)}
            />
          </StaggerItem>
        ))}
      </StaggerGrid>

      <LuxuryCard className="overflow-hidden">
        <div className="border-b border-zinc-200 px-6 py-4 dark:border-zinc-800/90">
          <h3 className="font-display text-base font-bold text-zinc-950 dark:text-white">
            Recent Daily Reward Claims
          </h3>
        </div>
        {!data.claims.length ? (
          <div className="px-6 py-8 text-center text-sm text-zinc-500 dark:text-zinc-400">
            No daily reward claims recorded yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-zinc-200 text-xs font-semibold text-zinc-500 dark:border-zinc-800/90 dark:text-zinc-400">
                  <th className="px-6 py-3">Customer</th>
                  <th className="px-6 py-3">Plan</th>
                  <th className="px-6 py-3 text-right">Amount</th>
                  <th className="px-6 py-3">Claimed At</th>
                  <th className="px-6 py-3">Status</th>
                  <th className="px-6 py-3 text-right">Audit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                {data.claims.map((c: any) => (
                  <tr key={c.id} className="hover:bg-zinc-50 dark:hover:bg-zinc-900/50 transition-colors">
                    <td className="px-6 py-3">
                      <p className="font-medium text-zinc-950 dark:text-zinc-100">{c.user_name}</p>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400">{c.user_email}</p>
                    </td>
                    <td className="px-6 py-3 text-xs text-zinc-700 dark:text-zinc-300">{c.plan_name}</td>
                    <td className="px-6 py-3 text-right font-mono-tabular font-semibold text-emerald-700 dark:text-emerald-400">
                      {formatMoney(c.amount)}
                    </td>
                    <td className="px-6 py-3 font-mono-tabular text-xs text-zinc-600 dark:text-zinc-400">
                      {formatDateTime(c.claimed_at)}
                    </td>
                    <td className="px-6 py-3">
                      <StatusText status={c.status} />
                    </td>
                    <td className="px-6 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => toggleFlagClaim(c)}
                        className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
                      >
                        <Flag className="h-3 w-3" />
                        <span>{c.status === 'flagged' ? 'Clear Flag' : 'Flag'}</span>
                      </button>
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

function ProgramEditorCard({
  prog,
  onTogglePause,
  onSave,
}: {
  prog: any;
  onTogglePause: () => void;
  onSave: (amt: number, cap: number) => void;
}) {
  const [amt, setAmt] = useState(String(prog.reward_amount));
  const [cap, setCap] = useState(String(prog.total_reward_cap));

  return (
    <LuxuryCard className="p-5 space-y-3 h-full">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">{prog.plan_name || 'Global'}</p>
          <h3 className="font-display text-base font-bold text-zinc-950 dark:text-white">{prog.name}</h3>
        </div>
        <StatusText status={prog.is_paused ? 'paused' : 'active'} />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-xs text-zinc-600 dark:text-zinc-400">Daily Amount ($)</label>
          <input
            type="number"
            step="0.01"
            value={amt}
            onChange={(e) => setAmt(e.target.value)}
            className={`${subInputCls} font-mono-tabular`}
          />
        </div>
        <div>
          <label className="block text-xs text-zinc-600 dark:text-zinc-400">Cycle Cap ($)</label>
          <input
            type="number"
            step="0.01"
            value={cap}
            onChange={(e) => setCap(e.target.value)}
            className={`${subInputCls} font-mono-tabular`}
          />
        </div>
      </div>

      <div className="flex items-center gap-2 pt-2">
        <button
          type="button"
          onClick={() => onSave(Number(amt), Number(cap))}
          className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg bg-zinc-950 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
        >
          <Check className="h-3.5 w-3.5" />
          <span>Save Rates</span>
        </button>
        <button
          type="button"
          onClick={onTogglePause}
          className="inline-flex items-center gap-1 rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-800 transition-colors hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800"
        >
          {prog.is_paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
          <span>{prog.is_paused ? 'Resume' : 'Pause'}</span>
        </button>
      </div>
    </LuxuryCard>
  );
}
