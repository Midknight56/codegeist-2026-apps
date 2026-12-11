import React from 'react';

export function Mark({ kind, i = 0 }: { kind: 'ok' | 'bad' | 'idle'; i?: number }) {
  const d = kind === 'ok' ? 'M4 13 L10 19 L21 6' : kind === 'bad' ? 'M5 5 L19 19 M19 5 L5 19' : 'M5 12 L19 12';
  return (
    <svg className={`mark ${kind}`} viewBox="0 0 24 24" style={{ ['--i' as any]: i }} aria-hidden="true">
      <path d={d} />
    </svg>
  );
}
