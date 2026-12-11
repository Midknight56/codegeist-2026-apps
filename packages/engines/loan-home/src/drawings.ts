import type { Drawing } from './types';

/** The shapes the app can draw for itself. Simple drawings, made by the app, with no outside picture. */
export const SHAPES = ['vase', 'plate', 'frame', 'bowl', 'jug', 'figure', 'bottle', 'box'] as const;

const BODY: Record<string, (fill: string, line: string) => string> = {
  vase: (f, l) => `<path d="M170 60 C170 80 120 100 120 170 C120 230 150 250 200 250 C250 250 280 230 280 170 C280 100 230 80 230 60 Z" fill="${f}" stroke="${l}" stroke-width="4"/><ellipse cx="200" cy="60" rx="30" ry="9" fill="none" stroke="${l}" stroke-width="4"/>`,
  plate: (f, l) => `<ellipse cx="200" cy="150" rx="150" ry="95" fill="${f}" stroke="${l}" stroke-width="4"/><ellipse cx="200" cy="150" rx="105" ry="62" fill="none" stroke="${l}" stroke-width="3"/>`,
  frame: (f, l) => `<rect x="70" y="40" width="260" height="220" fill="${f}" stroke="${l}" stroke-width="10"/><rect x="100" y="70" width="200" height="160" fill="none" stroke="${l}" stroke-width="3"/><path d="M100 215 L170 140 L215 185 L255 120 L300 215 Z" fill="${l}" opacity=".25"/>`,
  bowl: (f, l) => `<path d="M60 110 C70 220 130 250 200 250 C270 250 330 220 340 110 Z" fill="${f}" stroke="${l}" stroke-width="4"/><ellipse cx="200" cy="110" rx="140" ry="22" fill="none" stroke="${l}" stroke-width="4"/>`,
  jug: (f, l) => `<path d="M130 70 L270 70 C285 150 285 230 250 250 L150 250 C115 230 115 150 130 70 Z" fill="${f}" stroke="${l}" stroke-width="4"/><path d="M270 100 C330 100 330 190 265 195" fill="none" stroke="${l}" stroke-width="10"/>`,
  figure: (f, l) => `<circle cx="200" cy="70" r="30" fill="${f}" stroke="${l}" stroke-width="4"/><path d="M160 105 L240 105 L255 250 L145 250 Z" fill="${f}" stroke="${l}" stroke-width="4"/>`,
  bottle: (f, l) => `<path d="M185 30 L215 30 L215 90 C260 120 260 180 260 250 L140 250 C140 180 140 120 185 90 Z" fill="${f}" stroke="${l}" stroke-width="4"/>`,
  box: (f, l) => `<path d="M90 100 L290 100 L330 70 L130 70 Z" fill="${f}" stroke="${l}" stroke-width="4"/><rect x="90" y="100" width="200" height="150" fill="${f}" stroke="${l}" stroke-width="4"/><path d="M290 100 L330 70 L330 220 L290 250 Z" fill="${f}" stroke="${l}" stroke-width="4"/>`,
};

const FILLS = ['#c9d9e8', '#e8d9c9', '#bfdcc2', '#e6cfd9', '#d6d2e8', '#e8e3c1'];

/** Where each drawing has a surface, as boxes of [left, top, right, bottom] on the 400 by 300 picture. */
export const SHAPE_AREAS: Record<string, [number, number, number, number][]> = {
  vase: [[170, 62, 230, 100], [130, 105, 270, 235]],
  plate: [[90, 90, 310, 210]],
  frame: [[70, 40, 330, 260]],
  bowl: [[85, 115, 315, 205], [140, 200, 260, 245]],
  jug: [[135, 75, 265, 245]],
  figure: [[175, 45, 225, 95], [160, 108, 240, 245]],
  bottle: [[186, 32, 214, 100], [150, 130, 250, 248]],
  box: [[92, 102, 288, 248]],
};

const at = (p: { x: number; y: number }) => ({ x: Math.round(p.x * 400), y: Math.round(p.y * 300) });
const flaw = (p: { x: number; y: number }) => { const { x, y } = at(p); return `<path d="M${x - 7} ${y + 3} q5 -9 8 -2 t8 -4" fill="none" stroke="#6d6a63" stroke-width="2"/>`; };
const damage = (p: { x: number; y: number }) => { const { x, y } = at(p); return `<path d="M${x - 34} ${y - 24} L${x - 12} ${y - 15} L${x - 17} ${y - 3} L${x + 2} ${y} L${x + 14} ${y + 16} L${x + 36} ${y + 24}" fill="none" stroke="#7a2316" stroke-width="3.5" stroke-linejoin="round"/><path d="M${x + 10} ${y - 20} l22 6 l-12 17 z" fill="#f3efe4" stroke="#7a2316" stroke-width="2"/>`; };

/** An SVG picture of a simple object, 400 by 300. `tone` picks the colour. */
export function drawingSvg(d: Drawing): string {
  // a shape name such as "constructor" is a property of every object, not one of our shapes: only own properties count
  const shape = Object.prototype.hasOwnProperty.call(BODY, d.shape) ? d.shape : 'vase';
  const fill = FILLS[(d.tone ?? 0) % FILLS.length];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300" width="400" height="300"><rect width="400" height="300" fill="#f3efe4"/>${BODY[shape](fill, '#4a4a4a')}${(d.flaws ?? []).map(flaw).join('')}${(d.damage ?? []).map(damage).join('')}</svg>`;
}
