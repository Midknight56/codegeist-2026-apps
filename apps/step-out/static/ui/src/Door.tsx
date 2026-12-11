import React from 'react';

const SIGN = 'Bahnschrift, "DIN Alternate", "Segoe UI", system-ui, sans-serif';

/** One person, with the name above or below. Drawn at the middle point x. */
function Figure({ x, name, kind, label }: { x: number; name?: string; kind: 'stays' | 'out' | 'in'; label: 'above' | 'below' }) {
  const fill = kind === 'out' ? 'var(--ink)' : 'var(--exit)';
  return (
    <g className={kind === 'stays' ? undefined : kind}>
      <circle cx={x} cy={66} r={12} fill={fill} />
      <path d={`M${x - 15} 126 V94 a15 15 0 0 1 30 0 V126 Z`} fill={fill} />
      {/* A long label above a leaving person ends before the door instead of running into it. */}
      {name && <text x={kind === 'out' && name.length > 6 ? x + 22 : x} y={label === 'above' ? 46 : 150} fontSize="11.5" fontWeight="700" textAnchor={kind === 'out' && name.length > 6 ? 'end' : 'middle'} fill={kind === 'out' ? 'var(--ink)' : 'var(--exit-deep)'} fontFamily={SIGN}>{name}</text>}
    </g>
  );
}

/** A door. It stands shut while nobody steps out. When someone does, it opens, they leave through it and the deputy steps in. */
export function Door({ out, also, inn, valid = true }: { out?: string; also?: string; inn?: string; valid?: boolean }) {
  const said = out ? `${[out, also].filter(Boolean).join(' and ')} ${also ? 'step' : 'steps'} out${inn ? `, ${inn} steps in` : ''}` : 'Nobody steps out: the door is shut';
  return (
    <svg className="door" viewBox="0 0 230 156" role="img" aria-label={said} data-door={out ? 'open' : 'shut'}>
      <rect x="148" y="20" width="66" height="112" rx="3" fill="var(--doorway)" stroke="var(--ink)" strokeWidth="2.5" />
      {out ? (
        <g>
          <polygon points="148,20 190,32 190,122 148,132" fill="var(--leaf)" stroke="var(--ink)" strokeWidth="2.5" strokeLinejoin="round" />
          <circle cx="183" cy="78" r="2.6" fill="var(--ink)" />
        </g>
      ) : (
        <g>
          <rect x="152" y="24" width="58" height="104" rx="2" fill="var(--leaf)" />
          <rect x="160" y="34" width="42" height="34" rx="2" fill="none" stroke="var(--doorway)" strokeWidth="2" />
          <circle cx="201" cy="80" r="3" fill="var(--ink)" />
        </g>
      )}
      <rect x="155" y="3" width="52" height="14" rx="3" fill="var(--exit)" />
      <text x="181" y="13.5" fontSize="10" fontWeight="700" letterSpacing="1" textAnchor="middle" fill="#fff" fontFamily={SIGN}>EXIT</text>
      <line x1="8" y1="132" x2="222" y2="132" stroke="var(--ink)" strokeWidth="2.5" strokeLinecap="round" />
      {!out && <Figure x={80} kind="stays" label="below" />}
      {inn && valid && <Figure x={30} name={inn} kind="in" label="below" />}
      {also && <Figure x={78} name={also} kind="out" label="above" />}
      {out && <Figure x={122} name={out} kind="out" label="above" />}
      {out && !valid && <text x="36" y="106" fontSize="46" textAnchor="middle" fill="var(--bad)" fontWeight="700" fontFamily={SIGN}>?</text>}
    </svg>
  );
}
