// The API. Every route: check input → check who is asking → read/write the database → answer in JSON.
import { randomUUID } from 'node:crypto';
import express from 'express';
import { computeScore } from '../src/engine/scoring.js';
import { fetchSampleReport, nextSampleReport } from '../src/engine/sandbox.js';
import { allowAttempt, currentUser, endSession, hashPassword, startSession, verifyPassword } from './auth.js';
import { query, transaction } from './db.js';
import { connectSchema, idSchema, loginSchema, passwordSchema, planSchema, profileSchema, realScoreSchema, signupSchema } from './validation.js';

const CONSENT_DAYS = 180;
const HISTORY_LIMIT = 24;
const EMPTY_PLAN = { deselected: [], selectedExtra: [], done: [] };

class HttpError extends Error {
  constructor(status, publicMessage) {
    super(publicMessage);
    this.status = status;
    this.publicMessage = publicMessage;
  }
}

function parse(schema, body) {
  const result = schema.safeParse(body);
  if (result.success) return result.data;
  const issue = result.error.issues[0];
  const message = issue.message.startsWith('Invalid') || issue.message.startsWith('Too') ? `${issue.path.join('.') || 'Request'}: ${issue.message}` : issue.message;
  throw new HttpError(400, message);
}

async function requireUser(req, _res, next) {
  req.user = await currentUser(req);
  if (!req.user) throw new HttpError(401, 'Please log in');
  next();
}

const toSnapshot = (r) => ({ id: Number(r.id), score: r.score, profile: r.profile, reason: r.reason, createdAt: r.created_at });

/** Save the profile and record a snapshot in one transaction, so the two can never disagree. */
function saveProfile(userId, profile, reason, extra) {
  const { score } = computeScore(profile); // the server calculates the score; it never trusts one sent by the browser
  return transaction(async (q) => {
    await q(
      `insert into profiles (user_id, data) values ($1, $2)
       on conflict (user_id) do update set data = excluded.data, updated_at = now()`,
      [userId, JSON.stringify(profile)],
    );
    if (extra) await extra(q);
    const { rows } = await q(
      'insert into snapshots (user_id, score, profile, reason) values ($1, $2, $3, $4) returning *',
      [userId, score, JSON.stringify(profile), reason],
    );
    return toSnapshot(rows[0]);
  });
}

const activeConsent = async (userId) =>
  (await query(
    `select id, source, purpose, granted_at as "grantedAt", expires_at as "expiresAt" from consents
     where user_id = $1 and revoked_at is null and expires_at > now() order by id desc limit 1`,
    [userId],
  )).rows[0] ?? null;

const loadRealScores = async (userId) =>
  (await query(
    `select id, bureau, score, to_char(as_on, 'YYYY-MM-DD') as "asOn", estimate from bureau_scores
     where user_id = $1 order by as_on desc, id desc limit 100`,
    [userId],
  )).rows.map((r) => ({ ...r, id: Number(r.id) }));

async function loadEverything(user) {
  const [profile, history, consent, realScores] = await Promise.all([
    query('select data, plan from profiles where user_id = $1', [user.id]),
    query('select * from snapshots where user_id = $1 order by id desc limit $2', [user.id, HISTORY_LIMIT]),
    activeConsent(user.id),
    loadRealScores(user.id),
  ]);
  return {
    user: { name: user.name, email: user.email },
    profile: profile.rows[0]?.data ?? null,
    plan: profile.rows[0]?.plan ?? EMPTY_PLAN,
    history: history.rows.map(toSnapshot),
    consent: consent && { ...consent, id: Number(consent.id) },
    realScores,
  };
}

export const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

