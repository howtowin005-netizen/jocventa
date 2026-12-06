import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const BACKUP_DIR = path.resolve(DATA_DIR, 'backups');
export const UPLOADS_DIR = path.resolve(DATA_DIR, 'uploads');
const DB_PATH = path.resolve(DATA_DIR, 'fogypay.db');

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(BACKUP_DIR, { recursive: true });
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

function createPreMigrationBackup() {
  if (!fs.existsSync(DB_PATH)) return;
  const stats = fs.statSync(DB_PATH);
  if (stats.size === 0) return;

  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backupFile = path.resolve(BACKUP_DIR, `fogypay_backup_${stamp}.db`);
  try {
    fs.copyFileSync(DB_PATH, backupFile);
    // Keep only the latest 10 backups to save disk space
    const existing = fs
      .readdirSync(BACKUP_DIR)
      .filter((f) => f.startsWith('fogypay_backup_') && f.endsWith('.db'))
      .sort()
      .reverse();
    for (const oldFile of existing.slice(10)) {
      fs.unlinkSync(path.resolve(BACKUP_DIR, oldFile));
    }
  } catch (err) {
    console.error('Pre-migration backup warning:', err);
  }
}

createPreMigrationBackup();

export const db = new Database(DB_PATH);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

function ensureColumn(tableName: string, columnName: string, columnDefinition: string) {
  const cols = db.prepare(`PRAGMA table_info(${tableName})`).all() as Array<{ name: string }>;
  if (!cols.some((c) => c.name === columnName)) {
    db.exec(`ALTER TABLE ${tableName} ADD COLUMN ${columnName} ${columnDefinition}`);
  }
}

