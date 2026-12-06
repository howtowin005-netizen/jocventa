import React, { useEffect, useState } from 'react';
import { ArrowRightLeft, Plus, Trash2, Upload } from 'lucide-react';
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

export function WalletPanel({
  onBalanceUpdated,
  onNavigate,
}: {
  onBalanceUpdated: () => void;
  onNavigate: (tab: 'deposits' | 'withdrawals' | 'transactions') => void;
}) {
  const [wallet, setWallet] = useState<any>(null);
  const [pointsInput, setPointsInput] = useState('');
  const [converting, setConverting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const loadWallet = async () => {
    const res = await apiRequest('/api/customer/wallet');
    setWallet(res);
  };

  useEffect(() => {
    loadWallet();
  }, []);

  const handleConvert = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setConverting(true);
    try {
      const res = await apiRequest<{ pointsConverted: number; usdCredit: number }>(
        '/api/customer/wallet/convert-points',
        {
          method: 'POST',
          body: JSON.stringify({ points: Number(pointsInput) }),
        }
      );
      setPointsInput('');
      setFeedback({
        type: 'success',
        text: `Converted ${res.pointsConverted} points into ${formatMoney(res.usdCredit)} wallet balance.`,
      });
      await loadWallet();
      onBalanceUpdated();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Conversion failed.' });
    } finally {
      setConverting(false);
    }
  };

  if (!wallet) return <LuxurySkeleton className="h-64" />;

  return (
    <FadeSection className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <RevealText as="h2" className="font-display text-2xl font-bold text-zinc-950 dark:text-white">
            Wallet &amp; Points
          </RevealText>
          <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
            Unified wallet ledger separating verified balance, pending task rewards, and reserved withdrawals.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate('deposits')}
            className="rounded-lg border border-zinc-300 bg-white px-4 py-2 text-xs font-semibold text-zinc-900 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800"
          >
            Deposit Funds
          </button>
          <button
            type="button"
            onClick={() => onNavigate('withdrawals')}
            className="rounded-lg bg-zinc-950 px-4 py-2 text-xs font-semibold text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
          >
            Request Withdrawal
          </button>
        </div>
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

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <LuxuryCard className="p-5">
          <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Wallet Balance</p>
          <p className="mt-1.5 text-2xl font-bold text-zinc-950 dark:text-white">
            <AnimatedNumber value={wallet.walletBalance} prefix="$" />
          </p>
        </LuxuryCard>
        <LuxuryCard className="p-5">
          <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Available to Withdraw</p>
          <p className="mt-1.5 text-2xl font-bold text-emerald-700 dark:text-emerald-400">
            <AnimatedNumber value={wallet.availableToWithdraw} prefix="$" />
          </p>
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
            Reserved pending: {formatMoney(wallet.reservedWithdrawals)}
          </p>
        </LuxuryCard>
        <LuxuryCard className="p-5">
          <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Pending Task Rewards</p>
          <p className="mt-1.5 text-2xl font-bold text-amber-700 dark:text-amber-400">
            <AnimatedNumber value={wallet.pendingRewardBalance} prefix="$" />
          </p>
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">Credited upon verification</p>
        </LuxuryCard>
        <LuxuryCard className="p-5">
          <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Points Balance</p>
          <p className="mt-1.5 text-2xl font-bold text-zinc-950 dark:text-white">
            <AnimatedNumber value={wallet.pointsBalance} decimals={0} suffix=" pts" />
          </p>
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">{wallet.pointsPerDollar} pts = $1.00 USD</p>
        </LuxuryCard>
      </div>

      <LuxuryCard className="p-6">
        <h3 className="font-display text-base font-bold text-zinc-950 dark:text-white">
          Convert Task Points to Wallet USD
        </h3>
        <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
          Current rate: {wallet.pointsPerDollar} points = $1.00 USD.
        </p>
        <form onSubmit={handleConvert} className="mt-4 flex flex-wrap items-center gap-3">
          <input
            type="number"
            min={1}
            max={wallet.pointsBalance}
            value={pointsInput}
            onChange={(e) => setPointsInput(e.target.value)}
            placeholder="Points to convert"
            className="w-52 rounded-lg border border-zinc-300 bg-white px-3.5 py-2 font-mono-tabular text-sm text-zinc-950 focus:border-zinc-950 focus:outline-none dark:border-zinc-800 dark:bg-[#050506] dark:text-white dark:focus:border-white"
          />
          <button
            type="button"
            onClick={() => setPointsInput(String(wallet.pointsBalance))}
            className="rounded-lg border border-zinc-300 px-3 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            Use All ({wallet.pointsBalance})
          </button>
          <button
            type="submit"
            disabled={converting || wallet.pointsBalance <= 0}
            className="inline-flex items-center gap-2 rounded-lg bg-zinc-950 px-4 py-2 text-xs font-semibold text-white hover:bg-zinc-800 disabled:opacity-50 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
          >
            <ArrowRightLeft className="h-3.5 w-3.5" />
            <span>{converting ? 'Converting...' : 'Convert to USD'}</span>
          </button>
        </form>
      </LuxuryCard>
    </FadeSection>
  );
}

