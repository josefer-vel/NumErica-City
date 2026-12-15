import crypto from 'node:crypto';
import fs from 'node:fs';
import { createServer } from 'node:http';
import path from 'node:path';
import 'dotenv/config';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import { WebSocket, WebSocketServer } from 'ws';
import {
  getTeacherAuthStatus,
  hashPasscode,
  hashStudentPasscode,
  verifyStudentPasscode,
  verifyToken,
  requireAuth,
  signToken,
  verifyTeacherPasscode,
  type AuthedRequest,
} from './server/auth.ts';
import { db, getActivitySettings, UPLOADS_DIR } from './server/db.ts';
import { validateCheckpoint } from './src/lib/mathValidation.ts';
import type { AvatarId, CheckpointSubmission, PeerPlayer, StudentProfile, TeacherStudentRow } from './src/types.ts';

if (process.env.NODE_ENV === 'production' &&
    (!process.env.NUMERICA_DATA_DIR || (process.env.SESSION_SECRET?.trim().length ?? 0) < 32 ||
     (process.env.TEACHER_PASSCODE?.length ?? 0) < 12)) {
  throw new Error('Configura un directorio de datos persistente y credenciales privadas antes de arrancar en producción.');
}
const PORT = Number(process.env.PORT || 3000);
const VALID_AVATARS = new Set<string>(['explorer', 'scientist', 'engineer', 'analyst']);

function sanitizeString(input: unknown, maxLen: number): string {
  if (typeof input !== 'string') return '';
  return input.trim().slice(0, maxLen);
}

function mapSubmissionRow(row: Record<string, unknown>): CheckpointSubmission {
  let answers: Record<string, string> = {};
  try {
    answers = JSON.parse(String(row.answers_json || '{}'));
  } catch {
    answers = {};
  }
  return {
    id: String(row.id),
    studentId: String(row.student_id),
    checkpointId: Number(row.checkpoint_id) as 1 | 2 | 3 | 4,
    procedureText: String(row.procedure_text || ''),
    answers,
    isValidated: Number(row.is_validated) === 1,
    validationScore: Number(row.validation_score || 0),
    validationNotes: String(row.validation_notes || ''),
    geogebraImageRef: String(row.geogebra_image_ref || ''),
    geogebraFilename: String(row.geogebra_filename || ''),
    excelFilename: String(row.excel_filename || ''),
    excelFileRef: String(row.excel_file_ref || ''),
    excelSummary: String(row.excel_summary || ''),
    submittedAt: String(row.submitted_at || ''),
    updatedAt: String(row.updated_at || ''),
  };
}

function mapStudentRow(row: Record<string, unknown>): StudentProfile {
  return {
    id: String(row.id),
    fullName: String(row.full_name),
    institutionalCode: String(row.institutional_code),
    email: String(row.email),
    groupCode: String(row.group_code),
    avatarId: (VALID_AVATARS.has(String(row.avatar_id)) ? String(row.avatar_id) : 'explorer') as AvatarId,
    contribution: String(row.contribution || ''),
    posX: Number(row.pos_x ?? 7.5),
    posY: Number(row.pos_y ?? 9.5),
    createdAt: String(row.created_at),
    lastActiveAt: String(row.last_active_at),
  };
}

function getTeamMembers(groupCode: string) {
  const members = db
    .prepare(
      `SELECT s.id, s.full_name, s.institutional_code, s.email, s.contribution, s.avatar_id,
              (SELECT COUNT(*) FROM submissions sub WHERE sub.student_id = s.id AND sub.is_validated = 1) AS completed_count
       FROM students s
       WHERE s.group_code = ?
       ORDER BY s.created_at ASC`
    )
    .all(groupCode) as Record<string, unknown>[];

  return members.map((m) => ({
    id: String(m.id),
    fullName: String(m.full_name),
    institutionalCode: String(m.institutional_code),
    email: String(m.email),
    contribution: String(m.contribution || ''),
    avatarId: String(m.avatar_id || 'explorer') as AvatarId,
    completedCount: Number(m.completed_count || 0),
  }));
}

