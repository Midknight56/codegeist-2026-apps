// A look made by a Jira account says so, and the packet says so (blind round 16).
import { describe, expect, it } from 'vitest';
import { recordHandover, returnPacket, forgetAccounts, accountsStored, stampNames } from '../src';
import { loan, obj } from './helpers';

const base = () => loan({ status: 'returned', objects: [obj('OB-1')] });

describe('a look made by an account', () => {
  it('keeps that it is an account, and a look made by a typed name does not have it', () => {
    const a = recordHandover(base(), 'OB-1', 'arrival', '2026-02-28', 'Priya Shah', true);
    const b = recordHandover(base(), 'OB-1', 'arrival', '2026-02-28', 'Priya Shah');
    expect(a.objects[0].handovers![0].account).toBe(true);
    expect(b.objects[0].handovers![0].account).toBeUndefined();
  });
  it('says in the packet whether the name is a Jira account', () => {
    const a = recordHandover(base(), 'OB-1', 'arrival', '2026-02-28', 'Priya Shah', true);
    const text = (l: typeof a) => returnPacket(l).sections.flatMap((s) => s.lines).join('\n');
    expect(text(a)).toContain('Looked at on arrival at the borrower on 2026-02-28 by Priya Shah (an account on this site).');
    const b = recordHandover(base(), 'OB-1', 'arrival', '2026-02-28', 'Priya Shah');
    expect(text(b)).toContain('Looked at on arrival at the borrower on 2026-02-28 by Priya Shah (a name typed in, no account).');
  });
  it('is erased with the account: the name goes when the account closes, the flag stays true', () => {
    let l = recordHandover(base(), 'OB-1', 'arrival', '2026-02-28', 'Priya Shah', true);
    l = stampNames(l, { accountId: 'acc-9', name: 'Priya Shah' });
    expect(accountsStored({ delegates: [], loan: l })).toContain('acc-9');
    const out = forgetAccounts({ delegates: [], loan: l }, ['acc-9']);
    expect(out.loan!.objects[0].handovers![0]).toMatchObject({ checker: 'Former member', account: true });
  });
});
