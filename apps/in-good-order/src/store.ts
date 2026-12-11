import { kvs } from '@forge/kvs';
import { createMeter, type MeterStore } from '@cg/kit';
import { DEFAULT_SETTINGS, DEFAULT_SLOTS, type Settings, type Slot } from '@cg/engine-in-good-order';
import { dropCopy } from './saved';

const num: MeterStore = {
  async get(key) {
    const v = await kvs.get(key);
    return typeof v === 'number' ? v : undefined;
  },
  async set(key, v) {
    await kvs.set(key, v);
  },
};

/**
 * Fair use. The cap is per site per month: 500 GB seconds of server time and 300 checked files.
 *
 * Forge gives each app 200,000 GB seconds free a month and then asks $0.000025 for each
 * (developer.atlassian.com/platform/forge/forge-platform-pricing/, read 9 Dec 2026). So 400 sites at the full 500 cost $0
 * (400 x 500 = 200,000), and each full site after those costs about 500 x $0.000025 = $0.0125 a month. It can pass that
 * a little: a refused call still runs for a moment. A Documents panel or customer page opened past the cap reads only the
 * app's own storage, asks Jira nothing and is one call. The cap cannot be forced on the development site, so that call has
 * not been timed itself. Four removals of a saved result there (9 Dec 2026, five storage calls each, as such an open
 * makes) took 187, 277 and 326 ms, and 899 ms the first time. At 1024 MB that is about 0.3 GB seconds an open, so 1,000
 * opens cost about $0.0075. Before this it read Jira, at about 1.4 GB seconds a screen call. There is no count over all
 * sites.
 *
 * What a run costs, from Forge's own metrics (middle of each time bucket). The file arrived event, 24 files on the
 * development site on 10 Dec 2026: 0.576 GB seconds a run at 1,024 MB before, 0.117 at 256 MB after. The two Rovo
 * writes run at 256 MB too and were not timed. Screens and file checks stay at 1,024 MB: a 24 megapixel photo needs it.
 */
export const meter = createMeter(num, { gbSecondsPerMonth: 500, runsPerMonth: 300 });
export const FUNCTION_MEMORY_MB = 1024;
/** The functions that never open a file (see the manifest) run at a quarter of that. */
export const SMALL_MEMORY_MB = 256;

export async function getSettings(): Promise<Settings> {
  const saved = (await kvs.get('settings')) as Partial<Settings> | undefined;
  return { ...DEFAULT_SETTINGS, ...(saved ?? {}) };
}
export async function saveSettings(s: Settings): Promise<void> {
  await kvs.set('settings', s);
}

const slotsKey = (projectKey: string, requestTypeId?: string | null) => (requestTypeId ? `slots:${projectKey}:${requestTypeId}` : `slots:${projectKey}`);

/** The list a request is checked against: its request type's own, else its project's, else the default. */
export async function getSlots(projectKey: string, isSample: boolean, sampleSlots: Slot[], requestTypeId?: string | null): Promise<{ slots: Slot[]; source: 'sample' | 'type' | 'project' | 'default' }> {
  if (isSample) return { slots: sampleSlots, source: 'sample' };
  if (requestTypeId) {
    const own = (await kvs.get(slotsKey(projectKey, requestTypeId))) as Slot[] | undefined;
    if (own && own.length) return { slots: own, source: 'type' };
  }
  const saved = (await kvs.get(`slots:${projectKey}`)) as Slot[] | undefined;
  if (saved && saved.length) return { slots: saved, source: 'project' };
  return { slots: DEFAULT_SLOTS, source: 'default' };
}
export async function saveSlots(projectKey: string, slots: Slot[], requestTypeId?: string | null): Promise<void> {
  if (slots.length === 0) await kvs.delete(slotsKey(projectKey, requestTypeId));
  else await kvs.set(slotsKey(projectKey, requestTypeId), slots);
}

