import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { db } from './db.ts';

const EPHEMERAL_FALLBACK_SECRET = crypto.randomBytes(32).toString('hex');

function getSessionSecret(): string {
  const envSecret = process.env.SESSION_SECRET?.trim();
  return envSecret && envSecret.length >= 16 ? envSecret : EPHEMERAL_FALLBACK_SECRET;
}

export interface TokenPayload {
  sub: string;
  role: 'student' | 'teacher';
  code?: string;
  exp: number;
}

export function signToken(payload: Omit<TokenPayload, 'exp'>, ttlSeconds = 60 * 60 * 12): string {
  const fullPayload: TokenPayload = {
    ...payload,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  };
  const encoded = Buffer.from(JSON.stringify(fullPayload)).toString('base64url');
  const sig = crypto.createHmac('sha256', getSessionSecret()).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyToken(token: string): TokenPayload | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [encoded, sig] = parts;
    const expectedSig = crypto.createHmac('sha256', getSessionSecret()).update(encoded).digest('base64url');
    const a = Buffer.from(sig);
    const b = Buffer.from(expectedSig);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as TokenPayload;
    if (!parsed.exp || parsed.exp < Math.floor(Date.now() / 1000)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function hashPasscode(passcode: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(passcode, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPasscodeHash(passcode: string, stored: string): boolean {
  const parts = stored.split(':');
  if (parts.length !== 2) return false;
  const [salt, hashHex] = parts;
  const derived = crypto.scryptSync(passcode, salt, 64);
  const storedBuf = Buffer.from(hashHex, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

function deriveStudentSecret(passcode: string, salt: string): Promise<Buffer> {
  return new Promise((resolve, reject) => crypto.scrypt(passcode, salt, 64, (err, key) => err ? reject(err) : resolve(key)));
}

export async function hashStudentPasscode(passcode: string): Promise<string> {
  const salt = crypto.randomBytes(16).toString('hex');
  return `${salt}:${(await deriveStudentSecret(passcode, salt)).toString('hex')}`;
}

export async function verifyStudentPasscode(passcode: string, stored: string): Promise<boolean> {
  const [salt, hex] = stored.split(':');
  if (!salt || !/^[a-f0-9]{128}$/.test(hex || '')) return false;
  return crypto.timingSafeEqual(await deriveStudentSecret(passcode, salt), Buffer.from(hex, 'hex'));
}

export function getTeacherAuthStatus(): { envConfigured: boolean; needsSetup: boolean } {
  const envConfigured = Boolean(process.env.TEACHER_PASSCODE && process.env.TEACHER_PASSCODE.length >= 12);
  const row = db.prepare('SELECT id FROM admin_credentials WHERE id = 1').get();
  return { envConfigured, needsSetup: !envConfigured && !row };
}

export function verifyTeacherPasscode(candidate: string): boolean {
  const configured = process.env.TEACHER_PASSCODE;
  if (configured && configured.length >= 12) {
    const a = crypto.createHash('sha256').update(candidate).digest();
    const b = crypto.createHash('sha256').update(configured).digest();
    return crypto.timingSafeEqual(a, b);
  }
  const row = db.prepare('SELECT passcode_hash FROM admin_credentials WHERE id = 1').get() as
    | { passcode_hash: string }
    | undefined;
  if (row) {
    return verifyPasscodeHash(candidate, row.passcode_hash);
  }
  return false;
}

export interface AuthedRequest extends Request {
  auth?: TokenPayload;
}

export function requireAuth(role: 'student' | 'teacher') {
  return (req: AuthedRequest, res: Response, next: NextFunction) => {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
    if (!token) {
      res.status(401).json({ error: 'Sesión no iniciada o token ausente.' });
      return;
    }
    const payload = verifyToken(token);
    if (!payload || payload.role !== role) {
      res.status(401).json({ error: 'Token inválido o sin permisos suficientes.' });
      return;
    }
    req.auth = payload;
    next();
  };
}
