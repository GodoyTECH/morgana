import { readFile, readdir, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const directory = new URL('../database/migrations/', import.meta.url);
export const editorFile = new URL('../NEON_SQL_EDITOR.sql', import.meta.url);

export async function neonEditorSql() {
  const files = (await readdir(directory)).filter(name => /^\d+_[a-z0-9_]+\.sql$/.test(name)).sort();
  const blocks = await Promise.all(files.map(async (file, index) => {
    const sql = (await readFile(new URL(file, directory), 'utf8')).trim();
    const tag = '$migration_' + index + '$';
    if (sql.includes(tag) || sql.includes('$morgana_migrations$')) {
      throw new Error('Delimitador SQL já utilizado em ' + file);
    }
    return `  IF NOT EXISTS (SELECT 1 FROM schema_migrations WHERE file = '${file}') THEN
    EXECUTE ${tag}
${sql}
${tag};
    INSERT INTO schema_migrations (file) VALUES ('${file}');
  END IF;`;
  }));
  return `-- Morgana Kitnets. Cole este arquivo inteiro no SQL Editor do Neon.
-- Gerado a partir das migrações versionadas por scripts/export-neon-sql.mjs.
BEGIN;
SELECT pg_advisory_xact_lock(47512311);
CREATE TABLE IF NOT EXISTS schema_migrations (
  file text PRIMARY KEY,
  applied_at timestamptz DEFAULT now()
);

DO $morgana_migrations$
BEGIN
  IF to_regclass('users') IS NOT NULL
    AND NOT EXISTS (SELECT 1 FROM schema_migrations WHERE file = '${files[0]}') THEN
    RAISE EXCEPTION 'Banco com tabelas existentes e sem histórico de migrações. Escolha um banco vazio ou confirme a versão do esquema instalado.';
  END IF;

${blocks.join('\n\n')}
END
$morgana_migrations$;

COMMIT;

SELECT file, applied_at FROM schema_migrations ORDER BY file;
`;
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  await writeFile(editorFile, await neonEditorSql());
}
