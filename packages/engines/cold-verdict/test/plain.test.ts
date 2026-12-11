import { describe, it, expect } from 'vitest';
import { plain } from '../src/index';

describe('Presentation view keeps the sentences whole', () => {
  const swap = (s: string) => plain(s, true);
  it('reads as English after the outside names are gone', () => {
    expect(swap('Jira admins, and the people an admin names here. The server asks Jira on every call whether the caller is an admin.'))
      .toBe('Admins, and the people an admin names here. The server asks the site on every call whether the caller is an admin.');
    expect(swap('read from the Jira groups')).toBe('read from your groups');
    expect(swap('The teams are read from the Teamwork Graph first, then the Jira groups.')).toBe('The teams are read from the work graph first, then your groups.');
    expect(swap('Only a Jira admin names people here.')).toBe('Only a site admin names people here.');
  });
});
