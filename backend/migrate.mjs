import { readdir, readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { closeDatabase, transaction, rows } from './db.mjs';

export async function migrate() {
  const directory = new URL('../database/migrations/', import.meta.url);
  await transaction(async db => {
    await rows('SELECT pg_advisory_xact_lock(47512311)', [], db);
    await db.query('CREATE TABLE IF NOT EXISTS schema_migrations (file text PRIMARY KEY, applied_at timestamptz DEFAULT now())');
    const applied = new Set((await rows('SELECT file FROM schema_migrations', [], db)).map(row => row.file));
    for (const file of (await readdir(directory)).filter(name => /^\d+_.*\.sql$/.test(name)).sort()) {
      if (applied.has(file)) continue;
      await db.query(await readFile(new URL(file, directory), 'utf8'));
      await db.query('INSERT INTO schema_migrations(file) VALUES($1)', [file]);
      console.log('Migração aplicada', file);
    }
  });
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  try { await migrate(); } finally { await closeDatabase(); }
}
