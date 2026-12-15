import { rows, closeDatabase, transaction } from './db.mjs';
import { hashPassword } from './security.mjs';
import { z } from 'zod';

try {
  const [role, email, name, reset] = process.argv.slice(2);
  const input = z.object({role:z.enum(['admin','owner','caretaker','cleaner']),email:z.email(),name:z.string().trim().min(2)}).parse({role,email,name});
  if (process.stdin.isTTY) throw new Error('Forneça a senha por stdin, conforme o README.');
  const chunks = [];
  for await (const chunk of process.stdin) chunks.push(chunk);
  const secret = Buffer.concat(chunks).toString().replace(/\r?\n$/, '');
  const passwordHash = await hashPassword(secret);
  if (reset === '--reset') {
    await transaction(async db => {
      const updated = await rows(`UPDATE users SET password_hash=$3,must_change_password=true,active=true
        WHERE email=$1 AND role=$2 RETURNING id`, [input.email.toLowerCase(),input.role,passwordHash],db);
      if (!updated.length) throw new Error('Conta interna não encontrada.');
      await rows('DELETE FROM sessions WHERE user_id=$1',[updated[0].id],db);
    });
    console.log('Credencial temporária redefinida. As sessões anteriores foram revogadas.');
  } else {
    await rows(`INSERT INTO users(name,email,password_hash,role,must_change_password) VALUES($1,$2,$3,$4,true)
    ON CONFLICT(email) DO NOTHING RETURNING id`, [input.name,input.email.toLowerCase(),passwordHash,input.role]).then(result => {
      if (!result.length) throw new Error('Este e-mail já possui uma conta. Use a recuperação administrativa.');
    });
    console.log('Conta criada. A senha deverá ser alterada no primeiro acesso.');
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await closeDatabase();
}
