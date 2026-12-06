import React, { useEffect, useState } from 'react';
import { Search, Upload, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { apiRequest } from '../../lib/api';
import {
  FadeSection,
  LuxuryCard,
  LuxurySkeleton,
  RevealText,
  StatusText,
  formatDateTime,
  formatMoney,
} from '../MotionPrimitives';

const inputCls =
  'mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-950 placeholder:text-zinc-400 focus:border-zinc-950 focus:outline-none dark:border-zinc-800 dark:bg-[#050506] dark:text-zinc-100 dark:placeholder:text-zinc-600 dark:focus:border-zinc-400 transition-colors';

export function AdminCustomersPanel({
  title = 'Customer Management',
  onUpdated,
}: {
  title?: string;
  onUpdated: () => void;
}) {
  const [customers, setCustomers] = useState<any[]>([]);
  const [search, setSearch] = useState('');
  const [adjustTarget, setAdjustTarget] = useState<any>(null);
  const [amountDelta, setAmountDelta] = useState('');
  const [pointsDelta, setPointsDelta] = useState('');
  const [reason, setReason] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const loadCustomers = async () => {
    const res = await apiRequest<{ customers: any[] }>('/api/admin/customers');
    setCustomers(res.customers || []);
  };

  useEffect(() => {
    loadCustomers();
  }, []);

  const toggleStatus = async (c: any) => {
    const next = c.status === 'active' ? 'suspended' : 'active';
    await apiRequest(`/api/admin/customers/${c.id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status: next }),
    });
    await loadCustomers();
  };

  const handleAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustTarget) return;
    setFeedback(null);
    try {
      await apiRequest(`/api/admin/customers/${adjustTarget.id}/wallet-adjust`, {
        method: 'POST',
        body: JSON.stringify({
          amountDelta: Number(amountDelta || 0),
          pointsDelta: Number(pointsDelta || 0),
          reason,
        }),
      });
      setFeedback({ type: 'success', text: `Adjusted balance for ${adjustTarget.full_name}.` });
      setAdjustTarget(null);
      setAmountDelta('');
      setPointsDelta('');
      setReason('');
      await loadCustomers();
      onUpdated();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message });
    }
  };

  const filtered = customers.filter((c) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      c.full_name.toLowerCase().includes(q) ||
      c.email.toLowerCase().includes(q) ||
      c.referral_code.toLowerCase().includes(q)
    );
  });

  return (
    <FadeSection className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <RevealText as="h2" className="font-display text-2xl font-bold tracking-tight text-zinc-950 dark:text-white">
            {title}
          </RevealText>
          <RevealText as="p" delay={0.05} className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
            View member accounts, active plans, wallet balances, points, and manage account status.
          </RevealText>
        </div>

        <div className="relative w-full max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400 dark:text-zinc-500" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, email, code..."
            className="w-full rounded-lg border border-zinc-300 bg-white py-2 pl-9 pr-3 text-sm text-zinc-950 placeholder:text-zinc-400 focus:border-zinc-950 focus:outline-none dark:border-zinc-800 dark:bg-[#0C0C0E] dark:text-zinc-100 dark:placeholder:text-zinc-600 dark:focus:border-zinc-400"
          />
        </div>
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

      <LuxuryCard className="overflow-x-auto">
        {!filtered.length ? (
          <div className="px-6 py-10 text-center text-sm text-zinc-500 dark:text-zinc-400">No customers found.</div>
        ) : (
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-zinc-200 text-xs font-semibold text-zinc-500 dark:border-zinc-800/90 dark:text-zinc-400">
                <th className="px-6 py-3">Customer</th>
                <th className="px-6 py-3">Membership</th>
                <th className="px-6 py-3 text-right">Wallet</th>
                <th className="px-6 py-3 text-right">Points</th>
                <th className="px-6 py-3">Status</th>
                <th className="px-6 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
              {filtered.map((c) => (
                <tr key={c.id} className="hover:bg-zinc-50 dark:hover:bg-zinc-900/50 transition-colors">
                  <td className="px-6 py-3">
                    <p className="font-semibold text-zinc-950 dark:text-zinc-100">{c.full_name}</p>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                      {c.email} · {c.referral_code}
                    </p>
                  </td>
                  <td className="px-6 py-3 text-xs text-zinc-700 dark:text-zinc-300">
                    {c.active_plan_name || 'None'}
                  </td>
                  <td className="px-6 py-3 text-right font-mono-tabular font-semibold text-zinc-950 dark:text-zinc-100">
                    {formatMoney(c.wallet_balance)}
                  </td>
                  <td className="px-6 py-3 text-right font-mono-tabular text-xs text-zinc-700 dark:text-zinc-300">
                    {c.points_balance} pts
                  </td>
                  <td className="px-6 py-3">
                    <StatusText status={c.status} />
                  </td>
                  <td className="px-6 py-3 text-right">
                    <div className="inline-flex gap-2">
                      <button
                        type="button"
                        onClick={() => setAdjustTarget(c)}
                        className="rounded-lg border border-zinc-300 bg-white px-3 py-1 text-xs font-semibold text-zinc-800 transition-colors hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800"
                      >
                        Adjust Wallet
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleStatus(c)}
                        className="rounded-lg border border-zinc-200 bg-white px-3 py-1 text-xs font-semibold text-zinc-700 transition-colors hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
                      >
                        {c.status === 'active' ? 'Suspend' : 'Activate'}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </LuxuryCard>

      <AnimatePresence>
        {adjustTarget && (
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
              onSubmit={handleAdjust}
              className="w-full max-w-md rounded-xl border border-zinc-200 bg-white p-6 space-y-4 dark:border-zinc-800 dark:bg-[#0C0C0E]"
            >
              <div className="flex items-center justify-between border-b border-zinc-200 pb-3 dark:border-zinc-800">
                <h3 className="font-display text-base font-bold text-zinc-950 dark:text-white">
                  Adjust Wallet: {adjustTarget.full_name}
                </h3>
                <button type="button" onClick={() => setAdjustTarget(null)}>
                  <X className="h-5 w-5 text-zinc-500 dark:text-zinc-400" />
                </button>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                    USD Delta (+/-)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={amountDelta}
                    onChange={(e) => setAmountDelta(e.target.value)}
                    placeholder="10.00"
                    className={`${inputCls} font-mono-tabular`}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                    Points Delta (+/-)
                  </label>
                  <input
                    type="number"
                    value={pointsDelta}
                    onChange={(e) => setPointsDelta(e.target.value)}
                    placeholder="100"
                    className={`${inputCls} font-mono-tabular`}
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                  Audit Reason (required)
                </label>
                <input
                  type="text"
                  required
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Reason logged in wallet_transactions & admin_logs"
                  className={inputCls}
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setAdjustTarget(null)}
                  className="rounded-lg border border-zinc-300 bg-white px-4 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-zinc-950 px-5 py-2 text-xs font-semibold text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
                >
                  Apply Adjustment
                </button>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>
    </FadeSection>
  );
}

export function AdminDepositsPanel({ onUpdated }: { onUpdated: () => void }) {
  const [deposits, setDeposits] = useState<any[]>([]);
  const [previewImg, setPreviewImg] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const loadData = async () => {
    const res = await apiRequest<{ deposits: any[] }>('/api/admin/deposits');
    setDeposits(res.deposits || []);
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleReview = async (id: number, action: 'approve' | 'reject') => {
    setFeedback(null);
    try {
      await apiRequest(`/api/admin/deposits/${id}/review`, {
        method: 'POST',
        body: JSON.stringify({ action }),
      });
      setFeedback({
        type: 'success',
        text: action === 'approve' ? 'Deposit approved and credited.' : 'Deposit rejected.',
      });
      await loadData();
      onUpdated();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message });
    }
  };

  return (
    <FadeSection className="space-y-6">
      <div>
        <RevealText as="h2" className="font-display text-2xl font-bold tracking-tight text-zinc-950 dark:text-white">
          Deposit Verification
        </RevealText>
        <RevealText as="p" delay={0.05} className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
          Inspect Easypaisa and JazzCash screenshots before crediting customer balances.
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

      <LuxuryCard className="overflow-x-auto">
        {!deposits.length ? (
          <div className="px-6 py-10 text-center text-sm text-zinc-500 dark:text-zinc-400">
            No deposits submitted yet.
          </div>
        ) : (
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-zinc-200 text-xs font-semibold text-zinc-500 dark:border-zinc-800/90 dark:text-zinc-400">
                <th className="px-6 py-3">Customer</th>
                <th className="px-6 py-3">Method / TID</th>
                <th className="px-6 py-3 text-right">Amount</th>
                <th className="px-6 py-3">Receipt</th>
                <th className="px-6 py-3">Status</th>
                <th className="px-6 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
              {deposits.map((d) => (
                <tr key={d.id} className="hover:bg-zinc-50 dark:hover:bg-zinc-900/50 transition-colors">
                  <td className="px-6 py-3">
                    <p className="font-medium text-zinc-950 dark:text-zinc-100">{d.user_name}</p>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">{d.user_email}</p>
                  </td>
                  <td className="px-6 py-3 text-xs">
                    <span className="capitalize font-semibold text-zinc-900 dark:text-zinc-100">{d.method}</span>
                    <p className="font-mono-tabular text-zinc-500 dark:text-zinc-400">{d.transaction_ref}</p>
                  </td>
                  <td className="px-6 py-3 text-right font-mono-tabular font-semibold text-zinc-950 dark:text-zinc-100">
                    {formatMoney(d.amount)}
                  </td>
                  <td className="px-6 py-3 text-xs">
                    {d.screenshot_path ? (
                      <button
                        type="button"
                        onClick={() => setPreviewImg(d.screenshot_path)}
                        className="font-semibold text-zinc-950 underline dark:text-zinc-100"
                      >
                        View Screenshot
                      </button>
                    ) : (
                      <span className="text-zinc-400">—</span>
                    )}
                  </td>
                  <td className="px-6 py-3">
                    <StatusText status={d.status} />
                  </td>
                  <td className="px-6 py-3 text-right">
                    {d.status === 'pending' ? (
                      <div className="inline-flex gap-2">
                        <button
                          type="button"
                          onClick={() => handleReview(d.id, 'approve')}
                          className="rounded-lg bg-emerald-700 px-3 py-1 text-xs font-semibold text-white hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500"
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => handleReview(d.id, 'reject')}
                          className="rounded-lg border border-rose-300 px-3 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-50 dark:border-rose-800 dark:text-rose-400 dark:hover:bg-rose-950/40"
                        >
                          Reject
                        </button>
                      </div>
                    ) : (
                      <span className="text-xs text-zinc-400 dark:text-zinc-500">
                        {formatDateTime(d.reviewed_at || d.created_at)}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </LuxuryCard>

      {previewImg && (
        <div
          onClick={() => setPreviewImg(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
        >
          <img
            src={previewImg}
            alt="Deposit receipt"
            className="max-h-[85vh] max-w-full rounded-lg border border-zinc-200 bg-white p-2 dark:border-zinc-800 dark:bg-[#0C0C0E]"
          />
        </div>
      )}
    </FadeSection>
  );
}

export function AdminWithdrawalsPanel({ onUpdated }: { onUpdated: () => void }) {
  const [withdrawals, setWithdrawals] = useState<any[]>([]);
  const [payingTarget, setPayingTarget] = useState<any>(null);
  const [paymentReference, setPaymentReference] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const loadData = async () => {
    const res = await apiRequest<{ withdrawals: any[] }>('/api/admin/withdrawals');
    setWithdrawals(res.withdrawals || []);
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleAction = async (id: number, action: 'approve' | 'reject' | 'mark_paid', ref = '') => {
    setFeedback(null);
    try {
      await apiRequest(`/api/admin/withdrawals/${id}/review`, {
        method: 'POST',
        body: JSON.stringify({ action, paymentReference: ref }),
      });
      setFeedback({
        type: 'success',
        text:
          action === 'mark_paid'
            ? 'Withdrawal marked as paid and wallet balance deducted.'
            : `Withdrawal ${action}d.`,
      });
      setPayingTarget(null);
      setPaymentReference('');
      await loadData();
      onUpdated();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message });
    }
  };

  return (
    <FadeSection className="space-y-6">
      <div>
        <RevealText as="h2" className="font-display text-2xl font-bold tracking-tight text-zinc-950 dark:text-white">
          Withdrawal Management
        </RevealText>
        <RevealText as="p" delay={0.05} className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
          Approve requests, send payout manually via Easypaisa/JazzCash/Binance, and deduct customer balance only upon marking as paid.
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

      <LuxuryCard className="overflow-x-auto">
        {!withdrawals.length ? (
          <div className="px-6 py-10 text-center text-sm text-zinc-500 dark:text-zinc-400">
            No withdrawal requests yet.
          </div>
        ) : (
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-zinc-200 text-xs font-semibold text-zinc-500 dark:border-zinc-800/90 dark:text-zinc-400">
                <th className="px-6 py-3">Customer</th>
                <th className="px-6 py-3">Method &amp; Destination</th>
                <th className="px-6 py-3 text-right">Amount</th>
                <th className="px-6 py-3">Status</th>
                <th className="px-6 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
              {withdrawals.map((w) => (
                <tr key={w.id} className="hover:bg-zinc-50 dark:hover:bg-zinc-900/50 transition-colors">
                  <td className="px-6 py-3">
                    <p className="font-medium text-zinc-950 dark:text-zinc-100">{w.user_name}</p>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                      Wallet: {formatMoney(w.user_wallet_balance)}
                    </p>
                  </td>
                  <td className="px-6 py-3 text-xs">
                    <span className="capitalize font-semibold text-zinc-900 dark:text-zinc-100">{w.method}</span> ·{' '}
                    <span className="text-zinc-700 dark:text-zinc-300">{w.account_title}</span>
                    <p className="font-mono-tabular text-zinc-600 dark:text-zinc-400">{w.account_number_or_address}</p>
                  </td>
                  <td className="px-6 py-3 text-right font-mono-tabular font-semibold text-zinc-950 dark:text-zinc-100">
                    {formatMoney(w.amount)}
                  </td>
                  <td className="px-6 py-3">
                    <StatusText status={w.status} />
                  </td>
                  <td className="px-6 py-3 text-right">
                    {w.status === 'pending' || w.status === 'approved' ? (
                      <div className="inline-flex flex-wrap justify-end gap-2">
                        {w.status === 'pending' && (
                          <button
                            type="button"
                            onClick={() => handleAction(w.id, 'approve')}
                            className="rounded-lg border border-zinc-300 bg-white px-3 py-1 text-xs font-semibold text-zinc-800 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800"
                          >
                            Approve Queue
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setPayingTarget(w);
                            setPaymentReference('');
                          }}
                          className="rounded-lg bg-zinc-950 px-3 py-1 text-xs font-semibold text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
                        >
                          Mark Paid
                        </button>
                        <button
                          type="button"
                          onClick={() => handleAction(w.id, 'reject')}
                          className="rounded-lg border border-rose-300 px-3 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-50 dark:border-rose-800 dark:text-rose-400 dark:hover:bg-rose-950/40"
                        >
                          Reject
                        </button>
                      </div>
                    ) : (
                      <span className="font-mono-tabular text-xs text-zinc-500 dark:text-zinc-400">
                        {w.payment_reference || formatDateTime(w.reviewed_at || w.created_at)}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </LuxuryCard>

      <AnimatePresence>
        {payingTarget && (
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
              onSubmit={(e) => {
                e.preventDefault();
                handleAction(payingTarget.id, 'mark_paid', paymentReference);
              }}
              className="w-full max-w-md rounded-xl border border-zinc-200 bg-white p-6 space-y-4 dark:border-zinc-800 dark:bg-[#0C0C0E]"
            >
              <h3 className="font-display text-base font-bold text-zinc-950 dark:text-white">
                Confirm Manual Payout ({formatMoney(payingTarget.amount)})
              </h3>
              <p className="text-xs text-zinc-600 dark:text-zinc-400">
                Sending to {payingTarget.method.toUpperCase()}: {payingTarget.account_title} (
                {payingTarget.account_number_or_address}). Confirming will deduct {formatMoney(payingTarget.amount)}{' '}
                from the customer wallet.
              </p>
              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                  Payout Transaction Reference (required)
                </label>
                <input
                  type="text"
                  required
                  value={paymentReference}
                  onChange={(e) => setPaymentReference(e.target.value)}
                  placeholder="e.g. TXN-8820193"
                  className={`${inputCls} font-mono-tabular`}
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPayingTarget(null)}
                  className="rounded-lg border border-zinc-300 bg-white px-4 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-emerald-700 px-5 py-2 text-xs font-semibold text-white hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500"
                >
                  Confirm Paid &amp; Deduct
                </button>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>
    </FadeSection>
  );
}

export function AdminPaymentAccountsPanel() {
  const [settings, setSettings] = useState<Record<string, string> | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadSettings = async () => {
    const res = await apiRequest<{ settings: Record<string, string> }>('/api/admin/settings');
    setSettings(res.settings);
  };

  useEffect(() => {
    loadSettings();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    await apiRequest('/api/admin/settings', {
      method: 'PATCH',
      body: JSON.stringify({ settings }),
    });
    setFeedback('Payment account settings saved.');
  };

  const handleQrUpload = async (method: 'easypaisa' | 'jazzcash', file: File) => {
    const fd = new FormData();
    fd.append('qr', file);
    const res = await apiRequest<{ qrUrl: string }>(`/api/admin/settings/qr/${method}`, {
      method: 'POST',
      body: fd,
    });
    setSettings((prev) => (prev ? { ...prev, [`${method}_qr_url`]: res.qrUrl } : prev));
    setFeedback(`Uploaded ${method} QR code.`);
  };

  if (!settings) return <LuxurySkeleton className="h-64" />;

  return (
    <FadeSection className="space-y-6">
      <div>
        <RevealText as="h2" className="font-display text-2xl font-bold tracking-tight text-zinc-950 dark:text-white">
          Payment Account Settings
        </RevealText>
        <RevealText as="p" delay={0.05} className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
          Configure Easypaisa and JazzCash receiving accounts, instructions, and QR codes shown to customers.
        </RevealText>
      </div>

      {feedback && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300">
          {feedback}
        </div>
      )}

      <form onSubmit={handleSave} className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {(['easypaisa', 'jazzcash'] as const).map((method) => (
          <LuxuryCard key={method} className="p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-zinc-100 pb-3 dark:border-zinc-800/80">
              <h3 className="font-display text-base font-bold capitalize text-zinc-950 dark:text-white">
                {method === 'easypaisa' ? 'Easypaisa Account' : 'JazzCash Account'}
              </h3>
              <label className="flex items-center gap-2 text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                <input
                  type="checkbox"
                  checked={settings[`${method}_enabled`] === '1'}
                  onChange={(e) =>
                    setSettings({ ...settings, [`${method}_enabled`]: e.target.checked ? '1' : '0' })
                  }
                  className="accent-zinc-950 dark:accent-white"
                />
                Enabled
              </label>
            </div>
            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                Account Holder Name
              </label>
              <input
                type="text"
                value={settings[`${method}_account_name`] || ''}
                onChange={(e) => setSettings({ ...settings, [`${method}_account_name`]: e.target.value })}
                className={inputCls}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                Account / Mobile Number
              </label>
              <input
                type="text"
                value={settings[`${method}_account_number`] || ''}
                onChange={(e) => setSettings({ ...settings, [`${method}_account_number`]: e.target.value })}
                className={`${inputCls} font-mono-tabular`}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                Customer Instructions
              </label>
              <textarea
                rows={3}
                value={settings[`${method}_instructions`] || ''}
                onChange={(e) => setSettings({ ...settings, [`${method}_instructions`]: e.target.value })}
                className={inputCls}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">QR Code Image</label>
              <div className="mt-1.5 flex items-center gap-4">
                {settings[`${method}_qr_url`] && (
                  <img
                    src={settings[`${method}_qr_url`]}
                    alt={`${method} QR`}
                    className="h-20 w-20 rounded border border-zinc-200 bg-white object-contain p-1 dark:border-zinc-800"
                  />
                )}
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-zinc-300 bg-white px-3 py-2 text-xs font-semibold text-zinc-700 transition-colors hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800">
                  <Upload className="h-3.5 w-3.5" />
                  <span>Upload QR Image</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="sr-only"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleQrUpload(method, f);
                    }}
                  />
                </label>
              </div>
            </div>
          </LuxuryCard>
        ))}

        <div className="lg:col-span-2">
          <button
            type="submit"
            className="rounded-lg bg-zinc-950 px-6 py-2.5 text-sm font-semibold text-white transition-all hover:bg-zinc-800 active:scale-[0.99] dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
          >
            Save Payment Accounts
          </button>
        </div>
      </form>
    </FadeSection>
  );
}

export function AdminLogsPanel() {
  const [logs, setLogs] = useState<any[]>([]);
  useEffect(() => {
    apiRequest<{ logs: any[] }>('/api/admin/logs').then((res) => setLogs(res.logs || []));
  }, []);

  return (
    <FadeSection className="space-y-6">
      <div>
        <RevealText as="h2" className="font-display text-2xl font-bold tracking-tight text-zinc-950 dark:text-white">
          Activity Logs
        </RevealText>
        <RevealText as="p" delay={0.05} className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
          Audit trail of all administrative reviews, edits, and adjustments.
        </RevealText>
      </div>
      <LuxuryCard className="overflow-x-auto">
        {!logs.length ? (
          <div className="px-6 py-10 text-center text-sm text-zinc-500 dark:text-zinc-400">
            No admin activity logged yet.
          </div>
        ) : (
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-zinc-200 text-xs font-semibold text-zinc-500 dark:border-zinc-800/90 dark:text-zinc-400">
                <th className="px-6 py-3">Timestamp</th>
                <th className="px-6 py-3">Administrator</th>
                <th className="px-6 py-3">Action</th>
                <th className="px-6 py-3">Target</th>
                <th className="px-6 py-3">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
              {logs.map((l) => (
                <tr key={l.id} className="hover:bg-zinc-50 dark:hover:bg-zinc-900/50 transition-colors">
                  <td className="px-6 py-3 font-mono-tabular text-xs text-zinc-600 dark:text-zinc-400">
                    {formatDateTime(l.created_at)}
                  </td>
                  <td className="px-6 py-3 text-xs font-medium text-zinc-950 dark:text-zinc-100">
                    {l.admin_name || 'System'}
                  </td>
                  <td className="px-6 py-3 font-mono-tabular text-xs text-zinc-800 dark:text-zinc-200">{l.action}</td>
                  <td className="px-6 py-3 text-xs text-zinc-600 dark:text-zinc-400">
                    {l.target_type} {l.target_id ? `#${l.target_id}` : ''}
                  </td>
                  <td className="px-6 py-3 font-mono-tabular text-xs text-zinc-500 dark:text-zinc-400 max-w-md truncate">
                    {l.details_json}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </LuxuryCard>
    </FadeSection>
  );
}

export function AdminPlatformSettingsPanel() {
  const [settings, setSettings] = useState<Record<string, string> | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    apiRequest<{ settings: Record<string, string> }>('/api/admin/settings').then((res) =>
      setSettings(res.settings)
    );
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    await apiRequest('/api/admin/settings', {
      method: 'PATCH',
      body: JSON.stringify({ settings }),
    });
    setFeedback('Platform settings updated.');
  };

  if (!settings) return <LuxurySkeleton className="h-64" />;

  return (
    <FadeSection className="max-w-3xl space-y-6">
      <div>
        <RevealText as="h2" className="font-display text-2xl font-bold tracking-tight text-zinc-950 dark:text-white">
          Platform Settings
        </RevealText>
        <RevealText as="p" delay={0.05} className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
          Control global referral &amp; reward switches, financial limits, points conversion, and public copy.
        </RevealText>
      </div>

      {feedback && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300">
          {feedback}
        </div>
      )}

      <LuxuryCard className="p-6">
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">Platform Name</label>
              <input
                type="text"
                value={settings.platform_name || ''}
                onChange={(e) => setSettings({ ...settings, platform_name: e.target.value })}
                className={inputCls}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">Support Email</label>
              <input
                type="email"
                value={settings.support_email || ''}
                onChange={(e) => setSettings({ ...settings, support_email: e.target.value })}
                className={inputCls}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                Points per $1.00 USD
              </label>
              <input
                type="number"
                value={settings.points_per_dollar || '100'}
                onChange={(e) => setSettings({ ...settings, points_per_dollar: e.target.value })}
                className={`${inputCls} font-mono-tabular`}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">Min Deposit ($)</label>
              <input
                type="number"
                step="0.01"
                value={settings.min_deposit_amount || '10'}
                onChange={(e) => setSettings({ ...settings, min_deposit_amount: e.target.value })}
                className={`${inputCls} font-mono-tabular`}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">Min Withdrawal ($)</label>
              <input
                type="number"
                step="0.01"
                value={settings.min_withdrawal_amount || '5'}
                onChange={(e) => setSettings({ ...settings, min_withdrawal_amount: e.target.value })}
                className={`${inputCls} font-mono-tabular`}
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-6 pt-2">
            <label className="flex items-center gap-2 text-xs font-semibold text-zinc-800 dark:text-zinc-200">
              <input
                type="checkbox"
                checked={settings.referral_program_active === '1'}
                onChange={(e) =>
                  setSettings({ ...settings, referral_program_active: e.target.checked ? '1' : '0' })
                }
                className="accent-zinc-950 dark:accent-white"
              />
              Referral Program Active
            </label>
            <label className="flex items-center gap-2 text-xs font-semibold text-zinc-800 dark:text-zinc-200">
              <input
                type="checkbox"
                checked={settings.daily_rewards_global_active === '1'}
                onChange={(e) =>
                  setSettings({ ...settings, daily_rewards_global_active: e.target.checked ? '1' : '0' })
                }
                className="accent-zinc-950 dark:accent-white"
              />
              Daily Rewards Program Active
            </label>
          </div>

          <div>
            <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
              Public Company Introduction
            </label>
            <textarea
              rows={3}
              value={settings.company_intro || ''}
              onChange={(e) => setSettings({ ...settings, company_intro: e.target.value })}
              className={inputCls}
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
              Membership Terms &amp; Disclosures
            </label>
            <textarea
              rows={4}
              value={settings.membership_terms || ''}
              onChange={(e) => setSettings({ ...settings, membership_terms: e.target.value })}
              className={inputCls}
            />
          </div>

          <button
            type="submit"
            className="rounded-lg bg-zinc-950 px-6 py-2.5 text-sm font-semibold text-white transition-all hover:bg-zinc-800 active:scale-[0.99] dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
          >
            Save Platform Settings
          </button>
        </form>
      </LuxuryCard>
    </FadeSection>
  );
}
