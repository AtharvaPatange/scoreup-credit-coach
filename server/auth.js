// Passwords and login sessions, using only Node's built-in crypto.
import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { query } from './db.js';

const scryptAsync = promisify(scrypt);
const PARAMS = { N: 2 ** 15, r: 8, p: 3, maxmem: 64 * 1024 * 1024 }; // OWASP-recommended cost
const DAY = 24 * 60 * 60 * 1000;
export const SESSION_DAYS = 14;
export const COOKIE = 'scoreup_session';

// A password is never stored. We store salt + scrypt hash, which cannot be reversed.
export async function hashPassword(password) {
  const salt = randomBytes(16);
  const key = await scryptAsync(password, salt, 32, PARAMS);
  return `${salt.toString('hex')}:${key.toString('hex')}`;
}

let dummyHash;
export async function verifyPassword(password, stored) {
  // For an unknown email we still do the work, so response time does not reveal which emails exist.
  const target = stored ?? (dummyHash ??= await hashPassword(randomBytes(8).toString('hex')));
  const [salt, hash] = target.split(':').map((h) => Buffer.from(h, 'hex'));
  const key = await scryptAsync(password, salt, 32, PARAMS);
  return timingSafeEqual(key, hash) && Boolean(stored);
}

const sha256 = (s) => createHash('sha256').update(s).digest('hex');
const cookieOptions = () => ({
  httpOnly: true, // JavaScript on the page cannot read it (protects against XSS)
  secure: process.env.NODE_ENV === 'production', // HTTPS only
  sameSite: 'lax', // not sent on cross-site POSTs (protects against CSRF)
  path: '/',
});

export async function startSession(res, userId) {
  const token = randomBytes(32).toString('base64url');
  await query("delete from sessions where user_id = $1 and expires_at < now()", [userId]);
  await query('insert into sessions (token_hash, user_id, expires_at) values ($1, $2, $3)', [
    sha256(token), userId, new Date(Date.now() + SESSION_DAYS * DAY),
  ]);
  res.cookie(COOKIE, token, { ...cookieOptions(), maxAge: SESSION_DAYS * DAY });
}

function readToken(req) {
  const match = (req.headers.cookie || '').split(/;\s*/).find((c) => c.startsWith(`${COOKIE}=`));
  return match?.slice(COOKIE.length + 1);
}

export async function endSession(req, res) {
  const token = readToken(req);
  if (token) await query('delete from sessions where token_hash = $1', [sha256(token)]);
  res.clearCookie(COOKIE, cookieOptions());
}

export async function currentUser(req) {
  const token = readToken(req);
  if (!token) return null;
  const { rows } = await query(
    'select u.id, u.email, u.name from sessions s join users u on u.id = s.user_id where s.token_hash = $1 and s.expires_at > now()',
    [sha256(token)],
  );
  return rows[0] ?? null;
}

/** Allow `max` attempts per `minutes` for a key. Stored in the database because each serverless instance has its own memory. */
export async function allowAttempt(key, max, minutes) {
  const { rows } = await query(
    `insert into rate_limits (key, count, reset_at) values ($1, 1, now() + make_interval(mins => $2))
     on conflict (key) do update set
       count    = case when rate_limits.reset_at < now() then 1 else rate_limits.count + 1 end,
       reset_at = case when rate_limits.reset_at < now() then now() + make_interval(mins => $2) else rate_limits.reset_at end
     returning count`,
    [sha256(key), minutes],
  );
  return rows[0].count <= max;
}
