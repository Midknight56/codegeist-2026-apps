// A document that could not be checked, the reworded message and proposed lists.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';

const { mem, calls, state } = vi.hoisted(() => ({
  mem: new Map<string, unknown>(),
  calls: [] as { method: string; path: string }[],
  state: { stored: null as any, thumbStatus: 200 },
}));
vi.mock('@forge/kvs', () => ({ kvs: { get: async (k: string) => mem.get(k), set: async (k: string, v: unknown) => void mem.set(k, v), delete: async (k: string) => void mem.delete(k) } }));
vi.mock('@forge/bridge', () => ({ invoke: async () => ({}), router: { navigate: async () => {} }, view: { getContext: async () => ({}) } }));
vi.mock('../src/graph', () => ({ handTo: async () => ({ handTo: null, couldNotRead: null }) }));
vi.mock('@forge/api', async (orig) => {
  const real: any = await orig();
  const answer = (status: number, body: unknown, bytes?: Uint8Array) => ({ ok: status < 300, status, json: async () => body, text: async () => JSON.stringify(body), arrayBuffer: async () => (bytes ?? new Uint8Array()).slice().buffer, headers: { get: () => 'image/png' } });
  const requestJira = async (r: any, init: any = {}) => {
    const path = String(r.value_ ?? r.value ?? r);
    calls.push({ method: init.method ?? 'GET', path });
    if (/\/rest\/servicedeskapi\/request\/[A-Z]+-\d+$/.test(path)) return answer(200, { requestTypeId: '12' });
    if (path.startsWith('/rest/servicedeskapi/servicedesk') && path.includes('/requesttype')) return answer(200, { values: [{ id: '12', name: 'Open a business account' }] });
    if (path.startsWith('/rest/servicedeskapi/servicedesk')) return answer(200, { values: [{ id: '1', projectKey: 'HM' }] });
    if (path.includes('/properties/')) return state.stored ? answer(200, { value: state.stored }) : answer(404, {});
    if (/\/issue\/[A-Z]+-\d+\?fields=/.test(path)) return answer(200, { key: 'HM-2', id: '1', fields: { summary: 'Open an account', project: { key: 'HM' }, labels: [], created: '2026-12-01T00:00:00Z', reporter: { accountId: 'cust-1' }, attachment: [{ id: '5', filename: 'IMG_2041.jpg', size: 10, mimeType: 'image/jpeg', created: '2026-12-01T00:00:00Z' }, { id: '6', filename: 'letter.docx', size: 10, mimeType: 'x', created: '2026-12-01T00:00:00Z' }] } });
    if (path.includes('/attachment/thumbnail/')) return state.thumbStatus === 200 ? answer(200, {}, new Uint8Array([1, 2, 3])) : answer(state.thumbStatus, {});
    if (path.includes('/mypermissions')) return answer(200, { permissions: { ADMINISTER: { havePermission: true }, ADMINISTER_PROJECTS: { havePermission: true }, BROWSE_PROJECTS: { havePermission: true } } });
    return answer(404, {});
  };
  const client = { requestJira, requestTeamworkGraph: async () => answer(200, { data: {} }) };
  return { ...real, default: { asUser: () => client, asApp: () => client } };
});

import { checkReword, type RequestReport } from '@cg/engine-in-good-order';
import { handler } from '../src/resolvers';
import { portalView } from '../src/portal';
import { fitProperty, type StoredReport } from '../src/service';
import { proposeSlots } from '../src/actions';
import { getSlots } from '../src/store';
import { PortalList, countLine } from '../static/ui/src/Portal';
import { kindLabel } from '../static/ui/src/Panel';

const call = (functionKey: string, payload: object = {}, extension: object = { issue: { key: 'HM-2' } }) =>
  handler({ call: { functionKey, payload }, context: { extension } } as any, { principal: { accountId: 'agent-1' } } as any) as Promise<any>;
const file = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const slotRow = (slotName: string, status: string, reasons: string[] = []) => ({ slotId: slotName, slotName, required: true, status, file: `${slotName}.pdf`, reasons });

beforeEach(() => { mem.clear(); calls.length = 0; state.stored = null; state.thumbStatus = 200; });

