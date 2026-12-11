// The Rovo actions and MCP tools of Support Clock. The agent proposes; the code reads every date from the public list.
import {
  readFile, matchRelease, releaseFor, type Proposal,
  evaluate, listEnding as engineListEnding, proposeComponent as checkProposal, requestException as checkException, isIsoDate,
  type Component, type IndexEntry, type Product, type Settings,
} from '@cg/engine-support-clock';
import { toolResult } from '@cg/kit';

export interface Deps {
  components(): Promise<Component[]>;
  saveComponents(list: Component[]): Promise<void>;
  settings(): Promise<Settings>;
  index(): Promise<IndexEntry[]>;
  product(slug: string): Promise<Product | undefined>;
  today(): string;
  newId(): string;
  /** the display name of the person who asks */
  who(): Promise<{ name: string; id: string; at: string }>;
}

const str = (v: unknown, max = 300) => String(v ?? '').trim().slice(0, max);
const no = (why: string) => `Not saved. ${why.replace(/\.?$/, '.')}`;
/** The day the board counts from: the day of the starter data while it is loaded (so the agent and the screen agree), else today. */
const dayNow = async (d: Deps): Promise<string> => {
  const s = (await d.settings()) as { sample?: boolean; asOf?: string };
  return s.sample && s.asOf ? s.asOf : d.today();
};
const source = (slug: string) => [{ label: 'endoflife.date', url: `https://endoflife.date/${slug}` }];

/** The engine's check asks for a product by name as it goes; the products it asked for are read, and it runs again. */
async function check(d: Deps, input: { product: string; version: string; name: string }) {
  const index = await d.index();
  const known = new Map<string, Product>();
  for (let i = 0; i < 4; i++) {
    const wanted: string[] = [];
    const r = checkProposal(input, index, (slug) => { if (!known.has(slug)) wanted.push(slug); return known.get(slug); });
    if (!wanted.length) return r;
    for (const slug of wanted) { const p = await d.product(slug); if (!p) return r; known.set(slug, p); }
  }
  return checkProposal(input, index, (slug) => known.get(slug));
}

/** Each product once, six at a time, so a cold start stays inside the time a call may take. */
export async function readProducts(slugs: string[], read: (slug: string) => Promise<Product | undefined>): Promise<Map<string, Product | undefined>> {
  const out = new Map<string, Product | undefined>();
  const all = [...new Set(slugs)];
  for (let i = 0; i < all.length; i += 6) await Promise.all(all.slice(i, i + 6).map(async (slug) => out.set(slug, await read(slug).catch(() => undefined))));
  return out;
}

