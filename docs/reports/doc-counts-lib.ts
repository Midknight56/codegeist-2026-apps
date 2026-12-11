// Counts that a write-up states and the code or the last test run can answer. Used by the doc-counts test of each app.
export const agentCounts = (manifest: string): { actions: number; skills: number } => {
  const start = manifest.indexOf('rovo:agent:');
  const block = manifest.slice(start, manifest.indexOf('\n  rovo:skill:', start) > 0 ? manifest.indexOf('\n  rovo:skill:', start) : undefined);
  const list = (name: string) => {
    const lines = block.split('\n');
    const i = lines.findIndex((l) => l.trim() === `${name}:`);
    if (i < 0) return 0;
    const indent = lines[i].search(/\S/);
    let n = 0;
    for (const l of lines.slice(i + 1)) { if (l.trim() && l.search(/\S/) <= indent) break; if (l.trim().startsWith('- ')) n++; }
    return n;
  };
  return { actions: list('actions'), skills: list('skills') };
};

/** Every "N actions and M skills", "N rules" and "N tests"/"N passed" of three or four digits that the text states. */
export const claimed = (text: string) => ({
  actionsAndSkills: [...text.matchAll(/(\d+) actions and (\d+) skills/g)].map((m) => [Number(m[1]), Number(m[2])] as const),
  rules: [...text.matchAll(/\b(\d+) rules\b/g)].map((m) => Number(m[1])),
  tests: [...text.matchAll(/\b(\d{3,4}) (?:tests|passed)\b/g)].map((m) => Number(m[1])),
  files: [...text.matchAll(/\bin (\d+) files\b/g)].map((m) => Number(m[1])),
});

/** The number the last test run wrote at the top of TEST-RUN.md. */
// passed and not passed together: the number of tests the run held, so a run that had one failing test still names the same total
export const lastRunPassed = (testRun: string): number => { const m = /: (\d+) passed, (\d+) not passed/.exec(testRun); return m ? Number(m[1]) + Number(m[2]) : NaN; };

/** The number of test files the last run wrote at the top of TEST-RUN.md ("in 30 files"). */
export const lastRunFiles = (testRun: string): number => Number(/ in (\d+) files/.exec(testRun)?.[1] ?? NaN);

/** Headings that appear more than once in a text, and whole paragraphs that appear twice. */
export const repeats = (text: string): string[] => {
  const seen = new Map<string, number>();
  for (const line of text.split('\n')) {
    const t = line.trim();
    if (/^#{1,4} /.test(t) || t.length > 80) seen.set(t, (seen.get(t) ?? 0) + 1);
  }
  return [...seen].filter(([, n]) => n > 1).map(([t]) => t.slice(0, 60));
};

/** The permissions (scopes) the manifest asks for. */
export const manifestScopes = (manifest: string): string[] => {
  const lines = manifest.split('\n');
  const i = lines.findIndex((l) => l.trim() === 'scopes:');
  if (i < 0) return [];
  const out: string[] = [];
  for (const l of lines.slice(i + 1)) { const m = /^\s+- ([a-z:._-]+)\s*$/.exec(l); if (m) out.push(m[1]); else if (l.trim() && !/^\s+-/.test(l)) break; }
  return out;
};
