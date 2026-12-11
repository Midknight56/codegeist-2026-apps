// First Pass: server side. Small and plain. The rules run in the browser; this side stores answers and talks to Jira.
import Resolver from '@forge/resolver';
import api, { route } from '@forge/api';
import { kvs } from '@forge/kvs';
import { createHash, timingSafeEqual } from 'node:crypto';
import { bulkCreate, refusedLine } from './bulk.js';
import { charge, fairUse, FAIR_USE_MESSAGE } from './fairuse.js';

const resolver = new Resolver();
const handlers = {};
const SAMPLE_LABEL = 'cg-sample'; // same value as SAMPLE_LABEL in @cg/kit
const SAMPLE_PROPERTY = 'cg.sample'; // same value as SAMPLE_PROPERTY in @cg/kit
const NAMES = ['answers', 'rejections', 'facts', 'links', 'settings', 'notes'];
/** Settings that change what the verdict covers: for an administrator of the project. The rest of the settings are a view. */
const ADMIN_FIELDS = ['stores'];

// A call runs as 'user' (Jira checks what that person may see) unless the self test passes 'app' down. Nothing is switched globally.
const define = (name, fn) => {
  const run = async (req, who = 'user', ns = '') => {
    const t0 = Date.now();
    try {
      // past the month's fair use nothing is read from Jira or written there: the screen shows the one line
      if (!(await fairUse()).ok) return { ok: false, error: FAIR_USE_MESSAGE, over: true };
      return { ok: true, ...(await fn(req, who, ns)) };
    } catch (e) {
      console.log(`${name} failed: ${String(e.message || e).slice(0, 300)}`);
      return { ok: false, error: String(e.message || e) };
    } finally {
      await charge(t0);
    }
  };
  handlers[name] = run;
  resolver.define(name, (req) => run(req)); // a screen call: always 'user', never a namespace
};

const project = (req) => {
  const p = req.context?.extension?.project;
  if (!p?.key) throw new Error('Open First Pass from a project.');
  return p;
};
const k = (ns, p, name) => `${ns}fp:${p.key}:${name}`;
const cleanKey = (key) => String(key).replace(/[^A-Za-z0-9_]/g, '');

