// A private warning to an approver with a declared interest, before they decide. It goes to that person only, as a Jira notification,
// and holds no reason and no firm. Nothing is written on the work item, so nobody else learns anything, unless the keeper turned on
// the block before the click: then the app hands over by itself and writes the person down as kept out.
import { Queue } from '@forge/events';
import { matchDeclaration } from '@cg/engine-step-out';
import { jira, route, withApp } from './jira';
import { addLog, allAccountIds, declsFor, getSettings, namedOn, type Settings } from './store';
import { PROP_EXCLUDED, approversFieldId, autoHandOver, exclude, letBackIn, loadIssue, notify } from './panel';

const KEY = /^[A-Z][A-Z0-9_]+-\d+$/;

/** Queued, never done while a person waits: how long it takes would tell them whether somebody has an interest. */
export async function queueWarn(key: string, vendorChanged = false): Promise<void> {
  try {
    await new Queue({ key: 'stepout-warn' }).push({ body: { key, ...(vendorChanged ? { vendorChanged: true } : {}) } });
  } catch (e) {
    console.log(`STEPOUT warn: not queued: ${String((e as Error)?.message ?? e).slice(0, 120)}`);
  }
}

/**
 * A new or changed declaration: the open work that names the person is looked at again. Queued the same for every declaration, so the
 * time it takes says nothing about what it matches.
 */
export async function queueRecheck(person: string): Promise<void> {
  try {
    await new Queue({ key: 'stepout-warn' }).push({ body: { person } });
  } catch (e) {
    console.log(`STEPOUT warn: not queued: ${String((e as Error)?.message ?? e).slice(0, 120)}`);
  }
}

/** A work item made or changed in Jira itself. A new one is looked at; a changed one only when the approvers or the vendor changed. */
export async function onIssueChanged(event: any): Promise<void> {
  const key = String(event?.issue?.key ?? '');
  if (!KEY.test(key)) return;
  if (event?.eventType === 'avi:jira:created:issue') {
    // With nobody in the register there is nothing a new work item could match.
    if ((await allAccountIds()).length > 0) await queueWarn(key);
    return;
  }
  const settings = await getSettings();
  const picked = [settings.approversFieldId, settings.counterpartyFieldId].filter(Boolean);
  const items: { field?: string; fieldId?: string }[] = event?.changelog?.items ?? [];
  const vendor = !!settings.counterpartyFieldId && items.some((i) => i.fieldId === settings.counterpartyFieldId);
  if (vendor || items.some((i) => i.field === 'Approvers' || picked.includes(i.fieldId))) await queueWarn(key, vendor);
}

export async function warnConsumer(event: any): Promise<void> {
  const key = String(event?.body?.key ?? '');
  const person = String(event?.body?.person ?? '');
  if (!KEY.test(key) && !/^[0-9a-zA-Z:_-]{3,128}$/.test(person)) return;
  // No person is behind an event, so this runs as the app.
  await withApp(async () => {
    try {
      const settings = await getSettings();
      if (person) {
        const page = typeof event?.body?.page === 'string' ? event.body.page : undefined;
        const turn = Number(event?.body?.turn) || 0;
        const found = await openWorkNaming(person, settings, page);
        // The first step also looks at the work items the app itself keeps the person on.
        const kept = page === undefined ? await stillOpen(await namedOn(person)) : [];
        for (const open of [...new Set([...found.keys, ...kept])]) await look(open, settings);
        // 20 at a time, each step queued, so one declaration reaches all the open work without running out of time.
        if (found.next && turn < 25) await new Queue({ key: 'stepout-warn' }).push({ body: { person, page: found.next, turn: turn + 1 } });
        return;
      }
      // Who was kept out of the old vendor may decide about the new one.
      if (event?.body?.vendorChanged === true) await letBackIn(key, settings);
      await look(key, settings);
    } catch (e) {
      console.log(`STEPOUT warn: ${String((e as Error)?.message ?? e).slice(0, 120)}`);
    }
  });
}

/** Open work with the person in Jira's own approvers field, one page of 20. */
async function openWorkNaming(person: string, settings: Settings, page?: string): Promise<{ keys: string[]; next?: string }> {
  const field = (await approversFieldId(settings.approversFieldId))?.match(/^customfield_(\d+)$/)?.[1];
  if (!field) return { keys: [] };
  const r = await jira(route`/rest/api/3/search/jql`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ jql: `cf[${field}] = "${person}" AND statusCategory != Done`, fields: ['summary'], maxResults: 20, ...(page ? { nextPageToken: page } : {}) }),
  });
  if (!r.ok) return { keys: [] };
  const j = (await r.json()) as any;
  return { keys: (j.issues ?? []).map((i: any) => String(i.key)), next: j.nextPageToken ?? undefined };
}

/** Of the remembered work items, those that are still there and not finished. */
async function stillOpen(keys: string[]): Promise<string[]> {
  const out: string[] = [];
  for (const key of keys.filter((k) => KEY.test(k))) {
    const r = await jira(route`/rest/api/3/issue/${key}?fields=status`);
    if (r.ok && ((await r.json()) as any).fields?.status?.statusCategory?.key !== 'done') out.push(key);
  }
  return out;
}

/** One work item: warns each approver with an interest, and hands over where the keeper asked for that. */
export async function look(key: string, settings: Settings): Promise<void> {
  const issue = await loadIssue(key, settings);
  if (!issue.counterparty || issue.approvers.length === 0) return;
  const r = await jira(route`/rest/api/3/issue/${key}/properties/${PROP_EXCLUDED}`);
  const out: string[] = r.ok ? (((await r.json()) as any).value ?? []) : [];
  const day = new Date().toISOString().slice(0, 10);
  const warn: string[] = [];
  for (const id of issue.approvers) {
    if (!out.includes(id) && matchDeclaration(id, issue.counterparty, await declsFor(id), day, settings.rules).blocking) warn.push(id);
  }
  // The keeper's choice: block now, without waiting for a click. Where someone can take it, they are put in.
  if (settings.autoExclude && warn.length > 0) {
    const joined = await autoHandOver(issue, settings).catch((e) => {
      console.log(`STEPOUT warn: not handed over: ${String((e as Error)?.message ?? e).slice(0, 120)}`);
      return [] as string[];
    });
    await exclude(issue, settings, warn);
    await addLog({ at: new Date().toISOString(), key, how: 'automatic', out: warn, in: joined });
  }
  for (const id of warn) await notify(key, [id], `Check Step Out before you decide on ${key}`, 'Open the Step Out panel on this work item before you approve or refuse it.');
}
