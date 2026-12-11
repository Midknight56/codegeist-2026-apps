// The "Upstream fix" field on the starter project's own screens, and never on a screen another project uses.
import { describe, expect, it } from 'vitest';
import { placeField, screensFor, addToScreens, fieldHint, type ScreenPorts } from '../server/screens';

type Screen = { name: string; tab: string; fields: string[] };
function site(o: { projectIds?: string[]; screens?: Record<string, Screen> } = {}) {
  const screens: Record<string, Screen> = o.screens ?? {
    '11': { name: 'OFDS: Kanban Default Issue Screen', tab: '101', fields: ['summary'] },
    '12': { name: 'OFDS: Kanban Bug Screen', tab: '102', fields: ['summary'] },
  };
  const added: string[] = [];
  const p: ScreenPorts = {
    schemeOf: async () => ({ id: '7', name: 'OFDS: Kanban Issue Type Screen Scheme', projectIds: o.projectIds ?? ['10050'] }),
    screenSchemeIds: async () => ['21', '22'],
    screensOf: async (id) => (id === '21' ? { default: 11 } : { default: 12, view: 12 }),
    screenName: async (id) => screens[String(id)]?.name ?? '',
    firstTab: async (id) => screens[String(id)]?.tab ?? null,
    fieldsOn: async (id) => screens[String(id)]?.fields ?? [],
    addField: async (id, _tab, f) => { screens[String(id)].fields.push(f); added.push(`${id}:${f}`); },
  };
  return { p, added, screens };
}
const ask = { projectId: '10050', key: 'OFDS', fieldId: 'customfield_10841' };

describe('the field on the starter project screens', () => {
  it('adds the field to each screen of the project once', async () => {
    const s = site();
    const r = await placeField(s.p, ask);
    expect(s.added).toEqual(['11:customfield_10841', '12:customfield_10841']);
    expect(r.placed).toEqual(['11', '12']);
  });
  it('a second run adds nothing', async () => {
    const s = site();
    await placeField(s.p, ask);
    const again = await placeField(s.p, ask);
    expect(again.placed).toEqual([]);
    expect(s.added).toHaveLength(2);
  });
  it('a scheme that another project also uses is not touched', async () => {
    const s = site({ projectIds: ['10050', '10001'] });
    const r = await placeField(s.p, ask);
    expect(s.added).toEqual([]);
    expect(r.skipped.join(' ')).toMatch(/other projects/);
  });
  it('a screen not named for the starter project is not touched', async () => {
    const s = site({ screens: { '11': { name: 'Default Screen', tab: '1', fields: [] }, '12': { name: 'OFDS: Kanban Bug Screen', tab: '2', fields: [] } } });
    const r = await placeField(s.p, ask);
    expect(s.added).toEqual(['12:customfield_10841']);
    expect(r.skipped.join(' ')).toMatch(/Default Screen/);
  });
});

// Any project, by an administrator, in one click from Settings: first the list of screens, then the add.
describe('the field on any project, from Settings (rule 28)', () => {
  const kan = { projectId: '10050', fieldId: 'customfield_10841' };
  it('lists every screen of the project, which already show the field, and how many other projects share them', async () => {
    const s = site({ projectIds: ['10050', '10001', '10002'], screens: { '11': { name: 'KAN: Scrum Default Issue Screen', tab: '101', fields: ['summary', 'customfield_10841'] }, '12': { name: 'Default Screen', tab: '102', fields: ['summary'] } } });
    const r = await screensFor(s.p, kan);
    expect(r.screens).toEqual([{ id: '11', name: 'KAN: Scrum Default Issue Screen', has: true }, { id: '12', name: 'Default Screen', has: false }]);
    expect(r.otherProjects).toBe(2);
    expect(s.added).toEqual([]);
  });
  it('adds the field only to the screens the administrator was shown, once each', async () => {
    const s = site({ projectIds: ['10050', '10001'] });
    const shown = (await screensFor(s.p, kan)).screens.map((x) => x.id);
    const r = await addToScreens(s.p, { ...kan, shown });
    expect(r.placed).toEqual(['11', '12']);
    expect((await addToScreens(s.p, { ...kan, shown })).placed).toEqual([]);
    expect(s.added).toHaveLength(2);
  });
  it('adds nothing when the screens changed since the administrator looked', async () => {
    const s = site();
    await expect(addToScreens(s.p, { ...kan, shown: ['11'] })).rejects.toThrow(/screens changed since you looked/);
    expect(s.added).toEqual([]);
  });
});

describe('rule 33: the panel tells an admin when the field is missing from the project', () => {
  it('an admin on a project with the field missing from 2 of 2 screens is told so', async () => {
    const { p } = site();
    expect(await fieldHint(p, { ...ask, admin: true, teamManaged: false })).toEqual({ projectKey: 'OFDS', missing: 2, screens: 2 });
  });
  it('once the field is on every screen, nothing is said', async () => {
    const { p } = site();
    await addToScreens(p, { ...ask, shown: ['11', '12'] });
    expect(await fieldHint(p, { ...ask, admin: true, teamManaged: false })).toBeNull();
  });
  it('a person who is not an admin is never told, and no screen is read for them', async () => {
    const { p } = site();
    let reads = 0;
    const counted: ScreenPorts = { ...p, schemeOf: async (id) => { reads++; return p.schemeOf(id); } };
    expect(await fieldHint(counted, { ...ask, admin: false, teamManaged: false })).toBeNull();
    expect(reads).toBe(0);
  });
  it('a team-managed project is left alone', async () => {
    const { p } = site();
    expect(await fieldHint(p, { ...ask, admin: true, teamManaged: true })).toBeNull();
  });
});
