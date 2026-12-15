import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const configuredData = process.env.NUMERICA_DATA_DIR?.trim();
if (configuredData && !path.isAbsolute(configuredData)) throw new Error('NUMERICA_DATA_DIR debe ser una ruta absoluta.');
export const DATA_DIR = configuredData || path.resolve(process.cwd(), 'data');
export const UPLOADS_DIR = path.resolve(DATA_DIR, 'uploads');

fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
fs.mkdirSync(UPLOADS_DIR, { recursive: true, mode: 0o700 });

const dbPath = path.resolve(DATA_DIR, 'numerica_city.db');
export const db = new DatabaseSync(dbPath);

// High-concurrency SQLite optimization for 200+ simultaneous users
db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA synchronous = FULL;
  PRAGMA busy_timeout = 5000;
  PRAGMA foreign_keys = ON;
`);

db.exec(`
  CREATE TABLE IF NOT EXISTS settings (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    is_active INTEGER NOT NULL DEFAULT 1,
    start_date TEXT NOT NULL,
    duration_days INTEGER NOT NULL DEFAULT 21,
    teacher_email TEXT NOT NULL DEFAULT 'jose_velandia@cun.edu.co',
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS admin_credentials (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    passcode_hash TEXT NOT NULL,
    claimed_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS groups (
    group_code TEXT PRIMARY KEY,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS students (
    id TEXT PRIMARY KEY,
    full_name TEXT NOT NULL,
    institutional_code TEXT NOT NULL UNIQUE,
    email TEXT NOT NULL,
    group_code TEXT NOT NULL,
    avatar_id TEXT NOT NULL DEFAULT 'explorer',
    contribution TEXT NOT NULL DEFAULT '',
    pos_x REAL NOT NULL DEFAULT 7.5,
    pos_y REAL NOT NULL DEFAULT 9.5,
    created_at TEXT NOT NULL,
    last_active_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS student_credentials (
    student_id TEXT PRIMARY KEY REFERENCES students(id) ON DELETE CASCADE,
    passcode_hash TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_students_group ON students(group_code);
  CREATE INDEX IF NOT EXISTS idx_students_code ON students(institutional_code);

  CREATE TABLE IF NOT EXISTS submissions (
    id TEXT PRIMARY KEY,
    student_id TEXT NOT NULL,
    checkpoint_id INTEGER NOT NULL CHECK (checkpoint_id BETWEEN 1 AND 4),
    procedure_text TEXT NOT NULL DEFAULT '',
    answers_json TEXT NOT NULL DEFAULT '{}',
    is_validated INTEGER NOT NULL DEFAULT 0,
    validation_score REAL NOT NULL DEFAULT 0,
    validation_notes TEXT NOT NULL DEFAULT '',
    geogebra_image_ref TEXT NOT NULL DEFAULT '',
    geogebra_filename TEXT NOT NULL DEFAULT '',
    excel_filename TEXT NOT NULL DEFAULT '',
    excel_file_ref TEXT NOT NULL DEFAULT '',
    excel_summary TEXT NOT NULL DEFAULT '',
    submitted_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    UNIQUE(student_id, checkpoint_id),
    FOREIGN KEY(student_id) REFERENCES students(id) ON DELETE CASCADE
  );

  CREATE INDEX IF NOT EXISTS idx_submissions_student ON submissions(student_id);
  CREATE INDEX IF NOT EXISTS idx_submissions_image ON submissions(geogebra_image_ref);
  CREATE INDEX IF NOT EXISTS idx_submissions_excel ON submissions(excel_file_ref);
`);

// Initialize default 3-week (21 days) window if settings row doesn't exist
const existingSettings = db.prepare('SELECT id FROM settings WHERE id = 1').get();
if (!existingSettings) {
  const nowIso = new Date().toISOString();
  db.prepare(
    'INSERT INTO settings (id, is_active, start_date, duration_days, teacher_email, updated_at) VALUES (1, 1, ?, 21, ?, ?)'
  ).run(nowIso, 'jose_velandia@cun.edu.co', nowIso);
}

export function getActivitySettings() {
  const row = db
    .prepare('SELECT is_active, start_date, duration_days, teacher_email, updated_at FROM settings WHERE id = 1')
    .get() as {
    is_active: number;
    start_date: string;
    duration_days: number;
    teacher_email: string;
    updated_at: string;
  };

  const startMs = new Date(row.start_date).getTime();
  const endMs = startMs + row.duration_days * 24 * 60 * 60 * 1000;
  const isExpired = Date.now() >= endMs;
  const isActive = row.is_active === 1;

  return {
    isActive,
    startDate: row.start_date,
    durationDays: row.duration_days,
    endDate: new Date(endMs).toISOString(),
    isExpired,
    isLocked: !isActive || isExpired,
    teacherEmail: row.teacher_email,
    updatedAt: row.updated_at,
  };
}