/** The keys of requests that were tested, newest first, for the home page. Keys only, no file content. */
export async function noteRequest(key: string): Promise<void> {
  const list = ((await kvs.get('recent')) as string[] | undefined) ?? [];
  await kvs.set('recent', [key, ...list.filter((k) => k !== key)].slice(0, 50));
}
export async function recentRequests(): Promise<string[]> {
  return ((await kvs.get('recent')) as string[] | undefined) ?? [];
}
export async function forgetRequest(key: string): Promise<void> {
  await dropCopy(key);
  const list = ((await kvs.get('recent')) as string[] | undefined) ?? [];
  await kvs.set('recent', list.filter((k) => k !== key));
}

/** Presentation view: off by default. On, the screens show no outside brand or product names and no sample words. */
export async function getPresentation(): Promise<boolean> {
  return ((await kvs.get('presentation')) as boolean | undefined) === true;
}
export async function setPresentation(on: boolean): Promise<void> {
  await kvs.set('presentation', on);
}

/** A slot list the agent proposed. An admin has to accept it. */
export interface Proposal {
  slots: Slot[];
  at: string;
  /** Set when the list is for one request type, not for the whole project. */
  requestTypeId?: string;
  requestTypeName?: string;
}
export async function getProposal(projectKey: string): Promise<Proposal | null> {
  return ((await kvs.get(`proposal:${projectKey}`)) as Proposal | undefined) ?? null;
}
export async function saveProposal(projectKey: string, p: Proposal): Promise<void> {
  await kvs.set(`proposal:${projectKey}`, p);
}
export async function clearProposal(projectKey: string): Promise<void> {
  await kvs.delete(`proposal:${projectKey}`);
}

/** The requests the sample loader made. "Remove the starter" removes only these, whatever label or property a request carries. */
export async function sampleKeys(): Promise<string[]> {
  return ((await kvs.get('sample:keys')) as string[] | undefined) ?? [];
}
export async function addSampleKey(key: string): Promise<void> {
  const list = await sampleKeys();
  if (!list.includes(key)) await kvs.set('sample:keys', [...list, key].slice(-200));
}
export async function dropSampleKey(key: string): Promise<void> {
  await kvs.set('sample:keys', (await sampleKeys()).filter((k) => k !== key));
}

/** The project the sample made on an empty site. "Remove the starter" removes this project, and no other. */
export interface SampleProject { key: string; id: string; at: string; guarded?: boolean }
export async function getSampleProject(): Promise<SampleProject | null> {
  return ((await kvs.get('sample:project')) as SampleProject | undefined) ?? null;
}
export async function setSampleProject(p: SampleProject): Promise<void> {
  await kvs.set('sample:project', p);
}
/** Projects where an admin pressed "Add the workflow rule" and Jira took it. */
export async function ruleOnProject(key: string): Promise<boolean> {
  return !!(await kvs.get(`rule:${key}`));
}
export async function setRuleOnProject(key: string): Promise<void> {
  await kvs.set(`rule:${key}`, true);
}
export async function clearSampleProject(): Promise<void> {
  await kvs.delete('sample:project');
}

/**
 * Which requests a file with this fingerprint was checked on, so "seen before" is known at once and not when Jira's search catches up.
 * A fingerprint and request keys only: no file, no file name and no account. Who may be told is decided from the request itself.
 */
const printKey = (projectKey: string, sha: string) => `fp:${projectKey}:${sha}`;
export async function requestsWithPrint(projectKey: string, sha: string): Promise<string[]> {
  return ((await kvs.get(printKey(projectKey, sha))) as string[] | undefined) ?? [];
}
export async function notePrint(projectKey: string, sha: string, issueKey: string): Promise<void> {
  const had = await requestsWithPrint(projectKey, sha);
  if (!had.includes(issueKey)) await kvs.set(printKey(projectKey, sha), [...had, issueKey].slice(-10));
}