export function DepositsPanel() {
  const [data, setData] = useState<any>(null);
  const [method, setMethod] = useState<'easypaisa' | 'jazzcash'>('easypaisa');
  const [amount, setAmount] = useState('');
  const [transactionRef, setTransactionRef] = useState('');
  const [screenshot, setScreenshot] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const loadDeposits = async () => {
    const res = await apiRequest('/api/customer/deposits');
    setData(res);
  };

  useEffect(() => {
    loadDeposits();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append('method', method);
      fd.append('amount', amount);
      fd.append('transactionRef', transactionRef);
      if (screenshot) fd.append('screenshot', screenshot);

      const res = await apiRequest<{ message: string }>('/api/customer/deposits', {
        method: 'POST',
        body: fd,
      });
      setAmount('');
      setTransactionRef('');
      setScreenshot(null);
      setFeedback({ type: 'success', text: res.message });
      await loadDeposits();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Deposit submission failed.' });
    } finally {
      setSubmitting(false);
    }
  };

  if (!data) return <LuxurySkeleton className="h-64" />;

  const activeAccount = data.paymentAccounts?.[method];

  return (
    <FadeSection className="space-y-6">
      <div>
        <RevealText as="h2" className="font-display text-2xl font-bold text-zinc-950 dark:text-white">
          Deposits
        </RevealText>
        <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
          Submit deposits via Easypaisa or JazzCash. Deposits credit strictly after administrator verification.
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
        <LuxuryCard className="p-6 lg:col-span-5">
          <h3 className="font-display text-base font-bold text-zinc-950 dark:text-white">
            1. Merchant Payment Details
          </h3>
          <div className="mt-4 flex gap-2">
            {(['easypaisa', 'jazzcash'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMethod(m)}
                className={`flex-1 rounded-lg border px-3 py-2 text-xs font-semibold capitalize transition-colors ${
                  method === m
                    ? 'border-zinc-950 bg-zinc-950 text-white dark:border-white dark:bg-white dark:text-zinc-950'
                    : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800'
                }`}
              >
                {m === 'easypaisa' ? 'Easypaisa' : 'JazzCash'}
              </button>
            ))}
          </div>

          {activeAccount && (
            <div className="mt-5 space-y-3 rounded-lg border border-zinc-200 bg-[#FAFAFA] p-4 text-sm dark:border-zinc-800 dark:bg-[#050506]">
              {!activeAccount.enabled && (
                <p className="text-xs font-semibold text-rose-700 dark:text-rose-400">
                  This method is currently paused.
                </p>
              )}
              <div>
                <span className="text-xs text-zinc-500 dark:text-zinc-400">Account Holder Name</span>
                <p className="font-semibold text-zinc-950 dark:text-white">{activeAccount.accountName || '—'}</p>
              </div>
              <div>
                <span className="text-xs text-zinc-500 dark:text-zinc-400">Mobile / Account Number</span>
                <p className="font-mono-tabular font-bold text-zinc-950 dark:text-white">
                  {activeAccount.accountNumber || '—'}
                </p>
              </div>
              <div>
                <span className="text-xs text-zinc-500 dark:text-zinc-400">Payment Instructions</span>
                <p className="mt-0.5 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
                  {activeAccount.instructions}
                </p>
              </div>
              {activeAccount.qrUrl && (
                <div>
                  <span className="text-xs text-zinc-500 dark:text-zinc-400">Payment QR Code</span>
                  <img
                    src={activeAccount.qrUrl}
                    alt={`${activeAccount.label} QR`}
                    className="mt-1.5 h-36 w-36 rounded-lg border border-zinc-200 bg-white object-contain p-1 dark:border-zinc-800"
                  />
                </div>
              )}
            </div>
          )}
        </LuxuryCard>

        <LuxuryCard className="p-6 lg:col-span-7">
          <form onSubmit={handleSubmit} className="space-y-4">
            <h3 className="font-display text-base font-bold text-zinc-950 dark:text-white">
              2. Submit Deposit Proof
            </h3>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                  Deposit Amount (Min {formatMoney(data.minDepositAmount)})
                </label>
                <input
                  type="number"
                  step="0.01"
                  min={data.minDepositAmount}
                  required
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="25.00"
                  className="mt-1.5 w-full rounded-lg border border-zinc-300 bg-white px-3.5 py-2.5 font-mono-tabular text-sm text-zinc-950 focus:border-zinc-950 focus:outline-none dark:border-zinc-800 dark:bg-[#050506] dark:text-white dark:focus:border-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                  Transaction Reference / TID
                </label>
                <input
                  type="text"
                  required
                  value={transactionRef}
                  onChange={(e) => setTransactionRef(e.target.value)}
                  placeholder="e.g. EP-94820183"
                  className="mt-1.5 w-full rounded-lg border border-zinc-300 bg-white px-3.5 py-2.5 font-mono-tabular text-sm text-zinc-950 focus:border-zinc-950 focus:outline-none dark:border-zinc-800 dark:bg-[#050506] dark:text-white dark:focus:border-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                Payment Screenshot
              </label>
              <label className="mt-1.5 flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-zinc-300 bg-zinc-50 px-4 py-5 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900/50 dark:text-zinc-300 dark:hover:bg-zinc-900">
                <Upload className="h-4 w-4" />
                <span>{screenshot ? screenshot.name : 'Upload receipt screenshot (PNG, JPG, WEBP)'}</span>
                <input
                  type="file"
                  required
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  className="sr-only"
                  onChange={(e) => setScreenshot(e.target.files?.[0] || null)}
                />
              </label>
            </div>

            <button
              type="submit"
              disabled={submitting || !activeAccount?.enabled}
              className="rounded-lg bg-zinc-950 px-5 py-2.5 text-sm font-semibold text-white hover:bg-zinc-800 disabled:opacity-50 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
            >
              {submitting ? 'Submitting...' : 'Submit Deposit for Review'}
            </button>
          </form>
        </LuxuryCard>
      </div>

      <LuxuryCard>
        <div className="border-b border-zinc-200 px-6 py-4 dark:border-zinc-800">
          <h3 className="font-display text-base font-bold text-zinc-950 dark:text-white">Deposit History</h3>
        </div>
        {!data.deposits.length ? (
          <div className="px-6 py-8 text-center text-sm text-zinc-500 dark:text-zinc-400">
            No deposits submitted yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-zinc-200 text-xs font-semibold text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
                  <th className="px-6 py-3">Date</th>
                  <th className="px-6 py-3">Method</th>
                  <th className="px-6 py-3">Reference</th>
                  <th className="px-6 py-3 text-right">Amount</th>
                  <th className="px-6 py-3">Status</th>
                  <th className="px-6 py-3">Admin Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                {data.deposits.map((d: any) => (
                  <tr key={d.id} className="hover:bg-zinc-50 dark:hover:bg-zinc-900/50">
                    <td className="px-6 py-3 font-mono-tabular text-xs text-zinc-600 dark:text-zinc-400">
                      {formatDateTime(d.created_at)}
                    </td>
                    <td className="px-6 py-3 font-medium capitalize text-zinc-950 dark:text-white">{d.method}</td>
                    <td className="px-6 py-3 font-mono-tabular text-xs text-zinc-700 dark:text-zinc-300">
                      {d.transaction_ref}
                    </td>
                    <td className="px-6 py-3 text-right font-mono-tabular font-semibold text-zinc-950 dark:text-white">
                      {formatMoney(d.amount)}
                    </td>
                    <td className="px-6 py-3">
                      <StatusText status={d.status} />
                    </td>
                    <td className="px-6 py-3 text-xs text-zinc-600 dark:text-zinc-400">{d.admin_notes || '—'}</td>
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

export function WithdrawalsPanel({ onBalanceUpdated }: { onBalanceUpdated: () => void }) {
  const [data, setData] = useState<any>(null);
  const [method, setMethod] = useState<'easypaisa' | 'jazzcash' | 'binance'>('easypaisa');
  const [selectedAccountId, setSelectedAccountId] = useState<string>('');
  const [accountTitle, setAccountTitle] = useState('');
  const [accountAddress, setAccountAddress] = useState('');
  const [amount, setAmount] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [showAddAcc, setShowAddAcc] = useState(false);
  const [newAccMethod, setNewAccMethod] = useState<'easypaisa' | 'jazzcash' | 'binance'>('easypaisa');
  const [newAccTitle, setNewAccTitle] = useState('');
  const [newAccAddress, setNewAccAddress] = useState('');
  const [newAccDetails, setNewAccDetails] = useState('');

  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const loadData = async () => {
    const res = await apiRequest('/api/customer/withdrawals');
    setData(res);
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleRequestWithdrawal = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setSubmitting(true);
    try {
      const res = await apiRequest<{ message: string }>('/api/customer/withdrawals', {
        method: 'POST',
        body: JSON.stringify({
          method,
          amount: Number(amount),
          withdrawalAccountId: selectedAccountId ? Number(selectedAccountId) : null,
          accountTitle,
          accountNumberOrAddress: accountAddress,
        }),
      });
      setAmount('');
      setFeedback({ type: 'success', text: res.message });
      await loadData();
      onBalanceUpdated();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Withdrawal request failed.' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      await apiRequest('/api/customer/withdrawal-accounts', {
        method: 'POST',
        body: JSON.stringify({
          method: newAccMethod,
          accountTitle: newAccTitle,
          accountNumberOrAddress: newAccAddress,
          networkOrDetails: newAccDetails,
        }),
      });
      setNewAccTitle('');
      setNewAccAddress('');
      setNewAccDetails('');
      setShowAddAcc(false);
      await loadData();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Could not save account.' });
    }
  };

  const handleDeleteAccount = async (id: number) => {
    await apiRequest(`/api/customer/withdrawal-accounts/${id}`, { method: 'DELETE' });
    if (selectedAccountId === String(id)) setSelectedAccountId('');
    await loadData();
  };

  if (!data) return <LuxurySkeleton className="h-64" />;

  return (
    <FadeSection className="space-y-6">
      <div>
        <RevealText as="h2" className="font-display text-2xl font-bold text-zinc-950 dark:text-white">
          Withdrawals
        </RevealText>
        <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
          Withdraw via Easypaisa, JazzCash, or Binance. Wallet balance stays intact while pending and deducts only upon confirmed payout.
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

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <LuxuryCard className="p-5">
          <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Current Wallet Balance</p>
          <p className="mt-1 font-mono-tabular text-2xl font-bold text-zinc-950 dark:text-white">
            {formatMoney(data.walletBalance)}
          </p>
        </LuxuryCard>
        <LuxuryCard className="p-5">
          <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
            Held by Pending / Unpaid Requests
          </p>
          <p className="mt-1 font-mono-tabular text-2xl font-bold text-amber-700 dark:text-amber-400">
            {formatMoney(data.reservedWithdrawals)}
          </p>
        </LuxuryCard>
        <LuxuryCard className="p-5">
          <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Available to Withdraw</p>
          <p className="mt-1 font-mono-tabular text-2xl font-bold text-emerald-700 dark:text-emerald-400">
            {formatMoney(data.availableToWithdraw)}
          </p>
        </LuxuryCard>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <LuxuryCard className="p-6 lg:col-span-7">
          <form onSubmit={handleRequestWithdrawal} className="space-y-4">
            <h3 className="font-display text-base font-bold text-zinc-950 dark:text-white">Request Payout</h3>

            <div className="flex gap-2">
              {(['easypaisa', 'jazzcash', 'binance'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => {
                    setMethod(m);
                    setSelectedAccountId('');
                  }}
                  className={`flex-1 rounded-lg border px-3 py-2 text-xs font-semibold capitalize transition-colors ${
                    method === m
                      ? 'border-zinc-950 bg-zinc-950 text-white dark:border-white dark:bg-white dark:text-zinc-950'
                      : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800'
                  }`}
                >
                  {m === 'binance' ? 'Binance' : m === 'easypaisa' ? 'Easypaisa' : 'JazzCash'}
                </button>
              ))}
            </div>

            {data.accounts.filter((a: any) => a.method === method).length > 0 && (
              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                  Saved Payout Account (optional)
                </label>
                <select
                  value={selectedAccountId}
                  onChange={(e) => setSelectedAccountId(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2.5 text-sm text-zinc-950 focus:border-zinc-950 focus:outline-none dark:border-zinc-800 dark:bg-[#050506] dark:text-white dark:focus:border-white"
                >
                  <option value="">Enter details manually</option>
                  {data.accounts
                    .filter((a: any) => a.method === method)
                    .map((a: any) => (
                      <option key={a.id} value={a.id}>
                        {a.account_title} — {a.account_number_or_address}
                      </option>
                    ))}
                </select>
              </div>
            )}

            {!selectedAccountId && (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                    {method === 'binance' ? 'Account / Holder Label' : 'Account Title'}
                  </label>
                  <input
                    type="text"
                    required
                    value={accountTitle}
                    onChange={(e) => setAccountTitle(e.target.value)}
                    placeholder="Account holder name"
                    className="mt-1.5 w-full rounded-lg border border-zinc-300 bg-white px-3.5 py-2.5 text-sm text-zinc-950 focus:border-zinc-950 focus:outline-none dark:border-zinc-800 dark:bg-[#050506] dark:text-white dark:focus:border-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                    {method === 'binance' ? 'Binance UID / TRC20 Address' : 'Mobile Account Number'}
                  </label>
                  <input
                    type="text"
                    required
                    value={accountAddress}
                    onChange={(e) => setAccountAddress(e.target.value)}
                    placeholder={method === 'binance' ? 'Binance ID or USDT address' : '03XX-XXXXXXX'}
                    className="mt-1.5 w-full rounded-lg border border-zinc-300 bg-white px-3.5 py-2.5 font-mono-tabular text-sm text-zinc-950 focus:border-zinc-950 focus:outline-none dark:border-zinc-800 dark:bg-[#050506] dark:text-white dark:focus:border-white"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                Withdrawal Amount (Min {formatMoney(data.minWithdrawalAmount)})
              </label>
              <input
                type="number"
                step="0.01"
                min={data.minWithdrawalAmount}
                max={data.availableToWithdraw}
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="10.00"
                className="mt-1.5 w-full rounded-lg border border-zinc-300 bg-white px-3.5 py-2.5 font-mono-tabular text-sm text-zinc-950 focus:border-zinc-950 focus:outline-none dark:border-zinc-800 dark:bg-[#050506] dark:text-white dark:focus:border-white"
              />
            </div>

            <button
              type="submit"
              disabled={submitting || data.availableToWithdraw < data.minWithdrawalAmount}
              className="rounded-lg bg-zinc-950 px-5 py-2.5 text-sm font-semibold text-white hover:bg-zinc-800 disabled:opacity-50 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
            >
              {submitting ? 'Submitting Request...' : 'Submit Withdrawal Request'}
            </button>
          </form>
        </LuxuryCard>

        <LuxuryCard className="p-6 lg:col-span-5">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-bold text-zinc-950 dark:text-white">
              Saved Payout Accounts
            </h3>
            <button
              type="button"
              onClick={() => setShowAddAcc((v) => !v)}
              className="inline-flex items-center gap-1 rounded-lg border border-zinc-300 px-3 py-1.5 text-xs font-semibold text-zinc-800 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add</span>
            </button>
          </div>

          {showAddAcc && (
            <form
              onSubmit={handleSaveAccount}
              className="mt-4 space-y-3 rounded-lg border border-zinc-200 bg-[#FAFAFA] p-4 dark:border-zinc-800 dark:bg-[#050506]"
            >
              <select
                value={newAccMethod}
                onChange={(e) => setNewAccMethod(e.target.value as any)}
                className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-xs text-zinc-950 dark:border-zinc-800 dark:bg-zinc-900 dark:text-white"
              >
                <option value="easypaisa">Easypaisa</option>
                <option value="jazzcash">JazzCash</option>
                <option value="binance">Binance</option>
              </select>
              <input
                type="text"
                required
                placeholder="Account title"
                value={newAccTitle}
                onChange={(e) => setNewAccTitle(e.target.value)}
                className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-xs text-zinc-950 dark:border-zinc-800 dark:bg-zinc-900 dark:text-white"
              />
              <input
                type="text"
                required
                placeholder="Number or Binance UID / wallet"
                value={newAccAddress}
                onChange={(e) => setNewAccAddress(e.target.value)}
                className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 font-mono-tabular text-xs text-zinc-950 dark:border-zinc-800 dark:bg-zinc-900 dark:text-white"
              />
              <input
                type="text"
                placeholder="Network / notes (optional)"
                value={newAccDetails}
                onChange={(e) => setNewAccDetails(e.target.value)}
                className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-xs text-zinc-950 dark:border-zinc-800 dark:bg-zinc-900 dark:text-white"
              />
              <button
                type="submit"
                className="w-full rounded-lg bg-zinc-950 px-3 py-2 text-xs font-semibold text-white dark:bg-white dark:text-zinc-950"
              >
                Save Account
              </button>
            </form>
          )}

          <div className="mt-4 space-y-2.5">
            {data.accounts.length === 0 ? (
              <p className="text-xs text-zinc-500 dark:text-zinc-400">No saved payout accounts yet.</p>
            ) : (
              data.accounts.map((acc: any) => (
                <div
                  key={acc.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-zinc-200 p-3 text-xs dark:border-zinc-800"
                >
                  <div className="min-w-0">
                    <p className="font-semibold capitalize text-zinc-950 dark:text-white">
                      {acc.method} · {acc.account_title}
                    </p>
                    <p className="mt-0.5 truncate font-mono-tabular text-zinc-600 dark:text-zinc-400">
                      {acc.account_number_or_address}
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-label="Delete saved payout account"
                    onClick={() => handleDeleteAccount(acc.id)}
                    className="rounded p-1.5 text-zinc-400 hover:bg-rose-50 hover:text-rose-700 dark:hover:bg-rose-950/40 dark:hover:text-rose-400"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))
            )}
          </div>
        </LuxuryCard>
      </div>

      <LuxuryCard>
        <div className="border-b border-zinc-200 px-6 py-4 dark:border-zinc-800">
          <h3 className="font-display text-base font-bold text-zinc-950 dark:text-white">Withdrawal History</h3>
        </div>
        {!data.withdrawals.length ? (
          <div className="px-6 py-8 text-center text-sm text-zinc-500 dark:text-zinc-400">
            No withdrawal requests yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-zinc-200 text-xs font-semibold text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
                  <th className="px-6 py-3">Date</th>
                  <th className="px-6 py-3">Method</th>
                  <th className="px-6 py-3">Destination</th>
                  <th className="px-6 py-3 text-right">Amount</th>
                  <th className="px-6 py-3">Status</th>
                  <th className="px-6 py-3">Payout Ref / Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                {data.withdrawals.map((w: any) => (
                  <tr key={w.id} className="hover:bg-zinc-50 dark:hover:bg-zinc-900/50">
                    <td className="px-6 py-3 font-mono-tabular text-xs text-zinc-600 dark:text-zinc-400">
                      {formatDateTime(w.created_at)}
                    </td>
                    <td className="px-6 py-3 font-medium capitalize text-zinc-950 dark:text-white">{w.method}</td>
                    <td className="px-6 py-3 text-xs text-zinc-700 dark:text-zinc-300">
                      {w.account_title} ({w.account_number_or_address})
                    </td>
                    <td className="px-6 py-3 text-right font-mono-tabular font-semibold text-zinc-950 dark:text-white">
                      {formatMoney(w.amount)}
                    </td>
                    <td className="px-6 py-3">
                      <StatusText status={w.status} />
                    </td>
                    <td className="px-6 py-3 font-mono-tabular text-xs text-zinc-600 dark:text-zinc-400">
                      {w.payment_reference || w.admin_notes || '—'}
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

export function TransactionsPanel() {
  const [txs, setTxs] = useState<any[]>([]);
  const [filterType, setFilterType] = useState('all');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiRequest<{ transactions: any[] }>('/api/customer/wallet')
      .then((res) => setTxs(res.transactions || []))
      .finally(() => setLoading(false));
  }, []);

  const filtered = filterType === 'all' ? txs : txs.filter((t) => t.type === filterType);

  return (
    <FadeSection className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <RevealText as="h2" className="font-display text-2xl font-bold text-zinc-950 dark:text-white">
            Transaction History
          </RevealText>
          <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
            Immutable ledger of every credit and debit on your account.
          </p>
        </div>

        <select
          value={filterType}
          onChange={(e) => setFilterType(e.target.value)}
          className="rounded-lg border border-zinc-300 bg-white px-3.5 py-2 text-xs font-semibold text-zinc-800 dark:border-zinc-800 dark:bg-[#0C0C0E] dark:text-zinc-200"
        >
          <option value="all">All Transaction Types</option>
          <option value="deposit_credit">Deposits</option>
          <option value="withdrawal_debit">Withdrawals</option>
          <option value="membership_purchase">Memberships</option>
          <option value="daily_reward">Daily Rewards</option>
          <option value="task_reward">Task Rewards</option>
          <option value="referral_commission">Referral Commissions</option>
          <option value="points_conversion">Points Conversions</option>
        </select>
      </div>

      <LuxuryCard>
        {loading ? (
          <LuxurySkeleton className="h-48" />
        ) : filtered.length === 0 ? (
          <div className="px-6 py-10 text-center text-sm text-zinc-500 dark:text-zinc-400">
            No transactions recorded yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-zinc-200 text-xs font-semibold text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
                  <th className="px-6 py-3">Timestamp</th>
                  <th className="px-6 py-3">Type</th>
                  <th className="px-6 py-3">Description</th>
                  <th className="px-6 py-3 text-right">Amount</th>
                  <th className="px-6 py-3 text-right">Points</th>
                  <th className="px-6 py-3 text-right">Balance After</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                {filtered.map((tx) => (
                  <tr key={tx.id} className="hover:bg-zinc-50 dark:hover:bg-zinc-900/50">
                    <td className="px-6 py-3 font-mono-tabular text-xs text-zinc-600 dark:text-zinc-400">
                      {formatDateTime(tx.created_at)}
                    </td>
                    <td className="px-6 py-3 text-xs font-semibold capitalize text-zinc-700 dark:text-zinc-300">
                      {String(tx.type).replace(/_/g, ' ')}
                    </td>
                    <td className="px-6 py-3 text-zinc-800 dark:text-zinc-200">{tx.description}</td>
                    <td
                      className={`px-6 py-3 text-right font-mono-tabular font-semibold ${
                        Number(tx.amount) >= 0
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-rose-700 dark:text-rose-400'
                      }`}
                    >
                      {Number(tx.amount) >= 0 ? '+' : ''}
                      {formatMoney(tx.amount)}
                    </td>
                    <td className="px-6 py-3 text-right font-mono-tabular text-xs text-zinc-700 dark:text-zinc-300">
                      {tx.points_delta ? `${tx.points_delta > 0 ? '+' : ''}${tx.points_delta}` : '—'}
                    </td>
                    <td className="px-6 py-3 text-right font-mono-tabular text-zinc-950 dark:text-white">
                      {formatMoney(tx.balance_after)}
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
