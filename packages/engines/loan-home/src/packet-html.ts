// The return packet as one web page with its pictures, to keep, print or attach to a work item. No script in it.
import { alignment } from './align';
import { drawingSvg } from './drawings';
import { inReturnPicture } from './edit';
import { returnPacket, travellingReport } from './packet';
import { alignOf, viewOf, viewsOf } from './views';
import type { Loan, LoanObject, Picture } from './types';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const dot = (x: number, y: number, label: string, tone: string) => `<span class="mk ${tone}" style="left:${(x * 100).toFixed(2)}%;top:${(y * 100).toFixed(2)}%">${esc(label)}</span>`;

function picture(p: Picture, photos: Record<string, string>, marks: string, caption: string): string {
  const inside = photos[p.id] ? `<img alt="${esc(caption)}" src="${esc(photos[p.id])}">` : p.drawing ? drawingSvg(p.drawing) : '<p class="none">No picture</p>';
  return `<figure><div class="pic">${inside}${marks}</div><figcaption>${esc(caption)}</figcaption></figure>`;
}

/** The pictures of one view that shows a change or a new mark. */
function pair(o: LoanObject, view: string, photos: Record<string, string>): string {
  const dep = o.pictures.find((p) => p.role === 'departure' && viewOf(p) === view);
  const ret = o.pictures.find((p) => p.role === 'return' && viewOf(p) === view);
  if (!dep || !ret) return '';
  const changed = (id: string) => o.returnCheck?.entries[id]?.state === 'changed';
  const old = o.marks.map((m, i) => ({ m, label: String(i + 1) })).filter((x) => x.m.pictureId === dep.id);
  const fresh = (o.returnCheck?.newMarks ?? []).map((m, i) => ({ m, label: `N${i + 1}` })).filter((x) => x.m.pictureId === ret.id);
  if (!fresh.length && !old.some((x) => changed(x.m.id))) return '';
  const al = alignOf(o, view);
  const lined = al ? alignment(al.departure, al.back, ret.height / ret.width, dep.height / dep.width) : null;
  const onReturn = (p: { x: number; y: number }) => (lined ? inReturnPicture(p, lined, ret.height / ret.width, dep.height / dep.width) : p);
  return `<h3>${esc(`${o.number}. ${o.description}`)}${view === 'Front' ? '' : `, ${esc(view)}`}</h3><div class="two">${
    picture(dep, photos, old.map((x) => dot(x.m.x, x.m.y, x.label, changed(x.m.id) ? 'changed' : 'old')).join(''), 'At departure')
  }${
    picture(ret, photos, old.filter((x) => changed(x.m.id)).map((x) => { const at = onReturn(x.m); return dot(at.x, at.y, x.label, 'changed'); }).join('') + fresh.map((x) => dot(x.m.x, x.m.y, x.label, 'new')).join(''), 'At return: changed and new marks')
  }</div>`;
}

const page = (title: string, body: string) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${esc(title)}</title><style>
body{font:14px/1.5 Georgia,serif;color:#1f3a2e;max-width:900px;margin:24px auto;padding:0 16px}h1{font-size:22px}h2{font-size:16px;border-bottom:1px solid #b08d57}
.two{display:flex;gap:12px}figure{flex:1;margin:0 0 16px}.pic{position:relative;border:2px solid #b08d57}.pic img,.pic svg{display:block;width:100%;height:auto}
.mk{position:absolute;width:22px;height:22px;margin:-11px 0 0 -11px;border-radius:50%;border:2px solid #1f3a2e;background:#f3ead3;text-align:center;font:700 11px/22px sans-serif}
.mk.changed{background:#f2c46d}.mk.new{background:#9c2a1a;color:#fff;border-color:#9c2a1a}.none{padding:40px;text-align:center}
@media print{body{margin:0}figure{break-inside:avoid}}
</style></head><body><h1>${esc(title)}</h1>${body}</body></html>`;

/** The travelling report as one page to print: each side of the object with its numbered marks, then the words. */
export function travellingHtml(loan: Loan, number: string, photos: Record<string, string>): string {
  const report = travellingReport(loan, number);
  const o = loan.objects.find((x) => x.number === number)!;
  const pictures = viewsOf(o).map((v) => {
    const dep = o.pictures.find((p) => p.role === 'departure' && viewOf(p) === v);
    if (!dep) return '';
    const marks = o.marks.map((m, i) => ({ m, label: String(i + 1) })).filter((x) => x.m.pictureId === dep.id);
    return picture(dep, photos, marks.map((x) => dot(x.m.x, x.m.y, x.label, 'old')).join(''), `${v}: ${marks.map((x) => `${x.label} ${x.m.kind}, ${x.m.sizeMm} mm`).join('; ') || 'no marks'}`);
  }).join('');
  const words = report.sections.map((s) => `<h2>${esc(s.heading)}</h2>${s.lines.map((l) => `<p>${esc(l)}</p>`).join('')}`).join('');
  return page(report.title, `${pictures}${words}`);
}

/** `photos` are the person's own pictures by id, as data addresses. */
export function packetHtml(loan: Loan, photos: Record<string, string>, summary?: string | null): string {
  const packet = returnPacket(loan, summary);
  const pictures = loan.objects.map((o) => viewsOf(o).map((v) => pair(o, v, photos)).join('')).join('');
  const words = packet.sections.map((s) => `<h2>${esc(s.heading)}</h2>${s.lines.map((l) => `<p>${esc(l)}</p>`).join('')}`).join('');
  return page(packet.title, `${pictures}${words}`);
}
