// The first screen shows what memory keeps and what the work adds; the section dots are explained; the assistant is handed one line per item.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { checkSection, draftMarks, forgottenWork, sampleYear, sentenceFor, splitSentences } from '@cg/engine-my-year';
import { beforeAndAfter } from '../static/ui/src/example';
import { draftText } from '../static/ui/src/words';

const read = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const app = read('../static/ui/src/App.tsx');
const tabs = read('../static/ui/src/Tabs.tsx');
const css = read('../static/ui/src/styles.css');
const manifest = read('../manifest.yml');
const post = read('../../../docs/submission/my-year/CHECKER.md');

describe('before and after', () => {
  const y = sampleYear();
  const ex = beforeAndAfter();

  it('"from memory" is the first lines of the example draft, none of them older than June', () => {
    const first = splitSentences(y.draft.sections.achievements).slice(0, 3);
    expect(ex.memory).toEqual(first);
  });
  it('"from your work" is a line for each of the largest items that draft leaves out, and each passes the check', () => {
    const missing = forgottenWork(y.ledger, draftMarks(y.draft, y.template, y.ledger)).missing;
    expect(ex.work.map((w) => w.id)).toEqual(missing.slice(0, 3).map((i) => i.id));
    expect(checkSection(ex.work.map((w) => w.line).join('\n'), y.template[0], y.ledger).ok).toBe(true);
    expect(ex.missing).toBe(missing.length);
  });
  it('is on the first screen', () => {
    expect(app).toContain('beforeAndAfter()');
  });
  it('is in the write-up, line for line', () => {
    for (const s of ex.memory) expect(post).toContain(s);
    for (const w of ex.work) expect(post).toContain(w.line);
  });
});

describe('a first sentence reads as English', () => {
  it('puts "the" before a title that begins in small letters, and not before one that has its own start', () => {
    const item = (title: string) => ({ id: 'AB-1', title, kinds: ['finished'], date: '2026-01-01', source: 'jira', size: 1, sizeKnown: true }) as any;
    expect(sentenceFor(item('supplier onboarding rewrite'))).toBe('I finished the supplier onboarding rewrite [AB-1].');
    expect(sentenceFor(item('the price list'))).toBe('I finished the price list [AB-1].');
    expect(sentenceFor(item('a new starter pack'))).toBe('I finished a new starter pack [AB-1].');
    expect(sentenceFor(item('Fix the late reminders'))).toBe('I finished fixing the late reminders [AB-1].');
    expect(sentenceFor(item('iOS sign in'))).toBe('I finished iOS sign in [AB-1].');
  });
});

describe('the lines the write-up shows as refused', () => {
  const y = sampleYear();
  for (const line of ['I closed 200 tickets [SAM-101].', 'I single-handedly finished the supplier onboarding rewrite [SAM-101].', 'I led the contract renewal [PG-999].']) {
    it(`is what the check says for ${line}`, () => {
      const reason = checkSection(line, y.template[0], y.ledger).failures[0].reason.split('. Take it out')[0];
      expect(post).toContain(`| "${line}" | ${reason} |`);
    });
  }
});

describe('the screen explains itself', () => {
  it('says what the marks beside the questions mean', () => {
    expect(tabs).toContain('All proved');
    expect(tabs).toContain('Has a refused line');
    expect(tabs).toContain('Empty');
  });
  it('the privacy line does not look like a button', () => {
    expect(css).not.toMatch(/\.lock \{[^}]*border/);
  });
});

describe('the assistant writes one claim to a line', () => {
  it('is told to put each sentence on its own line, from the line the ledger gives', () => {
    expect(manifest).toContain('Put each sentence on its own line');
    expect(manifest).toContain('line');
  });
});

