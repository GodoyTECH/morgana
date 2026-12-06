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
