# ScoreUp: Interview Guide (Sure, Product Engineer Intern)

**Brief:** "Create a solution that helps users improve their credit score."
**What I built:** ScoreUp, a working React app. It explains a user's credit score, simulates decisions before they make them, and gives a ranked, personal action plan with a projected score for each step.

---

## 1. The 30-second pitch

> Most credit apps show you a number and a list of generic tips. People already know their score is low. What they don't know is **why**, and **what to do first**.
>
> ScoreUp breaks the score into the five behaviours bureaus look at. It simulates every possible step on *your* profile and ranks them by **points gained per unit of effort**. Then it shows the month-by-month path to your goal. It's one loop: **Understand → Simulate → Act → Protect.**

---

## 2. Demo script (about 5 minutes)

1. **Dashboard (Riya):** "Riya's estimated score is 644 (Good). Her biggest drag is utilization: three cards are near their limits. Every factor shows *points earned vs. possible*, so she can see exactly where the points went."
2. **6-month goal:** "If she follows the plan she reaches about 779. If nothing changes she stays near 644. That dashed line is an honest baseline that assumes her current habits continue."
3. **Action plan:** "Each step is simulated, not guessed. Bringing usage under 30% is worth about +84 and shows after one statement. Pausing applications is worth +25." Toggle the *stretch goal* (under 10%) and show the projection updating live.
4. **Open a step:** "Each step has concrete instructions. For example: *pay before the statement date, not just the due date*, because the statement balance is what gets reported."
5. **What-if simulator:** Drag "miss a payment" and the score drops sharply. Toggle "close my oldest card" and it drops too. "Users can try a decision before they make it."
6. **Smart payment splitter:** "Riya has ₹24,000 this month. Which card should she pay? The optimizer puts each rupee where it raises the score most and breaks ties by interest rate. It also shows the interest she saves."
7. **Switch to Arjun (new to credit):** "No history means no score, shown as 'NH'. I don't fake a number. His plan starts with an FD-backed secured card, and his first score appears after about 6 months."
8. **Switch to Meera (rebuilding):** Settled account, overdue amount, many enquiries. "Fix steps come with a dispute-letter generator and steps to turn 'Settled' into 'Closed'."
9. **Toolkit:** Export due dates to the calendar (.ics with a 3-day alert). Dispute letter. Myths vs facts.
10. **How it works tab:** Use it as your closing slide.

---

## 3. How the engine works (for technical questions)

```
Credit profile ──► Scoring engine ──► Planner ──► Time model ──► Ranked plan + projection
 (accounts,         (5 factor          (candidate     (month-by-month
  enquiries,         functions,         actions, each   baseline vs plan)
  habits)            0–100 each)        with apply())
```

| File | What it does |
|---|---|
| `src/engine/scoring.js` | Five pure factor functions, each 0–100. Weighted sum mapped to 300–900. Weights: payment 35%, utilization 30%, age 15%, mix 10%, enquiries 10%. These are the commonly cited bureau weights. |
| `src/engine/projection.js` | Time model. Accounts age, and late payments and enquiries fade *only if habits change*. The baseline assumes current habits continue. |
| `src/engine/planner.js` | Builds personal actions. Each has an `apply(profile)` function. Its impact = score(with action, 6 mo) − score(baseline, 6 mo). Ranked by impact ÷ effort. |
| `src/engine/optimizer.js` | Payment splitter. It's a greedy marginal-gain allocation, with interest rate as the tie-breaker. |
| `src/engine/engine.test.js` | Unit tests: score range, monotonic behaviour, optimizer safety, plan ≥ baseline. |

**Key design decisions to mention:**
- **One source of truth.** The dashboard score, the simulator and the plan impacts all use the same `computeScore`. Nothing is hard-coded.
- **Actions are data plus a function.** Adding a new recommendation means writing one `apply()`. Its impact, ranking and projection come for free.
- **Pay-down actions recompute on the profile they're applied to.** So "under 30%" plus "limit increase" plus "under 10%" combine correctly and never double-count.
- **Each factor has diminishing penalties** (an exponential curve). That way, fixing one problem still counts on a badly damaged report.
- **Thin file returns NH** below 6 months of history, which is how bureaus behave.
- **Everything is client-side** (localStorage). There's no backend for the demo, so it's private by default.

---

## 4. Likely questions and good answers

**"How accurate is your score?"**
It's an *explainable model*, not the bureau's formula. Bureau formulas are proprietary. The value is in direction and relative ranking: which step helps most. In production I'd calibrate the weights against real before/after bureau scores, and I'd track "projected vs actual" as a model-accuracy metric.

**"How would you get real data?"**
1. Pull the bureau report with consent through a bureau partner API.
2. Use the RBI **Account Aggregator** framework for bank data (balances, EMIs, due dates).
3. Optionally, read SMS for card statements, with explicit permission.

Manual entry is only a fallback.

**"What's your success metric?"**
North star: the **% of active users whose bureau score rises 30+ points within 90 days**. Supporting metrics: plan acceptance (activation), steps completed and autopay set-up (engagement). Guardrails: the user late-payment rate must fall, plus complaint rate and nudge opt-outs.

**"How does this make money / fit Sure?"**
A better score unlocks better credit products. Once a user crosses a threshold (e.g. 750), the product can offer *pre-qualified* options at a better rate. That's a much higher-intent lead than a cold ad. Coaching also builds trust and retention. *(Before the interview, read Sure's website and tie this to their actual products.)*

**"What would you build next?"**
Live bureau pull. One-tap UPI Autopay / e-NACH inside the plan. Nudges timed to *statement dates*, which is when paying down helps most. A/B tests on nudge copy. Weights calibrated on real outcomes.

**"What are the risks?"**
- Over-promising: every number is labelled as an estimate.
- "Credit repair" scams: we only use legitimate levers.
- Pushing debt: the planner never suggests a loan just to improve credit mix.
- Privacy: India's DPDP Act, meaning consent, purpose limitation and deletion.

**"Why greedy for the optimizer?"**
The utilization curve is piecewise linear and the gains are mostly concave. So small-chunk greedy allocation is near-optimal, fast (milliseconds) and easy to explain to a user. An exact approach (DP or LP) would be overkill for 2–5 cards.

**"What did you trade off?"**
No backend, no auth and no real data, so I could spend the time on the core loop and an engine that is explainable and tested. The architecture keeps the engine pure JS, so it can move to a server or a React Native app unchanged.

---

## 5. Running it

```powershell
npm install
npm run dev      # opens on http://localhost:5173
npm test         # engine unit tests
npm run build    # production build in dist/
```

## 6. Checklist before the interview
- [ ] Run `npm run dev`, click through all 4 personas once
- [ ] Reset the demo: pick "Riya" in the sidebar dropdown
- [ ] Read Sure's website: map ScoreUp to their products in your "fit" answer
- [ ] Practise the 30-second pitch out loud
- [ ] Optional: deploy to Vercel/Netlify (`npm run build`, upload `dist/`) so you can share a link