function computeStudentRubric(
  teamMembersCount: number,
  contribution: string,
  submissions: CheckpointSubmission[]
) {
  // 1. Trabajo grupal (10% = 0.50): 3-5 integrantes y registro de aporte
  let grupal = 0;
  if (teamMembersCount >= 3 && teamMembersCount <= 5) {
    grupal = contribution.trim().length >= 10 ? 0.5 : 0.35;
  } else if (teamMembersCount >= 2) {
    grupal = contribution.trim().length >= 10 ? 0.3 : 0.2;
  } else {
    grupal = contribution.trim().length >= 10 ? 0.15 : 0.05;
  }

  // 2. Presentación y entrega (20% = 1.00): 4 puntos completos validados
  const validatedCount = submissions.filter((s) => s.isValidated).length;
  const entrega = Number(((validatedCount / 4) * 1.0).toFixed(2));

  // 3. Uso de GeoGebra (15% = 0.75): 4 pantallazos adjuntos
  const geogebraCount = submissions.filter((s) => Boolean(s.geogebraImageRef)).length;
  const geogebra = Number(((geogebraCount / 4) * 0.75).toFixed(2));

  // 4. Uso de Excel (15% = 0.75): 4 evidencias vinculadas
  const excelCount = submissions.filter((s) => Boolean(s.excelFileRef || s.excelFilename)).length;
  const excel = Number(((excelCount / 4) * 0.75).toFixed(2));

  // 5. Procedimiento matemático paso a paso (20% = 1.00)
  const procPoints = submissions.reduce((acc, s) => {
    const len = s.procedureText.trim().length;
    if (len >= 120) return acc + 0.25;
    if (len >= 40) return acc + 0.18;
    if (len > 0) return acc + 0.08;
    return acc;
  }, 0);
  const procedimiento = Number(Math.min(1.0, procPoints).toFixed(2));

  // 6. Precisión e interpretación de resultados (20% = 1.00)
  const avgValScore =
    submissions.length > 0
      ? submissions.reduce((acc, s) => acc + s.validationScore, 0) / 400
      : 0;
  const precision = Number(Math.min(1.0, avgValScore).toFixed(2));

  const rawTotal = grupal + entrega + geogebra + excel + procedimiento + precision;
  const finalGrade = Number(Math.max(1.0, Math.min(5.0, rawTotal)).toFixed(2));

  return {
    grupal,
    entrega,
    geogebra,
    excel,
    procedimiento,
    precision,
    finalGrade,
    geogebraCount,
    excelCount,
    validatedCount,
  };
}

