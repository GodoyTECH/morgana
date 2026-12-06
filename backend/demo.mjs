import EmbeddedPostgres from 'embedded-postgres';
import { access, mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { randomBytes } from 'node:crypto';
import { pathToFileURL } from 'node:url';

export async function startDemo(directory = resolve('.morgana'), port = Number(process.env.DEMO_DB_PORT || 55437)) {
  if(process.env.NODE_ENV==='production' || process.env.NETLIFY) throw new Error('A demonstração está disponível apenas localmente.');
  await mkdir(directory,{recursive:true,mode:0o700});
  const secretFile=resolve(directory,'database-password');
  let password;
  try { password=await readFile(secretFile,'utf8'); } catch(error) {
    if(error.code!=='ENOENT') throw error;
    password=randomBytes(24).toString('hex');
    await writeFile(secretFile,password,{flag:'wx',mode:0o600});
  }
  const databaseDir=resolve(directory,'postgres');
  const pg=new EmbeddedPostgres({databaseDir,user:'morgana',password,port,authMethod:'scram-sha-256',persistent:true,
    autoRehydrateSymlinks:true,initdbFlags:['--locale=C','--encoding=UTF8'],
    postgresFlags:['-c','listen_addresses=127.0.0.1','-c','unix_socket_directories='+directory],
    onLog:()=>{},onError:error=>console.error(String(error))});
  let initialized=true;
  try { await access(resolve(databaseDir,'PG_VERSION')); } catch { initialized=false; }
  if(!initialized) await pg.initialise();
  await pg.start();
  process.env.DATABASE_URL='postgresql://morgana:'+password+'@127.0.0.1:'+port+'/postgres';
  process.env.LOCAL_STORAGE_DIR=resolve(directory,'media');
  process.env.MORGANA_DEMO='1';
  const {closeDatabase}=await import('./db.mjs');
  try {
    const {migrate}=await import('./migrate.mjs');
    const {seed}=await import('./seed.mjs');
    await migrate();
    await seed();
  } catch(error) {
    await closeDatabase();
    await pg.stop();
    throw error;
  }
  return async()=>{await closeDatabase(); await pg.stop();};
}
if(process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url) {
  const cleanup=await startDemo();
  const {startServer}=await import('./local.mjs');
  const listener=await startServer();
  const stop=async()=>{listener.close();await cleanup(); process.exit(0);};
  process.once('SIGTERM',stop);
  process.once('SIGINT',stop);
}
