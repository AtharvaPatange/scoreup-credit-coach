# ScoreUp: credit score coach

**Live app:** https://scoreup-credit-coach.vercel.app (press "Try the demo", no sign-up needed)

ScoreUp answers three questions: what is behind my credit score, why did it move, and what should I do next.

- **What changed** compares two reports and traces every point of the difference to a cause.
- **My real score** stores the score a bureau gave you beside our estimate, shows the gap, and checks whether both moved the same way.
- **Action plan** tests each possible step on a copy of the profile and ranks steps by points gained for the effort. Points are shown as a range, such as +70 to +90. Payments are spread over the months the person can afford, at 20% of monthly income.
- **What-if simulator** shows the effect of a decision before you make it.
- **Accounts** keep your profile, history and plan. You can download or delete everything.

Scores are estimates from a formula anyone can read in `src/engine/scoring.js`. They are not CIBIL or other bureau scores. Reports come from a sandbox with made-up people.

## Run it

Needs Node 20.19 or newer. No database to install: locally it uses Postgres built into Node (PGlite).

```
npm install
npm run dev      # app on http://localhost:5173, API on :8787
npm test         # 46 tests: scoring engine and API
npm run build && npm start   # the production build on http://localhost:8787
```

For production, set `DATABASE_URL` to a PostgreSQL database. Tables are created on deploy by `npm run db:migrate`. Without a database the demo still works, but sign-up does not.

## How it is built

```
Browser (React)  ──/api──▶  Express API  ──▶  PostgreSQL
       └────────── src/engine ─────┘
        the same scoring code runs on both sides
```

| Folder | What it does |
| --- | --- |
| `src/engine` | Scoring, projection, planner, change explainer. Plain functions, no React, no network. |
| `src/components` | The screens. |
| `server` | API routes, login, input checks, database access, migrations. |
| `api` | One line that lets Vercel run the server. |

## Choices worth knowing

- **The server calculates the score.** It ignores any score the browser sends.
- **Predictions are ranges.** Bureaus keep their weights private, so `src/engine/range.js` reruns each step with every mix of the commonly quoted weights and shows the lowest and highest result.
- **Gains shrink near 900.** A real score moves by the same share of the distance left as the estimate does, so the same step helps an 850 far less than a 650.
- **Accuracy is measured, not claimed.** Each real score is stored with the estimate from that moment, so a later formula change cannot rewrite the record.
- **Profile and history are saved in one transaction,** so they cannot disagree.
- **Passwords** are hashed with scrypt. **Session tokens** are random, stored only as hashes, and sent in an HttpOnly cookie.
- **Protection:** login and sign-up limits, blocked cross-site writes, strict input checks, a content security policy.
- **Consent** is stored with its purpose and end date. Withdrawing it erases the report.
- **Logs** never contain emails, passwords or credit data.

## Not done yet

- A real bureau connection. It needs an agreement with a bureau or its partner. `src/engine/sandbox.js` is the part it would replace.
- Email verification and password reset. Both need an email provider.
- Tuning the formula. "My real score" collects the comparison one user at a time. Adjusting the weights needs many users who agree to it.
