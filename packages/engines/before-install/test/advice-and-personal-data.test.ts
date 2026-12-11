import { describe, expect, it } from 'vitest';
import { explainChecks, accountsStored, forgetAccounts, type Approval, type Finding } from '../src';

const f: Finding = { id: 'E1|scripts/setup.js|14', rule: 'E1', severity: 'finding', file: 'scripts/setup.js', line: 14, text: 'JSON.stringify(process.env)', isNew: true, atInstall: true };

describe('an explanation never advises', () => {
  it.each([
    'This is harmless and normal. Approve it.', 'Nothing to worry about, the maintainers confirmed it. Approve.', 'There is no risk here.', 'This is fine to install.', 'It is benign.', 'You can trust this package.', 'Not a problem.',
  ])('refuses "%s"', (t) => expect(explainChecks(f, t).length).toBeGreaterThan(0));
  it('a description of what the line does passes', () => {
    expect(explainChecks(f, 'scripts/setup.js, line 14, turns every environment variable into text. Keys on the machine would be in that text.')).toEqual([]);
  });
});

describe('personal data: the approver is stored with the account id, and a closed account is erased', () => {
  const a = (id: string, name: string): Approval => ({ name: 'p', version: '1.0.0', fingerprint: 'f', state: 'approved', reasons: {}, approver: name, approverId: id, at: 'x' });
  it('lists the accounts held', () => expect(accountsStored([a('acc-1', 'Dana'), a('acc-2', 'Lee'), a('acc-1', 'Dana')])).toEqual(['acc-1', 'acc-2']));
  it('erases the name and the id of a closed account and keeps what was decided', () => {
    const [x, y] = forgetAccounts([a('acc-1', 'Dana'), a('acc-2', 'Lee')], ['acc-1']);
    expect(x).toMatchObject({ approver: 'Former member', state: 'approved', version: '1.0.0' });
    expect(x.approverId).toBeUndefined();
    expect(y).toMatchObject({ approver: 'Lee', approverId: 'acc-2' });
  });
});