describe('a title that begins with a verb reads as "I finished adding ..."', () => {
  const item = (title: string) => ({ id: 'AB-1', title, kinds: ['finished'], date: '2026-01-01', source: 'jira', size: 1, sizeKnown: true }) as any;
  it('turns the first verb into its -ing form', () => {
    expect(sentenceFor(item('Add rewarded video ads'))).toBe('I finished adding rewarded video ads [AB-1].');
    expect(sentenceFor(item('Fix crash when planting at night'))).toBe('I finished fixing crash when planting at night [AB-1].');
    expect(sentenceFor(item('Create the pricing page'))).toBe('I finished creating the pricing page [AB-1].');
    expect(sentenceFor(item('Stop the late invoice reminders'))).toBe('I finished stopping the late invoice reminders [AB-1].');
  });
  it('leaves a title alone when its first word may be a thing, not a verb', () => {
    expect(sentenceFor(item('Test results summary'))).toBe('I finished the test results summary [AB-1].');
    expect(sentenceFor(item('Build 12'))).toBe('I finished the work in [AB-1].');
    expect(sentenceFor(item('Update notes'))).toBe('I finished the update notes [AB-1].');
    expect(sentenceFor(item('Update the onboarding notes'))).toBe('I finished updating the onboarding notes [AB-1].');
  });
  it('a title that is only a verb is left as it is', () => {
    expect(sentenceFor(item('Refactor'))).toBe('I finished Refactor [AB-1].');
  });
  it('the sentence passes the check, and "adding" matches the title\'s "Add"', () => {
    const y = sampleYear();
    const own = { ...y.ledger, items: [...y.ledger.items, { ...item('Add rewarded video ads'), id: 'MSD-19' }] } as any;
    const sentence = sentenceFor({ ...item('Add rewarded video ads'), id: 'MSD-19' });
    const out = checkSection(sentence, y.template[0], own);
    expect(out.ok).toBe(true);
    expect(out.hints ?? []).toEqual([]);
    expect(out.linked ?? []).toEqual([]);
  });
});

describe('no capital stands in the middle of a first sentence', () => {
  const item = (title: string) => ({ id: 'AB-1', title, kinds: ['finished'], date: '2026-01-01', source: 'jira', size: 1, sizeKnown: true }) as any;
  it('puts a title that starts with a capital only because it starts the title in small letters, with "the"', () => {
    expect(sentenceFor(item('Garden gnome decorations'))).toBe('I finished the garden gnome decorations [AB-1].');
    expect(sentenceFor(item('Daily reward chest'))).toBe('I finished the daily reward chest [AB-1].');
    expect(sentenceFor(item('Settings page tidy up'))).toBe('I finished the settings page tidy up [AB-1].');
    expect(sentenceFor(item('The price list'))).toBe('I finished the price list [AB-1].');
  });
  it('keeps the capital of a name, of a title with capitals of its own, and of a word on its own', () => {
    expect(sentenceFor(item('Spanish text'))).toBe('I finished Spanish text [AB-1].');
    expect(sentenceFor(item('Jira migration'))).toBe('I finished Jira migration [AB-1].');
    expect(sentenceFor(item('Garden Gnome Decorations'))).toBe('I finished Garden Gnome Decorations [AB-1].');
    expect(sentenceFor(item('iOS sign in'))).toBe('I finished iOS sign in [AB-1].');
    expect(sentenceFor(item('Onboarding'))).toBe('I finished Onboarding [AB-1].');
  });
});

describe('an honest "I led" can be owned by the person, and every reader sees it', async () => {
  const { ownIt } = await import('../static/ui/src/words');
  const y = sampleYear();
  const tabs = read('../static/ui/src/Tabs.tsx');
  it('is refused as written, and passes with (my words) in it', () => {
    const led = 'I led the pricing strategy [SAM-106].';
    expect(checkSection(led, y.template[0], y.ledger).ok).toBe(false);
    const own = ownIt(led);
    expect(own).toBe('I led the pricing strategy [SAM-106] (my words).');
    expect(checkSection(own, y.template[0], y.ledger).ok).toBe(true);
  });
  it('the words stay in the text, so the exported page shows them to every reader', () => {
    const out = draftText(y.template, { ...y.draft, sections: { ...y.draft.sections, achievements: ownIt('I led the pricing strategy [SAM-106].') } }, y.ledger);
    expect(out.ok).toBe(true);
    expect(out.ok && out.text).toContain('I led the pricing strategy [SAM-106] (my words).');
  });
  it('does not add it twice, and a sentence with no full stop gets it at the end', () => {
    expect(ownIt('I led it [SAM-106] (my words).')).toBe('I led it [SAM-106] (my words).');
    expect(ownIt('I led it [SAM-106]')).toBe('I led it [SAM-106] (my words)');
  });
  it('the screen offers the button only on a refusal that names the way out', () => {
    expect(tabs).toContain("failing.has(s) && /add \\(my words\\)/.test(failing.get(s) ?? '')");
    expect(tabs).toContain('This claim is mine: add (my words)');
  });
});
