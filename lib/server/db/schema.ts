import type { DatabaseSync } from "node:sqlite"

/**
 * How many ratings a worker's average is made of. Older databases get the column here,
 * and their average counted every finished job.
 */
function addReviewCount(database: DatabaseSync) {
  const exists = () =>
    database.prepare("SELECT 1 FROM pragma_table_info('users') WHERE name = 'review_count'").get()
  if (exists()) return

  database.exec("BEGIN IMMEDIATE")
  try {
    // Another process may have added it while we waited for the lock.
    if (!exists()) {
      database.exec(`
        ALTER TABLE users ADD COLUMN review_count INTEGER NOT NULL DEFAULT 0;
        UPDATE users SET review_count = completed_projects WHERE average_review > 0;
      `)
    }
    database.exec("COMMIT")
  } catch (error) {
    database.exec("ROLLBACK")
    throw error
  }
}

/** The database itself refuses to change or remove a review, whatever code asks it to. */
export const REVIEW_LOCKS = `
  CREATE TRIGGER IF NOT EXISTS reviews_only_once BEFORE INSERT ON reviews
  WHEN EXISTS (
    SELECT 1 FROM reviews
    WHERE id = NEW.id OR (hire_id = NEW.hire_id AND author_user_id = NEW.author_user_id)
  )
  BEGIN SELECT RAISE(ABORT, 'This job was already reviewed'); END;

  CREATE TRIGGER IF NOT EXISTS reviews_no_update BEFORE UPDATE ON reviews
  BEGIN SELECT RAISE(ABORT, 'Reviews cannot be changed'); END;

  CREATE TRIGGER IF NOT EXISTS reviews_no_delete BEFORE DELETE ON reviews
  BEGIN SELECT RAISE(ABORT, 'Reviews cannot be deleted'); END;
`

