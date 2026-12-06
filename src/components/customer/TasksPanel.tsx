import React, { useEffect, useState } from 'react';
import { CheckCircle2, ExternalLink, Search, Upload, X } from 'lucide-react';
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
import type { TaskCategory, TaskItem } from '../../types';

export function TasksPanel({
  onBalanceUpdated,
  onGoMemberships,
}: {
  onBalanceUpdated: () => void;
  onGoMemberships: () => void;
}) {
  const [viewTab, setViewTab] = useState<'browse' | 'submissions'>('browse');
  const [categories, setCategories] = useState<TaskCategory[]>([]);
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [submissions, setSubmissions] = useState<any[]>([]);
  const [dailyProgress, setDailyProgress] = useState({ usedToday: 0, dailyLimit: 0, hasTaskAccess: false });

  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);

  const [activeTask, setActiveTask] = useState<TaskItem | null>(null);
  const [proofText, setProofText] = useState('');
  const [submissionNotes, setSubmissionNotes] = useState('');
  const [externalReference, setExternalReference] = useState('');
  const [screenshotFile, setScreenshotFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const loadTasks = async (categorySlug = selectedCategory, search = searchQuery) => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (categorySlug && categorySlug !== 'all') params.set('category', categorySlug);
      if (search.trim()) params.set('search', search.trim());

      const [tasksRes, subsRes] = await Promise.all([
        apiRequest<{ categories: TaskCategory[]; tasks: TaskItem[]; dailyProgress: any }>(
          `/api/customer/tasks?${params.toString()}`
        ),
        apiRequest<{ submissions: any[] }>('/api/customer/submissions'),
      ]);

      setCategories(tasksRes.categories);
      setTasks(tasksRes.tasks);
      setDailyProgress(tasksRes.dailyProgress);
      setSubmissions(subsRes.submissions);
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Unable to load tasks.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTasks();
  }, [selectedCategory]);

  const handleOpenTask = async (task: TaskItem) => {
    setActiveTask(task);
    setProofText('');
    setSubmissionNotes('');
    setExternalReference('');
    setScreenshotFile(null);
    setFeedback(null);

    if (task.canParticipate && task.userSubmissionStatus === 'available') {
      try {
        await apiRequest(`/api/customer/tasks/${task.id}/start`, { method: 'POST' });
        await loadTasks();
      } catch {
        // ignore if already started
      }
    }
  };

  const handleSubmitProof = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTask) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      const formData = new FormData();
      formData.append('proofText', proofText);
      formData.append('submissionNotes', submissionNotes);
      formData.append('externalReference', externalReference);
      if (screenshotFile) {
        formData.append('screenshot', screenshotFile);
      }

      await apiRequest(`/api/customer/tasks/${activeTask.id}/submit`, {
        method: 'POST',
        body: formData,
      });

      setActiveTask(null);
      setFeedback({
        type: 'success',
        text: `Submission received for "${activeTask.title}". Pending reward will credit after verification.`,
      });
      await loadTasks();
      onBalanceUpdated();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Submission failed.' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <FadeSection className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <RevealText as="h2" className="font-display text-2xl font-bold text-zinc-950 dark:text-white">
            Tasks &amp; Campaigns
          </RevealText>
          <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
            Browse verified campaigns across all categories. Rewards credit strictly upon verification.
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-lg bg-zinc-200/70 p-1 dark:bg-zinc-900">
          <button
            type="button"
            onClick={() => setViewTab('browse')}
            className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              viewTab === 'browse'
                ? 'bg-white text-zinc-950 shadow-sm dark:bg-zinc-800 dark:text-white'
                : 'text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white'
            }`}
          >
            Available Tasks
          </button>
          <button
            type="button"
            onClick={() => setViewTab('submissions')}
            className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              viewTab === 'submissions'
                ? 'bg-white text-zinc-950 shadow-sm dark:bg-zinc-800 dark:text-white'
                : 'text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white'
            }`}
          >
            My Submissions ({submissions.length})
          </button>
        </div>
      </div>

      {!dailyProgress.hasTaskAccess && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
          <span>Activate a membership plan to unlock task participation and daily task quotas.</span>
          <button
            type="button"
            onClick={onGoMemberships}
            className="rounded-lg bg-zinc-950 px-4 py-2 text-xs font-semibold text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200 whitespace-nowrap"
          >
            View Membership Plans
          </button>
        </div>
      )}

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

      {viewTab === 'browse' && (
        <>
          <LuxuryCard className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                loadTasks(selectedCategory, searchQuery);
              }}
              className="flex w-full max-w-md items-center gap-2"
            >
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search tasks by title or category..."
                  className="w-full rounded-lg border border-zinc-300 bg-white py-2 pl-9 pr-3 text-sm text-zinc-950 focus:border-zinc-950 focus:outline-none dark:border-zinc-800 dark:bg-[#050506] dark:text-white dark:focus:border-white"
                />
              </div>
              <button
                type="submit"
                className="rounded-lg border border-zinc-300 bg-white px-3.5 py-2 text-xs font-semibold text-zinc-800 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800 whitespace-nowrap"
              >
                Search
              </button>
            </form>

            {dailyProgress.hasTaskAccess && (
              <div className="text-xs text-zinc-600 dark:text-zinc-400">
                Daily Quota:{' '}
                <span className="font-mono-tabular font-semibold text-zinc-950 dark:text-white">
                  {dailyProgress.usedToday} / {dailyProgress.dailyLimit}
                </span>{' '}
                submitted today
              </div>
            )}
          </LuxuryCard>

          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setSelectedCategory('all')}
              className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                selectedCategory === 'all'
                  ? 'border-zinc-950 bg-zinc-950 text-white dark:border-white dark:bg-white dark:text-zinc-950'
                  : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-[#0C0C0E] dark:text-zinc-300 dark:hover:bg-zinc-900'
              }`}
            >
              All Categories
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategory(cat.slug)}
                className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  selectedCategory === cat.slug
                    ? 'border-zinc-950 bg-zinc-950 text-white dark:border-white dark:bg-white dark:text-zinc-950'
                    : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-[#0C0C0E] dark:text-zinc-300 dark:hover:bg-zinc-900'
                }`}
              >
                {cat.name} ({cat.active_task_count ?? 0})
              </button>
            ))}
          </div>

          {loading ? (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {[1, 2, 3].map((i) => (
                <LuxurySkeleton key={i} className="h-52" />
              ))}
            </div>
          ) : tasks.length === 0 ? (
            <LuxuryCard className="p-10 text-center text-sm text-zinc-500 dark:text-zinc-400">
              No active tasks match your current filter.
            </LuxuryCard>
          ) : (
            <StaggerGrid className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {tasks.map((task) => (
                <StaggerItem key={task.id} className="flex">
                  <LuxuryCard interactive className="flex w-full flex-col justify-between p-5">
                    <div>
                      {task.thumbnail_url && (
                        <div className="mb-3 overflow-hidden rounded-lg border border-zinc-100 bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900">
                          <img
                            src={task.thumbnail_url}
                            alt={task.title}
                            referrerPolicy="no-referrer"
                            className="h-32 w-full object-cover"
                          />
                        </div>
                      )}
                      <div className="flex items-center justify-between gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                        <span className="truncate">{task.category_name}</span>
                        <span className="shrink-0 font-mono-tabular">{task.estimated_minutes} min</span>
                      </div>
                      <h3 className="mt-1.5 font-display text-base font-bold text-zinc-950 dark:text-white">
                        {task.title}
                      </h3>
                      <p className="mt-1.5 line-clamp-2 text-sm text-zinc-600 dark:text-zinc-400">
                        {task.description}
                      </p>
                    </div>

                    <div className="mt-4 border-t border-zinc-100 pt-3.5 dark:border-zinc-800">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-mono-tabular font-semibold text-emerald-700 dark:text-emerald-400">
                          {formatMoney(task.reward_usd)} · {task.reward_points} pts
                        </span>
                        <StatusText status={task.userSubmissionStatus || 'available'} />
                      </div>

                      {task.eligibilityNote && (
                        <p className="mt-2 text-xs text-amber-700 dark:text-amber-400">{task.eligibilityNote}</p>
                      )}

                      <button
                        type="button"
                        onClick={() => handleOpenTask(task)}
                        className="mt-3 w-full rounded-lg bg-zinc-950 px-4 py-2 text-xs font-semibold text-white transition-all hover:bg-zinc-800 active:scale-[0.98] dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200 whitespace-nowrap"
                      >
                        {task.canParticipate ? 'Inspect & Submit Task' : 'View Task Details'}
                      </button>
                    </div>
                  </LuxuryCard>
                </StaggerItem>
              ))}
            </StaggerGrid>
          )}
        </>
      )}

      {viewTab === 'submissions' && (
        <LuxuryCard>
          <div className="border-b border-zinc-200 px-6 py-4 dark:border-zinc-800">
            <h3 className="font-display text-base font-bold text-zinc-950 dark:text-white">
              Submission &amp; Reward History
            </h3>
          </div>
          {submissions.length === 0 ? (
            <div className="px-6 py-10 text-center text-sm text-zinc-500 dark:text-zinc-400">
              You have not submitted any tasks yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-zinc-200 text-xs font-semibold text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
                    <th className="px-6 py-3">Task</th>
                    <th className="px-6 py-3">Category</th>
                    <th className="px-6 py-3 text-right">Reward</th>
                    <th className="px-6 py-3">Status</th>
                    <th className="px-6 py-3">Submitted</th>
                    <th className="px-6 py-3">Notes / Feedback</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                  {submissions.map((s) => (
                    <tr key={s.id} className="hover:bg-zinc-50 dark:hover:bg-zinc-900/50">
                      <td className="px-6 py-3 font-medium text-zinc-950 dark:text-white">{s.task_title}</td>
                      <td className="px-6 py-3 text-xs text-zinc-600 dark:text-zinc-400">{s.category_name}</td>
                      <td className="px-6 py-3 text-right font-mono-tabular text-xs font-semibold text-zinc-950 dark:text-zinc-100">
                        {formatMoney(s.reward_usd_snapshot)} ({s.reward_points_snapshot} pts)
                      </td>
                      <td className="px-6 py-3">
                        <StatusText status={s.status} />
                      </td>
                      <td className="px-6 py-3 font-mono-tabular text-xs text-zinc-600 dark:text-zinc-400">
                        {formatDateTime(s.submitted_at || s.created_at)}
                      </td>
                      <td className="max-w-xs truncate px-6 py-3 text-xs text-zinc-600 dark:text-zinc-400">
                        {s.admin_notes || s.submission_notes || '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </LuxuryCard>
      )}

      {activeTask && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-[#0C0C0E]">
            <div className="flex items-start justify-between gap-4 border-b border-zinc-200 pb-4 dark:border-zinc-800">
              <div>
                <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                  {activeTask.category_name} · {activeTask.estimated_minutes} min ·{' '}
                  {activeTask.verification_method.replace(/_/g, ' ')}
                </p>
                <h3 className="mt-1 font-display text-xl font-bold text-zinc-950 dark:text-white">
                  {activeTask.title}
                </h3>
              </div>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setActiveTask(null)}
                className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-zinc-200 bg-[#FAFAFA] p-3.5 text-sm dark:border-zinc-800 dark:bg-[#050506]">
                <div>
                  <span className="text-xs text-zinc-500 dark:text-zinc-400">Task Reward</span>
                  <p className="font-mono-tabular font-bold text-emerald-700 dark:text-emerald-400">
                    {formatMoney(activeTask.reward_usd)} ({activeTask.reward_points} pts)
                  </p>
                </div>
                {activeTask.external_url && (
                  <a
                    href={activeTask.external_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-3.5 py-2 text-xs font-semibold text-zinc-900 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800"
                  >
                    <span>Open Campaign Link</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                )}
              </div>

              <div>
                <h4 className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">Instructions</h4>
                <p className="mt-1.5 whitespace-pre-line text-sm leading-relaxed text-zinc-700 dark:text-zinc-300">
                  {activeTask.instructions || activeTask.description}
                </p>
              </div>

              {activeTask.required_activity && (
                <div>
                  <h4 className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">Required Activity</h4>
                  <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">{activeTask.required_activity}</p>
                </div>
              )}

              {activeTask.canParticipate ? (
                <form
                  onSubmit={handleSubmitProof}
                  className="space-y-4 border-t border-zinc-200 pt-4 dark:border-zinc-800"
                >
                  <p className="text-xs text-zinc-600 dark:text-zinc-400">{activeTask.proof_instructions}</p>

                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                      Proof Screenshot {activeTask.proofRequired ? '(Recommended / Required)' : '(Optional)'}
                    </label>
                    <label className="mt-1.5 flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-zinc-300 bg-zinc-50 px-4 py-4 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900/50 dark:text-zinc-300 dark:hover:bg-zinc-900">
                      <Upload className="h-4 w-4" />
                      <span>{screenshotFile ? screenshotFile.name : 'Select PNG, JPG, or WEBP screenshot (max 5MB)'}</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/gif"
                        className="sr-only"
                        onChange={(e) => setScreenshotFile(e.target.files?.[0] || null)}
                      />
                    </label>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                      Verification Proof / Confirmation Code / Summary
                    </label>
                    <textarea
                      rows={3}
                      value={proofText}
                      onChange={(e) => setProofText(e.target.value)}
                      placeholder="Provide confirmation code, username, or required summary..."
                      className="mt-1.5 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-950 focus:border-zinc-950 focus:outline-none dark:border-zinc-800 dark:bg-[#050506] dark:text-white dark:focus:border-white"
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                        External Reference (optional)
                      </label>
                      <input
                        type="text"
                        value={externalReference}
                        onChange={(e) => setExternalReference(e.target.value)}
                        placeholder="Handle or transaction ID"
                        className="mt-1.5 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-950 focus:border-zinc-950 focus:outline-none dark:border-zinc-800 dark:bg-[#050506] dark:text-white dark:focus:border-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                        Additional Notes (optional)
                      </label>
                      <input
                        type="text"
                        value={submissionNotes}
                        onChange={(e) => setSubmissionNotes(e.target.value)}
                        placeholder="Any reviewer context"
                        className="mt-1.5 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-950 focus:border-zinc-950 focus:outline-none dark:border-zinc-800 dark:bg-[#050506] dark:text-white dark:focus:border-white"
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => setActiveTask(null)}
                      className="rounded-lg border border-zinc-300 px-4 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="inline-flex items-center gap-2 rounded-lg bg-zinc-950 px-5 py-2 text-xs font-semibold text-white hover:bg-zinc-800 disabled:opacity-60 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      <span>{submitting ? 'Submitting...' : 'Submit for Verification'}</span>
                    </button>
                  </div>
                </form>
              ) : (
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
                  {activeTask.eligibilityNote || 'You cannot submit this task right now.'}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </FadeSection>
  );
}
