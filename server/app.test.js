import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { PERSONAS } from '../src/data/personas.js';

process.env.NODE_ENV = 'test';
// Uses the built-in Postgres unless TEST_DATABASE_URL points to a real server (as it does in CI).
if (process.env.TEST_DATABASE_URL) process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
else delete process.env.DATABASE_URL;
const { app } = await import('./app.js');
const { migrate } = await import('./migrate.js');
const { closeDb, query } = await import('./db.js');

let server;
let base;
before(async () => {
  await migrate();
  await migrate(); // running twice must be safe
  await new Promise((r) => { server = app.listen(0, r); });
  base = `http://localhost:${server.address().port}/api`;
});
after(async () => {
  server.closeAllConnections();
  server.close();
  await closeDb();
});

// A tiny browser: remembers its cookie.
function client() {
  let cookie = '';
  return async (method, path, body, headers = {}) => {
    const res = await fetch(base + path, {
      method,
      headers: { cookie, ...(body ? { 'content-type': 'application/json' } : {}), ...headers },
      body: body && JSON.stringify(body),
    });
    const set = res.headers.get('set-cookie');
    if (set) cookie = set.split(';')[0];
    return { status: res.status, body: await res.json(), set };
  };
}
const PASSWORD = 'a-long-test-password';
let n = 0;
async function newUser() {
  await query('delete from rate_limits'); // tests share one IP address
  const c = client();
  const email = `user${++n}@example.test`;
  const res = await c('POST', '/auth/signup', { name: 'Test', email, password: PASSWORD });
  assert.equal(res.status, 201);
  return { c, email, res };
}
const riya = PERSONAS[0].profile;

test('health check', async () => assert.deepEqual((await client()('GET', '/health')).body, { ok: true }));

test('signup, logout, login', async () => {
  const { c, email, res } = await newUser();
  assert.match(res.set, /HttpOnly/);
  assert.match(res.set, /SameSite=Lax/);
  assert.equal((await c('GET', '/me')).body.user.email, email);
  await c('POST', '/auth/logout');
  assert.equal((await c('GET', '/me')).body.user, null);
  assert.equal((await c('POST', '/auth/login', { email, password: 'wrong-password' })).status, 401);
  assert.equal((await c('POST', '/auth/login', { email: email.toUpperCase(), password: PASSWORD })).status, 200);
  assert.equal((await c('POST', '/auth/signup', { name: 'X', email, password: PASSWORD })).status, 409);
});

test('passwords and session tokens are never stored as typed', async () => {
  await newUser();
  const { rows } = await query('select password_hash from users');
  assert.ok(rows.every((r) => !r.password_hash.includes(PASSWORD) && r.password_hash.length > 90));
  assert.ok((await query('select token_hash from sessions')).rows.every((r) => /^[0-9a-f]{64}$/.test(r.token_hash)));
});

test('saving a profile stores a server-calculated score and history', async () => {
  const { c } = await newUser();
  const first = await c('PUT', '/profile', { profile: riya, score: 900 });
  assert.equal(first.body.snapshot.score, 644);
  await c('PUT', '/profile', { profile: { ...riya, inquiries6m: 0 } });
  const me = (await c('GET', '/me')).body;
  assert.equal(me.history.length, 2);
  assert.equal(me.profile.inquiries6m, 0);
  assert.equal(me.history[1].score, 644);
});

test('bad input is rejected with a clear message', async () => {
  const { c } = await newUser();
  const bad = async (patch) => (await c('PUT', '/profile', { profile: { ...riya, ...patch } })).status;
  assert.equal(await bad({ inquiries6m: -1 }), 400);
  assert.equal(await bad({ accounts: 'x' }), 400);
  assert.equal(await bad({ accounts: [{ ...riya.accounts[0], type: 'hacked' }] }), 400);
  assert.equal((await c('PUT', '/profile')).status, 400);
  assert.equal((await c('POST', '/auth/signup', { name: 'A', email: 'nope', password: PASSWORD })).body.error, 'Enter a valid email');
  assert.equal((await c('PUT', '/profile', { junk: 'x'.repeat(200000) })).status, 413);
});

test('one user can never see or change another user', async () => {
  const a = await newUser();
  const b = await newUser();
  await a.c('PUT', '/profile', { profile: riya });
  const seen = (await b.c('GET', '/me')).body;
  assert.equal(seen.profile, null);
  assert.equal(seen.history.length, 0);
  assert.equal((await b.c('GET', '/account/export')).body.history.length, 0);
  assert.equal((await client()('PUT', '/profile', { profile: riya })).status, 401);
});

test('plan choices are saved', async () => {
  const { c } = await newUser();
  const plan = { deselected: ['limit-up'], selectedExtra: [], done: ['autopay'] };
  assert.equal((await c('PUT', '/plan', { plan })).status, 409);
  await c('PUT', '/profile', { profile: riya });
  assert.equal((await c('PUT', '/plan', { plan })).status, 200);
  assert.deepEqual((await c('GET', '/me')).body.plan, plan);
});