describe('a document that could not be checked', () => {
  it('is not asked for again from the customer, with no reason', async () => {
    state.stored = { testedAt: '2026-12-01T00:00:00Z', report: { slots: [slotRow('Bank letter', 'cannot', ['This file is too large to check here']), slotRow('Photo ID', 'pass')], files: [], unsorted: [], notTested: 0 } };
    const v = await portalView('HM-2');
    expect(v.slots[0]).toMatchObject({ status: 'check', why: 'Our team is checking this one' });
    expect(countLine(v.slots as any)).toBe('1 of 2 can be used. Our team is checking 1.');
    expect(renderToStaticMarkup(createElement(PortalList, { v }))).toContain('Our team is checking this one');
    expect(v.allIn).toBe(false);
  });
});

describe('the box beside a file names its kind', () => {
  it.each([['a.pdf', 'PDF'], ['IMG_2041.JPG', 'PHOTO'], ['b.png', 'PHOTO'], ['c.heic', 'HEIC'], ['letter.docx', 'DOCX'], ['noending', 'FILE']])('%s is %s', (name, label) => expect(kindLabel(name)).toBe(label));
  it('shows a small picture of the file where Jira has one', async () => {
    const t = await call('thumbnails');
    expect(t.thumbs['IMG_2041.jpg']).toBe('data:image/png;base64,AQID');
    expect(t.thumbs['letter.docx']).toBeUndefined();
    expect(file('static/ui/src/Panel.tsx')).toContain("invoke('thumbnails')");
  });
  it('and none when Jira has none', async () => {
    state.thumbStatus = 404;
    expect((await call('thumbnails')).thumbs).toEqual({});
  });
});

describe('a reworded message may not add a reason, in any of the five languages', () => {
  const fail = { name: 'bank-letter.pdf', verdict: 'fail', sha256: 'x', kind: 'pdf', bytes: 1, infos: [], results: [], failures: [{ id: 'T4', status: 'fail', reason: 'Page 2 is blank', page: 2 }] };
  const report = { slots: [{ slotId: 's', slotName: 'Bank letter', required: true, status: 'fail', file: 'bank-letter.pdf', reasons: ['Page 2 is blank'], failures: fail.failures }], files: [fail], unsorted: [], notTested: 0 } as unknown as RequestReport;
  const ok = {
    es: 'Hola. bank-letter.pdf: la página 2 está vacía. Gracias.',
    fr: 'Bonjour. bank-letter.pdf : la page 2 est vide. Merci.',
    de: 'Hallo. bank-letter.pdf: Seite 2 ist leer. Danke.',
    pt: 'Olá. bank-letter.pdf: a página 2 está vazia. Obrigado.',
  };
  it.each(Object.entries(ok))('%s: the true reason passes', (_, text) => expect(checkReword(text, report)).toEqual({ ok: true }));
  it.each([
    ['copy', 'bank-letter.pdf: Seite 2 ist leer, und es ist dieselbe Datei.'],
    ['copy', 'bank-letter.pdf : la page 2 est vide et c\'est le même fichier.'],
    ['small', 'bank-letter.pdf: la página 2 está vacía y es demasiado pequeña.'],
    ['small', 'bank-letter.pdf: Seite 2 ist leer und das Bild ist zu klein.'],
    ['open', 'bank-letter.pdf : la page 2 est vide et le fichier ne s\'ouvre pas.'],
    ['open', 'bank-letter.pdf: a página 2 está vazia e o arquivo está danificado.'],
    ['pages', 'bank-letter.pdf: la página 2 está vacía y faltan páginas.'],
    ['kind', 'bank-letter.pdf : la page 2 est vide, mauvais format.'],
    ['missing', 'bank-letter.pdf: Seite 2 ist leer und etwas fehlt noch.'],
    ['missing', 'bank-letter.pdf: a página 2 está vazia e ainda não recebemos o resto.'],
  ])('refuses an added "%s": %s', (category, text) => {
    const r = checkReword(text, report);
    expect(r.ok).toBe(false);
    expect((r as any).reasons.join(' ')).toContain(`(${category})`);
  });
});

describe('a proposed list can be for one request type', () => {
  const list = JSON.stringify([{ name: 'Proof of trading address', required: true, kinds: ['pdf'] }]);
  it('the agent names it, and accepting saves it there only', async () => {
    const out = await proposeSlots({ projectKey: 'HM', requestType: 'Open a business account', slotsJson: list }, {});
    expect(out).toContain('for Open a business account in HM');
    const admin = await call('getAdmin', { projectKey: 'HM' });
    expect(admin.proposal).toMatchObject({ requestTypeId: '12', requestTypeName: 'Open a business account' });
    await call('acceptProposal', { projectKey: 'HM' });
    expect((await getSlots('HM', false, [], '12')).slots.map((s) => s.name)).toEqual(['Proof of trading address']);
    expect((await getSlots('HM', false, [], '99')).slots.map((s) => s.name)).not.toContain('Proof of trading address');
  });
  it('a type the project does not have is refused', async () => {
    expect(await proposeSlots({ projectKey: 'HM', requestType: 'Claims', slotsJson: list }, {})).toContain('There is no request type "Claims"');
  });
  it('is in the manifest, the skill and the admin screen', () => {
    expect(file('manifest.yml')).toMatch(/requestType:\n\s+title:/);
    expect(file('skills/set-up-a-document-list/SKILL.md')).toContain('`requestType`');
    expect(file('static/ui/src/Admin.tsx')).toContain('data.proposal.requestTypeName');
  });
});

