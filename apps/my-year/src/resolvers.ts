import ResolverNs from '@forge/resolver';
import {
  DEFAULT_TEMPLATE, checkSection, forgottenWork, draftMarks, headline, marksIn, parseTemplate, periodOf, sampleYear,
  type Draft, type Ledger, type PeriodKind, type Section,
} from '@cg/engine-my-year';
import { getLastCount, MAX_RUNS_PER_DAY, clearTemplate, deleteDraft, formFor, getCachedLedger, mergeDraft, getCompanyForm, getDraft, getPresentation, getTemplate, putCachedLedger, saveCompanyForm, saveDraft, saveTemplate, setPresentation, takeRun, touch } from './store';
import { listSpaces } from './exportpage';
import { exportToPage } from './exportpage';
import { listing } from './listing';
import { jira, route } from './jira';
import { readLedger } from './read';
import { getSampleProject, isSiteAdmin, makeSampleProject, removeSampleProject } from './sampleproject';
import { reminderOn, setReminder } from './reminder';

const Resolver: typeof ResolverNs = (ResolverNs as any).default ?? ResolverNs;
const resolver = new Resolver();

/** The person is always the one in the request context. No input can name another person. */
function me(req: any): string {
  const id = req.context?.accountId;
  if (typeof id !== 'string' || !id) throw new Error('Sign in to use My Year');
  return id;
}

const today = () => new Date().toISOString().slice(0, 10);
const KINDS: PeriodKind[] = ['year', 'half', 'quarter', 'since', '30d'];

/** The first screen: the person, their saved draft and template, and the sample year to look at. */
resolver.define('start', async (req) => {
  const id = me(req);
  if (await getDraft(id)) await touch(id);
  const [draft, own, company] = await Promise.all([getDraft(id), getTemplate(id), getCompanyForm()]);
  const template = own ?? company ?? DEFAULT_TEMPLATE;
  const admin = await isSiteAdmin(id);
  return { draft, template, usingDefaultTemplate: template === DEFAULT_TEMPLATE, formFrom: own ? 'own' : company ? 'company' : 'default', canSetFormForAll: admin, maxRunsPerDay: MAX_RUNS_PER_DAY, presentation: await getPresentation(id), canMakeSampleProject: admin, reminder: await reminderOn(id), sampleProject: admin ? (await getSampleProject())?.key ?? null : null };
});

resolver.define('setReminder', async (req) => {
  const id = me(req);
  if (req.payload?.on === false) {
    await setReminder(id, null);
    return { reminder: false };
  }
  // It hangs on the newest work item of theirs from the count on screen, so the app reads nothing new.
  const last = await getLastCount(id);
  const ledger = last ? await getCachedLedger<Ledger>(id, last.tag) : null;
  const item = [...(ledger?.items ?? [])].filter((i) => i.source === 'jira' && i.kinds.includes('finished')).sort((a, b) => b.date.localeCompare(a.date))[0];
  if (!item) throw new Error('Count your work first. The reminder is sent on a work item you finished.');
  await setReminder(id, item.id);
  await touch(id);
  return { reminder: true };
});

resolver.define('makeSampleProject', async (req) => makeSampleProject(me(req)));

resolver.define('removeSampleProject', async (req) => removeSampleProject(me(req)));

/** The built in example year. The listing copy holds no page in it. */
function exampleYear() {
  const s = sampleYear();
  if (!listing()) return s;
  const items = s.ledger.items.filter((i) => i.source !== 'confluence');
  return { ...s, ledger: { ...s.ledger, items, counts: { ...s.ledger.counts, pagesWritten: 0, pagesImproved: 0 } } };
}

resolver.define('sample', async () => {
  const s = exampleYear();
  const f = forgottenWork(s.ledger, draftMarks(s.draft, s.template, s.ledger));
  return { ...s, headline: headline(s.ledger, s.draft, s.template, 'year'), forgotten: f };
});

