// Database access. Production uses PostgreSQL (DATABASE_URL).
// Local development and tests use PGlite, which is real Postgres running inside
// Node, so nobody has to install a database to work on the project.
let clientPromise;

async function connect() {
  const url = process.env.DATABASE_URL;
  if (url) {
    const { default: pg } = await import('pg');
    const pool = new pg.Pool({ connectionString: url, max: 5, connectionTimeoutMillis: 8000, idleTimeoutMillis: 10000 });
    pool.on('error', (err) => console.error(JSON.stringify({ level: 'error', msg: 'idle db client', error: err.message })));
    return {
      query: (sql, params) => pool.query(sql, params),
      exec: (sql) => pool.query(sql),
      async transaction(fn) {
        const c = await pool.connect();
        try {
          await c.query('begin');
          const out = await fn((sql, params) => c.query(sql, params), (sql) => c.query(sql));
          await c.query('commit');
          return out;
        } catch (err) {
          await c.query('rollback').catch(() => {});
          throw err;
        } finally {
          c.release();
        }
      },
      close: () => pool.end(),
    };
  }
  if (process.env.VERCEL) {
    const err = new Error('DATABASE_URL is not set');
    err.status = 503;
    err.publicMessage = 'Accounts are not available right now. You can still use the demo.';
    throw err;
  }
  const { PGlite } = await import('@electric-sql/pglite');
  const db = new PGlite(process.env.NODE_ENV === 'test' ? undefined : './.data');
  return {
    query: (sql, params) => db.query(sql, params),
    exec: (sql) => db.exec(sql),
    transaction: (fn) => db.transaction((tx) => fn((s, p) => tx.query(s, p), (s) => tx.exec(s))),
    close: () => db.close(),
  };
}

export function getDb() {
  clientPromise ??= connect().catch((err) => {
    clientPromise = undefined; // allow a retry on the next request
    throw err;
  });
  return clientPromise;
}

export const query = async (sql, params) => (await getDb()).query(sql, params);
export const transaction = async (fn) => (await getDb()).transaction(fn);
export async function closeDb() {
  if (clientPromise) await (await clientPromise).close();
  clientPromise = undefined;
}