describe('a very long result still fits in one property', () => {
  const reason = (i: number) => `Page ${i} is blank, and the scan of it holds no marks that a person could read`;
  const stored: StoredReport = {
    testedAt: '2026-12-01T00:00:00Z', ms: 1, attachmentIds: Array.from({ length: 20 }, (_, i) => String(i)),
    seenBefore: [],
    report: {
      slots: Array.from({ length: 6 }, (_, i) => ({ slotId: `s${i}`, slotName: `Document ${i}`, required: true, status: 'fail', file: `scan-${i}.pdf`, reasons: Array.from({ length: 30 }, (_, p) => reason(p)) })),
      files: Array.from({ length: 20 }, (_, f) => ({ name: `scan-${f}.pdf`, verdict: 'fail', sha256: `${f}`.repeat(32), kind: 'pdf', bytes: 5, infos: ['Saved again 40 days after it was made'], results: Array.from({ length: 40 }, (_, p) => ({ id: 'T4', status: 'fail', reason: reason(p), page: p })), failures: Array.from({ length: 40 }, (_, p) => ({ id: 'T4', status: 'fail', reason: reason(p), page: p })) })),
      unsorted: [], notTested: 0,
    } as unknown as RequestReport,
  };
  it('under Jira\'s 32768 bytes, keeping every file\'s name, mark and verdict', () => {
    const out = fitProperty(structuredClone(stored));
    expect(Buffer.byteLength(JSON.stringify(out))).toBeLessThanOrEqual(30000);
    expect(out.report.files.map((f) => [f.name, f.verdict, f.sha256.length > 0])).toEqual(stored.report.files.map((f) => [f.name, f.verdict, true]));
    expect(out.report.files[0].failures.length).toBeGreaterThan(0);
    expect(out.report.slots[0].reasons.length).toBeGreaterThan(0);
  });
  it('a short result is left as it is', () => {
    const small = structuredClone(stored);
    small.report.files = small.report.files.slice(0, 1).map((f) => ({ ...f, results: f.results.slice(0, 2), failures: f.failures.slice(0, 2) }));
    small.report.slots = small.report.slots.slice(0, 1).map((s) => ({ ...s, reasons: s.reasons.slice(0, 2) }));
    expect(fitProperty(structuredClone(small))).toEqual(small);
  });
});

describe('the screens', () => {
  it('keep the meter off the request panel', () => {
    expect(file('static/ui/src/Panel.tsx')).not.toContain('GB seconds');
    expect(file('static/ui/src/Admin.tsx')).not.toContain('GB seconds');
    expect(file('static/ui/src/Admin.tsx')).toContain('files checked');
  });
  it('send only an admin to the app\'s own settings page', () => {
    const home = file('static/ui/src/Home.tsx');
    expect(home).not.toContain("router.navigate('/jira/settings/apps')");
    expect(file('static/ui/src/copy.ts')).toContain('A Jira admin sets the document list');
    expect(home).toContain('c.homeAdminOnly');
  });
  it('name the columns of the list editor', () => {
    const admin = file('static/ui/src/Admin.tsx');
    for (const head of ['Document', 'Required', 'May be', 'Least pages', 'Words in the file']) expect(admin).toContain(`<span>${head}</span>`);
  });
});

describe('the write up agrees with the code', () => {
  const text = () => readFileSync(new URL('../../../docs/submission/in-good-order/devpost.md', import.meta.url), 'utf8');
  it('promises the workflow rule button only because the panel ships it, and says newest', () => {
    expect(text()).toContain('Add the workflow rule');
    expect(readFileSync(new URL('../static/ui/src/Panel.tsx', import.meta.url), 'utf8')).toContain('Add the workflow rule');
    expect(text()).not.toContain('50 oldest');
    expect(text()).toContain('50 newest');
    expect(file('src/jira.ts')).not.toContain('other requests in this project, oldest first');
  });
});
