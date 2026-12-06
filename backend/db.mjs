import pg from 'pg';

let pool;
const connections = new Set();
export function database() {
  if (!process.env.DATABASE_URL) {
    const error = new Error('DATABASE_URL precisa ser configurada no backend.');
    error.code = 'DATABASE_URL_MISSING';
    throw error;
  }
  if (!pool) {
    pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 5, connectionTimeoutMillis: 6000 });
    pool.on('error', error => console.error('Conexão ociosa interrompida', error.code || error.name));
    pool.on('connect', client => {
      const closed = new Promise(resolve => client.once('end', resolve));
      connections.add(closed);
      void closed.then(() => connections.delete(closed));
    });
  }
  return pool;
}
export async function closeDatabase() {
  if (!pool) return;
  await pool.end();
  await Promise.all(connections);
  pool = undefined;
}
export async function rows(sql, params = [], db = database()) {
  return (await db.query(sql, params)).rows;
}
export async function transaction(callback) {
  const client = await database().connect();
  try {
    await client.query('BEGIN');
    const result = await callback(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}