export function initializeSchema(database: DatabaseSync) {
  database.exec(`
    PRAGMA journal_mode = WAL;

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      role TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      demo_code TEXT NOT NULL,
      name TEXT NOT NULL,
      company TEXT,
      contact_name TEXT,
      headline TEXT,
      bio TEXT,
      industry TEXT,
      location TEXT NOT NULL,
      currency TEXT NOT NULL,
      trust_score INTEGER NOT NULL DEFAULT 0,
      wallet_balance_ngwee INTEGER NOT NULL DEFAULT 0,
      availability TEXT,
      hourly_rate_ngwee INTEGER,
      monthly_hiring_budget_ngwee INTEGER,
      hires_this_quarter INTEGER NOT NULL DEFAULT 0,
      dispute_rate REAL NOT NULL DEFAULT 0,
      total_earnings_ngwee INTEGER NOT NULL DEFAULT 0,
      completed_projects INTEGER NOT NULL DEFAULT 0,
      average_review REAL NOT NULL DEFAULT 0,
      average_response_hours REAL NOT NULL DEFAULT 0,
      completion_rate REAL NOT NULL DEFAULT 0,
      peer_review_avg REAL NOT NULL DEFAULT 0,
      forum_activity INTEGER NOT NULL DEFAULT 0,
      response_time_min INTEGER NOT NULL DEFAULT 0,
      report_count INTEGER NOT NULL DEFAULT 0,
      identity_verification TEXT,
      skills_verification TEXT,
      payments_verification TEXT,
      business_verification TEXT,
      compliance_verification TEXT,
      skills_json TEXT NOT NULL DEFAULT '[]',
      specialties_json TEXT NOT NULL DEFAULT '[]',
      certifications_json TEXT NOT NULL DEFAULT '[]',
      tools_json TEXT NOT NULL DEFAULT '[]',
      job_categories_json TEXT NOT NULL DEFAULT '[]',
      preferred_work_modes_json TEXT NOT NULL DEFAULT '[]',
      trust_history_json TEXT NOT NULL DEFAULT '[]',
      earnings_history_json TEXT NOT NULL DEFAULT '[]',
      achievements_json TEXT NOT NULL DEFAULT '[]',
      weekly_applications_json TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS jobs (
      id TEXT PRIMARY KEY,
      employer_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      company TEXT NOT NULL,
      category TEXT NOT NULL,
      tags_json TEXT NOT NULL DEFAULT '[]',
      location TEXT NOT NULL,
      work_mode TEXT NOT NULL,
      remote INTEGER NOT NULL DEFAULT 0,
      rate_type TEXT NOT NULL,
      status TEXT NOT NULL,
      budget_min_ngwee INTEGER NOT NULL,
      budget_max_ngwee INTEGER NOT NULL,
      currency TEXT NOT NULL,
      description TEXT NOT NULL,
      posted_at TEXT NOT NULL,
      views INTEGER NOT NULL DEFAULT 0,
      applications INTEGER NOT NULL DEFAULT 0,
      interviews INTEGER NOT NULL DEFAULT 0,
      hires INTEGER NOT NULL DEFAULT 0,
      shift_hours REAL,
      requires_transport INTEGER NOT NULL DEFAULT 0,
      requires_equipment INTEGER NOT NULL DEFAULT 0,
      certifications_json TEXT NOT NULL DEFAULT '[]',
      tools_json TEXT NOT NULL DEFAULT '[]',
      experience_level TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS work_settings (
      user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      area_id TEXT NOT NULL,
      travel_km INTEGER NOT NULL,
      available INTEGER NOT NULL,
      services_json TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    -- A quick task is a job with a fixed price that the first suitable worker can accept.
    CREATE TABLE IF NOT EXISTS quick_tasks (
      job_id TEXT PRIMARY KEY REFERENCES jobs(id) ON DELETE CASCADE,
      service_id TEXT NOT NULL,
      area_id TEXT,
      directions TEXT NOT NULL,
      offered_to TEXT REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS applications (
      id TEXT PRIMARY KEY,
      job_id TEXT NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
      employer_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      freelancer_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      status TEXT NOT NULL,
      cover_letter TEXT NOT NULL,
      proposed_rate_ngwee INTEGER NOT NULL,
      rate_type TEXT NOT NULL,
      estimated_days INTEGER NOT NULL,
      fit_score INTEGER NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE(job_id, freelancer_id)
    );

    CREATE TABLE IF NOT EXISTS hires (
      id TEXT PRIMARY KEY,
      job_id TEXT NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
      application_id TEXT NOT NULL UNIQUE REFERENCES applications(id) ON DELETE CASCADE,
      employer_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      freelancer_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      status TEXT NOT NULL,
      amount_ngwee INTEGER NOT NULL,
      currency TEXT NOT NULL,
      scope_summary TEXT NOT NULL,
      completion_summary TEXT,
      start_date TEXT NOT NULL,
      submitted_at TEXT,
      completed_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS escrows (
      id TEXT PRIMARY KEY,
      hire_id TEXT NOT NULL UNIQUE REFERENCES hires(id) ON DELETE CASCADE,
      job_id TEXT NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
      employer_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      freelancer_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      amount_ngwee INTEGER NOT NULL,
      currency TEXT NOT NULL,
      status TEXT NOT NULL,
      hold_reference TEXT NOT NULL UNIQUE,
      release_eta TEXT NOT NULL,
      message TEXT NOT NULL,
      dispute_reason TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      released_at TEXT
    );

    CREATE TABLE IF NOT EXISTS reviews (
      id TEXT PRIMARY KEY,
      hire_id TEXT NOT NULL REFERENCES hires(id) ON DELETE CASCADE,
      job_id TEXT NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
      author_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      subject_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      rating INTEGER NOT NULL,
      comment TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS disputes (
      id TEXT PRIMARY KEY,
      escrow_id TEXT NOT NULL REFERENCES escrows(id) ON DELETE CASCADE,
      hire_id TEXT NOT NULL REFERENCES hires(id) ON DELETE CASCADE,
      opened_by_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      reason TEXT NOT NULL,
      status TEXT NOT NULL,
      resolution TEXT,
      created_at TEXT NOT NULL,
      resolved_at TEXT
    );

    CREATE TABLE IF NOT EXISTS fraud_flags (
      id TEXT PRIMARY KEY,
      account TEXT NOT NULL,
      account_id TEXT NOT NULL,
      type TEXT NOT NULL,
      severity TEXT NOT NULL,
      confidence REAL NOT NULL,
      detected_at TEXT NOT NULL,
      reason TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS trust_events (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      type TEXT NOT NULL,
      effect REAL NOT NULL,
      note TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS activity_logs (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      kind TEXT NOT NULL,
      title TEXT NOT NULL,
      detail TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      role TEXT NOT NULL,
      created_at TEXT NOT NULL,
      expires_at TEXT NOT NULL
    );

    -- Demo accounts have no row here and sign in with a demo code instead.
    CREATE TABLE IF NOT EXISTS credentials (
      user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      password_hash TEXT NOT NULL
    );

    -- One use each. Only a hash is kept, so nobody can read a code back out.
    CREATE TABLE IF NOT EXISTS recovery_codes (
      user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      code_hash TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS rate_events (
      key TEXT NOT NULL,
      expires_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS suspensions (
      user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      reason TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    -- The post a flag is about, so an admin can act on it.
    CREATE TABLE IF NOT EXISTS flag_targets (
      flag_id TEXT PRIMARY KEY REFERENCES fraud_flags(id) ON DELETE CASCADE,
      kind TEXT NOT NULL,
      target_id TEXT NOT NULL,
      reporter_id TEXT
    );

    -- What admins did and why. Rows are only ever added.
    CREATE TABLE IF NOT EXISTS admin_actions (
      id TEXT PRIMARY KEY,
      admin_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      action TEXT NOT NULL,
      target TEXT NOT NULL,
      reason TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    -- A service a worker sells at a set price.
    CREATE TABLE IF NOT EXISTS offers (
      id TEXT PRIMARY KEY,
      worker_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      service_id TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      price_ngwee INTEGER NOT NULL,
      delivery_days INTEGER NOT NULL,
      status TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    -- An ordered service is a job with this row beside it.
    CREATE TABLE IF NOT EXISTS service_orders (
      job_id TEXT PRIMARY KEY REFERENCES jobs(id) ON DELETE CASCADE,
      offer_id TEXT NOT NULL REFERENCES offers(id) ON DELETE CASCADE,
      directions TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS topics (
      id TEXT PRIMARY KEY,
      board_id TEXT NOT NULL,
      author_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      removed INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      last_post_at TEXT NOT NULL
    );

    -- The first post of a topic is its opening message.
    CREATE TABLE IF NOT EXISTS posts (
      id TEXT PRIMARY KEY,
      topic_id TEXT NOT NULL REFERENCES topics(id) ON DELETE CASCADE,
      author_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      body TEXT NOT NULL,
      removed INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS thanks (
      post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      PRIMARY KEY (post_id, user_id)
    );

    -- pot_ngwee is money already taken from the owner's wallet.
    CREATE TABLE IF NOT EXISTS bug_hunts (
      id TEXT PRIMARY KEY,
      owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      scope TEXT NOT NULL,
      out_of_scope TEXT NOT NULL,
      low_ngwee INTEGER NOT NULL,
      medium_ngwee INTEGER NOT NULL,
      high_ngwee INTEGER NOT NULL,
      pot_ngwee INTEGER NOT NULL CHECK (pot_ngwee >= 0),
      status TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS findings (
      id TEXT PRIMARY KEY,
      hunt_id TEXT NOT NULL REFERENCES bug_hunts(id) ON DELETE CASCADE,
      finder_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      severity TEXT NOT NULL,
      steps TEXT NOT NULL,
      expected TEXT NOT NULL,
      actual TEXT NOT NULL,
      proof TEXT NOT NULL,
      status TEXT NOT NULL,
      reject_reason TEXT,
      reply TEXT,
      paid_ngwee INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      decided_at TEXT
    );

    CREATE INDEX IF NOT EXISTS idx_rate_events_key ON rate_events(key);
    CREATE INDEX IF NOT EXISTS idx_offers_worker_id ON offers(worker_id);
    CREATE INDEX IF NOT EXISTS idx_topics_board_id ON topics(board_id);
    CREATE INDEX IF NOT EXISTS idx_posts_topic_id ON posts(topic_id);
    CREATE INDEX IF NOT EXISTS idx_findings_hunt_id ON findings(hunt_id);
    CREATE INDEX IF NOT EXISTS idx_jobs_employer_id ON jobs(employer_id);
    CREATE INDEX IF NOT EXISTS idx_applications_job_id ON applications(job_id);
    CREATE INDEX IF NOT EXISTS idx_applications_freelancer_id ON applications(freelancer_id);
    CREATE INDEX IF NOT EXISTS idx_hires_employer_id ON hires(employer_id);
    CREATE INDEX IF NOT EXISTS idx_hires_freelancer_id ON hires(freelancer_id);
    CREATE INDEX IF NOT EXISTS idx_escrows_hire_id ON escrows(hire_id);
    CREATE INDEX IF NOT EXISTS idx_reviews_subject_user_id ON reviews(subject_user_id);
    CREATE INDEX IF NOT EXISTS idx_activity_logs_user_id ON activity_logs(user_id);
    CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id);
  `)
  addReviewCount(database)
  database.exec(REVIEW_LOCKS)
}
