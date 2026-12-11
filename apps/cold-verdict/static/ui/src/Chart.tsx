import { useMemo } from 'react';
import type { Analysis, Profile, Reading } from '@cg/engine-cold-verdict';

const W = 960, H = 280, PL = 44, PR = 12, PT = 12, PB = 30;

/** Keeps the shape of a long record: the lowest and highest reading of each stretch. */
function thin(r: Reading[], max = 1200): Reading[] {
  if (r.length <= max) return r;
  const out: Reading[] = [];
  const size = Math.ceil(r.length / (max / 2));
  for (let i = 0; i < r.length; i += size) {
    const part = r.slice(i, i + size);
    let lo = part[0], hi = part[0];
    for (const x of part) { if (x.temp < lo.temp) lo = x; if (x.temp > hi.temp) hi = x; }
    out.push(...(lo.t <= hi.t ? [lo, hi] : [hi, lo]));
  }
  return out;
}

function when(t: number): string {
  const d = new Date(t).toISOString();
  return `${d.slice(0, 10)} ${d.slice(11, 16)}`;
}

/** The temperature line itself: blue inside the label range, orange outside it, red zones for each excursion. */
export function Chart({ readings, profile, analysis }: { readings: Reading[]; profile: Profile | null; analysis: Analysis }) {
  const g = useMemo(() => {
    const r = thin(readings);
    const t0 = readings[0].t, t1 = readings[readings.length - 1].t;
    const lo = Math.min(analysis.lowest, profile?.labelRange.min ?? analysis.lowest) - 1;
    const hi = Math.max(analysis.peak, profile?.labelRange.max ?? analysis.peak) + 1;
    const x = (t: number) => PL + ((t - t0) / Math.max(1, t1 - t0)) * (W - PL - PR);
    const y = (v: number) => PT + (1 - (Math.min(v, hi) - lo) / (hi - lo)) * (H - PT - PB);
    const out = (v: number) => !!profile && (v < profile.labelRange.min || v > profile.labelRange.max);
    const segs: { color: string; d: string }[] = [];
    let cur: { color: string; d: string } | null = null;
    for (let i = 0; i < r.length - 1; i++) {
      if (analysis.noData.gaps.some((q) => r[i].t < q.to && r[i + 1].t > q.from)) { cur = null; continue; }
      const color = out(r[i].temp) || out(r[i + 1].temp) ? 'var(--heat)' : 'var(--cold)';
      const p = `${x(r[i].t).toFixed(1)},${y(r[i].temp).toFixed(1)}`;
      const q = `${x(r[i + 1].t).toFixed(1)},${y(r[i + 1].temp).toFixed(1)}`;
      if (cur && cur.color === color) cur.d += ` ${q}`;
      else { cur = { color, d: `${p} ${q}` }; segs.push(cur); }
    }
    const ticks: number[] = [];
    const step = hi - lo > 150 ? 50 : hi - lo > 70 ? 20 : hi - lo > 30 ? 10 : hi - lo > 14 ? 4 : 2;
    for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) ticks.push(v);
    // a record that is mostly outside the range gets a lighter wash, so the line stays readable
    const washed = analysis.excursions.reduce((a, e) => a + (e.end - e.start), 0) > (t1 - t0) / 2;
    return { x, y, segs, ticks, t0, t1, washed };
  }, [readings, profile, analysis]);

  return (
    <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Temperature line">
      {profile && <rect x={PL} width={W - PL - PR} y={g.y(profile.labelRange.max)} height={g.y(profile.labelRange.min) - g.y(profile.labelRange.max)} fill="var(--band)" />}
      {analysis.excursions.map((e, i) => (
        <rect key={i} x={g.x(e.start)} width={Math.max(2, g.x(e.end) - g.x(e.start))} y={PT} height={H - PT - PB} fill="var(--zone)" fillOpacity={g.washed ? 0.35 : 1}>
          <title>{`Out of range from ${when(e.start)} to ${when(e.end)}, ${Math.round(e.hours * 10) / 10} hours, peak ${e.peak} °C, lowest ${e.low} °C`}</title>
        </rect>
      ))}
      {analysis.noData.gaps.map((q, i) => (
        <rect key={i} x={g.x(q.from)} width={Math.max(2, g.x(q.to) - g.x(q.from))} y={PT} height={H - PT - PB} fill="var(--grid)">
          <title>{`No readings from ${when(q.from)} to ${when(q.to)}`}</title>
        </rect>
      ))}
      {g.ticks.map((v) => (
        <g key={v}><line x1={PL} x2={W - PR} y1={g.y(v)} y2={g.y(v)} stroke="var(--grid)" /><text x={PL - 6} y={g.y(v) + 4} textAnchor="end" className="axis">{v}</text></g>
      ))}
      {profile && ([['upper limit', profile.labelRange.max], ['lower limit', profile.labelRange.min]] as const).map(([name, v]) => (
        <g key={name}><line x1={PL} x2={W - PR} y1={g.y(v)} y2={g.y(v)} stroke="var(--cold)" strokeDasharray="5 4" /><text x={W - PR - 4} y={g.y(v) - 4} textAnchor="end" className="axis">{name} {v}</text></g>
      ))}
      {g.segs.map((s, i) => <polyline key={i} points={s.d} fill="none" stroke={s.color} strokeWidth="2" strokeLinejoin="round" />)}
      <text x={PL - 30} y={PT + 8} className="axis">°C</text>
      <text x={W / 2} y={H - 8} textAnchor="middle" className="axis">Blue: the label range. Orange line: outside it. Grey: no readings.</text>
      <text x={PL} y={H - 8} className="axis">{when(g.t0)}</text>
      <text x={W - PR} y={H - 8} textAnchor="end" className="axis">{when(g.t1)}</text>
    </svg>
  );
}
