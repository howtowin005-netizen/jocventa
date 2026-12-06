import React, { useEffect, useState } from 'react';
import { ExternalLink, Plus, Trash2, Upload, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { apiRequest } from '../../lib/api';
import {
  FadeSection,
  LuxuryCard,
  RevealText,
  StatusText,
  formatDateTime,
  formatMoney,
} from '../MotionPrimitives';

const inputCls =
  'mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-950 placeholder:text-zinc-400 focus:border-zinc-950 focus:outline-none dark:border-zinc-800 dark:bg-[#050506] dark:text-zinc-100 dark:placeholder:text-zinc-600 dark:focus:border-zinc-400 transition-colors';

const compactInputCls =
  'mt-1 w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-2 text-xs text-zinc-950 placeholder:text-zinc-400 focus:border-zinc-950 focus:outline-none dark:border-zinc-800 dark:bg-[#050506] dark:text-zinc-100 dark:placeholder:text-zinc-600 dark:focus:border-zinc-400 transition-colors';

export function AdminCategoriesPanel() {
  const [categories, setCategories] = useState<any[]>([]);
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [iconName, setIconName] = useState('Layers');
  const [displayOrder, setDisplayOrder] = useState('10');
  const [isActive, setIsActive] = useState(true);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const loadData = async () => {
    const res = await apiRequest<{ categories: any[] }>('/api/admin/task-categories');
    setCategories(res.categories || []);
  };

  useEffect(() => {
    loadData();
  }, []);

  const openCreate = () => {
    setEditing(null);
    setName('');
    setDescription('');
    setIconName('Layers');
    setDisplayOrder('10');
    setIsActive(true);
    setImageFile(null);
    setShowModal(true);
  };

  const openEdit = (cat: any) => {
    setEditing(cat);
    setName(cat.name);
    setDescription(cat.description || '');
    setIconName(cat.icon_name || 'Layers');
    setDisplayOrder(String(cat.display_order));
    setIsActive(Boolean(cat.is_active));
    setImageFile(null);
    setShowModal(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const fd = new FormData();
    fd.append('name', name);
    fd.append('description', description);
    fd.append('iconName', iconName);
    fd.append('displayOrder', displayOrder);
    fd.append('isActive', String(isActive));
    if (imageFile) fd.append('image', imageFile);

    try {
      if (editing) {
        await apiRequest(`/api/admin/task-categories/${editing.id}`, { method: 'PATCH', body: fd });
        setFeedback({ type: 'success', text: `Category "${name}" updated.` });
      } else {
        await apiRequest('/api/admin/task-categories', { method: 'POST', body: fd });
        setFeedback({ type: 'success', text: `Category "${name}" created.` });
      }
      setShowModal(false);
      await loadData();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message });
    }
  };

  const handleDelete = async (id: number) => {
    setFeedback(null);
    try {
      await apiRequest(`/api/admin/task-categories/${id}`, { method: 'DELETE' });
      setFeedback({ type: 'success', text: 'Category deleted.' });
      await loadData();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message });
    }
  };

  return (
    <FadeSection className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <RevealText as="h2" className="font-display text-2xl font-bold tracking-tight text-zinc-950 dark:text-white">
            Task Categories
          </RevealText>
          <RevealText as="p" delay={0.05} className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
            Create, reorder, customize icons/images, and manage multi-category task groups.
          </RevealText>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 rounded-lg bg-zinc-950 px-4 py-2 text-xs font-semibold text-white transition-all hover:bg-zinc-800 active:scale-[0.98] dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
        >
          <Plus className="h-4 w-4" />
          <span>New Category</span>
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

      <LuxuryCard className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-zinc-200 text-xs font-semibold text-zinc-500 dark:border-zinc-800/90 dark:text-zinc-400">
              <th className="px-6 py-3">Order</th>
              <th className="px-6 py-3">Category</th>
              <th className="px-6 py-3">Description</th>
              <th className="px-6 py-3 text-right">Tasks</th>
              <th className="px-6 py-3">Status</th>
              <th className="px-6 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
            {categories.map((cat) => (
              <tr key={cat.id} className="hover:bg-zinc-50 dark:hover:bg-zinc-900/50 transition-colors">
                <td className="px-6 py-3 font-mono-tabular text-xs text-zinc-600 dark:text-zinc-400">
                  {cat.display_order}
                </td>
                <td className="px-6 py-3 font-semibold text-zinc-950 dark:text-zinc-100">{cat.name}</td>
                <td className="px-6 py-3 text-xs text-zinc-600 dark:text-zinc-400 max-w-md">{cat.description}</td>
                <td className="px-6 py-3 text-right font-mono-tabular text-xs font-semibold text-zinc-950 dark:text-zinc-100">
                  {cat.tasks_count}
                </td>
                <td className="px-6 py-3">
                  <StatusText status={cat.is_active ? 'active' : 'paused'} />
                </td>
                <td className="px-6 py-3 text-right">
                  <div className="inline-flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openEdit(cat)}
                      className="rounded-lg border border-zinc-300 bg-white px-3 py-1 text-xs font-semibold text-zinc-800 transition-colors hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      aria-label="Delete category"
                      onClick={() => handleDelete(cat.id)}
                      className="rounded-lg border border-zinc-200 p-1.5 text-zinc-500 transition-colors hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700 dark:border-zinc-800 dark:text-zinc-400 dark:hover:border-rose-900 dark:hover:bg-rose-950/40 dark:hover:text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </LuxuryCard>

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
              onSubmit={handleSave}
              className="w-full max-w-lg rounded-xl border border-zinc-200 bg-white p-6 space-y-4 dark:border-zinc-800 dark:bg-[#0C0C0E]"
            >
              <div className="flex items-center justify-between border-b border-zinc-200 pb-3 dark:border-zinc-800">
                <h3 className="font-display text-lg font-bold text-zinc-950 dark:text-white">
                  {editing ? 'Edit Category' : 'Create Task Category'}
                </h3>
                <button type="button" onClick={() => setShowModal(false)}>
                  <X className="h-5 w-5 text-zinc-500 dark:text-zinc-400" />
                </button>
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">Category Name</label>
                <input type="text" required value={name} onChange={(e) => setName(e.target.value)} className={inputCls} />
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">Description</label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className={inputCls}
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">Icon Name</label>
                  <select value={iconName} onChange={(e) => setIconName(e.target.value)} className={inputCls}>
                    <option value="Layers">Layers</option>
                    <option value="Gamepad2">Gaming</option>
                    <option value="MonitorPlay">Advertisements</option>
                    <option value="Globe">Website</option>
                    <option value="Youtube">Video Channel</option>
                    <option value="Heart">Social Likes</option>
                    <option value="UserPlus">Social Follow</option>
                    <option value="Film">Video Watching</option>
                    <option value="MessageSquareQuote">Reviews</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">Display Order</label>
                  <input
                    type="number"
                    value={displayOrder}
                    onChange={(e) => setDisplayOrder(e.target.value)}
                    className={`${inputCls} font-mono-tabular`}
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                  Category Image (optional)
                </label>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) => setImageFile(e.target.files?.[0] || null)}
                  className="mt-1 text-xs text-zinc-700 dark:text-zinc-300"
                />
              </div>
              <label className="flex items-center gap-2 text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="accent-zinc-950 dark:accent-white"
                />
                Category Active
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
                  Save Category
                </button>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>
    </FadeSection>
  );
}