async function items(d: Deps) {
  const settings = await d.settings();
  const comps = await d.components();
  const products = await readProducts(comps.map((c) => c.product), (slug) => d.product(slug));
  const day = await dayNow(d);
  return comps.map((c) => evaluate(c, products.get(c.product), day, settings));
}
const find = <T extends { component: Component }>(list: T[], wanted: string) => {
  const w = wanted.toLowerCase();
  return list.find((i) => i.component.id.toLowerCase() === w) ?? list.find((i) => i.component.name.toLowerCase() === w) ?? null;
};
/** A name must be exact. When it is not, the closest names are offered (by shared words) and the person picks: nothing is guessed. */
function noComponent(wanted: string, comps: Component[]): string {
  const words = (t: string) => new Set(t.toLowerCase().split(/[^a-z0-9.]+/).filter((w) => w.length > 1));
  const asked = words(wanted);
  const close = comps
    .map((c) => ({ c, score: [...words(c.name)].filter((w) => asked.has(w)).length / Math.max(1, asked.size) }))
    .filter((x) => x.score >= 0.4)
    .sort((a, b) => b.score - a.score || a.c.name.localeCompare(b.c.name))
    .slice(0, 3);
  const offer = close.length ? ` The closest names: ${close.map((x) => `"${x.c.name}"`).join(', ')}. Ask the person which one they mean.` : ' Ask the person for the name as the list shows it.';
  return `There is no component named "${wanted.slice(0, 80)}".${offer} Do not pick one yourself.`;
}
/** The latest day an exception may end: today plus the limit in the settings. */
const plusDays = (day: string, days: number) => new Date(Date.parse(`${day}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
/** One line for the log: which action ran and how it ended. Never what a person typed. */
export const logLine = (action: string, result: string) => `ACTION ${action} outcome=${result.startsWith('Saved.') ? 'saved' : result.startsWith('Not saved.') ? 'refused' : result.startsWith('Not read.') ? 'error' : 'answered'}`;

// ---------- the agent's four actions ----------
export async function proposeComponent(d: Deps, input: { product?: unknown; version?: unknown; name?: unknown }): Promise<string> {
  const asked = { product: str(input.product, 80), version: str(input.version, 40), name: str(input.name, 120) };
  const r = await check(d, asked);
  if (!r.ok) {
    const hint = r.suggestions.length ? ` Did you mean: ${r.suggestions.slice(0, 4).map((s) => s.label).join(', ')}?` : r.candidates.length ? ` Releases: ${r.candidates.slice(0, 6).map((c) => c.name).join(', ')}.` : '';
    return `${no(r.reason)}${hint}`;
  }
  const comps = await d.components();
  if (comps.some((c) => c.product === r.product.name && c.version === asked.version && c.name.toLowerCase() === asked.name.toLowerCase())) return no(`${asked.name} is already on the list with ${r.product.label} ${asked.version}`);
  await d.saveComponents([...comps, { id: d.newId(), name: asked.name, product: r.product.name, version: asked.version, matters: 'normal' }]);
  const end = r.release.eolFrom ? `support ends ${r.release.eolFrom}` : 'no end date is published';
  return `Saved. ${asked.name}: ${r.product.label} ${r.release.name}, ${end}. The date is from the public list.`;
}

export async function listEnding(d: Deps, input: { days?: unknown }): Promise<string> {
  const days = Number(str(input.days, 10) || '90');
  if (!Number.isFinite(days) || days <= 0) return 'The number of days must be more than 0.';
  const r = engineListEnding(await items(d), Math.min(Math.floor(days), 3650));
  return toolResult({
    line: r.line, pastCount: r.pastCount,
    ending: r.ending.slice(0, 50).map((i) => ({ component: i.component.name, product: i.component.product, version: i.component.version, supportEnds: i.end.date, daysLeft: i.daysLeft })),
  }, [{ label: 'Support Clock list' }, { label: 'endoflife.date', url: 'https://endoflife.date' }]);
}

export async function draftUpgradeItem(d: Deps, input: { component?: unknown }): Promise<string> {
  const wanted = str(input.component, 120);
  const item = find(await items(d), wanted);
  if (!item) return noComponent(wanted, await d.components());
  const product = await d.product(item.component.product);
  const today = await dayNow(d);
  // releases come newest first: only a release ABOVE the current one in that list is ever offered, never a step back
  const all = product?.releases ?? [];
  const here = all.findIndex((r) => r.name === item.release?.name);
  const next = here > 0 ? all.slice(0, here).find((r) => (r.eolFrom === null ? r.isEol === false : r.eolFrom > today)) : undefined;
  const move = next
    ? `Move to ${next.label} (${next.eolFrom ? `support ends ${next.eolFrom}` : 'no end date published'}).`
    : here < 0 ? 'This release was not found in the public list, so no release is suggested.' : 'Nothing newer that is still in support is in the public list.';
  return [
    'Draft only. Nothing is created: open the work item from the app, or copy this.',
    `Upgrade ${item.component.name}`,
    `${product?.label ?? item.component.product} ${item.component.version}: ${item.end.date ? `support ends ${item.end.date}` : 'no end date is published'}${item.daysLeft !== null && item.daysLeft <= 0 ? ' (already past)' : ''}.`,
    move,
    `Source: https://endoflife.date/${item.component.product}`,
  ].join('\n');
}

