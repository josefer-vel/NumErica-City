import { AsyncLocalStorage } from 'node:async_hooks';
import { readFileSync } from 'node:fs';
import pg, { type PoolClient } from 'pg';
import 'dotenv/config';

const host = process.env.NUMERICA_DB_HOST;
const user = process.env.NUMERICA_DB_USER;
const password = process.env.NUMERICA_DB_PASSWORD;
const schema = process.env.NUMERICA_DB_SCHEMA || 'numerica_curso';
if (schema !== 'numerica_pilot' && schema !== 'numerica_curso') {
  throw Error('Esquema de almacenamiento de Numérica City no permitido.');
}
if (!host || !user || !password) throw Error('Falta la configuración privada de PostgreSQL.');
const pool = new pg.Pool({
  host, user, password, port: 5432, database: 'postgres',
  ssl: { rejectUnauthorized: true,
    ca: host.endsWith('.pooler.supabase.com')
      ? readFileSync(new URL('./supabase-root.crt', import.meta.url), 'utf8') : undefined,
  },
  max: 3, connectionTimeoutMillis: 10000, idleTimeoutMillis: 15000,
  query_timeout: 12000, keepAlive: true, application_name: schema,
});
pool.on('error', () => console.error('Se interrumpió una conexión inactiva de almacenamiento.'));
const txContext = new AsyncLocalStorage<PoolClient>();
const prepared = new WeakSet<PoolClient>();

async function checkout() {
  const client = await pool.connect();
  try {
    if (!prepared.has(client)) {
      await client.query(`SET search_path TO ${schema}, pg_catalog`);
      await client.query('SET statement_timeout TO 10000');
      prepared.add(client);
    }
    return client;
  } catch (error) { client.release(true); throw error; }
}
async function query(sql: string, args: unknown[] = []) {
  const transaction = txContext.getStore();
  if (transaction) return transaction.query(sql, args);
  const client = await checkout();
  try { return await client.query(sql, args); }
  finally { client.release(); }
}

export const db = {
  prepare(text: string) {
    let n = 0;
    let sql = text.replace(/\?/g, () => '$' + (++n));
    if (/^INSERT OR IGNORE INTO/i.test(sql.trim())) {
      sql = sql.replace(/INSERT OR IGNORE INTO/i, 'INSERT INTO') + ' ON CONFLICT DO NOTHING';
    }
    return {
      get: async (...args: unknown[]) => (await query(sql, args)).rows[0],
      all: async (...args: unknown[]) => (await query(sql, args)).rows,
      run: async (...args: unknown[]) => ({ changes: (await query(sql, args)).rowCount ?? 0 }),
    };
  },
  async transaction<T>(fn: () => Promise<T>): Promise<T> {
    if (txContext.getStore()) throw Error('Transacción de almacenamiento anidada.');
    const client = await checkout();
    let destroy = false;
    try {
      await client.query('BEGIN');
      const result = await txContext.run(client, fn);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      try { await client.query('ROLLBACK'); } catch { destroy = true; }
      throw error;
    } finally { client.release(destroy); }
  },
};

export class EvidenceQuota extends Error {}