/** Counts the person's own work now, as them. Not stored. */
resolver.define('countMine', async (req) => {
  const id = me(req);
  const kind: PeriodKind = KINDS.includes(req.payload?.kind) ? req.payload.kind : 'year';
  const since = typeof req.payload?.since === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.payload.since) ? req.payload.since : undefined;
  const run = await takeRun(id, today());
  if (!run.ok) throw new Error(`You have used your ${MAX_RUNS_PER_DAY} full counts for today. Try again tomorrow.`);
  const period = periodOf(kind, today(), since);
  const sizeMode = req.payload?.sizeMode === 'points' ? 'points' : 'days';
  const { ledger, notes } = await readLedger(id, period, 17000, sizeMode);
  // The agent and the page export read this copy, so neither spends a second run right after a count on screen.
  await putCachedLedger(id, cacheTag(kind, since, sizeMode), ledger);
  const template = await formFor(id);
  const draft = (await getDraft(id)) ?? { sections: {} };
  const drafted = draftMarks(draft, template, ledger);
  return { ledger, ms: notes.ms, forgotten: forgottenWork(ledger, drafted), headline: headline(ledger, draft, template, kind), runsToday: run.used };
});

/** What the stored copy was counted as. A plain count by days keeps its period name, which is what the agent asks for. */
const cacheTag = (kind: PeriodKind, since: string | undefined, sizeMode: 'days' | 'points') => (kind !== 'since' && sizeMode === 'days' ? kind : `${kind}:${since ?? ''}:${sizeMode}`);

/** The sections a screen sent: known shaped names, text only, at most 20,000 characters each. */
function cleanSections(raw: object): Draft['sections'] {
  const clean: Draft['sections'] = {};
  for (const [k, v] of Object.entries(raw)) {
    if (typeof v === 'string' && /^[a-z0-9-]{1,40}$/.test(k)) clean[k] = v.slice(0, 20000);
  }
  return clean;
}

resolver.define('saveDraft', async (req) => {
  const id = me(req);
  const raw = req.payload?.sections;
  if (!raw || typeof raw !== 'object') throw new Error('Nothing to save');
  const base = req.payload?.base;
  const out = await mergeDraft(id, cleanSections(raw), base && typeof base === 'object' ? cleanSections(base) : undefined);
  await touch(id);
  return { savedAt: new Date().toISOString(), ...out };
});

resolver.define('deleteDraft', async (req) => {
  await deleteDraft(me(req));
  return { message: 'Your draft is erased.' };
});

resolver.define('saveTemplate', async (req) => {
  const id = me(req);
  const text = String(req.payload?.text ?? '');
  const parsed = text.trim() ? parseTemplate(text, await formFor(id)) : null;
  if (parsed && parsed.length === 0) throw new Error('The form needs at least one question');
  if (req.payload?.forEveryone === true) {
    if (!(await isSiteAdmin(id))) throw new Error('Only a site admin can set the form for everyone');
    await saveCompanyForm(parsed);
  }
  // An empty text means "no form of my own": the company's form, else the default.
  if (parsed) await saveTemplate(id, parsed);
  else await clearTemplate(id);
  return { template: await formFor(id) };
});

/** The Confluence spaces the person may see, so they pick one and type no key. */
resolver.define('spaces', async (req) => {
  me(req);
  return { spaces: listing() ? [] : await listSpaces() };
});

/** Presentation view is the person's own switch. Nobody else's screens change. */
resolver.define('setPresentation', async (req) => {
  const id = me(req);
  await setPresentation(id, req.payload?.on === true);
  return { presentation: await getPresentation(id) };
});

/** Every sentence of the draft that fails the check, each with its section and reason. With no ledger there is no check, so it refuses. */
async function failingSentences(accountId: string, kind: PeriodKind, since: string | undefined, sizeMode: 'days' | 'points', template: Section[], draft: Draft): Promise<string[]> {
  const tag = cacheTag(kind, since, sizeMode);
  let ledger = await getCachedLedger<Ledger>(accountId, tag);
  if (!ledger) {
    const run = await takeRun(accountId, today());
    if (!run.ok) throw new Error(`Not exported. The sentences cannot be checked: you have used your ${MAX_RUNS_PER_DAY} full counts for today.`);
    try {
      ledger = (await readLedger(accountId, periodOf(kind, today(), since), 17000, sizeMode)).ledger;
    } catch {
      throw new Error('Not exported. Your work could not be read, so the sentences cannot be checked. Try again.');
    }
    await putCachedLedger(accountId, tag, ledger);
  }
  const found = ledger;
  return template.flatMap((s) => checkSection(draft.sections[s.id] ?? '', s, found).failures.map((f) => `${s.title}: "${f.sentence}" (${f.reason})`));
}