export async function requestException(d: Deps, input: { component?: unknown; reason?: unknown; until?: unknown }): Promise<string> {
  const wanted = str(input.component, 120);
  const until = str(input.until, 10);
  const comps = await d.components();
  const c = find(comps.map((x) => ({ component: x })), wanted)?.component;
  if (!c) return no(noComponent(wanted, comps));
  if (c.request) return no(`An exception for ${c.name} is already waiting for an approver (until ${c.request.until})`);
  // the end date is the person's decision: with none, or one past the limit, nothing is saved and the agent is told to ask
  const settings = await d.settings();
  const latest = plusDays(await dayNow(d), settings.exceptionMaxDays);
  if (!isIsoDate(until)) return no(`An end date is needed. An exception may run at most ${settings.exceptionMaxDays} days, so the latest end date is ${latest}. Write it as year, month, day. Ask the person which end date they want. Never choose one yourself`);
  if (until > latest) return no(`An exception may run at most ${settings.exceptionMaxDays} days. The latest end date is ${latest}. Show this to the person. Do not try again with another date unless the person gives one`);
  const r = checkException({ componentId: c.id, reason: str(input.reason, 600), decidedAt: await dayNow(d), until }, settings);
  if (!r.ok) return r.refusal;
  const by = await d.who();
  await d.saveComponents(comps.map((x) => (x.id === c.id ? { ...x, request: { ...r.request, requestedBy: by.name, requestedById: by.id, requestedByReadAt: by.at } } : x)));
  return `Saved. An exception for ${c.name} until ${until} is requested. It holds nothing until an approver opens the component and can approve it in the app.`;
}

// ---------- the MCP tools ----------
export async function supportStatus(d: Deps, input: { product?: unknown; version?: unknown }): Promise<string> {
  const r = await check(d, { product: str(input.product, 80), version: str(input.version, 40), name: 'asked' });
  if (!r.ok) return `This is not in the public list: ${r.reason}`;
  const past = r.release.eolFrom ? r.release.eolFrom <= await dayNow(d) : r.release.isEol === true;
  return toolResult({ product: r.product.label, release: r.release.name, supportEnds: r.release.eolFrom, past, line: `${r.release.eolFrom ? `${r.product.label} ${r.release.name}: support ${past ? 'ended' : 'ends'} ${r.release.eolFrom}.` : `${r.product.label} ${r.release.name}: no end date is published.`} Source: https://endoflife.date/${r.product.name}` }, source(r.product.name));
}
export async function componentsPastSupport(d: Deps): Promise<string> {
  const all = await items(d);
  const past = all.filter((i) => i.lane === 'past' && i.held !== 'retired' && i.held !== 'exception');
  return toolResult({ count: past.length, heldByException: all.filter((i) => i.held === 'exception').length, components: past.slice(0, 60).map((i) => ({ component: i.component.name, product: i.component.product, version: i.component.version, ended: i.end.date })) }, [{ label: 'Support Clock list' }]);
}
export async function daysLeft(d: Deps, input: { component?: unknown }): Promise<string> {
  const wanted = str(input.component, 120);
  const item = find(await items(d), wanted);
  if (!item) return noComponent(wanted, await d.components());
  const line = `${item.component.name}: ${item.label}. Source: ${item.component.typedDate && !item.release ? item.component.typedDate.source : `https://endoflife.date/${item.component.product}`}`;
  return toolResult({ line, component: item.component.name, supportEnds: item.end.date, daysLeft: item.daysLeft }, source(item.component.product));
}
export async function openExceptions(d: Deps): Promise<string> {
  const comps = await d.components();
  const day = await dayNow(d);
  const exceptions = comps.flatMap((c) => {
    if (c.request) return [{ component: c.name, state: 'requested', reason: c.request.reason, until: c.request.until }];
    if (c.decision?.kind === 'exception' && c.decision.until >= day) return [{ component: c.name, state: 'approved', reason: c.decision.reason, until: c.decision.until }];
    return [];
  });
  return toolResult({ count: exceptions.length, exceptions }, [{ label: 'Support Clock exceptions' }]);
}

