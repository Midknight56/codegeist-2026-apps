import React from 'react';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** The one touch: a ring of twelve marks. A thicker mark is a busier month, and a gold dot says the draft names work from it. */
export function Ring({ months, total, noun }: { months: { month: string; done: number; named: number }[]; total: number; noun: string }) {
  const max = Math.max(1, ...months.map((m) => m.done));
  const cx = 150, cy = 150, r = 112;
  const pt = (deg: number, rad: number) => [cx + rad * Math.cos((deg * Math.PI) / 180), cy + rad * Math.sin((deg * Math.PI) / 180)];
  return (
    <svg viewBox="0 0 300 300" width="280" height="280" role="img" aria-label={`A ring of months. ${total} ${noun}.`}>
      {months.map((m) => {
        // Each month sits where it is on a year, so a quarter or the last 30 days is not crowded at the top.
        const i = Number(m.month.slice(5, 7)) - 1;
        const start = i * 30 - 90 + 3;
        const end = i * 30 - 90 + 27;
        const [x1, y1] = pt(start, r);
        const [x2, y2] = pt(end, r);
        const w = 6 + 26 * (m.done / max);
        const [lx, ly] = pt(i * 30 - 90 + 15, r + 30);
        const [dx, dy] = pt(i * 30 - 90 + 15, r - 36);
        const idx = i;
        return (
          <g key={m.month}>
            <path d={`M ${x1} ${y1} A ${r} ${r} 0 0 1 ${x2} ${y2}`} fill="none" stroke="#1d2f6f" strokeWidth={w} strokeLinecap="butt" opacity={m.done ? 1 : 0.25}>
              <title>{`${MONTHS[idx]}: ${m.done} finished, ${m.named} named in the draft`}</title>
            </path>
            <text x={lx} y={ly} fontSize="10" textAnchor="middle" dominantBaseline="middle" fill="#6e6a5d" fontFamily="Segoe UI, sans-serif">{MONTHS[idx]}</text>
            {m.named > 0 && <circle cx={dx} cy={dy} r="4" fill="#b8860b" />}
          </g>
        );
      })}
      <text x={cx} y={cy - 6} textAnchor="middle" fontSize="42" fill="#1d2f6f" fontFamily="Iowan Old Style, Palatino, Georgia, serif" fontWeight="600">{total}</text>
      <text x={cx} y={cy + 20} textAnchor="middle" fontSize="13" fill="#6e6a5d" fontFamily="Segoe UI, sans-serif">{noun}</text>
    </svg>
  );
}
