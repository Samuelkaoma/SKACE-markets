import type { DatabaseSync } from "node:sqlite"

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
}