/**
 * A coding agent hands over one of its own files, and gets each runtime in it with its end of support and what the team
 * has already decided about it. Nothing is saved.
 */
export async function checkAFile(d: Deps, input: { file?: unknown; text?: unknown }): Promise<string> {
  const file = str(input.file, 120);
  const text = String(input.text ?? '');
  if (!text.trim()) return 'Not read. Give the file name and the text of the file.';
  if (text.length > 50_000) return 'Not read. The file is too long: 50,000 characters at most.';
  let proposals: Proposal[];
  const name = file.toLowerCase().split(/[\\/]/).pop() ?? '';
  try { proposals = readFile(file, text, name === '.nvmrc' ? (await d.product('nodejs'))?.releases : undefined).slice(0, 20); } catch (e) { return `Not read. ${(e as Error).message}`; }
  const products = await readProducts(proposals.flatMap((p) => (p.product ? [p.product] : [])), (slug) => d.product(slug));
  const settings = await d.settings();
  const day = await dayNow(d);
  const mine = await d.components();
  const found: Record<string, unknown>[] = [];
  const unread: { where: string; why: string }[] = [];
  for (const p of proposals) {
    const product = p.product ? products.get(p.product) : undefined;
    const release = product ? releaseFor(product, p) : undefined;
    if (!product || !release) { unread.push({ where: p.where, why: p.note ?? 'No release of this in the public list could be matched.' }); continue; }
    const same = mine.filter((c) => c.product === product.name && (c.release ?? matchRelease(product, c.version).release?.name) === release.name);
    const held = same.map((c) => evaluate(c, product, day, settings)).find((i) => i.held === 'exception');
    const signed = held?.component.decision?.kind === 'exception' ? held.component.decision : undefined;
    const past = release.eolFrom ? release.eolFrom <= day : release.isEol === true;
    // the list gives releases newest first. The advice is the smallest step up: the oldest release that is newer than this one and still in
    // support, and among long term support releases when the product has them. The newest release is not named unless it is that step.
    const at = product.releases.findIndex((r) => r.name === release.name);
    const newer = (at > 0 ? product.releases.slice(0, at) : product.releases).filter((r) => r.eolFrom && r.eolFrom > day);
    const lts = newer.filter((r) => r.isLts);
    const next = (lts.length ? lts : newer).at(-1);
    const use = next ? ` Use ${next.name} (${[next.isLts ? 'long-term support' : '', `supported until ${next.eolFrom}`].filter(Boolean).join(', ')}).` : '';
    // the words an agent passes on, so that it never has to judge a date or a signature itself
    const answer = !past
      ? release.eolFrom ? `Supported until ${release.eolFrom}.` : 'No end date is published. Ask before you start something on it.'
      : signed
        ? `Do not start anything new on it. ${signed.approver} signed for ${held!.component.name} only, until ${signed.until}: "${signed.reason}".${use}`
        : `Do not use. Support ended${release.eolFrom ? ` ${release.eolFrom}` : ''} and nobody has signed for it.${use}`;
    found.push({
      where: p.where, product: product.name, label: product.label, version: p.version, release: release.name, supportEnds: release.eolFrom, past, onTheList: same.length, answer,
      ...(signed ? { exceptionUntil: signed.until, exceptionReason: signed.reason, signedBy: signed.approver, signedFor: held!.component.name } : {}),
    });
  }
  const gone = found.filter((f) => f.past);
  const line = `${found.length} ${found.length === 1 ? 'runtime' : 'runtimes'} read in ${file}. ${gone.length} past end of support, ${gone.filter((f) => f.exceptionUntil).length} of them held by an exception.`;
  return toolResult({ line, found, unread }, [{ label: 'endoflife.date', url: 'https://endoflife.date' }, { label: 'Support Clock list' }]);
}
