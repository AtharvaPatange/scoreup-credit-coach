// Runs every SQL file in server/migrations once, in order.
import { readdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { closeDb, getDb } from './db.js';

const dir = new URL('./migrations/', import.meta.url);

export async function migrate() {
  const db = await getDb();
  await db.exec('create table if not exists schema_migrations (name text primary key, run_at timestamptz not null default now())');
  const files = (await readdir(dir)).filter((f) => f.endsWith('.sql')).sort();
  for (const name of files) {
    const sql = await readFile(new URL(name, dir), 'utf8');
    await db.transaction(async (q, exec) => {
      await exec('lock table schema_migrations in exclusive mode'); // two deploys cannot migrate at once
      const { rows } = await q('select 1 from schema_migrations where name = $1', [name]);
      if (rows.length) return;
      await exec(sql);
      await q('insert into schema_migrations (name) values ($1)', [name]);
      if (process.env.NODE_ENV !== 'test') console.log(`migrated ${name}`);
    });
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (process.env.VERCEL && !process.env.DATABASE_URL) {
    console.log('No DATABASE_URL: skipping migrations (demo mode only)');
  } else {
    await migrate();
    await closeDb();
  }
}
