// Reads the public US mortgage application totals for one year from the CFPB data browser and prints how many applications
// ended as "file closed for incompleteness" (action_taken 5). Run: node packages/engines/in-good-order/bench/hmda-incomplete.mjs 2024
const year = process.argv[2] ?? '2024';
const names = { 1: 'loan originated', 2: 'approved, not accepted', 3: 'denied', 4: 'withdrawn by applicant', 5: 'file closed for incompleteness' };
const counts = {};
for (const a of Object.keys(names)) {
  const r = await fetch(`https://ffiec.cfpb.gov/v2/data-browser-api/view/nationwide/aggregations?years=${year}&actions_taken=${a}`);
  if (!r.ok) throw new Error(`HTTP ${r.status} for action ${a}`);
  counts[a] = (await r.json()).aggregations[0].count;
}
const total = Object.values(counts).reduce((x, y) => x + y, 0);
for (const a of Object.keys(names)) console.log(String(a), names[a].padEnd(32), String(counts[a]).padStart(10), ((100 * counts[a]) / total).toFixed(2) + '%');
console.log('applications (actions 1 to 5)'.padEnd(34), String(total).padStart(10));
