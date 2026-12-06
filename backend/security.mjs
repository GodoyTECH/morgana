import { createHash, randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { rows } from './db.mjs';

export class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
export const password = z.string().min(12, 'Use pelo menos 12 caracteres na senha.').refine(value => Buffer.byteLength(value) <= 72, 'A senha excede 72 bytes.');
export const identifier = z.uuid();
export const hash = value => createHash('sha256').update(value).digest('hex');
export const hashPassword = value => bcrypt.hash(password.parse(value), 12);
export const isProduction = req => req.morganaHosted === true || process.env.NODE_ENV === 'production';
const cookieName = req => isProduction(req) ? '__Host-morgana' : 'morgana';
const cookieOptions = req => ({ httpOnly: true, secure: isProduction(req), sameSite: 'lax', path: '/' });

export async function openSession(req, res, userId) {
  const token = randomBytes(32).toString('hex');
  await rows("INSERT INTO sessions(token_hash,user_id,expires_at) VALUES($1,$2,now()+interval '12 hours')", [hash(token), userId]);
  res.cookie(cookieName(req), token, { ...cookieOptions(req), maxAge: 43200000 });
}
export async function readSession(req, _res, next) {
  const cookie = req.headers.cookie?.split(';').map(item => item.trim()).find(item => item.startsWith(cookieName(req) + '='));
  const token = cookie?.split('=')[1];
  if (token && /^[0-9a-f]{64}$/.test(token)) {
    req.sessionHash = hash(token);
    [req.user] = await rows(`SELECT u.id,u.name,u.email,u.role,u.must_change_password,
      ARRAY(SELECT permission FROM user_permissions WHERE user_id=u.id) AS permissions
      FROM sessions s JOIN users u ON u.id=s.user_id
      WHERE s.token_hash=$1 AND s.expires_at>now() AND u.active
      AND (u.role<>'resident' OR EXISTS(
        SELECT 1 FROM residents r JOIN leases l ON l.resident_id=r.id
        WHERE r.user_id=u.id AND r.active AND l.started_on <= (now() AT TIME ZONE 'America/Sao_Paulo')::date
          AND l.ended_on IS NULL))`, [req.sessionHash]);
  }
  next();
}
export async function closeSession(req, res) {
  if (req.sessionHash) await rows('DELETE FROM sessions WHERE token_hash=$1', [req.sessionHash]);
  res.clearCookie(cookieName(req), cookieOptions(req));
}
export function protectOrigin(req, _res, next) {
  if (['GET','HEAD','OPTIONS'].includes(req.method)) return next();
  const origin = req.get('origin');
  const configured = process.env.APP_ORIGIN;
  if (req.get('sec-fetch-site') === 'cross-site' || (isProduction(req) && !configured) ||
    (origin && origin !== (configured || `${req.protocol}://${req.get('host')}`))) {
    throw new HttpError(403, 'Origem da solicitação não autorizada.');
  }
  if (!req.is('application/json') && !req.is('multipart/form-data')) throw new HttpError(415, 'Tipo de conteúdo inválido.');
  next();
}
export function signedIn(req, _res, next) {
  if (!req.user) throw new HttpError(401, 'Entre para continuar.');
  if (req.user.must_change_password && req.path !== '/password') throw new HttpError(403, 'Altere sua senha temporária para continuar.');
  next();
}
export function canWrite(user, permission) {
  return user.role === 'admin' ||
    (user.role === 'caretaker' && permission === 'manage_maintenance') ||
    (user.role === 'owner' && permission && user.permissions.includes(permission));
}
const operations = new Set(['/tickets','/work','/work/start','/work/stop']);
export function staff(req, _res, next) {
  const path = req.path.replace(/\/$/,'');
  const ticketUpdate = req.method==='PATCH' && /^\/tickets\/[^/]+$/.test(path);
  if (req.user.role === 'resident' || (req.user.role==='caretaker' && !operations.has(path) && !ticketUpdate)) {
    throw new HttpError(403, 'Acesso restrito à administração.');
  }
  next();
}
export function workCheckpoint(req, _res, next) {
  if (!['admin','caretaker'].includes(req.user.role)) throw new HttpError(403,'Sua conta não pode registrar horas.');
  next();
}
export const write = permission => (req, _res, next) => {
  if (!canWrite(req.user, permission)) throw new HttpError(403, 'Sua conta não pode alterar este registro.');
  next();
};
const dummyHash = bcrypt.hashSync('morgana-invalid-account-password-check', 12);
export async function authenticate(req, res) {
  const body = z.object({email: z.email().max(254), password: z.string().refine(value=>Buffer.byteLength(value)<=72)}).parse(req.body);
  const email = body.email.toLowerCase();
  const limits = await rows(`INSERT INTO login_limits(scope,attempts,expires_at)
    SELECT scope, 1, now()+interval '15 minutes' FROM unnest($1::text[]) AS scope
    ON CONFLICT(scope) DO UPDATE SET attempts=CASE WHEN login_limits.expires_at>now() THEN LEAST(login_limits.attempts+1,500) ELSE 1 END,
    expires_at=CASE WHEN login_limits.expires_at>now() THEN login_limits.expires_at ELSE excluded.expires_at END
    RETURNING scope,attempts`, [[hash('email:' + email), hash('ip:' + req.ip)]]);
  if (limits.some(item => item.attempts > (item.scope === hash('email:' + email) ? 8 : 60))) {
    throw new HttpError(429, 'Muitas tentativas. Aguarde 15 minutos.');
  }
  const [user] = await rows(`SELECT u.id,u.password_hash FROM users u WHERE u.email=$1 AND u.active
    AND (u.role<>'resident' OR EXISTS(SELECT 1 FROM residents r JOIN leases l ON l.resident_id=r.id
    WHERE r.user_id=u.id AND r.active AND l.ended_on IS NULL AND l.started_on <= (now() AT TIME ZONE 'America/Sao_Paulo')::date))`, [email]);
  const bcryptHash = user && /^\$2[aby]\$\d{2}\$[.\/A-Za-z0-9]{53}$/.test(user.password_hash);
  const valid = await bcrypt.compare(body.password, bcryptHash ? user.password_hash : dummyHash);
  if (!bcryptHash || !valid) {
    if (user && !bcryptHash) console.warn('Login recusado pelo formato inválido do hash armazenado.');
    throw new HttpError(401, 'E-mail ou senha inválidos.');
  }
  await openSession(req, res, user.id);
  await rows('DELETE FROM login_limits WHERE scope=$1', [hash('email:' + email)]);
  res.json({ ok: true });
}
