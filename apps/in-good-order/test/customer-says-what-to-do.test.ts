// The customer is told what to do about each document, and the person waiting sees what is happening.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { whatToDo } from '../src/portal';

const file = (f: string) => readFileSync(`apps/in-good-order/${f}`, 'utf8').split(String.fromCharCode(13)).join('');

describe('the customer page says what to do', () => {
  it.each([
    ['Page 2 is blank', 'Send the file again with that page filled in or scanned.'],
    ['Locked with a password', 'Send a copy that opens without a password.'],
    ['Too blurred to read', 'Take the photo again: hold still, in good light, the whole page in view.'],
    ['Too small to read: 400 by 266 pixels', 'Take the photo again from closer, or send the original.'],
    ['1 page; this document needs 2 or more', 'Send all the pages in one file.'],
    ['This file does not open', 'Send the file again.'],
  ])('%s', (why, todo) => expect(whatToDo(why)).toBe(todo));
  it('says nothing when there is nothing to add', () => expect(whatToDo('Something else')).toBeNull());
  it('shows it under the reason', () => expect(file('static/ui/src/Portal.tsx')).toContain('slot.todo'));
});

describe('a check in progress says so', () => {
  it('names how many files are being read', () => expect(file('static/ui/src/Panel.tsx')).toContain('This takes some seconds.'));
});