test('report import needs consent, and withdrawing it erases the data', async () => {
  const { c } = await newUser();
  assert.equal((await c('POST', '/bureau', { sample: 'riya', consent: false })).status, 400);
  assert.equal((await c('POST', '/bureau/refresh')).status, 403);
  const imported = await c('POST', '/bureau', { sample: 'riya', consent: true });
  assert.equal(imported.status, 201);
  assert.ok(imported.body.consent.expiresAt);
  const next = await c('POST', '/bureau/refresh');
  assert.ok(next.body.snapshot.score < 644);
  const gone = (await c('DELETE', '/bureau')).body;
  assert.equal(gone.profile, null);
  assert.equal(gone.history.length, 0);
  assert.equal(gone.consent, null);
  assert.equal((await c('POST', '/bureau/refresh')).status, 403);
  assert.ok((await c('GET', '/account/export')).body.consents[0].revoked_at);
});

test('deleting an account needs the password and removes everything', async () => {
  const { c, email } = await newUser();
  await c('POST', '/bureau', { sample: 'kabir', consent: true });
  assert.equal((await c('DELETE', '/account', { password: 'not-my-password' })).status, 403);
  assert.equal((await c('DELETE', '/account', { password: PASSWORD })).status, 200);
  assert.equal((await query('select 1 from users where email = $1', [email])).rows.length, 0);
  for (const t of ['profiles', 'snapshots', 'consents', 'sessions']) {
    assert.equal((await query(`select count(*)::int as n from ${t} t where not exists (select 1 from users u where u.id = t.user_id)`)).rows[0].n, 0, t);
  }
});

test('real scores are stored with the estimate the server worked out', async () => {
  const { c } = await newUser();
  const entry = { bureau: 'cibil', score: 690, asOn: '2026-12-01' };
  assert.equal((await c('PUT', '/scores', entry)).status, 409); // no profile yet
  await c('POST', '/bureau', { sample: 'riya', consent: true });

  let res = await c('PUT', '/scores', { ...entry, estimate: 900 }); // a fake estimate is ignored
  assert.equal(res.status, 200);
  assert.deepEqual(res.body.realScores.map(({ id, ...r }) => r), [{ ...entry, estimate: 644 }]);
  res = await c('PUT', '/scores', { ...entry, score: 700 }); // same bureau and date: corrected, not duplicated
  assert.deepEqual(res.body.realScores.map((r) => r.score), [700]);

  for (const bad of [{ score: 299 }, { score: 901 }, { score: 700.5 }, { score: '700' }, { asOn: '2999-01-01' }, { asOn: '2026-02-30' }, { bureau: 'other' }]) {
    assert.equal((await c('PUT', '/scores', { ...entry, ...bad })).status, 400, JSON.stringify(bad));
  }

  const other = await newUser();
  const { id } = res.body.realScores[0];
  await other.c('DELETE', `/scores/${id}`);
  assert.equal((await c('GET', '/me')).body.realScores.length, 1); // someone else cannot delete it
  assert.equal((await c('GET', '/account/export')).body.realScores[0].score, 700);

  res = await c('DELETE', '/bureau'); // the report goes, the user's own number stays
  assert.deepEqual(res.body.realScores.map((r) => [r.score, r.estimate]), [[700, null]]);
  assert.equal((await c('DELETE', '/scores/abc')).status, 400);
  assert.deepEqual((await c('DELETE', `/scores/${id}`)).body.realScores, []);
});

test('requests from another website are blocked', async () => {
  const { c } = await newUser();
  assert.equal((await c('POST', '/auth/logout', {}, { origin: 'https://evil.example' })).status, 403);
  assert.ok((await c('GET', '/me')).body.user);
});

test('sign-up works through the dev server, and other websites are still blocked there', async () => {
  await query('delete from rate_limits');
  const { createServer, loadConfigFromFile } = await import('vite');
  const { config } = await loadConfigFromFile({ command: 'serve', mode: 'development' });
  const proxy = { '/api': { ...config.server.proxy['/api'], target: base.replace('/api', '') } };
  const vite = await createServer({ configFile: false, logLevel: 'silent', optimizeDeps: { noDiscovery: true }, server: { port: 0, strictPort: false, hmr: false, ws: false, proxy } });
  await vite.listen();
  try {
    const site = `http://localhost:${vite.httpServer.address().port}`;
    const signup = (origin, email) => fetch(`${site}/api/auth/signup`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin },
      body: JSON.stringify({ name: 'Dev', email, password: PASSWORD }),
    });
    assert.equal((await signup(site, 'dev1@example.test')).status, 201);
    assert.equal((await signup('https://evil.example', 'dev2@example.test')).status, 403);
  } finally {
    await vite.close();
  }
});

test('mass signups from one address are blocked', async () => {
  await query('delete from rate_limits');
  const statuses = [];
  for (let i = 0; i < 11; i++) statuses.push((await client()('POST', '/auth/signup', { name: 'Bot', email: `bot${i}@example.test`, password: PASSWORD })).status);
  assert.deepEqual([statuses[9], statuses[10]], [201, 429]);
});

test('password guessing is slowed down', async () => {
  const { email } = await newUser();
  const c = client();
  const tries = await Promise.all(Array.from({ length: 9 }, () => c('POST', '/auth/login', { email, password: 'guess' })));
  assert.equal(tries.filter((t) => t.status === 429).length, 1);
  assert.equal((await c('POST', '/auth/login', { email, password: PASSWORD })).status, 429);
});
