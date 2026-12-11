// Puts the "Upstream fix" field on the screens of the starter project, so its work items show the field without an
// administrator changing anything. Only screens that belong to the starter project: the project's screen scheme must be
// used by no other project, and each screen's name must start with the project key, as Jira names the screens it makes
// for a new project ("OFDS: Kanban Default Issue Screen"). Any other screen is left as it is and named in `skipped`.
export interface ScreenPorts {
  schemeOf(projectId: string): Promise<{ id: string; name: string; projectIds: string[] } | null>;
  screenSchemeIds(issueTypeScreenSchemeId: string): Promise<string[]>;
  screensOf(screenSchemeId: string): Promise<Record<string, number>>;
  screenName(screenId: string): Promise<string>;
  firstTab(screenId: string): Promise<string | null>;
  fieldsOn(screenId: string, tabId: string): Promise<string[]>;
  addField(screenId: string, tabId: string, fieldId: string): Promise<void>;
}

export async function placeField(p: ScreenPorts, o: { projectId: string; key: string; fieldId: string }): Promise<{ placed: string[]; skipped: string[] }> {
  const placed: string[] = [];
  const skipped: string[] = [];
  const scheme = await p.schemeOf(o.projectId);
  if (!scheme) return { placed, skipped: ['no screen scheme found for the project'] };
  if (scheme.projectIds.some((id) => id !== o.projectId)) return { placed, skipped: [`${scheme.name} is used by other projects`] };
  const ids = new Set<string>();
  for (const ss of await p.screenSchemeIds(scheme.id)) for (const id of Object.values(await p.screensOf(ss))) ids.add(String(id));
  for (const id of ids) {
    const name = await p.screenName(id);
    if (!name.startsWith(`${o.key}: `)) { skipped.push(name || `screen ${id}`); continue; }
    const tab = await p.firstTab(id);
    if (!tab) { skipped.push(`${name} has no tab`); continue; }
    if ((await p.fieldsOn(id, tab)).includes(o.fieldId)) continue;
    await p.addField(id, tab, o.fieldId);
    placed.push(id);
  }
  return { placed, skipped };
}

// Any project, by a Jira administrator from Settings. First every screen of the project's scheme is listed, with the
// screens that already show the field and the number of other projects that use the same screens (they will show the
// field too). Then the field is added only to the screens that were listed; if the list changed since, nothing is added.
export interface ScreenRow { id: string; name: string; has: boolean }

async function rowsOf(p: ScreenPorts, o: { projectId: string; fieldId: string }): Promise<{ rows: (ScreenRow & { tab: string | null })[]; otherProjects: number }> {
  const scheme = await p.schemeOf(o.projectId);
  if (!scheme) return { rows: [], otherProjects: 0 };
  const ids = new Set<string>();
  for (const ss of await p.screenSchemeIds(scheme.id)) for (const id of Object.values(await p.screensOf(ss))) ids.add(String(id));
  const rows: (ScreenRow & { tab: string | null })[] = [];
  for (const id of ids) {
    const tab = await p.firstTab(id);
    rows.push({ id, name: (await p.screenName(id)) || `Screen ${id}`, tab, has: tab ? (await p.fieldsOn(id, tab)).includes(o.fieldId) : false });
  }
  return { rows, otherProjects: scheme.projectIds.filter((id) => id !== o.projectId).length };
}

export async function screensFor(p: ScreenPorts, o: { projectId: string; fieldId: string }): Promise<{ screens: ScreenRow[]; otherProjects: number }> {
  const { rows, otherProjects } = await rowsOf(p, o);
  return { screens: rows.map(({ id, name, has }) => ({ id, name, has })), otherProjects };
}

export async function addToScreens(p: ScreenPorts, o: { projectId: string; fieldId: string; shown: string[] }): Promise<{ placed: string[] }> {
  const { rows } = await rowsOf(p, o);
  const now = rows.map((r) => r.id).sort().join(',');
  if (now !== [...o.shown].sort().join(',')) throw new Error('The project\'s screens changed since you looked, so nothing was added. Check again.');
  const placed: string[] = [];
  for (const r of rows) {
    if (r.has || !r.tab) continue;
    await p.addField(r.id, r.tab, o.fieldId);
    placed.push(r.id);
  }
  return { placed };
}

/**
 * Rule 33: what the panel tells an admin about "Upstream fix" on this work item's project; null says nothing. A person
 * who is not an admin cannot change screens, so is never told, and nothing is read for them. A team-managed project
 * has no shared screens.
 */
export async function fieldHint(p: ScreenPorts, o: { admin: boolean; teamManaged: boolean; projectId: string; key: string; fieldId: string }): Promise<{ projectKey: string; missing: number; screens: number } | null> {
  if (!o.admin || o.teamManaged) return null;
  const { screens } = await screensFor(p, o);
  const missing = screens.filter((x) => !x.has).length;
  return missing ? { projectKey: o.key, missing, screens: screens.length } : null;
}
