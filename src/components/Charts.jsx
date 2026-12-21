import React, { useState } from 'react';
import { BANDS, SCORE_MAX, SCORE_MIN, bandFor } from '../engine/scoring.js';

// ---------- Score gauge (semicircle 300–900) ----------
export function ScoreGauge({ score, size = 260, label = 'Estimated score' }) {
  const W = 240;
  const R = 96;
  const cx = 120;
  const cy = 116;
  const polar = (t) => {
    const ang = Math.PI * (1 - t);
    return [cx + R * Math.cos(ang), cy - R * Math.sin(ang)];
  };
  const arc = (t0, t1) => {
    const [x0, y0] = polar(t0);
    const [x1, y1] = polar(t1);
    return `M${x0.toFixed(2)} ${y0.toFixed(2)} A${R} ${R} 0 ${t1 - t0 > 0.5 ? 1 : 0} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`;
  };
  const toT = (s) => (s - SCORE_MIN) / (SCORE_MAX - SCORE_MIN);
  const bands = [...BANDS].reverse(); // ascending
  const band = bandFor(score);
  const t = score == null ? null : toT(score);
  const marker = t == null ? null : polar(t);

  return (
    <svg viewBox={`0 0 ${W} 150`} width={size} role="img" aria-label={`${label}: ${score ?? 'no score'}`}>
      {bands.map((b, i) => {
        const lo = toT(b.min);
        const hi = i < bands.length - 1 ? toT(bands[i + 1].min) : 1;
        return (
          <path
            key={b.label}
            d={arc(lo + 0.004, hi - 0.004)}
            stroke={b.color}
            strokeWidth="14"
            fill="none"
            strokeLinecap="butt"
            opacity={score == null || band.label === b.label ? 1 : 0.28}
          />
        );
      })}
      {marker && (
        <g className="gauge-marker">
          <circle cx={marker[0]} cy={marker[1]} r="11" fill="#fff" stroke={band.color} strokeWidth="4" />
        </g>
      )}
      <text x={cx} y={cy - 48} textAnchor="middle" className="gauge-label">
        {label}
      </text>
      <text x={cx} y={cy + 6} textAnchor="middle" className="gauge-score" fill={score == null ? '#8b8fa3' : '#0f1530'}>
        {score ?? 'NH'}
      </text>
      <text x={cx} y={cy + 28} textAnchor="middle" className="gauge-band" fill={band.color}>
        {band.label}
      </text>
      <text x={cx - R} y={cy + 22} textAnchor="middle" className="gauge-tick">
        300
      </text>
      <text x={cx + R} y={cy + 22} textAnchor="middle" className="gauge-tick">
        900
      </text>
    </svg>
  );
}

// ---------- Trend chart: baseline vs plan ----------
export function TrendChart({ data, height = 260, width = 680 }) {
  const [hover, setHover] = useState(null);
  const W = width;
  const H = height;
  const pad = { l: 44, r: 18, t: 18, b: 34 };
  const values = data.flatMap((d) => [d.baseline, d.plan]).filter((v) => v != null);
  if (!values.length) return <div className="empty-chart">No score to chart yet.</div>;
  let lo = Math.max(SCORE_MIN, Math.floor((Math.min(...values) - 25) / 50) * 50);
  let hi = Math.min(SCORE_MAX, Math.ceil((Math.max(...values) + 25) / 50) * 50);
  if (hi - lo < 100) hi = Math.min(SCORE_MAX, lo + 100);
  const n = data.length - 1;
  const x = (m) => pad.l + ((W - pad.l - pad.r) * m) / n;
  const y = (v) => pad.t + (H - pad.t - pad.b) * (1 - (v - lo) / (hi - lo));

  const line = (key) => {
    let d = '';
    let pen = false;
    data.forEach((p) => {
      if (p[key] == null) {
        pen = false;
        return;
      }
      d += `${pen ? 'L' : 'M'}${x(p.month).toFixed(1)} ${y(p[key]).toFixed(1)} `;
      pen = true;
    });
    return d;
  };
  const planPts = data.filter((p) => p.plan != null);
  const area =
    planPts.length > 1
      ? `${line('plan')} L${x(planPts[planPts.length - 1].month)} ${H - pad.b} L${x(planPts[0].month)} ${H - pad.b} Z`
      : '';
  const ticks = [];
  for (let v = lo; v <= hi; v += 50) ticks.push(v);
  const h = hover != null ? data[hover] : null;

  return (
    <div className="trend">
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label="Score projection over 12 months">
        <defs>
          <linearGradient id="planFill" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="#4f46e5" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#4f46e5" stopOpacity="0" />
          </linearGradient>
        </defs>
        {ticks.map((v) => (
          <g key={v}>
            <line x1={pad.l} x2={W - pad.r} y1={y(v)} y2={y(v)} className="grid" />
            <text x={pad.l - 8} y={y(v) + 4} textAnchor="end" className="axis">
              {v}
            </text>
          </g>
        ))}
        {750 > lo && 750 < hi && (
          <g>
            <line x1={pad.l} x2={W - pad.r} y1={y(750)} y2={y(750)} className="goal-line" />
            <text x={W - pad.r} y={y(750) - 6} textAnchor="end" className="goal-text">
              750 · loan-ready
            </text>
          </g>
        )}
        {data.map((p) =>
          p.month % 3 === 0 ? (
            <text key={p.month} x={x(p.month)} y={H - 10} textAnchor="middle" className="axis">
              {p.month === 0 ? 'Now' : `Month ${p.month}`}
            </text>
          ) : null,
        )}
        {area && <path d={area} fill="url(#planFill)" />}
        <path d={line('baseline')} className="line-base" />
        <path d={line('plan')} className="line-plan" />
        {planPts.map((p) => (
          <circle key={p.month} cx={x(p.month)} cy={y(p.plan)} r={hover === p.month ? 5 : 3} className="dot-plan" />
        ))}
        {h && <line x1={x(h.month)} x2={x(h.month)} y1={pad.t} y2={H - pad.b} className="hover-line" />}
        {data.map((p, i) => (
          <rect
            key={p.month}
            x={x(p.month) - (W - pad.l - pad.r) / n / 2}
            y={0}
            width={(W - pad.l - pad.r) / n}
            height={H}
            fill="transparent"
            onMouseEnter={() => setHover(i)}
            onMouseLeave={() => setHover(null)}
          />
        ))}
      </svg>
      <div className="trend-legend">
        <span>
          <i className="sw plan" /> With your plan
        </span>
        <span>
          <i className="sw base" /> If nothing changes
        </span>
        {h && (
          <span className="trend-hover">
            {h.month === 0 ? 'Now' : `Month ${h.month}`}: <b>{h.plan ?? 'NH'}</b> vs {h.baseline ?? 'NH'}
          </span>
        )}
      </div>
    </div>
  );
}

export function Bar({ value, color }) {
  return (
    <div className="bar">
      <div className="bar-fill" style={{ width: `${Math.max(2, Math.min(100, value))}%`, background: color }} />
    </div>
  );
}

export const ratingColor = (r) =>
  ({ Excellent: '#12a150', Good: '#57b846', Fair: '#f08a24', 'Needs work': '#e5484d' })[r] || '#8b8fa3';