export function AdminTaskCatalogPanel() {
  const [tasks, setTasks] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [plans, setPlans] = useState<any[]>([]);
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Task form fields
  const [categoryId, setCategoryId] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [externalUrl, setExternalUrl] = useState('');
  const [instructions, setInstructions] = useState('');
  const [requiredActivity, setRequiredActivity] = useState('');
  const [rewardPoints, setRewardPoints] = useState('100');
  const [rewardUsd, setRewardUsd] = useState('1.00');
  const [estimatedMinutes, setEstimatedMinutes] = useState('5');
  const [maxParticipants, setMaxParticipants] = useState('500');
  const [perUserLimit, setPerUserLimit] = useState('1');
  const [dailyLimit, setDailyLimit] = useState('1');
  const [deadlineAt, setDeadlineAt] = useState('');
  const [minPlanId, setMinPlanId] = useState('');
  const [verificationMethod, setVerificationMethod] = useState('screenshot_proof');
  const [proofRequired, setProofRequired] = useState(true);
  const [proofInstructions, setProofInstructions] = useState(
    'Upload a clear screenshot confirming task completion.'
  );
  const [status, setStatus] = useState('active');
  const [thumbnailFile, setThumbnailFile] = useState<File | null>(null);

  const loadData = async () => {
    const [tRes, cRes, mRes] = await Promise.all([
      apiRequest<{ tasks: any[] }>('/api/admin/tasks'),
      apiRequest<{ categories: any[] }>('/api/admin/task-categories'),
      apiRequest<{ plans: any[] }>('/api/admin/memberships'),
    ]);
    setTasks(tRes.tasks || []);
    setCategories(cRes.categories || []);
    setPlans(mRes.plans || []);
  };

  useEffect(() => {
    loadData();
  }, []);

  const openCreate = () => {
    setEditing(null);
    setCategoryId(categories[0] ? String(categories[0].id) : '');
    setTitle('');
    setDescription('');
    setExternalUrl('');
    setInstructions('');
    setRequiredActivity('');
    setRewardPoints('100');
    setRewardUsd('1.00');
    setEstimatedMinutes('5');
    setMaxParticipants('500');
    setPerUserLimit('1');
    setDailyLimit('1');
    setDeadlineAt('');
    setMinPlanId('');
    setVerificationMethod('screenshot_proof');
    setProofRequired(true);
    setProofInstructions('Upload a clear screenshot confirming task completion.');
    setStatus('active');
    setThumbnailFile(null);
    setShowModal(true);
  };

  const openEdit = (t: any) => {
    setEditing(t);
    setCategoryId(String(t.category_id));
    setTitle(t.title);
    setDescription(t.description || '');
    setExternalUrl(t.external_url || '');
    setInstructions(t.instructions || '');
    setRequiredActivity(t.required_activity || '');
    setRewardPoints(String(t.reward_points));
    setRewardUsd(String(t.reward_usd));
    setEstimatedMinutes(String(t.estimated_minutes));
    setMaxParticipants(String(t.max_participants));
    setPerUserLimit(String(t.per_user_limit));
    setDailyLimit(String(t.daily_limit));
    setDeadlineAt(t.deadline_at || '');
    setMinPlanId(t.min_plan_id ? String(t.min_plan_id) : '');
    setVerificationMethod(t.verification_method || 'screenshot_proof');
    setProofRequired(Boolean(t.proof_required));
    setProofInstructions(t.proof_instructions || '');
    setStatus(t.status || 'active');
    setThumbnailFile(null);
    setShowModal(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const fd = new FormData();
    fd.append('categoryId', categoryId);
    fd.append('title', title);
    fd.append('description', description);
    fd.append('externalUrl', externalUrl);
    fd.append('instructions', instructions);
    fd.append('requiredActivity', requiredActivity);
    fd.append('rewardPoints', rewardPoints);
    fd.append('rewardUsd', rewardUsd);
    fd.append('estimatedMinutes', estimatedMinutes);
    fd.append('maxParticipants', maxParticipants);
    fd.append('perUserLimit', perUserLimit);
    fd.append('dailyLimit', dailyLimit);
    fd.append('deadlineAt', deadlineAt);
    fd.append('minPlanId', minPlanId);
    fd.append('verificationMethod', verificationMethod);
    fd.append('proofRequired', String(proofRequired));
    fd.append('proofInstructions', proofInstructions);
    fd.append('status', status);
    if (thumbnailFile) fd.append('thumbnail', thumbnailFile);

    try {
      if (editing) {
        await apiRequest(`/api/admin/tasks/${editing.id}`, { method: 'PATCH', body: fd });
        setFeedback({ type: 'success', text: `Task "${title}" updated.` });
      } else {
        await apiRequest('/api/admin/tasks', { method: 'POST', body: fd });
        setFeedback({ type: 'success', text: `Task "${title}" created.` });
      }
      setShowModal(false);
      await loadData();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message });
    }
  };

  const handleDelete = async (id: number) => {
    await apiRequest(`/api/admin/tasks/${id}`, { method: 'DELETE' });
    await loadData();
  };

  return (
    <FadeSection className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <RevealText as="h2" className="font-display text-2xl font-bold tracking-tight text-zinc-950 dark:text-white">
            Task Management
          </RevealText>
          <RevealText as="p" delay={0.05} className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
            Create and manage tasks across gaming, advertisements, websites, video, reviews, and custom categories.
          </RevealText>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 rounded-lg bg-zinc-950 px-4 py-2 text-xs font-semibold text-white transition-all hover:bg-zinc-800 active:scale-[0.98] dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
        >
          <Plus className="h-4 w-4" />
          <span>Create Task</span>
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

      <LuxuryCard className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-zinc-200 text-xs font-semibold text-zinc-500 dark:border-zinc-800/90 dark:text-zinc-400">
              <th className="px-6 py-3">Task</th>
              <th className="px-6 py-3">Category</th>
              <th className="px-6 py-3 text-right">Reward</th>
              <th className="px-6 py-3 text-right">Approved / Pending</th>
              <th className="px-6 py-3">Verification</th>
              <th className="px-6 py-3">Status</th>
              <th className="px-6 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
            {tasks.map((t) => (
              <tr key={t.id} className="hover:bg-zinc-50 dark:hover:bg-zinc-900/50 transition-colors">
                <td className="px-6 py-3">
                  <p className="font-semibold text-zinc-950 dark:text-zinc-100">{t.title}</p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    {t.min_plan_name ? `Min tier: ${t.min_plan_name}` : 'All active plans'}
                  </p>
                </td>
                <td className="px-6 py-3 text-xs text-zinc-700 dark:text-zinc-300">{t.category_name}</td>
                <td className="px-6 py-3 text-right font-mono-tabular text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                  {formatMoney(t.reward_usd)} ({t.reward_points} pts)
                </td>
                <td className="px-6 py-3 text-right font-mono-tabular text-xs text-zinc-700 dark:text-zinc-300">
                  {t.approved_count} / {t.pending_count}
                </td>
                <td className="px-6 py-3 text-xs capitalize text-zinc-600 dark:text-zinc-400">
                  {String(t.verification_method).replace(/_/g, ' ')}
                </td>
                <td className="px-6 py-3">
                  <StatusText status={t.status} />
                </td>
                <td className="px-6 py-3 text-right">
                  <div className="inline-flex gap-2">
                    <button
                      type="button"
                      onClick={() => openEdit(t)}
                      className="rounded-lg border border-zinc-300 bg-white px-3 py-1 text-xs font-semibold text-zinc-800 transition-colors hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      aria-label="Archive or delete task"
                      onClick={() => handleDelete(t.id)}
                      className="rounded-lg border border-zinc-200 p-1.5 text-zinc-500 transition-colors hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700 dark:border-zinc-800 dark:text-zinc-400 dark:hover:border-rose-900 dark:hover:bg-rose-950/40 dark:hover:text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </LuxuryCard>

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
              onSubmit={handleSave}
              className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-zinc-200 bg-white p-6 space-y-4 dark:border-zinc-800 dark:bg-[#0C0C0E]"
            >
              <div className="flex items-center justify-between border-b border-zinc-200 pb-3 dark:border-zinc-800">
                <h3 className="font-display text-lg font-bold text-zinc-950 dark:text-white">
                  {editing ? 'Edit Task' : 'Create New Task'}
                </h3>
                <button type="button" onClick={() => setShowModal(false)}>
                  <X className="h-5 w-5 text-zinc-500 dark:text-zinc-400" />
                </button>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">Category</label>
                  <select required value={categoryId} onChange={(e) => setCategoryId(e.target.value)} className={inputCls}>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">Task Status</label>
                  <select value={status} onChange={(e) => setStatus(e.target.value)} className={inputCls}>
                    <option value="active">Active</option>
                    <option value="paused">Paused</option>
                    <option value="archived">Archived</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">Task Title</label>
                <input type="text" required value={title} onChange={(e) => setTitle(e.target.value)} className={inputCls} />
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                  Summary Description
                </label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className={inputCls}
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                    External URL (https://...)
                  </label>
                  <input
                    type="url"
                    value={externalUrl}
                    onChange={(e) => setExternalUrl(e.target.value)}
                    placeholder="https://example.com/campaign"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                    Required Activity
                  </label>
                  <input
                    type="text"
                    value={requiredActivity}
                    onChange={(e) => setRequiredActivity(e.target.value)}
                    className={inputCls}
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                  Step-by-Step Instructions
                </label>
                <textarea
                  rows={3}
                  value={instructions}
                  onChange={(e) => setInstructions(e.target.value)}
                  className={inputCls}
                />
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">Points</label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={rewardPoints}
                    onChange={(e) => setRewardPoints(e.target.value)}
                    className={`${inputCls} font-mono-tabular`}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">USD Equivalent</label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={rewardUsd}
                    onChange={(e) => setRewardUsd(e.target.value)}
                    className={`${inputCls} font-mono-tabular`}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">Est. Minutes</label>
                  <input
                    type="number"
                    min={1}
                    value={estimatedMinutes}
                    onChange={(e) => setEstimatedMinutes(e.target.value)}
                    className={`${inputCls} font-mono-tabular`}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">Max Participants</label>
                  <input
                    type="number"
                    min={0}
                    value={maxParticipants}
                    onChange={(e) => setMaxParticipants(e.target.value)}
                    className={`${inputCls} font-mono-tabular`}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">Per-User Limit</label>
                  <input
                    type="number"
                    min={1}
                    value={perUserLimit}
                    onChange={(e) => setPerUserLimit(e.target.value)}
                    className={`${inputCls} font-mono-tabular`}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">Daily Limit</label>
                  <input
                    type="number"
                    min={1}
                    value={dailyLimit}
                    onChange={(e) => setDailyLimit(e.target.value)}
                    className={`${inputCls} font-mono-tabular`}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">Min Membership</label>
                  <select value={minPlanId} onChange={(e) => setMinPlanId(e.target.value)} className={compactInputCls}>
                    <option value="">Any Active Plan</option>
                    {plans.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">Verification</label>
                  <select
                    value={verificationMethod}
                    onChange={(e) => setVerificationMethod(e.target.value)}
                    className={compactInputCls}
                  >
                    <option value="screenshot_proof">Screenshot Proof</option>
                    <option value="manual_admin">Manual Admin Review</option>
                    <option value="external_provider">External Provider</option>
                    <option value="rule_verified">Rule Verified</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                    Proof Requirements
                  </label>
                  <input
                    type="text"
                    value={proofInstructions}
                    onChange={(e) => setProofInstructions(e.target.value)}
                    className={compactInputCls}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                    Thumbnail Image (optional)
                  </label>
                  <label className="mt-1 flex cursor-pointer items-center gap-2 rounded-lg border border-zinc-300 bg-white px-3 py-2 text-xs text-zinc-700 hover:border-zinc-400 dark:border-zinc-800 dark:bg-[#050506] dark:text-zinc-300 dark:hover:border-zinc-700">
                    <Upload className="h-3.5 w-3.5" />
                    <span className="truncate">{thumbnailFile ? thumbnailFile.name : 'Upload thumbnail'}</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="sr-only"
                      onChange={(e) => setThumbnailFile(e.target.files?.[0] || null)}
                    />
                  </label>
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                <input
                  type="checkbox"
                  checked={proofRequired}
                  onChange={(e) => setProofRequired(e.target.checked)}
                  className="accent-zinc-950 dark:accent-white"
                />
                Proof Required on Submission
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
                  Save Task
                </button>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>
    </FadeSection>
  );
}

export function AdminSubmissionsPanel({ onUpdated }: { onUpdated: () => void }) {
  const [submissions, setSubmissions] = useState<any[]>([]);
  const [previewImg, setPreviewImg] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const loadData = async () => {
    const res = await apiRequest<{ submissions: any[] }>('/api/admin/task-submissions');
    setSubmissions(res.submissions || []);
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleReview = async (id: number, action: 'approve' | 'reject') => {
    setFeedback(null);
    try {
      await apiRequest(`/api/admin/task-submissions/${id}/review`, {
        method: 'POST',
        body: JSON.stringify({ action }),
      });
      setFeedback({
        type: 'success',
        text: action === 'approve' ? 'Submission approved and reward credited.' : 'Submission rejected.',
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
          Task Submissions Review
        </RevealText>
        <RevealText as="p" delay={0.05} className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
          Verify proof screenshots and notes before crediting customer rewards. Duplicate approvals are blocked atomically.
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
        {!submissions.length ? (
          <div className="px-6 py-10 text-center text-sm text-zinc-500 dark:text-zinc-400">
            No task submissions yet.
          </div>
        ) : (
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-zinc-200 text-xs font-semibold text-zinc-500 dark:border-zinc-800/90 dark:text-zinc-400">
                <th className="px-6 py-3">Customer</th>
                <th className="px-6 py-3">Task / Category</th>
                <th className="px-6 py-3">Proof &amp; Notes</th>
                <th className="px-6 py-3 text-right">Reward</th>
                <th className="px-6 py-3">Status</th>
                <th className="px-6 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
              {submissions.map((s) => (
                <tr key={s.id} className="hover:bg-zinc-50 dark:hover:bg-zinc-900/50 transition-colors">
                  <td className="px-6 py-3">
                    <p className="font-medium text-zinc-950 dark:text-zinc-100">{s.user_name}</p>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">{s.user_email}</p>
                  </td>
                  <td className="px-6 py-3">
                    <p className="font-medium text-zinc-950 dark:text-zinc-100">{s.task_title}</p>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">{s.category_name}</p>
                  </td>
                  <td className="px-6 py-3 text-xs max-w-xs">
                    {s.proof_screenshot_path && (
                      <button
                        type="button"
                        onClick={() => setPreviewImg(s.proof_screenshot_path)}
                        className="mb-1 inline-flex items-center gap-1 font-semibold text-zinc-950 underline dark:text-zinc-100"
                      >
                        <ExternalLink className="h-3 w-3" />
                        <span>View Screenshot</span>
                      </button>
                    )}
                    <p className="text-zinc-700 break-words dark:text-zinc-300">
                      {s.proof_text || s.submission_notes || '—'}
                    </p>
                    {s.external_reference && (
                      <p className="font-mono-tabular text-zinc-500 dark:text-zinc-400">Ref: {s.external_reference}</p>
                    )}
                  </td>
                  <td className="px-6 py-3 text-right font-mono-tabular text-xs font-semibold text-zinc-950 dark:text-zinc-100">
                    {formatMoney(s.reward_usd_snapshot)} ({s.reward_points_snapshot} pts)
                  </td>
                  <td className="px-6 py-3">
                    <StatusText status={s.status} />
                  </td>
                  <td className="px-6 py-3 text-right">
                    {s.status === 'pending_review' || s.status === 'submitted' ? (
                      <div className="inline-flex gap-2">
                        <button
                          type="button"
                          onClick={() => handleReview(s.id, 'approve')}
                          className="rounded-lg bg-emerald-700 px-3 py-1 text-xs font-semibold text-white hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500"
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => handleReview(s.id, 'reject')}
                          className="rounded-lg border border-rose-300 px-3 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-50 dark:border-rose-800 dark:text-rose-400 dark:hover:bg-rose-950/40"
                        >
                          Reject
                        </button>
                      </div>
                    ) : (
                      <span className="text-xs text-zinc-400 dark:text-zinc-500">
                        {formatDateTime(s.reviewed_at || s.created_at)}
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
            alt="Task proof"
            className="max-h-[85vh] max-w-full rounded-lg border border-zinc-200 bg-white p-2 dark:border-zinc-800 dark:bg-[#0C0C0E]"
          />
        </div>
      )}
    </FadeSection>
  );
}