/**
 * Writes the person's own draft to a new Confluence page in a space they name, as them. They pick what leaves the app.
 * A saved draft may hold sentences that fail: it is work in progress. A page may not: export refuses and names each one.
 */
resolver.define('exportPage', async (req) => {
  const id = me(req);
  // The words on the screen are what is checked and written, not an older saved copy.
  const shown = req.payload?.sections;
  const draft: Draft = shown && typeof shown === 'object' ? { sections: cleanSections(shown) } : (await getDraft(id)) ?? { sections: {} };
  const template = await formFor(id);
  const since = typeof req.payload?.since === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.payload.since) ? req.payload.since : undefined;
  const kind: PeriodKind = KINDS.includes(req.payload?.kind) && (req.payload.kind !== 'since' || since) ? req.payload.kind : 'year';
  const failing = await failingSentences(id, kind, since, req.payload?.sizeMode === 'points' ? 'points' : 'days', template, draft);
  if (failing.length > 0) throw new Error(`Not exported. ${failing.length === 1 ? 'This sentence fails' : `These ${failing.length} sentences fail`} the check: ${failing.join('; ')}.`);
  return exportToPage(String(req.payload?.spaceKey ?? ''), String(req.payload?.title ?? ''), template, draft);
});

// ---- "Add to my review" on a work item -------------------------------------------------------------------------

function openItem(req: any): string {
  const key = req.context?.extension?.issue?.key;
  if (typeof key !== 'string' || !/^[A-Z][A-Z0-9_]+-\d+$/.test(key)) throw new Error('No work item is open');
  return key;
}
/** The work item as the person sees it: nothing is noted about work they may not see. */
async function workItem(key: string): Promise<{ title: string; assignee: string | null; done: boolean }> {
  const r = await jira(route`/rest/api/3/issue/${key}?fields=summary,assignee,status`);
  if (!r.ok) throw new Error(`${key} could not be read. Check that you may see it.`);
  const f = ((await r.json()) as any).fields ?? {};
  return { title: String(f.summary ?? '').replace(/[.!?]+$/, ''), assignee: f.assignee?.accountId ?? null, done: f.status?.statusCategory?.key === 'done' };
}
/** What the person should know before they add a line, said then and not only at the year end. Nothing for their own finished work. */
function beforeAdding(item: { assignee: string | null; done: boolean }, me: string): string | undefined {
  const mine = item.assignee === me;
  if (mine) return item.done ? undefined : 'This is not done yet. The line can stay, but do not say you finished it until it is done.';
  return `This is not assigned to you${item.done ? '' : ' and is not done yet'}. Your draft accepts a line only where your own work shows, so it may be refused when you open it.`;
}
async function achievements(accountId: string): Promise<Section> {
  const form = await formFor(accountId);
  return form.find((s) => s.type === 'work') ?? form[0];
}

resolver.define('noteInfo', async (req) => {
  const id = me(req);
  const key = openItem(req);
  const item = await workItem(key);
  const title = item.title;
  const note = beforeAdding(item, id);
  // "Worked on" claims no more than is known. A title with a number in it is left out, so the line can pass the check.
  return { key, section: (await achievements(id)).title, text: /\d/.test(title) ? `I worked on this [${key}].` : `I worked on: ${title} [${key}].`, ...(note ? { note } : {}) };
});

resolver.define('noteWork', async (req) => {
  const id = me(req);
  const key = openItem(req);
  await workItem(key);
  let line = String(req.payload?.text ?? '').replace(/\s+/g, ' ').trim().slice(0, 500);
  if (!line) throw new Error('Write a line first');
  if (!marksIn(line).includes(key)) line = `${line.replace(/[.!?]+$/, '')} [${key}].`;
  const section = await achievements(id);
  const draft = (await getDraft(id)) ?? { sections: {} };
  const sections = { ...draft.sections, [section.id]: `${(draft.sections[section.id] ?? '').trim()} ${line}`.trim() };
  await saveDraft(id, { ...draft, sections });
  await touch(id);
  return { section: section.title };
});

export const handler = resolver.getDefinitions();
