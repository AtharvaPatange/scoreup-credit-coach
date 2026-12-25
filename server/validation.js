// Every request body is checked here before it touches the database.
import { z } from 'zod';
import { ACCOUNT_TYPES, STATUSES } from '../src/engine/scoring.js';
import { BUREAUS } from '../src/engine/realScore.js';
import { SAMPLES } from '../src/engine/sandbox.js';

const money = z.number().min(0).max(1e9);
const count = z.number().min(0).max(100);

const account = z.object({
  id: z.string().min(1).max(40),
  type: z.enum(Object.keys(ACCOUNT_TYPES)),
  lender: z.string().trim().min(1, 'Every account needs a name').max(80),
  status: z.enum(Object.keys(STATUSES)),
  limit: money,
  balance: money,
  overdue: money.default(0),
  emi: money.optional(),
  apr: z.number().min(0).max(100),
  ageMonths: z.number().min(0).max(900),
  late12m: count.default(0),
  lateOlder: count.default(0),
  dueDay: z.number().int().min(1).max(31),
});

export const profileSchema = z.object({
  monthlyIncome: money,
  inquiries6m: count,
  habits: z.object({ autopay: z.boolean().optional(), pauseApplications: z.boolean().optional() }).default({}),
  accounts: z.array(account).max(50).refine((a) => new Set(a.map((x) => x.id)).size === a.length, 'Account ids must be unique'),
});

const ids = z.array(z.string().max(80)).max(100);
export const planSchema = z.object({ deselected: ids, selectedExtra: ids, done: ids });

// The server runs in UTC. India is ahead of it, so "today" there can be tomorrow here.
const latestToday = () => new Date(Date.now() + 14 * 3600e3).toISOString().slice(0, 10);
export const realScoreSchema = z.object({
  bureau: z.enum(Object.keys(BUREAUS)),
  score: z.number('Enter a score from 300 to 900').int('Enter a whole number').min(300, 'Scores start at 300').max(900, 'Scores end at 900'),
  asOn: z.iso.date('Enter a valid date').refine((d) => d >= '2000-01-01' && d <= latestToday(), 'The date cannot be in the future'),
});
export const idSchema = z.coerce.number().int().min(1).max(Number.MAX_SAFE_INTEGER);

const email = z.string().trim().toLowerCase().pipe(z.email('Enter a valid email').max(200));
export const signupSchema = z.object({
  name: z.string().trim().min(1, 'Enter your name').max(80),
  email,
  password: z.string().min(10, 'Use at least 10 characters').max(200),
});
export const loginSchema = z.object({ email, password: z.string().min(1).max(200) });
export const passwordSchema = z.object({ password: z.string().min(1).max(200) });
export const connectSchema = z.object({
  sample: z.enum(SAMPLES),
  consent: z.literal(true, 'You must agree before we can import a report'),
});
