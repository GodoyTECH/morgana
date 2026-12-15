import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { isIP } from 'node:net';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { rows } from './db.mjs';
import { profileForRole } from './app-profile.mjs';

export class HttpError extends Error {
  constructor(status, message, reason) { super(message); this.status = status; this.reason = reason; }
}
const withinBcryptLimit = value => Buffer.byteLength(value) <= 72;
const passwordLimitMessage = 'A senha excede o limite de 72 bytes. Caracteres acentuados podem ocupar mais de um byte.';
export const loginPassword = z.string().min(1, 'Informe a senha.').refine(withinBcryptLimit, passwordLimitMessage);
export const password = z.string().min(12, 'Use pelo menos 12 caracteres na senha.').refine(withinBcryptLimit, passwordLimitMessage);
export const identifier = z.uuid();
export const hash = value => createHash('sha256').update(value).digest('hex');
export const hashPassword = value => bcrypt.hash(password.parse(value), 12);
export const isProduction = req => req.morganaHosted === true || process.env.NODE_ENV === 'production';
const cookieName = (req, profile = req.appProfile) => {
  const base = isProduction(req) ? '__Host-morgana' : 'morgana';
  return profile ? base+'-'+profile : base;
};
const cookieOptions = req => ({ httpOnly: true, secure: isProduction(req), sameSite: 'lax', path: '/' });
const residentHasAccess = `(u.role<>'resident' OR EXISTS(
  SELECT 1 FROM residents r JOIN leases l ON l.resident_id=r.id
  WHERE r.user_id=u.id AND r.active AND l.ended_on IS NULL
    AND l.started_on <= (now() AT TIME ZONE 'America/Sao_Paulo')::date
))`;

export function traceLogin(req,res,next) {
  if (req.method==='POST' && req.path.toLowerCase().replace(/\/$/,'')==='/login') {
    req.loginReference = randomUUID();
    res.set('X-Morgana-Login-Reference',req.loginReference);
  }
  next();
}

export async function openSession(req, res, userId, profile = req.appProfile) {
  const token = randomBytes(32).toString('hex');
  await rows("INSERT INTO sessions(token_hash,user_id,expires_at) VALUES($1,$2,now()+interval '12 hours')", [hash(token), userId]);
  res.cookie(cookieName(req,profile), token, { ...cookieOptions(req), maxAge: 43200000 });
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
      AND ${residentHasAccess}`, [req.sessionHash]);
    if(req.user && req.appProfile && profileForRole(req.user.role)!==req.appProfile) req.user=undefined;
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
    throw new HttpError(403, 'Origem da solicitação não autorizada.', 'origem_invalida');
  }
  if (!req.is('application/json') && !req.is('multipart/form-data')) throw new HttpError(415, 'Tipo de conteúdo inválido.');
  next();
}
export function signedIn(req, _res, next) {
  if (!req.user) throw new HttpError(401, 'Entre para continuar.');
  if (req.user.must_change_password && req.path !== '/password') throw new HttpError(403, 'Altere sua senha temporária para continuar.');
  next();
}
export const isWorkOperator = user => ['caretaker','cleaner'].includes(user.role);
export function canWrite(user, permission) {
  return user.role === 'admin' ||
    (isWorkOperator(user) && permission === 'manage_maintenance') ||
    (user.role === 'owner' && permission && user.permissions.includes(permission));
}
const operations = new Set(['/tickets','/work','/work/start','/work/stop','/work/rent']);
export function staff(req, _res, next) {
  const path = req.path.replace(/\/$/,'');
  const ticketUpdate = req.method==='PATCH' && /^\/tickets\/[^/]+$/.test(path);
  const ticketWork = req.method==='POST' && /^\/tickets\/[^/]+\/work$/.test(path);
  const sessionCorrection = req.method==='PATCH' && /^\/work\/sessions\/[^/]+$/.test(path);
  const advance = req.method==='POST' && path==='/work/advances';
  if (req.user.role === 'resident' || (isWorkOperator(req.user) && !operations.has(path) && !ticketUpdate && !ticketWork && !sessionCorrection && !advance)) {
    throw new HttpError(403, 'Acesso restrito à administração.');
  }
  next();
}
export const canTrackWork = user => user.role==='admin'||isWorkOperator(user);
export function workCheckpoint(req, _res, next) {
  if (!canTrackWork(req.user)) throw new HttpError(403,'Sua conta não pode registrar horas.');
  next();
}
export const write = permission => (req, _res, next) => {
  if (!canWrite(req.user, permission)) throw new HttpError(403, 'Sua conta não pode alterar este registro.');
  next();
};
const dummyHash = bcrypt.hashSync('morgana-invalid-account-password-check', 12);
export async function authenticate(req, res) {
  const body = z.object({
    email: z.string().trim().toLowerCase().pipe(z.email().max(254)),
    password: loginPassword
  }).parse(req.body);
  const emailScope = hash('email:' + body.email);
  // Netlify supplies the client IP at its ingress. A missing IP must not aggregate all visitors.
  const ip = req.morganaHosted ? req.get('x-nf-client-connection-ip') || req.socket.remoteAddress : req.ip;
  const scopes = [emailScope];
  if (ip && isIP(ip)) scopes.push(hash('ip:' + ip));
  const limits = await rows(`INSERT INTO login_limits(scope,attempts,expires_at)
    SELECT scope, 1, now()+interval '15 minutes' FROM unnest($1::text[]) AS scope
    ON CONFLICT(scope) DO UPDATE SET attempts=CASE WHEN login_limits.expires_at>now() THEN LEAST(login_limits.attempts+1,500) ELSE 1 END,
    expires_at=CASE WHEN login_limits.expires_at>now() THEN login_limits.expires_at ELSE excluded.expires_at END
    RETURNING scope,attempts`, [scopes]);
  if (limits.some(item => item.attempts > (item.scope === emailScope ? 8 : 60))) {
    throw new HttpError(429, 'Muitas tentativas. Aguarde 15 minutos.', 'limite_tentativas');
  }
  const [user] = await rows(`SELECT u.id,u.role,u.active,u.password_hash,${residentHasAccess} AS has_access
    FROM users u WHERE u.email=$1`, [body.email]);
  const eligible = user?.active && user.has_access;
  const bcryptHash = eligible && /^\$2[aby]\$\d{2}\$[.\/A-Za-z0-9]{53}$/.test(user.password_hash);
  const valid = await bcrypt.compare(body.password, bcryptHash ? user.password_hash : dummyHash);
  if (!bcryptHash || !valid) {
    let reason='senha_divergente';
    if (!user) reason='conta_ausente';
    else if (!user.active) reason='conta_inativa';
    else if (!user.has_access) reason='locacao_inativa';
    else if (!bcryptHash) reason='hash_invalido';
    throw new HttpError(401,'E-mail ou senha inválidos.',reason);
  }
  await rows('DELETE FROM login_limits WHERE scope=$1', [emailScope]);
  if(req.appProfile && profileForRole(user.role)!==req.appProfile) {
    throw new HttpError(403,'Esta conta pertence a outro aplicativo do Morgana. Use o atalho do perfil correto.','perfil_incorreto');
  }
  await openSession(req, res, user.id);
  res.json({ok:true});
}
