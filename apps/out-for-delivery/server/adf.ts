// Jira's rich text (Atlassian Document Format) for the app's comments. No Forge import, so a test can read it.
import { BULLET } from '@cg/engine-out-for-delivery';

/**
 * A comment in Jira's rich text: one paragraph a line, the lines that start with the bullet as one list (the stops and
 * their dates), and the command after "Install: " as code, so it reads at a glance and copies whole.
 */
export function adf(text: string, mention: string | null) {
  const content: any[] = [];
  text.split('\n').filter(Boolean).forEach((line, n) => {
    const lead = n === 0 && mention ? [{ type: 'mention', attrs: { id: mention } }, { type: 'text', text: ' ' }] : [];
    if (line.startsWith(BULLET)) {
      const li = { type: 'listItem', content: [{ type: 'paragraph', content: linkify(line.slice(BULLET.length)) }] };
      const last = content[content.length - 1];
      if (last?.type === 'bulletList') last.content.push(li); else content.push({ type: 'bulletList', content: [li] });
      return;
    }
    const install = /^Install: (.+)$/.exec(line);
    content.push({ type: 'paragraph', content: [...lead, ...(install ? [{ type: 'text', text: 'Install: ' }, { type: 'text', text: install[1], marks: [{ type: 'code' }] }] : linkify(line))] });
  });
  return { type: 'doc', version: 1, content };
}
function linkify(line: string): any[] {
  const out: any[] = [];
  let at = 0;
  for (const m of line.matchAll(/https:\/\/[^\s)]+/g)) {
    if ((m.index ?? 0) > at) out.push({ type: 'text', text: line.slice(at, m.index) });
    out.push({ type: 'text', text: m[0], marks: [{ type: 'link', attrs: { href: m[0] } }] });
    at = (m.index ?? 0) + m[0].length;
  }
  if (at < line.length) out.push({ type: 'text', text: line.slice(at) });
  return out;
}
