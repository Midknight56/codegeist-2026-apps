import { useEffect, useRef, useState, type ButtonHTMLAttributes } from 'react';

type Props = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onClick'> & { onClick: () => unknown };

/** A button for a call to the site: off while the call runs, so a second press cannot make a second thing. */
export function Busy({ onClick, disabled, children, ...rest }: Props) {
  const [busy, setBusy] = useState(false);
  const here = useRef(true);
  useEffect(() => { here.current = true; return () => { here.current = false; }; }, []);
  return (
    <button {...rest} disabled={disabled || busy} aria-busy={busy} onClick={async () => { setBusy(true); try { await onClick(); } finally { if (here.current) setBusy(false); } }}>{children}</button>
  );
}