async function jira(who, method, rt, body) {
  const res = await (who === 'app' ? api.asApp() : api.asUser()).requestJira(rt, {
    method,
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let json = null;
  try { json = text ? JSON.parse(text) : null; } catch { /* not json */ }
  if (!res.ok) {
    const msg = json?.errorMessages?.join(' ') || (json?.errors && Object.values(json.errors).join(' ')) || text.slice(0, 200) || res.statusText;
    const err = new Error(`${method} answered ${res.status}: ${msg}`);
    err.status = res.status;
    throw err;
  }
  return json;
}

/** The bulk create with its answer kept whole: a refusal is read, not thrown away. */
const sendBulk = (who) => (issueUpdates) => raw(who, 'POST', route`/rest/api/3/issue/bulk`, { issueUpdates });
async function raw(who, method, rt, body) {
  const res = await (who === 'app' ? api.asApp() : api.asUser()).requestJira(rt, { method, headers: { Accept: 'application/json', 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  return { status: res.status, text: await res.text() };
}

/** The caller administers this project, or Jira. Asked of Jira, as the person, on every call (a hidden button is not a check). */
async function requireProjectAdmin(who, p, what) {
  if (who === 'app') return; // only the self test runs as the app, and it is its own caller
  const r = await jira('user', 'GET', route`/rest/api/3/mypermissions?projectKey=${p.key}&permissions=ADMINISTER_PROJECTS`);
  if (r?.permissions?.ADMINISTER_PROJECTS?.havePermission) return;
  const g = await jira('user', 'GET', route`/rest/api/3/mypermissions?permissions=ADMINISTER`);
  if (g?.permissions?.ADMINISTER?.havePermission) return;
  throw new Error(`Only an administrator of this project may ${what}.`);
}

define('getState', async (req, _who, ns) => {
  const p = project(req);
  // remembered for the agent, which is given no project on a global page and may guess a key that does not exist
  if (_who === 'user') await kvs.set(`${ns}fp:lastProject`, { key: p.key });
  const out = { project: { key: p.key, id: p.id } };
  for (const n of NAMES) out[n] = (await kvs.get(k(ns, p, n))) ?? null;
  out.ledger = (await kvs.get(k(ns, p, 'ledger'))) ?? null;
  const used = await fairUse();
  out.fairUse = { used: Math.round(used.usedGbSeconds * 100) / 100, cap: used.caps.gbSecondsPerMonth };
  out.canAdmin = _who === 'app' || (await requireProjectAdmin(_who, p, 'x').then(() => true, () => false));
  // read once, then gone: the project the app just made loads its sample on the first visit
  out.autoload = !!(await kvs.get(k(ns, p, 'autoload')));
  // so the screen does not try what the server will refuse
  out.canEdit = _who === 'app' || !!(await jira('user', 'GET', route`/rest/api/3/mypermissions?projectKey=${p.key}&permissions=EDIT_ISSUES`))?.permissions?.EDIT_ISSUES?.havePermission;
  if (out.autoload) await kvs.delete(k(ns, p, 'autoload'));
  return { state: out };
});

async function requireEdit(who, p) {
  if (who === 'app') return;
  const r = await jira('user', 'GET', route`/rest/api/3/mypermissions?projectKey=${p.key}&permissions=EDIT_ISSUES`);
  if (!r?.permissions?.EDIT_ISSUES?.havePermission) throw new Error('You need the right to edit work items in this project.');
}

// The sample's records are added beside what is there, never over it, and the ledger keeps what was added so removal takes out only that.
const isEmpty = (v) => v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length) || (typeof v === 'object' && !Object.keys(v).length) || (Array.isArray(v?.fileNames) && !v.fileNames.length && Object.keys(v).length === 1);
define('saveSample', async (req, who, ns) => {
  const p = project(req);
  await requireProjectAdmin(who, p, 'load the sample');
  const sample = req.payload?.state ?? {};
  const ledger = await kvs.get(k(ns, p, 'ledger'));
  if (!ledger) throw new Error('No sample is loaded here.');
  const wrote = { answers: {}, rejections: [], whole: {}, versions: {}, settingsBefore: null };
  const version = String(sample.settings?.version ?? '').slice(0, 60);
  for (const name of NAMES) {
    const value = sample[name];
    if (value === undefined) continue;
    const stored = await kvs.get(k(ns, p, name));
    if (name === 'answers') {
      const mine = stored ?? {};
      const kept = Object.fromEntries(Object.entries(mine).filter(([, a]) => a?.by !== 'sample'));
      for (const [q, a] of Object.entries(value)) if (!(q in kept)) wrote.answers[q] = JSON.stringify(a);
      await kvs.set(k(ns, p, name), { ...value, ...kept });
    } else if (name === 'rejections') {
      const mine = stored ?? [];
      // an earlier sample's rejection, with the same words, gives way to the new one that names today's work item
      const kept = mine.filter((m) => !value.some((r) => r.id === m.id && r.reviewerWords === m.reviewerWords));
      const add = value.filter((r) => !kept.some((m) => m.id === r.id));
      wrote.rejections = add.map((r) => r.id);
      await kvs.set(k(ns, p, name), [...kept, ...add]);
    } else if (name === 'settings') {
      wrote.settingsBefore = stored ?? null;
      await kvs.set(k(ns, p, name), { ...(stored ?? {}), ...value });
    } else if ((name === 'facts' || name === 'notes') && version) {
      // the sample's build and notes belong to the sample's version, never to every version
      const there = stored?.byVersion ? stored.byVersion[version] : stored;
      if (isEmpty(there) || (name === 'facts' ? bundledOnly(there) : keyless(there) === keyless(value))) {
        wrote.versions[name] = { version, was: JSON.stringify(value) };
        await kvs.set(k(ns, p, name), { byVersion: { ...(stored?.byVersion ?? {}), [version]: value } });
      }
    } else if (isEmpty(stored)) {
      wrote.whole[name] = JSON.stringify(value);
      await kvs.set(k(ns, p, name), value);
    }
  }
  await kvs.set(k(ns, p, 'ledger'), { ...ledger, wrote });
  return {};
});

// What an earlier sample wrote is still the sample's, even when this load did not write it: its answers say so, its build
// files are the bundled ones, and its notes differ only in the work item keys of that time. A person's own never match.
const BUNDLED_FILES = ['pocket-garden-2.4.0.ipa', 'pocket-garden-2.4.0.apk', 'pocket-garden-2.4.0-clean.ipa'];
const bundledOnly = (facts) => !!facts?.fileNames?.length && facts.fileNames.every((n) => BUNDLED_FILES.includes(n));
const keyless = (text) => String(text ?? '').replace(/\b[A-Z][A-Z0-9_]+-\d+\b/g, '#');

async function removeSampleRecords(ns, p, wrote) {
  if (!wrote) return;
  const answers = (await kvs.get(k(ns, p, 'answers'))) ?? {};
  for (const [q, was] of Object.entries(wrote.answers ?? {})) if (JSON.stringify(answers[q]) === was) delete answers[q];
  for (const [q, a] of Object.entries(answers)) if (a?.by === 'sample') delete answers[q];
  if (Object.keys(answers).length) await kvs.set(k(ns, p, 'answers'), answers); else await kvs.delete(k(ns, p, 'answers'));
  const rejections = ((await kvs.get(k(ns, p, 'rejections'))) ?? []).filter((r) => !(wrote.rejections ?? []).includes(r.id));
  if (rejections.length) await kvs.set(k(ns, p, 'rejections'), rejections); else await kvs.delete(k(ns, p, 'rejections'));
  for (const [name, was] of Object.entries(wrote.whole ?? {})) if (JSON.stringify(await kvs.get(k(ns, p, name))) === was) await kvs.delete(k(ns, p, name));
  for (const [name, { version, was }] of Object.entries(wrote.versions ?? {})) {
    const stored = await kvs.get(k(ns, p, name));
    // a bundled build read over the sample's one is the sample's too; anything else a person changed is theirs now
    if (JSON.stringify(stored?.byVersion?.[version]) !== was && !(name === 'facts' && bundledOnly(stored?.byVersion?.[version]))) continue;
    const { [version]: _gone, ...rest } = stored.byVersion;
    if (Object.keys(rest).length) await kvs.set(k(ns, p, name), { byVersion: rest }); else await kvs.delete(k(ns, p, name));
  }
  if (wrote.settingsBefore) await kvs.set(k(ns, p, 'settings'), wrote.settingsBefore); else await kvs.delete(k(ns, p, 'settings'));
}

define('save', async (req, who, ns) => {
  const p = project(req);
  const { name, value } = req.payload ?? {};
  if (!NAMES.includes(name)) throw new Error(`Unknown store name: ${name}`);
  if (name === 'settings') {
    const old = (await kvs.get(k(ns, p, 'settings'))) ?? {};
    const next = value ?? {};
    // which stores the verdict covers is for an administrator; the version on screen, the manual ticks and the view are for anyone
    if (ADMIN_FIELDS.some((f) => JSON.stringify(old[f]) !== JSON.stringify(next[f]) && !(old[f] === undefined && next[f] === undefined))) {
      await requireProjectAdmin(who, p, 'change which stores are checked');
    }
  }
  // seeing a project is not enough to change what the team is told: the ticks and the version are part of it
  await requireEdit(who, p);
  const version = String(req.payload?.version ?? '').slice(0, 60);
  if ((name === 'facts' || name === 'notes') && version) {
    // each version keeps its own build facts and notes; what was stored before belongs to the version set then
    const old = await kvs.get(k(ns, p, name));
    const before = (await kvs.get(k(ns, p, 'settings')))?.version ?? version;
    const byVersion = old?.byVersion ?? (old === undefined || old === null || old === '' ? {} : { [before]: old });
    await kvs.set(k(ns, p, name), { byVersion: { ...byVersion, [version]: value } });
    return {};
  }
  await kvs.set(k(ns, p, name), value);
  return {};
});

define('getVersions', async (req, who) => {
  const p = project(req);
  const list = await jira(who, 'GET', route`/rest/api/3/project/${p.key}/versions`);
  return { versions: list.map((v) => ({ id: v.id, name: v.name, released: !!v.released, releaseDate: v.releaseDate ?? null })) };
});

const STORE_TAGS = ['ads', 'tracking', 'sign-in', 'purchases', 'user-content', 'permissions', 'ai-content'];
/** The work item a panel sits on: the key comes from where the panel is, never from the screen. */
const panelKey = (req) => {
  const key = String(req.context?.extension?.issue?.key ?? '');
  if (!/^[A-Z][A-Z0-9_]{0,14}-\d{1,9}$/.test(key)) throw new Error('No work item.');
  return key;
};
define('getIssueItem', async (req, who) => {
  const i = await jira(who, 'GET', route`/rest/api/3/issue/${panelKey(req)}?fields=summary,labels,status,fixVersions,resolutiondate`);
  return {
    item: {
      key: panelKey(req), summary: i.fields.summary, tags: (i.fields.labels ?? []).filter((l) => l.startsWith('si-')).map((l) => l.slice(3)),
      done: i.fields.status?.statusCategory?.key === 'done', version: i.fields.fixVersions?.[0]?.name ?? '', versions: (i.fields.fixVersions ?? []).map((v) => v.name),
      resolvedAt: i.fields.resolutiondate ? new Date(i.fields.resolutiondate).toISOString() : undefined,
    },
  };
});
// as the person: Jira refuses someone who may not edit the work item
define('setTag', async (req, who) => {
  const tag = String(req.payload?.tag ?? '');
  if (!STORE_TAGS.includes(tag)) throw new Error('That is not a store impact tag.');
  await jira(who, 'PUT', route`/rest/api/3/issue/${panelKey(req)}`, { update: { labels: [req.payload?.on ? { add: `si-${tag}` } : { remove: `si-${tag}` }] } });
  return {};
});

// a project with no version has nothing to judge: its administrator can make the first one here
define('createVersion', async (req, who) => {
  const p = project(req);
  await requireProjectAdmin(who, p, 'make a version');
  const name = String(req.payload?.name ?? '').trim().slice(0, 60);
  if (!name) throw new Error('A version needs a name.');
  await jira(who, 'POST', route`/rest/api/3/version`, { name, projectId: Number(p.id) });
  return {};
});

define('getWorkItems', async (req, who) => {
  const p = project(req);
  const items = [];
  let token;
  // newest first, and as many pages as the agent reads, so a long lived project does not lose its recent releases
  for (let page = 0; page < 20; page++) {
    const r = await jira(who, 'POST', route`/rest/api/3/search/jql`, {
      jql: `project = "${cleanKey(p.key)}" AND fixVersion is not EMPTY ORDER BY created DESC`,
      fields: ['summary', 'labels', 'status', 'resolutiondate', 'fixVersions'],
      maxResults: 100,
      ...(token ? { nextPageToken: token } : {}),
    });
    for (const i of r.issues ?? []) {
      items.push({
        key: i.key,
        summary: i.fields.summary,
        tags: (i.fields.labels ?? []).filter((l) => l.startsWith('si-')).map((l) => l.slice(3)),
        done: i.fields.status?.statusCategory?.key === 'done',
        resolvedAt: i.fields.resolutiondate ? new Date(i.fields.resolutiondate).toISOString() : undefined,
        version: i.fields.fixVersions?.[0]?.name ?? '',
        versions: (i.fields.fixVersions ?? []).map((v) => v.name),
        sample: (i.fields.labels ?? []).includes(SAMPLE_LABEL),
      });
    }
    token = r.nextPageToken;
    if (!token || !r.issues?.length) break;
  }
  return { items };
});

const PLAN_LIMITS = { versions: 4, items: 60 };
const checkPlan = (plan) => {
  if (!plan?.versions?.length || !plan?.items?.length) throw new Error('The sample plan is empty.');
  if (plan.versions.length > PLAN_LIMITS.versions || plan.items.length > PLAN_LIMITS.items) throw new Error('The sample plan is larger than a sample may be.');
  for (const v of plan.versions) if (!/^[\w.\- ]{1,40}$/.test(String(v.name))) throw new Error('A version name in the sample plan is not allowed.');
  for (const it of plan.items) {
    if (typeof it.summary !== 'string' || it.summary.length > 200) throw new Error('A summary in the sample plan is not allowed.');
    if (!plan.versions.some((v) => v.name === it.version)) throw new Error('A work item in the sample plan names a version that is not in the plan.');
  }
};

// A project the app made gives its maker no right to delete single work items in it (seen on a live site on 8 Dec 2026:
// a Jira administrator, DELETE_ISSUES false). So a sample is never put where it could not be taken out again, and the
// starter project is removed whole, which a Jira administrator may do. Nobody's rights are changed.
const FORGET = 'Press "Forget the starter data" to take it out of the app. Its work items stay in Jira.';
async function requireRemovable(who, ns, key) {
  if (who === 'app' || (await kvs.get(`${ns}fp:sampleProject`))?.key === key) return;
  const r = await jira(who, 'GET', route`/rest/api/3/mypermissions?projectKey=${key}&permissions=DELETE_ISSUES`);
  if (r?.permissions?.DELETE_ISSUES?.havePermission === false) throw new Error(`Your account cannot delete work items in ${key}, so the sample could not be taken out again. Choose another project, or use "Create a starter project and load it".`);
}
/**
 * May a starter project be deleted? Only when every work item, release and component still in it is one the sample made.
 * The work items are listed twice, as the person and as the app (which may see what the person cannot), page by page until
 * Jira says there is no more: a first page can be empty with the rest behind it. Anything unknown, unread or unfinished
 * keeps the project. A project was deleted with another app's work items in it before this check (8 Dec 2026).
 */
async function onlyOurs(who, key, own) {
  const safe = String(key).replace(/[^A-Z0-9_]/g, '');
  if (!safe) return false;
  try {
    const issues = new Set((own.issues ?? []).map(String));
    for (const as of [who, 'app']) {
      let token;
      for (let page = 0; ; page += 1) {
        if (page > 30) return false;
        const r = await jira(as, 'POST', route`/rest/api/3/search/jql`, { jql: `project = "${safe}"`, fields: ['summary'], maxResults: 100, ...(token ? { nextPageToken: token } : {}) });
        if (!Array.isArray(r?.issues) || r.issues.some((i) => !issues.has(String(i.id)))) return false;
        token = r.isLast ? undefined : r.nextPageToken;
        if (!token) break;
      }
    }
    for (const [rest, mine] of [[route`/rest/api/3/project/${safe}/versions`, own.versions], [route`/rest/api/3/project/${safe}/components`, own.components]]) {
      const there = await jira(who, 'GET', rest);
      const set = new Set((mine ?? []).map(String));
      if (!Array.isArray(there) || there.some((x) => !set.has(String(x.id)))) return false;
    }
    return true;
  } catch (e) {
    console.log(`starter project kept, it could not be read: ${String((e).message).slice(0, 150)}`);
    return false;
  }
}

/** True when the starter project held nothing but the sample's own work items and is now removed. */
async function removeStarter(who, ns, key, own) {
  const mark = await kvs.get(`${ns}fp:sampleProject`);
  if (!key || mark?.key !== key) return false;
  let proj = null;
  try { proj = await jira(who, 'GET', route`/rest/api/3/project/${key}`); } catch (e) { if (e.status !== 404) throw e; }
  if (!proj || String(proj.id) !== String(mark.id) || !(await isSiteAdmin(who))) return false;
  if (!(await onlyOurs(who, key, own))) return false;
  await jira(who, 'DELETE', route`/rest/api/3/project/${key}?enableUndo=true`);
  await kvs.delete(`${ns}fp:sampleProject`);
  return true;
}

// Makes the sample: versions and work items, every one marked with the sample label and written to a ledger.
define('loadSample', async (req, who, ns) => {
  const p = project(req);
  await requireProjectAdmin(who, p, 'load the sample');
  await requireRemovable(who, ns, p.key);
  const plan = req.payload?.plan;
  checkPlan(plan);
  if (await kvs.get(k(ns, p, 'ledger'))) throw new Error('A sample is already loaded here. Remove it first.');
  const proj = await jira(who, 'GET', route`/rest/api/3/project/${p.key}`);
  const type = (proj.issueTypes ?? []).find((t) => !t.subtask && /^(task|story)$/i.test(t.name)) ?? (proj.issueTypes ?? []).find((t) => !t.subtask);
  if (!type) throw new Error('This project has no work item type we can use.');
  const ledger = { app: 'first-pass', loadedAt: new Date().toISOString(), items: [] };
  const save = () => kvs.set(k(ns, p, 'ledger'), ledger);
  try {
    // a release that is already there (left by a sample that was forgotten) is used, and is not ours to remove
    const there = new Set(((await jira(who, 'GET', route`/rest/api/3/project/${p.key}/versions`)) ?? []).map((v) => v.name));
    const madeVersions = await Promise.all(plan.versions.filter((v) => !there.has(v.name)).map((v) => jira(who, 'POST', route`/rest/api/3/version`, {
      name: v.name, projectId: Number(proj.id), released: !!v.released, ...(v.releaseDate ? { releaseDate: v.releaseDate } : {}), description: 'Starter release (cg-sample)',
    })));
    madeVersions.forEach((made) => ledger.items.push({ kind: 'version', id: String(made.id) }));
    await save();
    const keyMap = {};
    const chunks = [];
    for (let i = 0; i < plan.items.length; i += 16) chunks.push(plan.items.slice(i, i + 16));
    // the chunks go to Jira at the same time, to stay inside the 25 second limit of a screen call
    const replies = await Promise.all(chunks.map((chunk) => bulkCreate(sendBulk(who), chunk.map((it) => ({
      fields: {
        project: { key: p.key },
        issuetype: { id: type.id },
        summary: it.summary,
        labels: [SAMPLE_LABEL, ...(it.tags ?? []).map((t) => `si-${String(t).replace(/[^a-z-]/g, '')}`)],
        fixVersions: [{ name: it.version }],
      },
    })))));
    replies.forEach((r, c) => {
      r.made.forEach((made, j) => {
        if (!made) return;
        keyMap[chunks[c][j].ref] = made.key;
        ledger.items.push({ kind: 'issue', id: String(made.id) });
        chunks[c][j].id = made.id;
      });
    });
    await save();
    const refused = replies.reduce((n, r) => n + r.refused, 0);
    if (refused) {
      // nothing half made is left behind, so the next click starts clean; what cannot be deleted stays on the list
      const left = [];
      for (const item of ledger.items) {
        try { if (item.kind === 'issue') await jira(who, 'DELETE', route`/rest/api/3/issue/${item.id}`); else await removeVersion(who, item.id); } catch (e) { if (e.status !== 404) left.push(item); }
      }
      ledger.items = left;
      throw new Error(refusedLine(refused, replies.find((r) => r.refused).reason));
    }
    // move the finished items to Done, a few at a time
    const done = plan.items.filter((it) => it.done && it.id);
    for (let i = 0; i < done.length; i += 13) {
      await Promise.all(done.slice(i, i + 13).map(async (it) => {
        const t = await jira(who, 'GET', route`/rest/api/3/issue/${it.id}/transitions`);
        const to = (t.transitions ?? []).find((x) => x.to?.statusCategory?.key === 'done');
        if (!to) throw new Error(`No Done step on ${keyMap[it.ref]}`);
        await jira(who, 'POST', route`/rest/api/3/issue/${it.id}/transitions`, { transition: { id: to.id } });
      }));
    }
    // Jira's search index lags a little behind writes: wait until it shows everything we made (at most about 9 seconds).
    const wantDone = done.length;
    for (let i = 0; i < 6; i++) {
      const r = await jira(who, 'POST', route`/rest/api/3/search/jql`, { jql: `project = "${cleanKey(p.key)}" AND labels = "${SAMPLE_LABEL}" AND statusCategory = Done`, fields: ['key'], maxResults: 100 });
      if ((r.issues ?? []).length >= wantDone) break;
      await new Promise((res) => setTimeout(res, 1500));
    }
    await jira(who, 'PUT', route`/rest/api/3/project/${p.key}/properties/${SAMPLE_PROPERTY}`, { app: 'first-pass', loadedAt: ledger.loadedAt });
    await save();
    return { ledger, keyMap, issueType: type.name };
  } catch (e) {
    if (ledger.items.length) await save(); else await kvs.delete(k(ns, p, 'ledger'));
    e.message = `Could not create the sample: ${e.message}`;
    throw e;
  }
});

// Removes only what the sample made: ledger entries that still carry the sample label. The answers, rejections and notes are
// cleared only when the sample set them up (settings.sample), never a person's own record.
/** The search can lag behind a write, so an id it did not return is read on its own before it is counted as gone. */
async function addLagging(who, ids, labelled) {
  const missing = ids.filter((id) => !labelled.has(id));
  for (let i = 0; i < missing.length; i += 10) {
    await Promise.all(missing.slice(i, i + 10).map(async (id) => {
      try {
        const r = await jira(who, 'GET', route`/rest/api/3/issue/${id}?fields=labels`);
        if (((r?.fields?.labels ?? [])).includes(SAMPLE_LABEL)) labelled.add(id);
      } catch (e) {
        if (e.status !== 404) throw e; // 404: it is gone
      }
    }));
  }
}

// ---------- an empty site: the app can make a project for its sample, and removes only that one ----------
const PROJECT_TRIES = [['FPDEMO', 'First Pass starter'], ['FPDEMO2', 'First Pass starter 2'], ['FPDEMO3', 'First Pass starter 3'], ['FPDEMO4', 'First Pass starter 4'], ['FPDEMO5', 'First Pass starter 5'], ['FPDEMO6', 'First Pass starter 6'], ['FPDEMO7', 'First Pass starter 7'], ['FPDEMO8', 'First Pass starter 8'], ['FPDEMO9', 'First Pass starter 9']];
async function isSiteAdmin(who) {
  if (who === 'app') return true;
  const g = await jira('user', 'GET', route`/rest/api/3/mypermissions?permissions=ADMINISTER`);
  return !!g?.permissions?.ADMINISTER?.havePermission;
}
define('createSampleProject', async (_req, who, ns) => {
  if (!(await isSiteAdmin(who))) throw new Error('Only a Jira administrator may create a project.');
  const mark = await kvs.get(`${ns}fp:sampleProject`);
  const me = await jira(who, 'GET', route`/rest/api/3/myself`);
  let last = 'No free project key was found.';
  for (const [key, name] of PROJECT_TRIES) {
    let existing = null;
    try { existing = await jira(who, 'GET', route`/rest/api/3/project/${key}`); } catch (e) { if (e.status !== 404) throw e; }
    if (existing) {
      if (mark?.key !== key || String(existing.id) !== String(mark.id)) continue;
      // our own starter project again: it loads its sample on the next visit, unless one is there
      if (!(await kvs.get(`${ns}fp:${key}:ledger`))) await kvs.set(`${ns}fp:${key}:autoload`, true);
      return { key, made: false };
    }
    try {
      const made = await jira(who, 'POST', route`/rest/api/3/project`, { key, name, projectTypeKey: 'software', projectTemplateKey: 'com.pyxis.greenhopper.jira:gh-simplified-scrum-classic', leadAccountId: me.accountId, assigneeType: 'UNASSIGNED' });
      await kvs.set(`${ns}fp:sampleProject`, { key, id: String(made.id) });
      await kvs.set(`${ns}fp:${key}:autoload`, true); // the first visit of the new project loads the sample
      return { key, made: true };
    } catch (e) { if (e.status !== 400) throw e; last = e.message; } // the name or the key is taken: try the next
  }
  throw new Error(last);
});

// ---------- From the graph: pull requests and deployments linked to the work items of a version, read as the person ----------
const GRAPH_QUERY = `query midknight_firstPassLinked($id: ID!) {
  pr: jiraWorkItemLinkedExternalPullRequests(id: $id, first: 10) { edges { node { ... on ExternalPullRequest { title displayName status url } } } }
  dep: jiraWorkItemLinkedExternalDeployments(id: $id, first: 10) { edges { node { ... on ExternalDeployment { displayName state url } } } }
}`;
define('getLinked', async (req, who) => {
  const p = project(req);
  const version = String(req.payload?.version ?? '').slice(0, 40).replace(/["\\]/g, '');
  if (!version) return { checked: 0, linked: [], couldNotRead: 'Pick a version first.' };
  const found = await jira(who, 'POST', route`/rest/api/3/search/jql`, { jql: `project = "${cleanKey(p.key)}" AND fixVersion = "${version}" ORDER BY key ASC`, fields: ['summary'], maxResults: 40 });
  const cloudId = String(req.context?.cloudId ?? '');
  const linked = [];
  let error = null;
  // the graph is asked about five work items at a time, not one after another
  const read = async (i) => {
    try {
      const res = await api.asUser().requestTeamworkGraph(GRAPH_QUERY, { id: `ari:cloud:jira:${cloudId}:issue/${i.id}` });
      const j = await res.json();
      if (j?.errors?.length) { error = String(j.errors[0].message).slice(0, 160); return; }
      const prs = (j?.data?.pr?.edges ?? []).map((e) => e.node).filter(Boolean).map((x) => ({ title: x.title ?? x.displayName ?? 'Pull request', status: x.status ?? '', url: x.url ?? '' }));
      const deployments = (j?.data?.dep?.edges ?? []).map((e) => e.node).filter(Boolean).map((x) => ({ name: x.displayName ?? 'Deployment', state: x.state ?? '', url: x.url ?? '' }));
      if (prs.length || deployments.length) linked.push({ key: i.key, prs, deployments });
    } catch (e) { error = String(e.message ?? e).slice(0, 160); }
  };
  const asked = found.issues ?? [];
  for (let n = 0; n < asked.length && !error; n += 5) await Promise.all(asked.slice(n, n + 5).map(read));
  return { checked: (found.issues ?? []).length, more: !!found.nextPageToken, linked, couldNotRead: error ? 'Could not read: pull requests and deployments. The release checks do not depend on them.' : linked.length ? null : 'Nothing linked was read from the graph. A missing permission reads as empty too.' };
});

/**
 * Removes a release. Jira marks DELETE of a version as deprecated, so its replacement is used. As the person; in the app's
 * own starter project, for an administrator, the app removes it when the person's call is refused or asks to sign in.
 */
async function removeVersion(who, id, own) {
  const send = (as) => jira(as, 'POST', route`/rest/api/3/version/${id}/removeAndSwap`, {});
  try { await send(who); } catch (e) {
    if ((e).status === 404 || !own || !(await own.inOwnStarter())) throw e;
    await send('app');
  }
}

/**
 * A starter project gives its maker no right to delete single work items. When the project also holds something the sample
 * did not make, the project is kept, and the sample's own items are deleted by the app, which the project's own permission
 * scheme allows. Only for a Jira administrator, only in the project the app made, and only an item that is still in it and
 * still carries the sample label. Nobody's rights are changed.
 */
function ownItemRemover(who, ns, key) {
  let mine;
  const inOwnStarter = () => (mine ??= (async () => {
    const mark = await kvs.get(`${ns}fp:sampleProject`);
    if (!key || mark?.key !== key || !(await isSiteAdmin(who))) return false;
    const proj = await jira(who, 'GET', route`/rest/api/3/project/${key}`);
    return String(proj?.id) === String(mark.id);
  })().catch(() => false));
  /** true when the item is gone */
  const remove = async (id) => {
    if (!(await inOwnStarter())) return false;
    try {
      const item = await jira(who, 'GET', route`/rest/api/3/issue/${id}?fields=project,labels`);
      if (item?.fields?.project?.key !== key || !(item.fields.labels ?? []).includes(SAMPLE_LABEL)) return false;
      await jira('app', 'DELETE', route`/rest/api/3/issue/${id}?deleteSubtasks=true`);
      return true;
    } catch (e) {
      console.log(`removal as the app refused: ${String((e).message).slice(0, 150)}`);
      return false;
    }
  };
  remove.inOwnStarter = inOwnStarter;
  return remove;
}

define('removeSample', async (req, who, ns) => {
  const p = project(req);
  await requireProjectAdmin(who, p, 'remove the sample');
  const ledger = await kvs.get(k(ns, p, 'ledger'));
  if (!ledger) throw new Error('No sample is loaded here.');
  const removed = [];
  const failed = [];
  const ids = ledger.items.filter((x) => x.kind === 'issue').map((x) => x.id);
  const forget = req.payload?.forget === true; // out of the app only: nothing in Jira is touched
  const versionIds = ledger.items.filter((x) => x.kind === 'version').map((x) => x.id);
  const whole = !forget && (await removeStarter(who, ns, p.key, { issues: ids, versions: versionIds }));
  if (whole) removed.push(...ledger.items.map((x) => x.id));
  const removeOwn = ownItemRemover(who, ns, p.key);
  for (let i = 0; !forget && !whole && i < ids.length; i += 50) {
    const batch = ids.slice(i, i + 50);
    const found = await jira(who, 'POST', route`/rest/api/3/search/jql`, { jql: `id in (${batch.map(cleanKey).join(',')}) AND labels = "${SAMPLE_LABEL}"`, fields: ['summary'], maxResults: 100 });
    const labelled = new Set((found.issues ?? []).map((x) => String(x.id)));
    await addLagging(who, batch, labelled);
    for (const id of batch) if (!labelled.has(id)) removed.push(id); // gone, or no longer ours: nothing to delete
    const own = batch.filter((id) => labelled.has(id));
    for (let j = 0; j < own.length; j += 12) {
      await Promise.all(own.slice(j, j + 12).map(async (id) => {
        try { await jira(who, 'DELETE', route`/rest/api/3/issue/${id}?deleteSubtasks=true`); removed.push(id); } catch (e) { if (e.status === 404 || (e.status === 403 && (await removeOwn(id)))) removed.push(id); else failed.push(`${id} (${e.message})`); }
      }));
    }
  }
  for (const it of forget || whole ? [] : ledger.items.filter((x) => x.kind === 'version')) {
    try { await removeVersion(who, it.id, removeOwn); removed.push(it.id); } catch (e) { if (e.status === 404) removed.push(it.id); else failed.push(`${it.id} (${e.message})`); }
  }
  if (!whole) { try { await jira(who, 'DELETE', route`/rest/api/3/project/${p.key}/properties/${SAMPLE_PROPERTY}`); } catch { /* may be missing */ } }
  if (!failed.length) {
    await removeSampleRecords(ns, p, ledger.wrote);
    await kvs.delete(k(ns, p, 'ledger'));
  }
  // the project the sample made goes too: the same id, nothing of a person in it, and a site administrator who asks
  let sampleProject = whole ? 'removed' : undefined;
  const mark = await kvs.get(`${ns}fp:sampleProject`);
  if (!forget && !whole && !failed.length && mark?.key === p.key) {
    const proj = await jira(who, 'GET', route`/rest/api/3/project/${p.key}`);
    if (String(proj?.id) !== String(mark.id)) await kvs.delete(`${ns}fp:sampleProject`); // another project took the key: not ours
    else {
      if (!(await onlyOurs(who, p.key, { issues: ids, versions: versionIds }))) sampleProject = 'kept';
      else if (!(await isSiteAdmin(who))) sampleProject = 'kept-admin';
      else {
        await jira(who, 'DELETE', route`/rest/api/3/project/${p.key}?enableUndo=true`);
        await kvs.delete(`${ns}fp:sampleProject`);
        sampleProject = 'removed';
      }
    }
  }
  return { removed, failed, ledger, sampleProject, forgot: forget, ...(failed.length ? { hint: FORGET } : {}) };
});

export const handler = resolver.getDefinitions();

// ---------------------------------------------------------------------------------------------------------------------
// DEV ONLY self test (docs/BUILD.md, security rule 1): the secret is an encrypted environment variable sent in a header,
// compared in constant time; nothing runs without it; it runs as the app only by a value passed down; its own storage
// namespace; it touches only what it makes and labels. `scripts/strip-selftest.mjs` removes it before a production deploy.
// ---------------------------------------------------------------------------------------------------------------------
const sha = (s) => createHash('sha256').update(s).digest();
export function secretOk(provided, expected) {
  if (!provided || !expected) return false;
  return timingSafeEqual(sha(provided), sha(expected));
}
const header = (event, name) => {
  const h = event?.headers ?? {};
  for (const key of Object.keys(h)) if (key.toLowerCase() === name) return Array.isArray(h[key]) ? h[key][0] : String(h[key]);
  return undefined;
};

export const selftest = async (event) => {
  if (!secretOk(header(event, 'x-selftest-key'), process.env.SELFTEST_SECRET)) {
    return { statusCode: 403, headers: { 'Content-Type': ['text/plain'] }, body: 'Forbidden' };
  }
  const NS = 'st:';
  const req = (payload) => ({ payload, context: { extension: { project: { key: String(process.env.SELFCHECK_PROJECT), id: String(process.env.SELFCHECK_PROJECT_ID) } } } });
  const log = [];
  const step = async (name, payload) => {
    const r = await handlers[name](req(payload), 'app', NS);
    log.push(`${name}: ${r.ok ? 'ok' : `ERROR ${r.error}`}`);
    return r;
  };
  const tags = ['ads', 'sign-in', 'permissions', 'purchases'];
  const plan = {
    versions: [{ name: '8.1.0', released: true, releaseDate: '2026-10-02' }, { name: '8.2.0', released: false }],
    items: Array.from({ length: 31 }, (_, i) => ({
      ref: `T-${i + 1}`, summary: `Self test item ${i + 1}`, version: i < 12 ? '8.1.0' : '8.2.0', done: i % 5 !== 4, tags: i % 6 === 0 ? [tags[i % 4]] : [],
    })),
  };
  const t0 = Date.now();
  await step('removeSample'); // clears an old self test run, in the self test's own namespace
  await step('loadSample', { plan });
  log.push(`loadSample took ${Date.now() - t0} ms`);
  await step('save', { name: 'answers', value: { 'apple.hasLogin': { value: true, answeredAt: new Date().toISOString() } } });
  const st = await step('getState');
  log.push(`state keys: ${Object.keys(st.state ?? {}).join(',')} ledger items: ${st.state?.ledger?.items?.length}`);
  const w = await step('getWorkItems');
  const want = plan.items.filter((i) => i.done).length;
  log.push(`work items: ${w.items?.length} of 31, done: ${w.items?.filter((i) => i.done).length} of ${want}, tagged: ${w.items?.filter((i) => i.tags.length).length}, PASS=${w.items?.length === 31 && w.items.filter((i) => i.done).length === want}`);
  await step('getVersions');
  // The graph can be read only as a person (api.asApp() has no requestTeamworkGraph), so this self test does not call it.
  // the project for an empty site: made, seen, then removed again (only the one this run made)
  const cp = await handlers.createSampleProject({ payload: {}, context: {} }, 'app', NS);
  log.push(`createSampleProject: ${cp.ok ? `made=${cp.made} ${cp.key}` : `ERROR ${cp.error}`}`);
  if (cp.ok && cp.made) {
    try { await jira('app', 'DELETE', route`/rest/api/3/project/${cp.key}?enableUndo=false`); await kvs.delete(`${NS}fp:sampleProject`); log.push('sample project removed again'); } catch (e) { log.push(`sample project NOT removed: ${e.message}`); }
  }
  const t1 = Date.now();
  const rm = await step('removeSample');
  log.push(`removeSample took ${Date.now() - t1} ms`);
  log.push(`removed ${rm.removed?.length}, failed ${rm.failed?.length}`);
  console.log(`SELFTEST ${log.join(' | ')}`);
  return { statusCode: 200, headers: { 'Content-Type': ['text/plain'] }, body: log.join(' | ') };
};

export const __test = { handlers };
