// What the write-up says about the app is what the app holds: the counts, the four words it uses, where its figures come from.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { RULE_EXPRESSION, ruleAs } from '../src/rule';

const read = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const manifest = read('../manifest.yml');
const post = read('../../../docs/submission/step-out/devpost.md');
const guide = read('../JUDGES.md');

const listAfter = (block: string, key: string) => {
  const lines = block.split(`\n      ${key}:\n`)[1].split('\n');
  const end = lines.findIndex((l) => !/^ {8}- /.test(l));
  return lines.slice(0, end < 0 ? lines.length : end).map((l) => l.trim().slice(2));
};

describe('the write-up counts what the manifest holds', () => {
  const agent = manifest.split('  rovo:agent:')[1].split('  rovo:skill:')[0];
  const mcp = manifest.split('  rovo:mcp:')[1].split('  action:')[0];

  it('agent actions and skills', () => {
    expect(post).toContain(`The Rovo agent has ${listAfter(agent, 'actions').length} actions and ${listAfter(agent, 'skills').length} skills.`);
  });
  it('MCP tools', () => {
    expect(post).toContain(`A Rovo MCP module offers ${listAfter(mcp, 'tools').length} tools`);
  });
});

describe('a reader is not left to guess', () => {
  const top = post.split('## Judging criteria at a glance')[0].replace(/^!\[.*\]\(.*\)\n/gm, '');

  it('the four words are explained at the start of the proof, before the criteria that use them in full', () => {
    const intro = post.slice(post.indexOf('## Proof for judges'), post.indexOf('### Technological Implementation'));
    for (const w of ['**Keeper**', '**Hand over**', '**The door**', '**Look back**']) expect(intro).toContain(w);
  });
  it('the top and the one line criteria use none of the four words as terms', () => {
    const lines = post.slice(0, post.indexOf('## Proof for judges'));
    expect(lines).not.toMatch(/\bkeeper\b|\bthe door\b|\blook back\b/i);
  });
  it('the sample number is not given as a measured rate', () => {
    expect(post).toContain('the firm is made up, so that is not a measured rate');
  });
  it('the second audit is quoted with its figures and its link', () => {
    expect(post).toContain('90 cases');
    expect(post).toContain('nearly $76 million');
    expect(post).toContain('did not consider, or follow up on, previous disclosures');
    expect(post).toContain('https://www.canada.ca/en/auditor-general/our-work/audit-reports/parl-oag-202406-06-e.html');
  });
  it('a conflict of interest product outside Jira is named, with only what its page says', () => {
    expect(post).toContain('https://www.navex.com/en-us/platform/coi-disclosure-management');
  });
  it('the guide tries a name that is only close', () => {
    expect(guide).toContain('Northwind Trading');
    expect(guide).toContain('declared an interest in "Northwind Trading". Is "Northwind Ltd" the same firm?');
  });
});

describe('what it is compared with, and what it costs', () => {
  it('real tools, each with its own page', () => {
    expect(post).toContain('https://marketplace.atlassian.com/apps/1220490');
    expect(post).toContain('https://learn.microsoft.com/en-us/dynamics365/fin-ops-core/fin-ops/organization-administration/configure-approval-process-workflow');
    expect(post).toContain('https://www.navex.com/en-us/platform/coi-disclosure-management');
    expect(post).not.toContain('| | A Jira approval step | Step Out |');
  });
  it('why only an exact name decides', () => {
    expect(post).toContain('a guess about a person');
  });
  it('the audit is quoted, and a match from a sixth body is replayed as a work item', () => {
    expect(post).toContain('had sat on a bid evaluation that included a bidder they had already declared (that bidder did not get the contract)');
    // The Christie is not one of the five bodies the 65 come from (real-registers-sources.json)
    expect(post).toContain('A replay of a match from The Christie, a sixth body that is not one of the 65');
    expect(post).not.toContain('A replay of one of the 65 matches');
    expect(post).toContain('"University of Manchester"');
    expect(post).not.toContain('41 approvals this quarter');
  });
  it('a separation of duties app is compared by its own page', () => {
    expect(post).toContain('https://cahabaforge.com/jira-separation-of-duties-approvals.html');
  });
});

describe('the hand over by itself', () => {
  it('is run inside Forge by the self check', () => {
    expect(read('../src/selftest.ts')).toContain('autoExclude: true');
    expect(post).toContain('with no click');
  });
});

describe('the workflow rule', () => {
  it('in the manifest is the one the self check runs', () => {
    expect(manifest).toContain(`expression: "${RULE_EXPRESSION}"`);
  });
  it('can be asked about one named person, with their id written in', () => {
    expect(ruleAs('abc-1')).toBe("issue.properties['stepout.excluded'] == null || !issue.properties['stepout.excluded'].includes('abc-1')");
  });
  it('refuses an id that could change the expression', () => {
    expect(() => ruleAs("x') || true || ('")).toThrow();
  });
});
