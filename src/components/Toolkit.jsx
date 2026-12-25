import React, { useMemo, useState } from 'react';
import { daysUntil, inr, nextDueDate } from '../utils/format.js';

const ISSUES = {
  late: 'A late payment is reported that I paid on time',
  notmine: 'This account does not belong to me',
  status: 'The account is shown as "Settled" / "Written off" but I have repaid it in full',
  balance: 'The outstanding balance or credit limit is wrong',
  duplicate: 'The same account appears more than once',
};

const MYTHS = [
  ['Checking my own score lowers it.', 'Checking your own score is a soft enquiry and has zero impact. Only lender applications (hard enquiries) count.'],
  ['Paying the minimum due is enough.', 'It avoids a late mark, but the balance stays high, so utilization stays high and you pay 36–45% interest.'],
  ['Closing old cards improves my score.', 'It usually hurts: you lose that limit (utilization rises) and, over time, an old account.'],
  ['"Settled" is as good as "Closed".', 'No. Settled means the lender accepted less than you owed. Lenders treat it as a red flag for years.'],
  ['My salary affects my score.', 'Income is not part of a bureau score. Lenders check it separately for affordability.'],
  ['Using a debit card builds credit.', 'Debit cards and UPI do not report to bureaus. Only credit products (cards, loans, some BNPL) do.'],
];

export default function Toolkit({ profile }) {
  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1>Toolkit</h1>
          <p className="muted">Practical tools that turn the plan into habits.</p>
        </div>
      </header>
      <Reminders profile={profile} />
      <DisputeLetter profile={profile} />
      <section className="card">
        <h2>Myths vs facts</h2>
        <div className="myths">
          {MYTHS.map(([m, f]) => (
            <div key={m} className="myth">
              <div className="myth-q">✗ {m}</div>
              <div className="myth-a">✓ {f}</div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

function Reminders({ profile }) {
  const [paid, setPaid] = useState([]);
  const items = useMemo(
    () =>
      profile.accounts
        .filter((a) => a.status === 'active' && a.dueDay)
        .map((a) => {
          const date = nextDueDate(a.dueDay);
          return { ...a, date, days: daysUntil(date) };
        })
        .sort((a, b) => a.days - b.days),
    [profile],
  );

  const downloadIcs = () => {
    const stamp = new Date().toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
    const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//ScoreUp//Credit Coach//EN', 'CALSCALE:GREGORIAN'];
    for (const a of items) {
      const d = a.date;
      const ymd = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
      const day = Math.min(a.dueDay, 28);
      lines.push(
        'BEGIN:VEVENT',
        `UID:scoreup-${a.id}-${ymd}@scoreup.local`,
        `DTSTAMP:${stamp}`,
        `DTSTART;VALUE=DATE:${ymd}`,
        `RRULE:FREQ=MONTHLY;BYMONTHDAY=${day}`,
        `SUMMARY:Pay ${a.lender} (ScoreUp)`,
        `DESCRIPTION:Pay the full statement balance on time. One missed payment can cost 30+ points.`,
        'BEGIN:VALARM',
        'TRIGGER:-P3D',
        'ACTION:DISPLAY',
        `DESCRIPTION:${a.lender} is due in 3 days`,
        'END:VALARM',
        'END:VEVENT',
      );
    }
    lines.push('END:VCALENDAR');
    const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'scoreup-due-dates.ics';
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section className="card">
      <div className="section-head">
        <div>
          <h2>Never miss a due date</h2>
          <p className="muted small">Payment history is 35% of your score. Add every due date to your calendar with a 3-day alert.</p>
        </div>
        <button className="btn primary" disabled={!items.length} onClick={downloadIcs}>
          ⤓ Add to calendar (.ics)
        </button>
      </div>
      {!items.length && <p className="muted">No active accounts yet.</p>}
      <div className="dues">
        {items.map((a) => {
          const isPaid = paid.includes(a.id);
          return (
            <div key={a.id} className={`due ${a.days <= 3 && !isPaid ? 'urgent' : ''} ${isPaid ? 'paid' : ''}`}>
              <div className="due-date">
                <div className="due-day">{a.date.getDate()}</div>
                <div className="tiny">{a.date.toLocaleString('en-IN', { month: 'short' })}</div>
              </div>
              <div className="due-main">
                <div className="move-title">{a.lender}</div>
                <div className="muted small">
                  {a.emi ? `EMI ${inr(a.emi)}` : `Statement balance ${inr(a.balance)}`} ·{' '}
                  {a.days === 0 ? 'due today' : `in ${a.days} day${a.days === 1 ? '' : 's'}`}
                </div>
              </div>
              <button className={`btn ${isPaid ? 'ghost' : ''}`} onClick={() => setPaid((s) => (isPaid ? s.filter((x) => x !== a.id) : [...s, a.id]))}>
                {isPaid ? '✓ Paid' : 'Mark paid'}
              </button>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function DisputeLetter({ profile }) {
  const [acct, setAcct] = useState(profile.accounts[0]?.id || '');
  const [issue, setIssue] = useState('late');
  const [name, setName] = useState('');
  const [details, setDetails] = useState('');
  const [copied, setCopied] = useState(false);
  const a = profile.accounts.find((x) => x.id === acct);

  const letter = `To,
The Dispute Resolution Team
[Credit bureau: TransUnion CIBIL / Experian / Equifax / CRIF High Mark]

Subject: Request to correct an error in my credit report

Dear Sir/Madam,

I am writing to dispute incorrect information in my credit report.

Name: ${name || '[Your full name]'}
PAN: [Your PAN]
Report / control number: [From your report]

Account: ${a ? a.lender : '[Lender name]'}
Account number: [Last 4 digits]
Issue: ${ISSUES[issue]}.
${details ? `\nDetails: ${details}\n` : ''}
I have attached supporting documents (payment receipts / bank statements / No Objection Certificate). I request you to verify this with the lender and correct my report.

As per RBI directions, complaints about credit information should be resolved within 30 calendar days, after which compensation of ₹100 per day applies.

Thank you,
${name || '[Your full name]'}
[Phone] · [Email]`;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(letter);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  };

  return (
    <section className="card">
      <h2>Spot an error? Raise a dispute</h2>
      <p className="muted small">
        Errors on credit reports are common — a wrong late mark or an account that is not yours can cost a lot of points.
        Fill this in, then submit it on the bureau’s online dispute page with your documents.
      </p>
      {!profile.accounts.length ? (
        <p className="muted">Add accounts first.</p>
      ) : (
        <div className="grid two">
          <div className="form-col">
            <label className="field">
              <span className="field-label">Account</span>
              <select value={acct} onChange={(e) => setAcct(e.target.value)}>
                {profile.accounts.map((x) => <option key={x.id} value={x.id}>{x.lender}</option>)}
              </select>
            </label>
            <label className="field">
              <span className="field-label">What is wrong?</span>
              <select value={issue} onChange={(e) => setIssue(e.target.value)}>
                {Object.entries(ISSUES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </label>
            <label className="field">
              <span className="field-label">Your name</span>
              <input value={name} onChange={(e) => setName(e.target.value)} placeholder="As on PAN" />
            </label>
            <label className="field">
              <span className="field-label">Details (optional)</span>
              <textarea rows="3" value={details} onChange={(e) => setDetails(e.target.value)} placeholder="e.g. EMI for March paid on 2 March, receipt attached" />
            </label>
          </div>
          <div>
            <pre className="letter">{letter}</pre>
            <button className="btn primary" onClick={copy}>{copied ? '✓ Copied' : 'Copy letter'}</button>
          </div>
        </div>
      )}
    </section>
  );
}