function saveBase64Upload(
  base64Data: string,
  allowedExts: string[],
  maxBytes: number,
  originalName: string
): { filename: string; refUrl: string } | null {
  const match = base64Data.match(/^data:([^;]+);base64,([A-Za-z0-9+/=]+)$/);
  const rawBase64 = match ? match[2] : base64Data;
  const buffer = Buffer.from(rawBase64, 'base64');
  if (buffer.length === 0 || buffer.length > maxBytes) {
    return null;
  }

  const ext = path.extname(originalName).toLowerCase().replace('.', '');
  if (!allowedExts.includes(ext)) {
    return null;
  }

  // Magic-byte validation for images and zip-based xlsx
  if (ext === 'png' && buffer.subarray(0, 4).toString('hex') !== '89504e47') return null;
  if ((ext === 'jpg' || ext === 'jpeg') && buffer.subarray(0, 2).toString('hex') !== 'ffd8') return null;
  if (ext === 'webp' && buffer.subarray(0, 4).toString('ascii') !== 'RIFF') return null;
  if (ext === 'xlsx' && buffer.subarray(0, 2).toString('ascii') !== 'PK') return null;

  const safeFilename = `${crypto.randomUUID()}.${ext}`;
  const targetPath = path.resolve(UPLOADS_DIR, safeFilename);
  if (!targetPath.startsWith(UPLOADS_DIR + path.sep)) return null;

  fs.writeFileSync(targetPath, buffer, { mode: 0o600 });
  return { filename: safeFilename, refUrl: `/api/uploads/${safeFilename}` };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '8mb' }));

  const httpServer = createServer(app);
  const wss = new WebSocketServer({ server: httpServer, path: '/ws', maxPayload: 4096, perMessageDeflate: false });

  // Keep one public snapshot for reconnects; send incremental changes thereafter.
  type VisiblePlayer = [string, number, number, number];
  type Online = { ws: WebSocket; player: PeerPlayer; role: 'student' | 'teacher'; exp: number; seq: number; visible: Map<string, VisiblePlayer> };
  const onlinePlayers = new Map<string, Online>();
  const studentConnections = new Map<string, string>();
  let rosterDirty = false;
  let lastCount = 0;
  const CLOSE_RADIUS_SQ = 36;
  const MAX_VISIBLE_PEERS = 24;
  const currentPeers = () => Array.from(onlinePlayers.values()).filter(e => e.role === 'student').map(e => e.player);
  const jsonEvent = (event: string, data: unknown) => JSON.stringify({ event, data });

  function send(ws: WebSocket, payload: string) {
    if (ws.readyState !== WebSocket.OPEN) return;
    if (ws.bufferedAmount > 512 * 1024) {
      // Terminate rather than waiting for a close frame behind a slow client's queue.
      ws.terminate();
      return;
    }
    ws.send(payload, err => { if (err) ws.terminate(); });
  }
  function broadcastAll(event: string, data: unknown) {
    const payload = jsonEvent(event, data);
    for (const e of onlinePlayers.values()) send(e.ws, payload);
  }
  function broadcastTeachers(event: string, data: unknown) {
    const payload = jsonEvent(event, data);
    for (const e of onlinePlayers.values()) if (e.role === 'teacher') send(e.ws, payload);
  }
  function disconnect(id: string) {
    const e = onlinePlayers.get(id);
    if (!e) return;
    onlinePlayers.delete(id);
    if (e.role === 'student' && studentConnections.get(e.player.id) === id) {
      studentConnections.delete(e.player.id);
      rosterDirty = true;
    }
  }
  function asPosition(p: PeerPlayer): VisiblePlayer { return [p.id, p.posX, p.posY, p.completedCount]; }
  function nearby(e: Online, peers: PeerPlayer[]) {
    if (e.role !== 'student') return [];
    const own = e.player;
    const candidates: {p: PeerPlayer; rank: number}[] = [];
    for (const p of peers) {
      if (p.id === own.id) continue;
      const dsq = (p.posX - own.posX) ** 2 + (p.posY - own.posY) ** 2;
      const teammate = Boolean(own.groupCode && p.groupCode === own.groupCode);
      if (teammate || dsq <= CLOSE_RADIUS_SQ) {
        // Keep teammates, then prioritize nearby avatars. A small bias avoids boundary flicker.
        candidates.push({p, rank: dsq - (teammate ? 10000 : 0) - (e.visible.has(p.id) ? .30 : 0)});
      }
    }
    candidates.sort((a,b) => a.rank - b.rank || a.p.id.localeCompare(b.p.id));
    return candidates.slice(0,MAX_VISIBLE_PEERS).map(x=>x.p);
  }
  function snapshot(e: Online) {
    const players = nearby(e, currentPeers());
    e.visible = new Map(players.map(p => [p.id, asPosition(p)]));
    send(e.ws, jsonEvent('players:sync', { seq: e.seq, players, count: studentConnections.size }));
  }
  function flush() {
    if (!rosterDirty) return;
    rosterDirty = false;
    const peers = currentPeers();
    const count = studentConnections.size;
    const countChanged = count !== lastCount;
    lastCount = count;
    const headcount = countChanged ? jsonEvent('players:count',{ count }) : '';
    for (const e of onlinePlayers.values()) {
      if (e.role === 'teacher') { if (headcount) send(e.ws, headcount); continue; }
      const next = new Map<string, VisiblePlayer>();
      const joined: PeerPlayer[] = [], moved: VisiblePlayer[] = [], left: string[] = [];
      for (const p of nearby(e, peers)) {
        const x = asPosition(p);
        next.set(p.id, x);
        const old = e.visible.get(p.id);
        if (!old) joined.push(p);
        else if (old[1] !== x[1] || old[2] !== x[2] || old[3] !== x[3]) moved.push(x);
      }
      for (const id of e.visible.keys()) if (!next.has(id)) left.push(id);
      e.visible = next;
      if (joined.length || moved.length || left.length || countChanged) {
        send(e.ws, jsonEvent('players:delta',{ seq: ++e.seq, count, joined, moved, left }));
      }
    }
  }
  setInterval(flush, 250).unref();
  setInterval(() => {
    const now = Math.floor(Date.now() / 1000);
    for (const [id, e] of onlinePlayers) if (e.exp <= now) { disconnect(id); e.ws.close(1008); }
  }, 30000).unref();

  wss.on('connection', (ws) => {
    const connId = crypto.randomUUID();
    let lastResync = 0;
    const joinDeadline = setTimeout(() => ws.close(1008), 5000);
    joinDeadline.unref();
    ws.on('error', () => disconnect(connId));
    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString()) as { event: string; data?: Record<string, unknown> };
        if (msg.event === 'join') {
          if (onlinePlayers.has(connId)) return;
          const token = typeof msg.data?.token === 'string' ? verifyToken(msg.data.token) : null;
          if (!token || !['teacher','student'].includes(token.role)) { ws.close(1008); return; }
          clearTimeout(joinDeadline);
          if (token.role === 'teacher') {
            onlinePlayers.set(connId, { ws, role: 'teacher', exp: token.exp, seq: 0, visible: new Map(),
              player: {id: connId, fullName: 'Docente', groupCode: '', avatarId: 'scientist', posX: 0, posY: 0, completedCount: 0} });
            snapshot(onlinePlayers.get(connId)!);
            return;
          }
          const row = db.prepare('SELECT * FROM students WHERE id = ?').get(token.sub) as Record<string, unknown> | undefined;
          if (!row) { ws.close(1008); return; }
          const student = mapStudentRow(row);
          const old = studentConnections.get(student.id);
          if (old) { const last = onlinePlayers.get(old); disconnect(old); last?.ws.close(4001); }
          const count = db.prepare('SELECT COUNT(*) AS n FROM submissions WHERE student_id = ? AND is_validated = 1').get(student.id) as { n: number };
          const player: PeerPlayer = {
            id: student.id, fullName: student.fullName.split(/\s+/)[0] || 'Jugador', groupCode: student.groupCode,
            avatarId: student.avatarId, posX: student.posX, posY: student.posY, completedCount: Number(count.n)
          };
          onlinePlayers.set(connId, {ws, player, role: 'student', exp: token.exp, seq: 0, visible: new Map()});
          studentConnections.set(student.id, connId);
          rosterDirty = true;
          snapshot(onlinePlayers.get(connId)!);
          return;
        }
        const entry = onlinePlayers.get(connId);
        if (!entry) return;
        if (msg.event === 'players:resync' && Date.now() - lastResync > 2000) {
          lastResync = Date.now(); snapshot(entry); return;
        }
        if (entry.role !== 'student' || !msg.data || entry.exp <= Math.floor(Date.now() / 1000)) return;
        if (msg.event === 'move') {
          const x = Number(msg.data.posX), y = Number(msg.data.posY);
          if (!Number.isFinite(x) || !Number.isFinite(y)) return;
          const quantize = (n: number) => Math.round(Math.max(.5, Math.min(15.5, n)) * 100) / 100;
          const qx = quantize(x), qy = quantize(y);
          if (entry.player.posX === qx && entry.player.posY === qy) return;
          entry.player.posX = qx; entry.player.posY = qy;
        } else if (msg.event === 'progress') {
          const count = db.prepare('SELECT COUNT(*) AS n FROM submissions WHERE student_id = ? AND is_validated = 1').get(entry.player.id) as { n: number };
          entry.player.completedCount = Number(count.n);
        } else return;
        rosterDirty = true;
      } catch { /* ignore malformed frames */ }
    });
    ws.on('close', () => { clearTimeout(joinDeadline); disconnect(connId); });
  });

  // Public activity settings & live headcount
  app.get('/api/activity/status', (_req, res) => {
    const settings = getActivitySettings();
    const totalRow = db.prepare('SELECT COUNT(*) as total FROM students').get() as { total: number };
    const onlineCount = Array.from(onlinePlayers.values()).filter((p) => p.role === 'student').length;
    res.json({
      settings,
      totalRegistered: Number(totalRow.total || 0),
      onlineCount,
    });
  });

  // Serve only linked evidence, to its authenticated owner or a teacher.
  app.get('/api/uploads/:filename', (req, res) => {
    res.set({ 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' });
    const header = req.headers.authorization || '';
    const auth = header.startsWith('Bearer ') ? verifyToken(header.slice(7).trim()) : null;
    if (!auth || !['student','teacher'].includes(auth.role)) {
      res.status(401).json({ error: 'Inicia sesión para ver la evidencia.' }); return;
    }
    const filename = req.params.filename;
    if (!/^[a-zA-Z0-9_-]+\.(png|jpe?g|webp|xlsx|xls)$/.test(filename)) {
      res.status(400).json({ error: 'Nombre de archivo inválido.' });
      return;
    }
    const ref = `/api/uploads/${filename}`;
    const row = db.prepare('SELECT student_id FROM submissions WHERE geogebra_image_ref = ? OR excel_file_ref = ?').get(ref,ref) as { student_id: string } | undefined;
    if (!row || (auth.role !== 'teacher' && row.student_id !== auth.sub)) {
      res.status(404).json({ error: 'Archivo no encontrado.' }); return;
    }
    const resolved = path.resolve(UPLOADS_DIR, filename);
    if (!resolved.startsWith(UPLOADS_DIR + path.sep) || !fs.existsSync(resolved)) {
      res.status(404).json({ error: 'Archivo no encontrado.' });
      return;
    }
    res.sendFile(resolved);
  });

  // Student Registration / Login
  app.post('/api/auth/student', async (req, res) => {
    try {
    const settings = getActivitySettings();
    if (settings.isLocked) {
      res.status(403).json({
        code: 'ACTIVITY_CLOSED',
        error: 'La actividad ACA Final ha cerrado o el plazo de 3 semanas ha expirado.',
        settings,
      });
      return;
    }

    const fullName = sanitizeString(req.body.fullName, 100);
    const institutionalCode = sanitizeString(req.body.institutionalCode, 32).toUpperCase();
    const email = sanitizeString(req.body.email, 120).toLowerCase();
    const groupCode = sanitizeString(req.body.groupCode, 24).toUpperCase().replace(/\s+/g, '');
    const avatarRaw = sanitizeString(req.body.avatarId, 24);
    const avatarId = (VALID_AVATARS.has(avatarRaw) ? avatarRaw : 'explorer') as AvatarId;
    const contribution = sanitizeString(req.body.contribution, 400);

    const passcode = typeof req.body.passcode === 'string' ? req.body.passcode : '';
    if (passcode.length < 10 || passcode.length > 72) {
      res.status(400).json({ error: 'Usa una clave personal de 10 a 72 caracteres.' }); return;
    }
    if (!fullName || !institutionalCode || !email || !groupCode) {
      res.status(400).json({ error: 'Todos los campos son obligatorios: nombre, código institucional, correo y código de grupo.' });
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: 'Ingresa un correo electrónico válido.' });
      return;
    }

    const nowIso = new Date().toISOString();
    const initGroup = () => db.prepare('INSERT OR IGNORE INTO groups (group_code, created_at) VALUES (?, ?)').run(groupCode, nowIso);

    const existing = db
      .prepare('SELECT * FROM students WHERE institutional_code = ?')
      .get(institutionalCode) as Record<string, unknown> | undefined;

    let studentId: string;
    if (existing) {
      studentId = String(existing.id);
      const credentials = db.prepare('SELECT passcode_hash FROM student_credentials WHERE student_id = ?').get(studentId) as { passcode_hash: string } | undefined;
      if (!credentials || String(existing.email).toLowerCase() !== email ||
          !(await verifyStudentPasscode(passcode, credentials.passcode_hash))) {
        res.status(401).json({ error: 'Datos o clave incorrectos. Si es una inscripción antigua, consulta al docente.' }); return;
      }
      initGroup();
      db.prepare(
        `UPDATE students
         SET full_name = ?, group_code = ?, avatar_id = ?, contribution = ?, last_active_at = ?
         WHERE id = ?`
      ).run(fullName, groupCode, avatarId, contribution || String(existing.contribution || ''), nowIso, studentId);
    } else {
      studentId = crypto.randomUUID();
      const hash = await hashStudentPasscode(passcode);
      db.exec('BEGIN IMMEDIATE');
      try {
        initGroup();
        const insert = db.prepare(
          `INSERT OR IGNORE INTO students (id, full_name, institutional_code, email, group_code, avatar_id, contribution, pos_x, pos_y, created_at, last_active_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, 7.5, 9.5, ?, ?)`
        ).run(studentId, fullName, institutionalCode, email, groupCode, avatarId, contribution, nowIso, nowIso);
        if (!insert.changes) { db.exec('ROLLBACK'); res.status(409).json({ error: 'El código ya está registrado. Vuelve a iniciar sesión.' }); return; }
        db.prepare('INSERT INTO student_credentials (student_id, passcode_hash) VALUES (?, ?)').run(studentId, hash);
        db.exec('COMMIT');
      } catch (err) { db.exec('ROLLBACK'); throw err; }
    }

    const studentRow = db.prepare('SELECT * FROM students WHERE id = ?').get(studentId) as Record<string, unknown>;
    const submissionRows = db
      .prepare('SELECT * FROM submissions WHERE student_id = ? ORDER BY checkpoint_id ASC')
      .all(studentId) as Record<string, unknown>[];

    const token = signToken({ sub: studentId, role: 'student', code: institutionalCode });

    broadcastTeachers('student:updated', { studentId });

    res.json({
      token,
      student: mapStudentRow(studentRow),
      submissions: submissionRows.map(mapSubmissionRow),
      teamMembers: getTeamMembers(groupCode),
      settings,
    });
    } catch { res.status(500).json({ error: 'No fue posible iniciar sesión.' }); }
  });

  // Refresh student state & team members
  app.get('/api/student/me', requireAuth('student'), (req: AuthedRequest, res) => {
    const studentId = req.auth!.sub;
    const studentRow = db.prepare('SELECT * FROM students WHERE id = ?').get(studentId) as
      | Record<string, unknown>
      | undefined;
    if (!studentRow) {
      res.status(404).json({ error: 'Estudiante no encontrado.' });
      return;
    }
    const student = mapStudentRow(studentRow);
    const submissionRows = db
      .prepare('SELECT * FROM submissions WHERE student_id = ? ORDER BY checkpoint_id ASC')
      .all(studentId) as Record<string, unknown>[];

    res.json({
      student,
      submissions: submissionRows.map(mapSubmissionRow),
      teamMembers: getTeamMembers(student.groupCode),
      settings: getActivitySettings(),
    });
  });

  // Update student profile (avatar, contribution, position)
  app.patch('/api/student/profile', requireAuth('student'), (req: AuthedRequest, res) => {
    const settings = getActivitySettings();
    if (settings.isLocked) {
      res.status(403).json({ code: 'ACTIVITY_CLOSED', error: 'La actividad está cerrada.' });
      return;
    }
    const studentId = req.auth!.sub;
    const existing = db.prepare('SELECT * FROM students WHERE id = ?').get(studentId) as
      | Record<string, unknown>
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Estudiante no encontrado.' });
      return;
    }

    const avatarRaw = sanitizeString(req.body.avatarId, 24);
    const avatarId = VALID_AVATARS.has(avatarRaw) ? avatarRaw : String(existing.avatar_id);
    const contribution =
      typeof req.body.contribution === 'string'
        ? sanitizeString(req.body.contribution, 400)
        : String(existing.contribution || '');
    const posX = Number.isFinite(Number(req.body.posX)) ? Number(req.body.posX) : Number(existing.pos_x);
    const posY = Number.isFinite(Number(req.body.posY)) ? Number(req.body.posY) : Number(existing.pos_y);

    db.prepare(
      'UPDATE students SET avatar_id = ?, contribution = ?, pos_x = ?, pos_y = ?, last_active_at = ? WHERE id = ?'
    ).run(avatarId, contribution, posX, posY, new Date().toISOString(), studentId);

    const updated = db.prepare('SELECT * FROM students WHERE id = ?').get(studentId) as Record<string, unknown>;
    const mapped = mapStudentRow(updated);
    res.json({ student: mapped, teamMembers: getTeamMembers(mapped.groupCode) });
  });

  // Submit & validate checkpoint (1..4)
  app.post('/api/student/checkpoints/:id', requireAuth('student'), (req: AuthedRequest, res) => {
    const settings = getActivitySettings();
    if (settings.isLocked) {
      res.status(403).json({
        code: 'ACTIVITY_CLOSED',
        error: 'El tiempo de 3 semanas ha finalizado o la actividad fue cerrada por el docente.',
      });
      return;
    }

    const checkpointId = Number(req.params.id);
    if (![1, 2, 3, 4].includes(checkpointId)) {
      res.status(400).json({ error: 'Punto de control inválido (debe ser 1 a 4).' });
      return;
    }

    const studentId = req.auth!.sub;
    const procedureText = sanitizeString(req.body.procedureText, 8000);
    const rawAnswers = req.body.answers && typeof req.body.answers === 'object' ? req.body.answers : {};
    const cleanAnswers: Record<string, string> = {};
    for (const [k, v] of Object.entries(rawAnswers)) {
      if (typeof k === 'string' && (typeof v === 'string' || typeof v === 'number')) {
        cleanAnswers[sanitizeString(k, 32)] = sanitizeString(String(v), 64);
      }
    }

    const validation = validateCheckpoint(checkpointId as 1 | 2 | 3 | 4, cleanAnswers, procedureText);

    const existingSub = db
      .prepare('SELECT * FROM submissions WHERE student_id = ? AND checkpoint_id = ?')
      .get(studentId, checkpointId) as Record<string, unknown> | undefined;

    let geogebraImageRef = existingSub ? String(existingSub.geogebra_image_ref || '') : '';
    let geogebraFilename = existingSub ? String(existingSub.geogebra_filename || '') : '';
    let excelFilename = existingSub ? String(existingSub.excel_filename || '') : '';
    let excelFileRef = existingSub ? String(existingSub.excel_file_ref || '') : '';
    let excelSummary = existingSub ? String(existingSub.excel_summary || '') : '';

    if (typeof req.body.geogebraBase64 === 'string' && req.body.geogebraBase64.length > 0) {
      const origName = sanitizeString(req.body.geogebraFilename, 120) || `geogebra_p${checkpointId}.png`;
      const saved = saveBase64Upload(req.body.geogebraBase64, ['png', 'jpg', 'jpeg', 'webp'], 3 * 1024 * 1024, origName);
      if (!saved) {
        res.status(400).json({ error: 'Imagen de GeoGebra inválida o superior a 3 MB (usa PNG, JPG o WEBP).' });
        return;
      }
      geogebraImageRef = saved.refUrl;
      geogebraFilename = origName;
    }

    if (typeof req.body.excelBase64 === 'string' && req.body.excelBase64.length > 0) {
      const origName = sanitizeString(req.body.excelFilename, 120) || `evidencia_p${checkpointId}.xlsx`;
      const saved = saveBase64Upload(req.body.excelBase64, ['xlsx', 'xls'], 5 * 1024 * 1024, origName);
      if (!saved) {
        res.status(400).json({ error: 'Archivo Excel inválido o superior a 5 MB (usa formato .xlsx).' });
        return;
      }
      excelFileRef = saved.refUrl;
      excelFilename = origName;
      excelSummary = sanitizeString(req.body.excelSummary, 300) || 'Archivo Excel adjunto';
    } else if (typeof req.body.excelSummary === 'string' && req.body.excelSummary.length > 0) {
      excelSummary = sanitizeString(req.body.excelSummary, 300);
    }

    const nowIso = new Date().toISOString();
    const subId = `${studentId}_p${checkpointId}`;

    if (existingSub) {
      db.prepare(
        `UPDATE submissions
         SET procedure_text = ?, answers_json = ?, is_validated = ?, validation_score = ?, validation_notes = ?,
             geogebra_image_ref = ?, geogebra_filename = ?, excel_filename = ?, excel_file_ref = ?, excel_summary = ?,
             updated_at = ?
         WHERE id = ?`
      ).run(
        procedureText,
        JSON.stringify(cleanAnswers),
        validation.isValid ? 1 : 0,
        validation.score,
        validation.summaryMessage,
        geogebraImageRef,
        geogebraFilename,
        excelFilename,
        excelFileRef,
        excelSummary,
        nowIso,
        subId
      );
    } else {
      db.prepare(
        `INSERT INTO submissions (
          id, student_id, checkpoint_id, procedure_text, answers_json, is_validated, validation_score,
          validation_notes, geogebra_image_ref, geogebra_filename, excel_filename, excel_file_ref,
          excel_summary, submitted_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        subId,
        studentId,
        checkpointId,
        procedureText,
        JSON.stringify(cleanAnswers),
        validation.isValid ? 1 : 0,
        validation.score,
        validation.summaryMessage,
        geogebraImageRef,
        geogebraFilename,
        excelFilename,
        excelFileRef,
        excelSummary,
        nowIso,
        nowIso
      );
    }

    db.prepare('UPDATE students SET last_active_at = ? WHERE id = ?').run(nowIso, studentId);

    const allSubs = db
      .prepare('SELECT * FROM submissions WHERE student_id = ? ORDER BY checkpoint_id ASC')
      .all(studentId) as Record<string, unknown>[];

    broadcastTeachers('submission:updated', { studentId, checkpointId });

    res.json({
      validation,
      submissions: allSubs.map(mapSubmissionRow),
    });
  });

  // Teacher Admin Auth Status
  app.get('/api/admin/auth-status', (_req, res) => {
    res.json(getTeacherAuthStatus());
  });

  // First-run teacher passcode claim (only when env passcode is empty and no hash claimed yet)
  app.post('/api/admin/claim', (req, res) => {
    const status = getTeacherAuthStatus();
    if (status.envConfigured || !status.needsSetup) {
      res.status(409).json({ error: 'La clave docente ya fue configurada.' });
      return;
    }
    const passcode = sanitizeString(req.body.passcode, 64);
    if (passcode.length < 6) {
      res.status(400).json({ error: 'La clave docente debe tener al menos 6 caracteres.' });
      return;
    }
    const hash = hashPasscode(passcode);
    db.prepare('INSERT INTO admin_credentials (id, passcode_hash, claimed_at) VALUES (1, ?, ?)').run(
      hash,
      new Date().toISOString()
    );
    const token = signToken({ sub: 'teacher-admin', role: 'teacher' });
    res.json({ token });
  });

  // Teacher Admin Login
  app.post('/api/admin/login', (req, res) => {
    const status = getTeacherAuthStatus();
    if (status.needsSetup) {
      res.status(409).json({ error: 'Primero debes configurar la clave inicial del docente.' });
      return;
    }
    const passcode = sanitizeString(req.body.passcode, 64);
    if (!verifyTeacherPasscode(passcode)) {
      res.status(401).json({ error: 'Clave de docente incorrecta.' });
      return;
    }
    const token = signToken({ sub: 'teacher-admin', role: 'teacher' });
    res.json({ token });
  });

  // Teacher Dashboard: full students + submissions + rubric calculation (+200 ready)
  app.get('/api/admin/dashboard', requireAuth('teacher'), (_req, res) => {
    const studentsRaw = db
      .prepare('SELECT * FROM students ORDER BY group_code ASC, full_name ASC')
      .all() as Record<string, unknown>[];
    const subsRaw = db
      .prepare('SELECT * FROM submissions ORDER BY checkpoint_id ASC')
      .all() as Record<string, unknown>[];

    const subsByStudent = new Map<string, CheckpointSubmission[]>();
    for (const row of subsRaw) {
      const mapped = mapSubmissionRow(row);
      const list = subsByStudent.get(mapped.studentId) || [];
      list.push(mapped);
      subsByStudent.set(mapped.studentId, list);
    }

    const groupMembersMap = new Map<string, string[]>();
    for (const s of studentsRaw) {
      const gc = String(s.group_code);
      const names = groupMembersMap.get(gc) || [];
      names.push(String(s.full_name));
      groupMembersMap.set(gc, names);
    }

    const rows: TeacherStudentRow[] = studentsRaw.map((s) => {
      const student = mapStudentRow(s);
      const submissions = subsByStudent.get(student.id) || [];
      const teamNames = groupMembersMap.get(student.groupCode) || [student.fullName];
      const rubric = computeStudentRubric(teamNames.length, student.contribution, submissions);
      return {
        student,
        teamMembersCount: teamNames.length,
        teamMembersNames: teamNames,
        submissions,
        completedCount: rubric.validatedCount,
        geogebraCount: rubric.geogebraCount,
        excelCount: rubric.excelCount,
        rubric: {
          grupal: rubric.grupal,
          entrega: rubric.entrega,
          geogebra: rubric.geogebra,
          excel: rubric.excel,
          procedimiento: rubric.procedimiento,
          precision: rubric.precision,
          finalGrade: rubric.finalGrade,
        },
      };
    });

    const onlineCount = Array.from(onlinePlayers.values()).filter((p) => p.role === 'student').length;
    res.json({
      settings: getActivitySettings(),
      onlineCount,
      rows,
    });
  });

  // Teacher: update 3-week timer & activation toggle
  app.patch('/api/admin/settings', requireAuth('teacher'), (req, res) => {
    const isActive = req.body.isActive === false ? 0 : 1;
    const startDateRaw = sanitizeString(req.body.startDate, 40);
    const parsedStart = new Date(startDateRaw);
    if (Number.isNaN(parsedStart.getTime())) {
      res.status(400).json({ error: 'Fecha de inicio inválida.' });
      return;
    }
    const durationDays = Math.max(1, Math.min(90, Math.round(Number(req.body.durationDays || 21))));
    const nowIso = new Date().toISOString();

    db.prepare(
      'UPDATE settings SET is_active = ?, start_date = ?, duration_days = ?, updated_at = ? WHERE id = 1'
    ).run(isActive, parsedStart.toISOString(), durationDays, nowIso);

    const updated = getActivitySettings();
    broadcastAll('activity:updated', updated);
    res.json({ settings: updated });
  });

  // Teacher: clear students, groups, submissions & uploads to reuse the app for another class
  app.post('/api/admin/reset-database', requireAuth('teacher'), (req, res) => {
    const resetTimer = Boolean(req.body?.resetTimer);
    const nowIso = new Date().toISOString();

    const deletedSubsCount = Number(
      (db.prepare('SELECT COUNT(*) as c FROM submissions').get() as { c: number }).c || 0
    );
    const deletedStudentsCount = Number(
      (db.prepare('SELECT COUNT(*) as c FROM students').get() as { c: number }).c || 0
    );

    db.exec('BEGIN IMMEDIATE');
    try {
      db.prepare('DELETE FROM submissions').run();
      db.prepare('DELETE FROM students').run();
      db.prepare('DELETE FROM groups').run();

      if (resetTimer) {
        db.prepare(
          'UPDATE settings SET is_active = 1, start_date = ?, duration_days = 21, updated_at = ? WHERE id = 1'
        ).run(nowIso, nowIso);
      }
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      console.error('Database reset failed:', err);
      res.status(500).json({ error: 'No se pudo limpiar la base de datos.' });
      return;
    }

    // Remove uploaded GeoGebra/Excel evidence files from disk
    try {
      const files = fs.readdirSync(UPLOADS_DIR);
      for (const file of files) {
        const target = path.resolve(UPLOADS_DIR, file);
        if (target.startsWith(UPLOADS_DIR + path.sep)) {
          fs.unlinkSync(target);
        }
      }
    } catch (err) {
      console.warn('Partial cleanup of uploads dir:', err);
    }

    broadcastAll('database:reset', { resetAt: nowIso });
    for (const [id, e] of onlinePlayers) if (e.role === 'student') { disconnect(id); e.ws.close(1000); }
    flush();

    const updatedSettings = getActivitySettings();
    if (resetTimer) {
      broadcastAll('activity:updated', updatedSettings);
    }

    res.json({
      ok: true,
      deletedStudents: deletedStudentsCount,
      deletedSubmissions: deletedSubsCount,
      settings: updatedSettings,
    });
  });

  // Teacher: remove a single student and their submissions/uploads
  app.delete('/api/admin/students/:id', requireAuth('teacher'), (req, res) => {
    const studentId = sanitizeString(req.params.id, 64);
    if (!studentId) {
      res.status(400).json({ error: 'ID de estudiante inválido.' });
      return;
    }

    const existing = db
      .prepare('SELECT id, full_name, group_code FROM students WHERE id = ?')
      .get(studentId) as { id: string; full_name: string; group_code: string } | undefined;

    if (!existing) {
      res.status(404).json({ error: 'Estudiante no encontrado.' });
      return;
    }

    const subRefs = db
      .prepare('SELECT geogebra_image_ref, excel_file_ref FROM submissions WHERE student_id = ?')
      .all(studentId) as { geogebra_image_ref: string; excel_file_ref: string }[];

    db.exec('BEGIN IMMEDIATE');
    try {
      db.prepare('DELETE FROM submissions WHERE student_id = ?').run(studentId);
      db.prepare('DELETE FROM students WHERE id = ?').run(studentId);
      db.prepare(
        'DELETE FROM groups WHERE group_code = ? AND NOT EXISTS (SELECT 1 FROM students WHERE group_code = ?)'
      ).run(existing.group_code, existing.group_code);
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      console.error('Failed to delete student:', err);
      res.status(500).json({ error: 'No se pudo eliminar al estudiante.' });
      return;
    }

    // Remove uploaded GeoGebra/Excel evidence files belonging to this student
    for (const refRow of subRefs) {
      for (const refUrl of [refRow.geogebra_image_ref, refRow.excel_file_ref]) {
        if (refUrl && refUrl.startsWith('/api/uploads/')) {
          const filename = path.basename(refUrl);
          if (/^[a-zA-Z0-9_-]+\.(png|jpe?g|webp|xlsx|xls)$/.test(filename)) {
            const target = path.resolve(UPLOADS_DIR, filename);
            if (target.startsWith(UPLOADS_DIR + path.sep) && fs.existsSync(target)) {
              try {
                fs.unlinkSync(target);
              } catch {
                // Ignore unlink errors
              }
            }
          }
        }
      }
    }

    const connection = studentConnections.get(studentId);
    if (connection) {
      const active = onlinePlayers.get(connection);
      if (active) send(active.ws, jsonEvent('student:removed', { studentId }));
      disconnect(connection);
      active?.ws.close(1000);
    }
    flush();

    res.json({
      ok: true,
      deletedStudentId: studentId,
      fullName: existing.full_name,
    });
  });

  // Vite middleware in dev, static dist in production
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Numérica City server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
