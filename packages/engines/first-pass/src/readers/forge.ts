import { parse } from 'yaml';

export interface ForgeFacts {
  kind: 'forge';
  appName?: string;
  scopes: string[];
  actions: { key: string; name: string; verb?: string; function?: string }[];
  runtime?: string;
  /** app.rovo has a tag of 8 characters or fewer and a description */
  hasRovoMeta: boolean;
  rovoTag?: string;
  hasRovoModules: boolean; // skill or mcp present
  licensingOn: boolean;
  remotes: string[];
  notRead: string[];
}

const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

export function readForgeManifest(text: string): ForgeFacts {
  const notRead: string[] = [];
  let doc: any;
  try {
    doc = parse(text);
  } catch (e) {
    throw new Error(`manifest.yml does not parse: ${(e as Error).message}`);
  }
  if (!doc || typeof doc !== 'object') throw new Error('manifest.yml is empty');
  const mods = doc.modules ?? {};
  const actions = [...arr(mods.action), ...arr(mods['rovo:action'])].map((a: any) => ({
    key: String(a?.key ?? ''), name: String(a?.name ?? a?.key ?? ''), verb: a?.actionVerb ? String(a.actionVerb) : undefined, function: a?.function,
  }));
  if (!doc.permissions) notRead.push('permissions (none declared)');
  return {
    kind: 'forge',
    appName: doc.app?.name ? String(doc.app.name) : undefined,
    scopes: arr(doc.permissions?.scopes).map(String),
    actions,
    runtime: doc.app?.runtime?.name ? String(doc.app.runtime.name) : undefined,
    hasRovoMeta: typeof doc.app?.rovo?.tag === 'string' && doc.app.rovo.tag.trim() !== '' && doc.app.rovo.tag.length <= 8 && typeof doc.app?.rovo?.description === 'string' && doc.app.rovo.description.trim() !== '',
    rovoTag: typeof doc.app?.rovo?.tag === 'string' ? doc.app.rovo.tag : undefined,
    hasRovoModules: arr(mods['rovo:skill']).length > 0 || arr(mods['rovo:mcp']).length > 0,
    licensingOn: !!doc.app?.licensing?.enabled,
    remotes: arr(doc.remotes).map((r: any) => String(r?.key ?? r)),
    notRead,
  };
}
