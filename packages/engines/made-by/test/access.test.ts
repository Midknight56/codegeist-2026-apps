import { describe, it, expect } from 'vitest';
import { addDelegate, canManageDelegates, canWrite, delegateName, removeDelegate, roleOf, type Delegate } from '../src/index';

const del = (id: string, name: string): Delegate => ({ accountId: id, name });

describe('who may change the app: a Jira admin, or a person an admin named', () => {
  it('an admin may write and may hand the role on', () => {
    const r = roleOf({ isAdmin: true, delegates: [], accountId: 'acc-a' });
    expect(r).toBe('admin');
    expect(canWrite(r)).toBe(true);
    expect(canManageDelegates(r)).toBe(true);
  });
  it('a person an admin named may write, and may not hand the role on', () => {
    const r = roleOf({ isAdmin: false, delegates: [del('acc-b', 'Bo')], accountId: 'acc-b' });
    expect(r).toBe('delegate');
    expect(canWrite(r)).toBe(true);
    expect(canManageDelegates(r)).toBe(false);
  });
  it('anyone else cannot write, cannot claim the app and cannot hand the role on', () => {
    const r = roleOf({ isAdmin: false, delegates: [del('acc-b', 'Bo')], accountId: 'acc-c' });
    expect(r).toBe('none');
    expect(canWrite(r)).toBe(false);
    expect(canManageDelegates(r)).toBe(false);
  });
  it('nobody has a role without an account, not even when the list is empty', () => {
    expect(roleOf({ isAdmin: false, delegates: [], accountId: '' })).toBe('none');
    expect(roleOf({ isAdmin: true, delegates: [], accountId: '' })).toBe('none');
    expect(canWrite(roleOf({ isAdmin: false, delegates: [], accountId: 'acc-first' }))).toBe(false);
  });
  it('an admin who is also on the list is an admin', () => {
    expect(roleOf({ isAdmin: true, delegates: [del('acc-a', 'Ann')], accountId: 'acc-a' })).toBe('admin');
  });
});

describe('the list of named people', () => {
  it('adds a person by account id, with a name, and updates the name when the same account comes again', () => {
    const one = addDelegate([], 'acc-b', 'Bo');
    expect(one).toEqual([del('acc-b', 'Bo')]);
    expect(addDelegate(one, 'acc-b', 'Bo Baker')).toEqual([del('acc-b', 'Bo Baker')]);
  });
  it('ignores an empty account id and gives a blank name a default', () => {
    expect(addDelegate([], '  ', 'X')).toEqual([]);
    expect(addDelegate([], 'acc-c', '  ')).toEqual([del('acc-c', 'Named person')]);
  });
  it('removes a person, and finds a name by account', () => {
    const list = [del('acc-b', 'Bo'), del('acc-c', 'Cy')];
    expect(removeDelegate(list, 'acc-b')).toEqual([del('acc-c', 'Cy')]);
    expect(delegateName(list, 'acc-c')).toBe('Cy');
    expect(delegateName(list, 'acc-z')).toBeNull();
  });
});
