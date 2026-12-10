/**
 * Small hand-made SVG charts. No chart library, no new colours: pine for the data, the line colour for the frame.
 * Every chart has a text description (`label`) so it can be read without seeing it; the numbers are also written
 * out next to it by the caller. Series are told apart by dash and marker shape, not by colour alone.
 */

const W = 300;

/** One dot per question in order. Filled = ticked. */
export function DotRow({ dots, label }: { dots: { met: boolean; text: string }[]; label: string }) {
  const r = 7;
  const gap = 22;
  const width = Math.max(dots.length * gap, gap);
  return (
    <svg className="ev-chart ev-dots" role="img" aria-label={`${label}: ${dots.map((d) => d.text).join('; ')}`}
      viewBox={`0 0 ${width} 18`} width={width} height={18}>
      {dots.map((d, i) => (
        <circle key={i} cx={gap / 2 + i * gap} cy={9} r={r - 1} className={d.met ? 'ev-fill' : 'ev-hollow'} />
      ))}
    </svg>
  );
}

export interface LineSeries { label: string; points: { x: number; y: number }[] }
const DASH = ['', '6 3', '2 3'];

/** Rates 0 to 1 on the vertical axis; x positions are 0-based indexes spread over the width. */
export function RateChart({ series, xCount, xLabels, label }: { series: LineSeries[]; xCount: number; xLabels: string[]; label: string }) {
  const L = 28, R = 10, T = 8, B = 22, H = 130;
  const inner = W - L - R;
  const x = (i: number) => L + (xCount <= 1 ? inner / 2 : (inner * i) / (xCount - 1));
  const y = (v: number) => T + (H - T - B) * (1 - v);
  return (
    <svg className="ev-chart" role="img" aria-label={label} viewBox={`0 0 ${W} ${H}`} width="100%" preserveAspectRatio="xMidYMid meet">
      {[0, 0.5, 1].map((g) => (
        <g key={g}>
          <line x1={L} x2={W - R} y1={y(g)} y2={y(g)} className="ev-grid" />
          <text x={L - 5} y={y(g) + 3.5} textAnchor="end" className="ev-tick">{Math.round(g * 100)}%</text>
        </g>
      ))}
      {xLabels.map((t, i) => (
        <text key={i} x={x(i)} y={H - 6} textAnchor="middle" className="ev-tick">{t}</text>
      ))}
      {series.map((s, si) => (
        <g key={si}>
          <polyline fill="none" className="ev-line" strokeDasharray={DASH[si % 3]}
            points={s.points.map((p) => `${x(p.x)},${y(p.y)}`).join(' ')} />
          {s.points.map((p, i) => (
            si % 3 === 1
              ? <rect key={i} x={x(p.x) - 3.5} y={y(p.y) - 3.5} width={7} height={7} className="ev-fill" />
              : si % 3 === 2
                ? <polygon key={i} className="ev-fill" points={`${x(p.x)},${y(p.y) - 4.5} ${x(p.x) + 4.5},${y(p.y) + 3.5} ${x(p.x) - 4.5},${y(p.y) + 3.5}`} />
                : <circle key={i} cx={x(p.x)} cy={y(p.y)} r={3.5} className="ev-fill" />
          ))}
        </g>
      ))}
    </svg>
  );
}

/** Two bars on a 0 to 3 scale: the first time and the later time. */
export function PairBars({ first, later, firstLabel, laterLabel, label }: { first: number; later: number; firstLabel: string; laterLabel: string; label: string }) {
  const L = 62, R = 24, wBar = W - L - R;
  const bar = (v: number, yy: number, name: string, cls: string) => (
    <g>
      <text x={L - 6} y={yy + 11} textAnchor="end" className="ev-tick">{name}</text>
      <rect x={L} y={yy} width={wBar} height={14} className="ev-track" />
      <rect x={L} y={yy} width={(wBar * Math.max(0, Math.min(3, v))) / 3} height={14} className={cls} />
      <text x={L + wBar + 4} y={yy + 11} className="ev-tick">{v.toFixed(1)}</text>
    </g>
  );
  return (
    <svg className="ev-chart" role="img" aria-label={label} viewBox={`0 0 ${W} 48`} width="100%" preserveAspectRatio="xMidYMid meet">
      {bar(first, 4, firstLabel, 'ev-bar-first')}
      {bar(later, 28, laterLabel, 'ev-fill')}
    </svg>
  );
}

/** Class median and the middle half on a scale from -3 to +3 criteria. Zero is marked. */
export function RangeBar({ q1, median, q3, label }: { q1: number; median: number; q3: number; label: string }) {
  const L = 14, R = 14;
  const x = (v: number) => L + ((W - L - R) * (Math.max(-3, Math.min(3, v)) + 3)) / 6;
  return (
    <svg className="ev-chart" role="img" aria-label={label} viewBox={`0 0 ${W} 40`} width="100%" preserveAspectRatio="xMidYMid meet">
      <line x1={L} x2={W - R} y1={16} y2={16} className="ev-grid" />
      <line x1={x(0)} x2={x(0)} y1={6} y2={26} className="ev-zero" />
      <rect x={x(q1)} y={9} width={Math.max(2, x(q3) - x(q1))} height={14} className="ev-range" />
      <line x1={x(median)} x2={x(median)} y1={5} y2={27} className="ev-median" />
      {[-3, 0, 3].map((t) => (
        <text key={t} x={x(t)} y={38} textAnchor="middle" className="ev-tick">{t > 0 ? `+${t}` : t}</text>
      ))}
    </svg>
  );
}
