import { timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import { rows, transaction } from './db.mjs';
import { HttpError, hash, hashPassword, password } from './security.mjs';
import { audit, saveRecord, short } from './models.mjs';

const setupToken = z.string().min(32).max(128).regex(/^[\x21-\x7e]+$/);
const account = z.object({
  token: setupToken,
  name: short(),
  email: z.email().max(254),
  password
});

export async function createFirstAdmin(req, res) {
  const configured = setupToken.safeParse(process.env.MORGANA_SETUP_TOKEN);
  if (!configured.success) throw new HttpError(404,'A configuração inicial está desativada no Netlify.');
  const { token, name, email, password } = account.parse(req.body);
  if (!timingSafeEqual(Buffer.from(hash(token),'hex'),Buffer.from(hash(configured.data),'hex'))) {
    throw new HttpError(403,'Código de instalação inválido.');
  }
  await transaction(async db => {
    await rows('SELECT pg_advisory_xact_lock(47512313)', [], db);
    const [existing] = await rows("SELECT id FROM users WHERE role='admin' LIMIT 1", [], db);
    if (existing) throw new HttpError(409,'Este banco já tem uma conta administrativa. Entre pela página de login.');
    const password_hash = await hashPassword(password);
    const user = await saveRecord(db,'users',{name,email:email.toLowerCase(),password_hash,role:'admin'});
    await audit(db,user.id,'setup-admin','users',user.id);
  });
  res.status(201).json({ok:true});
}

export async function recoverManager(req, res) {
  const input = z.object({token:z.string().trim().regex(/^[a-f0-9]{64}$/i),password}).parse(req.body);
  const email = await transaction(async db => {
    const [grant] = await rows(
      'DELETE FROM management_recovery WHERE token_hash=$1 AND expires_at>now() RETURNING email',
      [hash(input.token.toLowerCase())], db
    );
    if (!grant) throw new HttpError(401,'Código inválido, expirado ou emitido em outro banco. Gere um novo no Neon.');
    const passwordHash = await hashPassword(input.password);
    const [user] = await rows(`INSERT INTO users(name,email,password_hash,role,active)
      VALUES('Gestão',lower($1),$2,'admin',true)
      ON CONFLICT(email) DO UPDATE SET password_hash=excluded.password_hash,active=true,must_change_password=false
      WHERE users.role='admin' RETURNING id,email`, [grant.email,passwordHash],db);
    if (!user) throw new HttpError(409,'O e-mail escolhido pertence a outro perfil. Escolha um e-mail de gestão no SQL.');
    await rows('DELETE FROM sessions WHERE user_id=$1',[user.id],db);
    await rows('DELETE FROM login_limits WHERE scope=$1',[hash('email:'+user.email)],db);
    await audit(db,user.id,'recover-manager','users',user.id);
    return user.email;
  });
  res.json({email});
}
