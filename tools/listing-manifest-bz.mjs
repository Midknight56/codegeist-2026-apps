// Makes the manifest of a Marketplace listing copy from the judges' manifest. Never edit a copy's manifest by hand.
// Every app: the app id (apps/<app>/listing.app-id). My Year also: no Confluence scope, and its manifest and skills speak of no wiki
// (its screens and server do the same through the build flag VITE_LISTING=1). A free listing works in one product:
// Atlassian lists an app that is compatible with more than one product only as a paid one.
// Usage from the repo root (writes apps/<app>/manifest.yml, and My Year's skills, in place; put them back with git checkout):
//   node tools/listing-manifest-bz.mjs <app>
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const APP_ID = /ari:cloud:ecosystem::app\/[0-9a-f-]{36}/;

/** Each sentence is replaced exactly where it stands; one that is gone from the judges' text stops the build, so none slips through. */
function words(text, swaps) {
  let out = text.replace(/\r\n/g, '\n');
  for (const [from, to] of swaps) {
    if (!out.includes(from)) throw new Error(`The listing copy expects this sentence and it is gone: ${from}`);
    out = out.replace(from, to);
  }
  return out;
}

/** My Year's skills, without the wiki. A skill with nothing to change is returned as it is. */
export function listingSkill(app, text) {
  let out = text.replace(/\r\n/g, '\n');
  if (app !== 'my-year') return out;
  for (const [from, to] of [
    ['in their work tracker and wiki,', 'in their work tracker,'],
    ['`page-written` for documents, ', ''],
    [', or `[page 81]` for a page', ''],
  ]) out = out.replace(from, to);
  return out;
}

export function listingManifest(app, manifest, appId) {
  const id = appId.trim();
  const judges = manifest.match(APP_ID)?.[0];
  if (!APP_ID.test(id) || !judges || id === judges) throw new Error(`${app}: the listing copy's app id is missing, wrong, or the judges' own`);
  let out = manifest.replace(judges, id);
  if (app === 'my-year') {
    // Its Confluence reach is three scopes and one page. The code says "no Confluence on this site" and counts Jira only.
    out = out.replace(/\r\n/g, '\n').replace(/^  confluence:globalPage:\n(?:    .*\n)+/m, '');
    out = out.replace(/^ *- (?:search:confluence|read:space:confluence|write:page:confluence)\r?\n/gm, '');
    out = words(out, [
      ['in their work tracker and wiki.', 'in their work tracker.'],
      ['logged, page-written, page-improved, review', 'logged, review'],
      ['helped with, wrote and reviewed', 'helped with and reviewed'],
    ]);
    if (/confluence:|:confluence|wiki|page-written|page-improved/i.test(out)) throw new Error(`${app}: a Confluence scope or module is still in the copy's manifest`);
  }
  if (app === 'made-by' || app === 'loan-home') {
    // Their page reads are Confluence only. The screens leave them out through the build flag VITE_LISTING=1.
    // Their graph reads sit behind the same hidden buttons, so those scopes go too: ask for nothing that is not used.
    out = out.replace(/^ *- (?:\S*confluence\S*|read:graph:\S+)\r?\n/gm, '');
    if (/confluence/i.test(out)) throw new Error(`${app}: a Confluence scope or word is still in the copy's manifest`);
  }
  return out;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const app = process.argv[2];
  if (!app) throw new Error('Name the app');
  const file = `apps/${app}/manifest.yml`;
  writeFileSync(file, listingManifest(app, readFileSync(file, 'utf8'), readFileSync(`apps/${app}/listing.app-id`, 'utf8')));
  if (app === 'my-year') {
    for (const d of readdirSync(`apps/${app}/skills`)) {
      const skill = `apps/${app}/skills/${d}/SKILL.md`;
      writeFileSync(skill, listingSkill(app, readFileSync(skill, 'utf8')));
    }
  }
  console.log(`${app}: manifest is now the listing copy's`);
}
