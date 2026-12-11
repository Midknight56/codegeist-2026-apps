// Behaviour held here: screen.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const app = fs.readFileSync(path.join(__dirname, '..', 'static', 'desk', 'src', 'App.tsx'), 'utf8');
const part = (from: string, to: string) => app.slice(app.indexOf(from), to ? app.indexOf(to) : undefined);

describe('the screens', () => {
  it('saves outside the state updater and says when a save is refused', () => {
    const update = part('const update = useCallback', 'const table: CountTable');
    expect(update).not.toMatch(/setState\(\(cur\) => \{[\s\S]*call\('save'/);
    expect(update).toContain('setError(');
  });
  it('starts the owner lookup again for another cell', () => {
    expect(part('function CellPage(', 'function Signals(')).toMatch(/<Owners key=\{key\}/);
  });
  it('has no button that can never be pressed', () => {
    expect(app).not.toContain('<button disabled title=');
  });
  it('links work items and the tickets behind a cell', () => {
    expect(part('function CellPage(', 'function Signals(')).toContain('<WorkLink');
    expect(part('function CellPage(', 'function Signals(')).toContain('Open these tickets');
    expect(app.slice(app.indexOf('function Unsorted('), app.indexOf('async function openPath'))).toContain('<WorkLink');
  });
  it('shows the floor the team set, and keeps one reason for each result', () => {
    expect(part('function HeatMap(', 'function CellPage(')).not.toContain('{EVANS_2001.floor}');
    expect(part('function Signals(', 'function Unsorted(')).toMatch(/reasons\[key\]/);
  });
  it('keeps the filming switch off the first screen', () => {
    expect(part('Load the starter data</button>', '<nav className="tabs"')).not.toContain('Presentation view');
  });
});