// One log line per request. Never logs bodies, emails or cookies.
app.use((req, res, next) => {
  const started = Date.now();
  req.id = randomUUID();
  res.set({ 'X-Request-Id': req.id, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
  res.on('finish', () => {
    if (process.env.NODE_ENV === 'test') return;
    console.log(JSON.stringify({ level: res.statusCode >= 500 ? 'error' : 'info', id: req.id, method: req.method, path: req.path, status: res.statusCode, ms: Date.now() - started }));
  });
  next();
});

// Block writes that come from another website.
app.use((req, _res, next) => {
  const origin = req.headers.origin;
  if (!['GET', 'HEAD'].includes(req.method) && origin) {
    const host = URL.canParse(origin) ? new URL(origin).host : null;
    if (host !== req.headers.host) throw new HttpError(403, 'Request blocked');
  }
  next();
});
app.use(express.json({ limit: '100kb' }));

const api = express.Router();
app.use('/api', api);

api.get('/health', async (_req, res) => {
  await query('select 1');
  res.json({ ok: true });
});

// ---------- Accounts ----------
api.post('/auth/signup', async (req, res) => {
  const { name, email, password } = parse(signupSchema, req.body);
  if (!(await allowAttempt(`signup:${req.ip}`, 10, 60))) throw new HttpError(429, 'Too many attempts. Try again in an hour.');
  const { rows } = await query(
    'insert into users (id, email, name, password_hash) values ($1, $2, $3, $4) on conflict (email) do nothing returning id, email, name',
    [randomUUID(), email, name, await hashPassword(password)],
  );
  if (!rows.length) throw new HttpError(409, 'An account with this email already exists. Log in instead.');
  await startSession(res, rows[0].id);
  res.status(201).json(await loadEverything(rows[0]));
});

api.post('/auth/login', async (req, res) => {
  const { email, password } = parse(loginSchema, req.body);
  const allowed = (await allowAttempt(`login:${req.ip}`, 50, 15)) && (await allowAttempt(`login:${req.ip}:${email}`, 8, 15));
  if (!allowed) throw new HttpError(429, 'Too many attempts. Try again in 15 minutes.');
  const { rows } = await query('select * from users where email = $1', [email]);
  if (!(await verifyPassword(password, rows[0]?.password_hash))) throw new HttpError(401, 'Wrong email or password');
  await startSession(res, rows[0].id);
  res.json(await loadEverything(rows[0]));
});

api.post('/auth/logout', async (req, res) => {
  await endSession(req, res);
  res.json({ ok: true });
});

// Who is using this browser? Signed out is a normal answer, not an error.
api.get('/me', async (req, res) => {
  const user = await currentUser(req);
  res.json(user ? await loadEverything(user) : { user: null });
});

// Everything below needs a logged-in user, and only ever touches that user's rows.
api.use(['/profile', '/plan', '/scores', '/bureau', '/account'], requireUser);

api.put('/profile', async (req, res) => {
  const profile = parse(profileSchema, req.body?.profile);
  res.json({ snapshot: await saveProfile(req.user.id, profile, 'You updated your profile') });
});

api.put('/plan', async (req, res) => {
  const plan = parse(planSchema, req.body?.plan);
  const { rows } = await query('update profiles set plan = $2, updated_at = now() where user_id = $1 returning plan', [req.user.id, JSON.stringify(plan)]);
  if (!rows.length) throw new HttpError(409, 'Add a credit profile first');
  res.json({ plan: rows[0].plan });
});

// ---------- Real scores the user already knows ----------
// The estimate stored beside a real score is worked out here, never sent by the browser.
api.put('/scores', async (req, res) => {
  const { bureau, score, asOn } = parse(realScoreSchema, req.body);
  const { rows } = await query('select data from profiles where user_id = $1', [req.user.id]);
  if (!rows.length) throw new HttpError(409, 'Add a credit profile first, so there is an estimate to compare');
  await query(
    `insert into bureau_scores (user_id, bureau, score, as_on, estimate) values ($1, $2, $3, $4, $5)
     on conflict (user_id, bureau, as_on) do update set score = excluded.score, estimate = excluded.estimate`,
    [req.user.id, bureau, score, asOn, computeScore(rows[0].data).score],
  );
  res.json({ realScores: await loadRealScores(req.user.id) });
});

api.delete('/scores/:id', async (req, res) => {
  await query('delete from bureau_scores where id = $1 and user_id = $2', [parse(idSchema, req.params.id), req.user.id]);
  res.json({ realScores: await loadRealScores(req.user.id) });
});

// When the report behind them is replaced or erased, old estimates no longer mean anything.
// The real scores were typed in by the user, so they stay.
const clearOldEstimates = (q, userId) => q('update bureau_scores set estimate = null where user_id = $1', [userId]);

// ---------- Bureau report (sandbox) ----------
// A real product would call a bureau partner here. The consent record works the same way.
api.post('/bureau', async (req, res) => {
  const { sample } = parse(connectSchema, req.body);
  await saveProfile(req.user.id, fetchSampleReport(sample), 'Sample report imported', async (q) => {
    await q('update profiles set plan = $2 where user_id = $1', [req.user.id, JSON.stringify(EMPTY_PLAN)]);
    await q('delete from snapshots where user_id = $1', [req.user.id]); // history of a different report would mislead
    await clearOldEstimates(q, req.user.id);
    await q('update consents set revoked_at = now() where user_id = $1 and revoked_at is null', [req.user.id]);
    await q('insert into consents (user_id, source, purpose, expires_at) values ($1, $2, $3, now() + make_interval(days => $4))', [
      req.user.id, 'Sandbox bureau (sample data)', 'Show my credit report, explain my score and build my plan', CONSENT_DAYS,
    ]);
  });
  res.status(201).json(await loadEverything(req.user));
});

api.post('/bureau/refresh', async (req, res) => {
  if (!(await activeConsent(req.user.id))) throw new HttpError(403, 'Your consent has ended. Import the report again to continue.');
  const { rows } = await query(
    'select p.data, (select count(*)::int from snapshots where user_id = $1) as n from profiles p where user_id = $1',
    [req.user.id],
  );
  const next = nextSampleReport(rows[0].data, rows[0].n);
  res.json({ snapshot: await saveProfile(req.user.id, next.profile, next.reason) });
});

api.delete('/bureau', async (req, res) => {
  await transaction(async (q) => {
    await q('update consents set revoked_at = now() where user_id = $1 and revoked_at is null', [req.user.id]);
    await q('delete from snapshots where user_id = $1', [req.user.id]);
    await q('delete from profiles where user_id = $1', [req.user.id]);
    await clearOldEstimates(q, req.user.id);
  });
  res.json(await loadEverything(req.user));
});

// ---------- Your data, your choice ----------
api.get('/account/export', async (req, res) => {
  const [data, consents] = await Promise.all([
    loadEverything(req.user),
    query('select source, purpose, granted_at, expires_at, revoked_at from consents where user_id = $1 order by id', [req.user.id]),
  ]);
  const snapshots = await query('select * from snapshots where user_id = $1 order by id', [req.user.id]);
  res.set('Content-Disposition', 'attachment; filename="scoreup-my-data.json"');
  res.json({ user: data.user, profile: data.profile, plan: data.plan, history: snapshots.rows.map(toSnapshot), realScores: data.realScores, consents: consents.rows });
});

api.delete('/account', async (req, res) => {
  const { password } = parse(passwordSchema, req.body);
  if (!(await allowAttempt(`delete:${req.user.id}`, 8, 15))) throw new HttpError(429, 'Too many attempts. Try again in 15 minutes.');
  const { rows } = await query('select password_hash from users where id = $1', [req.user.id]);
  if (!(await verifyPassword(password, rows[0]?.password_hash))) throw new HttpError(403, 'Wrong password');
  await endSession(req, res);
  await query('delete from users where id = $1', [req.user.id]); // every other table is removed by "on delete cascade"
  res.json({ ok: true });
});

api.use((_req, _res) => {
  throw new HttpError(404, 'Not found');
});

// Known errors get their message. Anything unexpected is logged and hidden from the user.
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, _next) => {
  const status = err.status && err.status < 600 ? err.status : 500;
  const message = err.publicMessage ?? (status === 413 ? 'Request is too large' : status < 500 ? 'Bad request' : 'Something went wrong. Please try again.');
  if (status >= 500) console.error(JSON.stringify({ level: 'error', id: req.id, path: req.path, error: err.message, stack: err.publicMessage ? undefined : err.stack }));
  res.status(status).json({ error: message, requestId: req.id });
});
