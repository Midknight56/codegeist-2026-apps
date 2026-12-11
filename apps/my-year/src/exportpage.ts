import type { Draft, Section } from '@cg/engine-my-year';
import { confluence, route } from './jira';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** A proof mark as a link on the same site, so a reader can open what stands behind the line. */
const linked = (escaped: string) =>
  escaped.replace(/\[([^\]]+)\]/g, (whole, inside: string) => {
    const parts = inside.split(',').map((raw) => {
      const t = raw.trim();
      const page = t.match(/^pages?\s+(\d+)$/i);
      if (page) return `<a href="/wiki/pages/viewpage.action?pageId=${page[1]}">page ${page[1]}</a>`;
      if (!/^[A-Za-z][A-Za-z0-9_]*-\d+$/.test(t)) return t;
      const key = t.toUpperCase();
      return `<a href="/browse/${key}">${key}</a>`;
    });
    return `[${parts.join(', ')}]`;
  });

/** The draft as the body of a Confluence page (storage format). Text is escaped; nothing the person wrote can become markup. */
export function pageBody(template: Section[], draft: Draft): string {
  return template
    .map((s) => {
      const text = (draft.sections[s.id] ?? '').trim();
      const paras = text ? text.split(/\n+/).map((p) => `<p>${linked(esc(p))}</p>`).join('') : '<p><em>Nothing written.</em></p>';
      return `<h2>${esc(s.title)}</h2>${paras}`;
    })
    .join('');
}

/** The spaces the person may see, team spaces first and their own personal space last. None when the site has no Confluence. */
export async function listSpaces(): Promise<{ key: string; name: string }[]> {
  try {
    const res = await confluence(route`/wiki/api/v2/spaces?limit=100&status=current`);
    if (!res.ok) return [];
    const found = (((await res.json()) as any).results ?? []) as { key: string; name: string; type?: string }[];
    return [...found].sort((a, b) => Number(a.type === 'personal') - Number(b.type === 'personal')).map((s) => ({ key: s.key, name: s.name }));
  } catch {
    return [];
  }
}

/** Creates a page as the person. The space key is theirs to name; Confluence refuses a space they may not write to. */
export async function exportToPage(spaceKey: string, title: string, template: Section[], draft: Draft): Promise<{ title: string; url: string | null }> {
  if (!/^[~A-Za-z0-9_-]{1,255}$/.test(spaceKey)) throw new Error('Give the key of a space, such as ~123abc or TEAM');
  const name = (title || `My review ${new Date().getUTCFullYear()}`).slice(0, 200);
  const sp = await confluence(route`/wiki/api/v2/spaces?keys=${spaceKey}`);
  if (!sp.ok) throw new Error(sp.status === 404 || sp.status === 401 ? 'No Confluence on this site: copy the text instead' : `Could not read the space: HTTP ${sp.status}`);
  const spaceId = ((await sp.json()) as any).results?.[0]?.id;
  if (!spaceId) throw new Error(`There is no space with the key ${spaceKey}, or you may not see it`);
  const res = await confluence(route`/wiki/api/v2/pages`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ spaceId, status: 'current', title: name, body: { representation: 'storage', value: pageBody(template, draft) } }),
  });
  if (!res.ok) throw new Error(res.status === 403 ? 'You may not write to that space' : `Could not make the page: HTTP ${res.status}`);
  const j: any = await res.json();
  return { title: j.title ?? name, url: j._links?.webui ? String(j._links.webui) : null };
}