export function initializeDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      phone TEXT DEFAULT '',
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'customer' CHECK(role IN ('customer', 'admin')),
      status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active', 'suspended')),
      referral_code TEXT NOT NULL UNIQUE,
      referred_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      wallet_balance REAL NOT NULL DEFAULT 0,
      points_balance INTEGER NOT NULL DEFAULT 0,
      pending_reward_balance REAL NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
      updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    );

    CREATE TABLE IF NOT EXISTS sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      token_hash TEXT NOT NULL UNIQUE,
      expires_at TEXT NOT NULL,
      ip_address TEXT DEFAULT '',
      user_agent TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    );

    CREATE TABLE IF NOT EXISTS platform_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    );

    CREATE TABLE IF NOT EXISTS membership_plans (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      description TEXT NOT NULL DEFAULT '',
      price REAL NOT NULL,
      duration_days INTEGER NOT NULL DEFAULT 30,
      benefits_json TEXT NOT NULL DEFAULT '[]',
      task_access_enabled INTEGER NOT NULL DEFAULT 1,
      daily_task_limit INTEGER NOT NULL DEFAULT 10,
      referral_commission_enabled INTEGER NOT NULL DEFAULT 1,
      referral_commission_type TEXT NOT NULL DEFAULT 'percentage' CHECK(referral_commission_type IN ('percentage', 'fixed')),
      referral_commission_rate REAL NOT NULL DEFAULT 10,
      referral_fixed_amount REAL NOT NULL DEFAULT 0,
      min_qualifying_purchase REAL NOT NULL DEFAULT 0,
      max_referral_commission REAL NOT NULL DEFAULT 500,
      daily_reward_enabled INTEGER NOT NULL DEFAULT 1,
      daily_reward_amount REAL NOT NULL DEFAULT 0.5,
      daily_reward_max_limit REAL NOT NULL DEFAULT 1,
      daily_reward_total_cap REAL NOT NULL DEFAULT 30,
      is_active INTEGER NOT NULL DEFAULT 1,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
      updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    );

    CREATE TABLE IF NOT EXISTS user_memberships (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      plan_id INTEGER NOT NULL REFERENCES membership_plans(id) ON DELETE RESTRICT,
      status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'active', 'expired', 'rejected', 'cancelled')),
      payment_method TEXT NOT NULL DEFAULT 'wallet' CHECK(payment_method IN ('wallet', 'easypaisa', 'jazzcash')),
      payment_amount REAL NOT NULL,
      transaction_ref TEXT DEFAULT '',
      screenshot_path TEXT DEFAULT '',
      admin_notes TEXT DEFAULT '',
      started_at TEXT,
      expires_at TEXT,
      verified_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      verified_at TEXT,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    );

    CREATE TABLE IF NOT EXISTS daily_reward_programs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      plan_id INTEGER UNIQUE REFERENCES membership_plans(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      reward_amount REAL NOT NULL DEFAULT 0.5,
      max_reward_limit REAL NOT NULL DEFAULT 1.0,
      total_reward_cap REAL NOT NULL DEFAULT 30.0,
      is_active INTEGER NOT NULL DEFAULT 1,
      is_paused INTEGER NOT NULL DEFAULT 0,
      funding_source_note TEXT NOT NULL DEFAULT 'Funded from verified membership engagement pool and sponsor partnerships.',
      terms_text TEXT NOT NULL DEFAULT 'Daily rewards are eligible once every 24 hours for active members within plan caps.',
      updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    );

    CREATE TABLE IF NOT EXISTS daily_reward_claims (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      membership_id INTEGER NOT NULL REFERENCES user_memberships(id) ON DELETE CASCADE,
      plan_id INTEGER NOT NULL REFERENCES membership_plans(id) ON DELETE RESTRICT,
      amount REAL NOT NULL,
      claimed_at TEXT NOT NULL,
      next_eligible_at TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'credited' CHECK(status IN ('credited', 'flagged')),
      ip_address TEXT DEFAULT '',
      user_agent TEXT DEFAULT '',
      flagged_reason TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    );

    CREATE TABLE IF NOT EXISTS task_categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      description TEXT NOT NULL DEFAULT '',
      icon_name TEXT NOT NULL DEFAULT 'Layers',
      image_url TEXT DEFAULT '',
      display_order INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
      updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    );

    CREATE TABLE IF NOT EXISTS gaming_levels (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      level_number INTEGER NOT NULL UNIQUE,
      min_points_required INTEGER NOT NULL DEFAULT 0,
      description TEXT NOT NULL DEFAULT '',
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    );

    CREATE TABLE IF NOT EXISTS gaming_tasks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      level_id INTEGER REFERENCES gaming_levels(id) ON DELETE SET NULL,
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      reward_points INTEGER NOT NULL DEFAULT 50,
      external_url TEXT DEFAULT '',
      instructions TEXT DEFAULT '',
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    );

    CREATE TABLE IF NOT EXISTS tasks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      category_id INTEGER NOT NULL REFERENCES task_categories(id) ON DELETE RESTRICT,
      legacy_gaming_task_id INTEGER REFERENCES gaming_tasks(id) ON DELETE SET NULL,
      gaming_level_id INTEGER REFERENCES gaming_levels(id) ON DELETE SET NULL,
      task_type TEXT NOT NULL DEFAULT 'custom',
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      thumbnail_url TEXT DEFAULT '',
      external_url TEXT DEFAULT '',
      instructions TEXT NOT NULL DEFAULT '',
      required_activity TEXT NOT NULL DEFAULT '',
      reward_points INTEGER NOT NULL DEFAULT 100,
      reward_usd REAL NOT NULL DEFAULT 1.00,
      estimated_minutes INTEGER NOT NULL DEFAULT 5,
      max_participants INTEGER NOT NULL DEFAULT 0,
      per_user_limit INTEGER NOT NULL DEFAULT 1,
      daily_limit INTEGER NOT NULL DEFAULT 1,
      deadline_at TEXT DEFAULT '',
      min_plan_id INTEGER REFERENCES membership_plans(id) ON DELETE SET NULL,
      verification_method TEXT NOT NULL DEFAULT 'screenshot_proof' CHECK(verification_method IN ('manual_admin', 'screenshot_proof', 'external_provider', 'rule_verified')),
      proof_required INTEGER NOT NULL DEFAULT 1,
      proof_instructions TEXT NOT NULL DEFAULT 'Upload a clear screenshot or reference confirming task completion.',
      status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active', 'paused', 'archived')),
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
      updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    );

    CREATE TABLE IF NOT EXISTS task_submissions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      task_id INTEGER NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      status TEXT NOT NULL DEFAULT 'in_progress' CHECK(status IN ('in_progress', 'submitted', 'pending_review', 'approved', 'rejected')),
      proof_screenshot_path TEXT DEFAULT '',
      proof_text TEXT DEFAULT '',
      submission_notes TEXT DEFAULT '',
      external_reference TEXT DEFAULT '',
      reward_points_snapshot INTEGER NOT NULL DEFAULT 0,
      reward_usd_snapshot REAL NOT NULL DEFAULT 0,
      reward_credited INTEGER NOT NULL DEFAULT 0,
      admin_notes TEXT DEFAULT '',
      reviewed_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      reviewed_at TEXT,
      started_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
      submitted_at TEXT,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    );

    CREATE TABLE IF NOT EXISTS deposits (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      method TEXT NOT NULL CHECK(method IN ('easypaisa', 'jazzcash')),
      amount REAL NOT NULL,
      transaction_ref TEXT NOT NULL,
      screenshot_path TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'approved', 'rejected')),
      admin_notes TEXT DEFAULT '',
      reviewed_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      reviewed_at TEXT,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    );

    CREATE TABLE IF NOT EXISTS referral_rewards (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      inviter_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      referred_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      membership_id INTEGER NOT NULL REFERENCES user_memberships(id) ON DELETE CASCADE,
      inviter_plan_id INTEGER NOT NULL REFERENCES membership_plans(id) ON DELETE RESTRICT,
      referred_plan_id INTEGER NOT NULL REFERENCES membership_plans(id) ON DELETE RESTRICT,
      purchase_amount REAL NOT NULL,
      commission_type TEXT NOT NULL DEFAULT 'percentage',
      commission_rate_snapshot REAL NOT NULL,
      commission_amount REAL NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'approved', 'rejected')),
      is_suspicious INTEGER NOT NULL DEFAULT 0,
      suspicious_reason TEXT DEFAULT '',
      admin_notes TEXT DEFAULT '',
      reviewed_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      reviewed_at TEXT,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
      UNIQUE(referred_user_id, membership_id)
    );

    CREATE TABLE IF NOT EXISTS withdrawal_accounts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      method TEXT NOT NULL CHECK(method IN ('easypaisa', 'jazzcash', 'binance')),
      account_title TEXT NOT NULL,
      account_number_or_address TEXT NOT NULL,
      network_or_details TEXT DEFAULT '',
      is_default INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    );

    CREATE TABLE IF NOT EXISTS withdrawals (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      withdrawal_account_id INTEGER REFERENCES withdrawal_accounts(id) ON DELETE SET NULL,
      method TEXT NOT NULL CHECK(method IN ('easypaisa', 'jazzcash', 'binance')),
      account_title TEXT NOT NULL,
      account_number_or_address TEXT NOT NULL,
      amount REAL NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'approved', 'paid', 'rejected')),
      payment_reference TEXT DEFAULT '',
      admin_notes TEXT DEFAULT '',
      reviewed_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      reviewed_at TEXT,
      paid_at TEXT,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    );

    CREATE TABLE IF NOT EXISTS wallet_transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      type TEXT NOT NULL,
      amount REAL NOT NULL DEFAULT 0,
      points_delta INTEGER NOT NULL DEFAULT 0,
      balance_after REAL NOT NULL DEFAULT 0,
      reference_type TEXT DEFAULT '',
      reference_id INTEGER,
      description TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'system',
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    );

    CREATE TABLE IF NOT EXISTS admin_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      admin_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      action TEXT NOT NULL,
      target_type TEXT DEFAULT '',
      target_id INTEGER,
      details_json TEXT DEFAULT '{}',
      ip_address TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    );

    CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
    CREATE INDEX IF NOT EXISTS idx_memberships_user ON user_memberships(user_id, status);
    CREATE INDEX IF NOT EXISTS idx_daily_claims_user_time ON daily_reward_claims(user_id, claimed_at DESC);
    CREATE INDEX IF NOT EXISTS idx_tasks_category ON tasks(category_id, status);
    CREATE INDEX IF NOT EXISTS idx_submissions_user_task ON task_submissions(user_id, task_id, status);
    CREATE INDEX IF NOT EXISTS idx_deposits_user ON deposits(user_id, status);
    CREATE INDEX IF NOT EXISTS idx_withdrawals_user ON withdrawals(user_id, status);
    CREATE INDEX IF NOT EXISTS idx_wallet_tx_user ON wallet_transactions(user_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_referrals_inviter ON referral_rewards(inviter_user_id, status);
    CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, is_read, created_at DESC);
  `);

  // Safe additive column migrations for upgraded existing databases
  ensureColumn('users', 'pending_reward_balance', 'REAL NOT NULL DEFAULT 0');
  ensureColumn('membership_plans', 'referral_commission_enabled', 'INTEGER NOT NULL DEFAULT 1');
  ensureColumn('membership_plans', 'referral_commission_type', "TEXT NOT NULL DEFAULT 'percentage'");
  ensureColumn('membership_plans', 'referral_fixed_amount', 'REAL NOT NULL DEFAULT 0');
  ensureColumn('membership_plans', 'min_qualifying_purchase', 'REAL NOT NULL DEFAULT 0');
  ensureColumn('membership_plans', 'max_referral_commission', 'REAL NOT NULL DEFAULT 500');
  ensureColumn('membership_plans', 'daily_reward_enabled', 'INTEGER NOT NULL DEFAULT 1');
  ensureColumn('membership_plans', 'daily_reward_amount', 'REAL NOT NULL DEFAULT 0.5');
  ensureColumn('membership_plans', 'daily_reward_max_limit', 'REAL NOT NULL DEFAULT 1');
  ensureColumn('membership_plans', 'daily_reward_total_cap', 'REAL NOT NULL DEFAULT 30');
  ensureColumn('task_submissions', 'reward_credited', 'INTEGER NOT NULL DEFAULT 0');

  seedInitialData();
}

function seedInitialData() {
  const defaultSettings: Record<string, string> = {
    platform_name: 'FOGYPAY',
    support_email: 'support@fogypay.com',
    company_intro:
      'FOGYPAY is a structured digital membership, partner referral, daily reward, and multi-category task verification platform built with transparent wallet ledger accounting.',
    membership_terms:
      'Memberships grant verified access to eligible tasks, daily reward cycles, and referral commissions based on active tier rules. Commissions apply strictly after referred members complete and verify a qualifying membership purchase. Daily rewards follow a strict 24-hour server countdown and capped cycle allocations.',
    points_per_dollar: '100',
    min_deposit_amount: '10',
    min_withdrawal_amount: '5',
    referral_program_active: '1',
    daily_rewards_global_active: '1',
    easypaisa_enabled: '1',
    easypaisa_account_name: 'FOGYPAY Merchant Services',
    easypaisa_account_number: '0345-8821904',
    easypaisa_instructions:
      'Send the exact deposit amount to the verified Easypaisa merchant account, then enter your 11-digit TID reference and attach a clear payment receipt screenshot.',
    easypaisa_qr_url: '',
    jazzcash_enabled: '1',
    jazzcash_account_name: 'FOGYPAY Digital Holdings',
    jazzcash_account_number: '0301-7749210',
    jazzcash_instructions:
      'Transfer via JazzCash Mobile Account to the merchant number listed above. Upload the confirmation receipt screenshot with your transaction ID for verification.',
    jazzcash_qr_url: '',
  };

  const insertSetting = db.prepare(
    `INSERT OR IGNORE INTO platform_settings (key, value) VALUES (?, ?)`
  );
  for (const [k, v] of Object.entries(defaultSettings)) {
    insertSetting.run(k, v);
  }

  // Seed Membership Plans if none exist
  const planCount = (db.prepare(`SELECT COUNT(*) as c FROM membership_plans`).get() as { c: number }).c;
  if (planCount === 0) {
    const insertPlan = db.prepare(`
      INSERT INTO membership_plans (
        name, slug, description, price, duration_days, benefits_json,
        task_access_enabled, daily_task_limit,
        referral_commission_enabled, referral_commission_type, referral_commission_rate, referral_fixed_amount,
        min_qualifying_purchase, max_referral_commission,
        daily_reward_enabled, daily_reward_amount, daily_reward_max_limit, daily_reward_total_cap,
        is_active, sort_order
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
    `);

    const p1 = insertPlan.run(
      'Starter Access',
      'starter-access',
      'Designed for new contributors joining verified task campaigns and daily engagement cycles.',
      25,
      30,
      JSON.stringify([
        'Up to 5 verified multi-category tasks daily',
        '5% referral commission on verified member plans',
        '$0.50 daily reward claim every 24 hours (capped at $15/cycle)',
        'Standard Easypaisa, JazzCash & Binance withdrawal eligibility',
      ]),
      1,
      5,
      1,
      'percentage',
      5,
      0,
      20,
      100,
      1,
      0.5,
      0.5,
      15,
      1
    );

    const p2 = insertPlan.run(
      'Executive Tier',
      'executive-tier',
      'Balanced membership for active multi-category contributors and community partners.',
      75,
      90,
      JSON.stringify([
        'Up to 15 verified multi-category tasks daily',
        '10% referral commission on verified member activations',
        '$1.25 daily reward claim every 24 hours (capped at $90/cycle)',
        'Priority task review queue and partner dashboard telemetry',
      ]),
      1,
      15,
      1,
      'percentage',
      10,
      0,
      25,
      250,
      1,
      1.25,
      1.25,
      90,
      2
    );

    const p3 = insertPlan.run(
      'Partner Reserve',
      'partner-reserve',
      'Maximum capacity tier for dedicated task operators and high-volume referral partners.',
      180,
      180,
      JSON.stringify([
        'Up to 35 verified multi-category tasks daily',
        '15% referral commission on verified member activations',
        '$2.20 daily reward claim every 24 hours (capped at $250/cycle)',
        'Access to exclusive high-reward review and testing tasks',
      ]),
      1,
      35,
      1,
      'percentage',
      15,
      0,
      25,
      500,
      1,
      2.2,
      2.2,
      250,
      3
    );

    // Seed matching daily_reward_programs
    const insertProgram = db.prepare(`
      INSERT OR IGNORE INTO daily_reward_programs (
        plan_id, name, description, reward_amount, max_reward_limit, total_reward_cap,
        is_active, is_paused, funding_source_note, terms_text
      ) VALUES (?, ?, ?, ?, ?, ?, 1, 0, ?, ?)
    `);

    insertProgram.run(
      p1.lastInsertRowid,
      'Starter Daily Engagement Pool',
      'Allocated daily operational engagement reward for active Starter Access members.',
      0.5,
      0.5,
      15,
      'Funded from sponsor task allocations and platform membership pool.',
      'Requires an active Starter Access membership. Strictly one claim per 24 hours server-side. Cycle cap: $15.00.'
    );
    insertProgram.run(
      p2.lastInsertRowid,
      'Executive Daily Engagement Pool',
      'Expanded daily reward allocation for verified Executive Tier members.',
      1.25,
      1.25,
      90,
      'Funded from sponsor campaign revenue share and platform membership reserve.',
      'Requires an active Executive Tier membership. Strictly one claim per 24 hours server-side. Cycle cap: $90.00.'
    );
    insertProgram.run(
      p3.lastInsertRowid,
      'Partner Reserve Daily Allocation',
      'High-capacity daily reward schedule for Partner Reserve members.',
      2.2,
      2.2,
      250,
      'Funded from enterprise campaign partnerships and verified ecosystem activity.',
      'Requires an active Partner Reserve membership. Strictly one claim per 24 hours server-side. Cycle cap: $250.00.'
    );
  }

  // Seed 9 Initial Task Categories if empty
  const catCount = (db.prepare(`SELECT COUNT(*) as c FROM task_categories`).get() as { c: number }).c;
  if (catCount === 0) {
    const categories = [
      ['Gaming Tasks', 'gaming-tasks', 'Complete verified mobile or web gameplay milestones and level achievements.', 'Gamepad2', 1],
      ['Watch Advertisements', 'watch-advertisements', 'View partner sponsor showcases and verify completion codes.', 'MonitorPlay', 2],
      ['Visit Websites', 'visit-websites', 'Explore partner landing pages and confirm featured product information.', 'Globe', 3],
      ['YouTube Subscribe', 'youtube-subscribe', 'Discover official partner channels through compliant opt-in campaigns.', 'Youtube', 4],
      ['Social Media Likes', 'social-media-likes', 'Engage genuinely with verified sponsor announcements and product drops.', 'Heart', 5],
      ['Follow Social Media Accounts', 'follow-social-media-accounts', 'Stay connected with verified brand profiles and community updates.', 'UserPlus', 6],
      ['Video Watching', 'video-watching', 'Watch educational or product walkthrough videos and summarize key takeaways.', 'Film', 7],
      ['App and Website Reviews', 'app-and-website-reviews', 'Submit honest, detailed usability feedback and QA observations.', 'MessageSquareQuote', 8],
      ['Custom Tasks', 'custom-tasks', 'Specialized partner research, testing, and micro-engagement campaigns.', 'Layers', 9],
    ] as const;

    const insertCat = db.prepare(`
      INSERT INTO task_categories (name, slug, description, icon_name, display_order, is_active)
      VALUES (?, ?, ?, ?, ?, 1)
    `);
    for (const c of categories) {
      insertCat.run(...c);
    }
  }

  // Seed Gaming Levels & Legacy Gaming Tasks if empty
  const lvlCount = (db.prepare(`SELECT COUNT(*) as c FROM gaming_levels`).get() as { c: number }).c;
  if (lvlCount === 0) {
    db.prepare(`INSERT INTO gaming_levels (name, level_number, min_points_required, description) VALUES (?, ?, ?, ?)`).run(
      'Rookie Arena',
      1,
      0,
      'Entry level gameplay verification milestones'
    );
    db.prepare(`INSERT INTO gaming_levels (name, level_number, min_points_required, description) VALUES (?, ?, ?, ?)`).run(
      'Challenger Circuit',
      2,
      500,
      'Intermediate skill milestones and timed rounds'
    );
    db.prepare(`INSERT INTO gaming_levels (name, level_number, min_points_required, description) VALUES (?, ?, ?, ?)`).run(
      'Grandmaster League',
      3,
      2000,
      'High-tier verified gaming trials'
    );
  }

  // Migrate any existing gaming_tasks into unified tasks if tasks is empty
  const taskCount = (db.prepare(`SELECT COUNT(*) as c FROM tasks`).get() as { c: number }).c;
  if (taskCount === 0) {
    const getCatId = (slug: string) =>
      (db.prepare(`SELECT id FROM task_categories WHERE slug = ?`).get(slug) as { id: number } | undefined)?.id || 1;
    const firstLevelId =
      (db.prepare(`SELECT id FROM gaming_levels ORDER BY level_number ASC LIMIT 1`).get() as { id: number } | undefined)
        ?.id || null;

    // Also preserve legacy gaming_tasks row
    const legacyCount = (db.prepare(`SELECT COUNT(*) as c FROM gaming_tasks`).get() as { c: number }).c;
    if (legacyCount === 0) {
      db.prepare(`
        INSERT INTO gaming_tasks (level_id, title, description, reward_points, external_url, instructions, is_active)
        VALUES (?, ?, ?, ?, ?, ?, 1)
      `).run(
        firstLevelId,
        'Realm Tactics — Reach Commander Rank 5',
        'Install the partner strategy game and reach Commander Rank 5 on a fresh profile.',
        250,
        'https://example.com/partners/realm-tactics',
        'Launch the partner page, complete tutorial stages 1-5, and upload your profile rank screenshot.'
      );
    }

    const insertTask = db.prepare(`
      INSERT INTO tasks (
        category_id, gaming_level_id, task_type, title, description, external_url,
        instructions, required_activity, reward_points, reward_usd, estimated_minutes,
        max_participants, per_user_limit, daily_limit, verification_method, proof_required,
        proof_instructions, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active')
    `);

    const seedTasks = [
      [
        getCatId('gaming-tasks'),
        firstLevelId,
        'gaming',
        'Realm Tactics — Reach Commander Rank 5',
        'Complete the tactical onboarding campaign and reach Commander Rank 5.',
        'https://example.com/partners/realm-tactics',
        '1. Open the partner game link.\n2. Complete onboarding chapters 1 through 5.\n3. Capture a full-screen screenshot showing your Commander Rank 5 badge and player ID.',
        'Reach Commander Rank 5 and submit profile screenshot',
        250,
        2.5,
        25,
        500,
        1,
        1,
        'screenshot_proof',
        1,
        'Upload an uncropped screenshot displaying Rank 5 and your account username.',
      ],
      [
        getCatId('watch-advertisements'),
        null,
        'advertisement',
        'FinTech Ledger Spring Showcase Ad',
        'Watch the 45-second verified sponsor announcement and verify the displayed campaign code.',
        'https://example.com/partners/fintech-showcase',
        '1. Visit the sponsor showcase page.\n2. Watch the full 45-second presentation.\n3. Record the campaign reference code displayed at the end and include it in your proof notes.',
        'View full 45-second sponsor showcase and submit campaign reference',
        60,
        0.6,
        2,
        1000,
        1,
        1,
        'manual_admin',
        1,
        'Submit a screenshot of the completion banner along with the campaign code in notes.',
      ],
      [
        getCatId('visit-websites'),
        null,
        'website_visit',
        'CloudVault Enterprise Security Audit Page',
        'Inspect the partner security compliance portal and verify the ISO certification year.',
        'https://example.com/partners/cloudvault-audit',
        '1. Open the CloudVault portal.\n2. Browse the Compliance & Encryption overview.\n3. Submit a screenshot of the footer compliance notice and note the certification standard.',
        'Browse security compliance page and confirm certification details',
        50,
        0.5,
        3,
        1500,
        1,
        1,
        'screenshot_proof',
        1,
        'Attach a browser screenshot showing the visited compliance section.',
      ],
      [
        getCatId('video-watching'),
        null,
        'video_watch',
        'Merchant Treasury Walkthrough Briefing',
        'Watch the 3-minute product briefing video and provide a concise 2-sentence summary.',
        'https://example.com/partners/treasury-briefing',
        '1. Open the briefing video.\n2. Watch all chapters covering instant settlement reconciliation.\n3. Write a 2-sentence summary of the settlement workflow in your submission.',
        'Watch full walkthrough and submit accurate summary',
        90,
        0.9,
        4,
        800,
        1,
        1,
        'manual_admin',
        1,
        'Enter your 2-sentence summary in the notes field and upload a completion screenshot.',
      ],
      [
        getCatId('app-and-website-reviews'),
        null,
        'review',
        'PayPulse Mobile UX Usability Feedback',
        'Test the public interactive prototype and submit constructive UX feedback.',
        'https://example.com/partners/paypulse-ux',
        '1. Explore the PayPulse public onboarding prototype.\n2. Note at least two concrete usability strengths or improvement ideas.\n3. Submit your honest QA review notes with a screenshot.',
        'Provide genuine UX usability evaluation (minimum 30 words)',
        180,
        1.8,
        10,
        300,
        1,
        1,
        'manual_admin',
        1,
        'Include at least 30 words of authentic usability feedback plus a screenshot.',
      ],
      [
        getCatId('youtube-subscribe'),
        null,
        'social_youtube',
        'Nordic Design Studio Official Channel Discovery',
        'Explore the partner design documentary channel and bookmark their architecture playlist.',
        'https://example.com/partners/nordic-studio-channel',
        '1. Open the official studio channel.\n2. Review the latest architecture case study episode.\n3. Share your honest impression and upload confirmation screenshot if you choose to follow.',
        'Opt-in official channel discovery & episode review',
        75,
        0.75,
        3,
        1000,
        1,
        1,
        'screenshot_proof',
        1,
        'Upload a screenshot showing the channel episode page.',
      ],
      [
        getCatId('social-media-likes'),
        null,
        'social_like',
        'GreenGrid Clean Energy Launch Announcement',
        'Read the official product launch post and verify authentic community engagement.',
        'https://example.com/partners/greengrid-launch',
        '1. Visit the GreenGrid announcement post.\n2. Read the release highlights.\n3. Upload a screenshot confirming your genuine interaction.',
        'Authentic interaction with verified announcement',
        45,
        0.45,
        2,
        1200,
        1,
        1,
        'screenshot_proof',
        1,
        'Upload a screenshot showing your interaction on the official post.',
      ],
      [
        getCatId('follow-social-media-accounts'),
        null,
        'social_follow',
        'Veritas FinTech Community Updates',
        'Connect with the official Veritas FinTech announcements profile for release alerts.',
        'https://example.com/partners/veritas-community',
        '1. Open the verified Veritas FinTech profile.\n2. Follow for quarterly security briefings.\n3. Submit a screenshot confirming profile connection.',
        'Opt-in follow of verified community profile',
        55,
        0.55,
        2,
        1000,
        1,
        1,
        'screenshot_proof',
        1,
        'Attach a screenshot displaying your connected profile view.',
      ],
      [
        getCatId('custom-tasks'),
        null,
        'custom',
        'Q4 E-Commerce Checkout Latency Survey',
        'Complete a 5-question merchant checkout experience survey for partner benchmarking.',
        'https://example.com/partners/checkout-survey',
        '1. Open the partner survey form.\n2. Answer all 5 merchant experience questions thoughtfully.\n3. Save the survey confirmation ID and upload the confirmation screen.',
        'Complete 5-question survey and submit confirmation ID',
        150,
        1.5,
        6,
        400,
        1,
        1,
        'manual_admin',
        1,
        'Enter your survey confirmation code and attach the completion screenshot.',
      ],
    ];

    for (const row of seedTasks) {
      insertTask.run(...row);
    }
  }
}