export async function initializeStorage() {
  console.info('Pilot storage: checking connection.');
  await pool.query('SELECT 1');
  console.info('Pilot storage: connection verified; checking schema.');
  await pool.query(`CREATE SCHEMA IF NOT EXISTS ${schema}`);
  await db.transaction(async () => {
    const statements = `

  CREATE TABLE IF NOT EXISTS settings (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    is_active INTEGER NOT NULL DEFAULT 1,
    start_date TEXT NOT NULL,
    duration_days INTEGER NOT NULL DEFAULT 21,
    teacher_email TEXT NOT NULL DEFAULT 'docente@example.invalid',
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

  CREATE TABLE IF NOT EXISTS evidence (
    filename TEXT PRIMARY KEY,
    student_id TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
    content BYTEA NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_evidence_owner ON evidence(student_id);
  CREATE TABLE IF NOT EXISTS evidence_quota (
    id INTEGER PRIMARY KEY CHECK (id = 1)
  );
  INSERT INTO evidence_quota (id) VALUES (1) ON CONFLICT DO NOTHING;
  ALTER TABLE settings ENABLE ROW LEVEL SECURITY;
  ALTER TABLE admin_credentials ENABLE ROW LEVEL SECURITY;
  ALTER TABLE groups ENABLE ROW LEVEL SECURITY;
  ALTER TABLE students ENABLE ROW LEVEL SECURITY;
  ALTER TABLE student_credentials ENABLE ROW LEVEL SECURITY;
  ALTER TABLE submissions ENABLE ROW LEVEL SECURITY;
  ALTER TABLE evidence ENABLE ROW LEVEL SECURITY;
  ALTER TABLE evidence_quota ENABLE ROW LEVEL SECURITY;

  `.split(';').map(s => s.trim()).filter(Boolean);
    for (const sql of statements) await query(sql);
  });
  const now = new Date().toISOString();
  const existingSettings = await db.prepare('SELECT id FROM settings WHERE id = 1').get();
  if (!existingSettings) {
    const start = new Date(process.env.NUMERICA_INITIAL_START || (schema === 'numerica_pilot' ? now : ''));
    const duration = Number(process.env.NUMERICA_INITIAL_DAYS || (schema === 'numerica_pilot' ? '21' : ''));
    const active = process.env.NUMERICA_INITIAL_ACTIVE || (schema === 'numerica_pilot' ? '1' : '');
    if (!Number.isFinite(start.getTime()) || !Number.isInteger(duration) || duration < 1 || duration > 90 ||
        (active !== '0' && active !== '1')) {
      throw new Error('Falta la ventana de práctica confirmada para iniciar el almacenamiento del curso.');
    }
    await db.prepare(`INSERT INTO settings
      (id, is_active, start_date, duration_days, teacher_email, updated_at)
      VALUES (1, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING`).run(Number(active), start.toISOString(), duration, 'docente@example.invalid', now);
  }
  console.info('Pilot storage: ready.');
}

export async function storeEvidence(studentId: string, entries: {filename: string; buffer: Buffer}[], oldRefs: string[]) {
  if (entries.length === 0) return;
  if (!txContext.getStore()) throw Error('La escritura de archivos requiere una transacción.');
  // Serialize only the quota check and write, not the submission queries.
  await query('SELECT id FROM evidence_quota WHERE id = 1 FOR UPDATE');
  const names = [...new Set(oldRefs.map(ref => ref.replace(/^\/api\/uploads\//, '')).filter(Boolean))];
  const size = entries.reduce((sum, e) => sum + e.buffer.length, 0);
  const args: unknown[] = [studentId, names, size, 250 * 1024 * 1024];
  const tuples = entries.map(({filename, buffer}) => {
    const k = args.length + 1;
    args.push(filename, buffer);
    return `($${k}::text, $${k+1}::bytea)`;
  });
  const result = await query(`
    WITH removed AS (
      DELETE FROM evidence WHERE student_id = $1 AND filename = ANY($2::text[])
      RETURNING octet_length(content) AS bytes
    ), quota AS (
      SELECT (SELECT COALESCE(SUM(octet_length(content)), 0) FROM evidence)
           - (SELECT COALESCE(SUM(bytes), 0) FROM removed)
           + $3::bigint <= $4::bigint AS ok
    )
    INSERT INTO evidence (filename, student_id, content)
    SELECT incoming.filename, $1, incoming.content
    FROM (VALUES ${tuples.join(', ')}) incoming(filename, content)
    CROSS JOIN quota WHERE quota.ok
  `, args);
  if (result.rowCount !== entries.length) {
    throw new EvidenceQuota('Se alcanzó el límite de archivos de la prueba.');
  }
}

export async function getActivitySettings() {
  const row = await db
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
