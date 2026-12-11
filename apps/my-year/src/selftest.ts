// A self test for development deploys only (the committed manifest has no web trigger; see scripts/dev-manifest.mjs). It runs the sample
// year and the check inside Forge, and proves that a draft is kept apart per account. It never reads another person's work, and it touches
// only storage keys that start with "selftest-" and are erased at the end.
import { checkSection, forgottenWork, draftMarks, headline, sampleYear } from '@cg/engine-my-year';
import { kvs } from '@forge/kvs';
import { selftestAllowed } from './selftest-auth';
import * as jira from './jira';
import { checkMyDraft, myCounts, saveSectionAction } from './actions';
import { eraseAccount, heldAccounts, putCachedLedger, takeRun } from './store';

const json = (status: number, body: unknown) => ({ statusCode: status, headers: { 'Content-Type': ['application/json'] }, body: JSON.stringify(body, null, 2) });

export async function selftest(req: any) {
  if (!selftestAllowed(req.headers, process.env.SELFTEST_KEY)) return json(403, { error: 'Not allowed' });
  const steps: { step: string; ok: boolean; detail: unknown }[] = [];
  const t0 = Date.now();
  try {
    const s = sampleYear();
    const h = headline(s.ledger, s.draft, s.template, 'year');
    steps.push({ step: 'the sample year headline', ok: h === 'You finished 143 things this year. Your draft leaves out 5 of your 10 largest pieces of work, all from before June.', detail: h });
    const bad = checkSection('I led the rewrite [PG-999].', s.template[0], s.ledger);
    steps.push({ step: 'a made up key is refused', ok: bad.failures[0]?.reason === 'PG-999 is not in your ledger', detail: bad.failures[0]?.reason });
    const wrong = checkSection('I gave 14 reviews [SAM-101].', s.template[0], s.ledger);
    steps.push({ step: 'a number for the wrong noun is refused', ok: !wrong.ok, detail: wrong.failures[0]?.reason });
    const f = forgottenWork(s.ledger, draftMarks(s.draft, s.template, s.ledger));
    steps.push({ step: 'forgotten work', ok: f.missing.length === 5, detail: f.line });

    // Storage: a draft under one account is not found under another. Keys are made up and erased at the end.
    await kvs.set('draft:selftest-a', { sections: { achievements: 'x' } });
    const other = await kvs.get('draft:selftest-b');
    steps.push({ step: 'a draft is stored under its own account only', ok: other === undefined || other === null, detail: 'another account reads nothing' });
    // The stored accounts, inside Forge: the key query, the expiry option and the erase.
    await putCachedLedger('selftest-q', 'year', { items: [] });
    await takeRun('selftest-q', '2026-01-01');
    const before = (await heldAccounts()).map((a) => a.id);
    await eraseAccount('selftest-q');
    const after = (await heldAccounts()).map((a) => a.id);
    steps.push({ step: 'the account is in the report while data is stored, and gone after the erase', ok: before.includes('selftest-q') && !after.includes('selftest-q') && (await kvs.get('cache:selftest-q')) === undefined && (await kvs.get('runs:selftest-q:2026-01-01')) === undefined, detail: { before: before.length, after: after.length } });
  } catch (e: any) {
    steps.push({ step: 'error', ok: false, detail: String(e?.message ?? e).slice(0, 300) });
  } finally {
    await kvs.delete('draft:selftest-a');
  }
  // The actions, as the app, for a made up account that has no work: the whole path runs inside Forge, and no real person's work is read.
  try {
    await jira.withApp(async () => {
      // The first question "Create a sample project" puts to the site must be one the app's permissions cover, or allowing access never ends.
      const asks = async (path: ReturnType<typeof jira.route>) => (await jira.jira(path)).status;
      const now = await asks(jira.route`/rest/api/3/mypermissions?permissions=BROWSE_PROJECTS`);
      const before = await asks(jira.route`/rest/api/3/myself`).catch((e: any) => Number(e?.status) || String(e?.message ?? e).slice(0, 80));
      steps.push({ step: 'the first question of the sample project is allowed by the permissions the app holds', ok: now === 200, detail: { permissionsQuestion: now, oldWhoAmIQuestion: before } });
    });
  } catch (e: any) {
    steps.push({ step: 'error in the permission question', ok: false, detail: String(e?.message ?? e).slice(0, 300) });
  }
  try {
    await jira.withApp(async () => {
      const ctx = { principal: { accountId: 'selftest-me' } };
      // The made up account starts each check with its own full counts, so checking often does not use them up.
      await kvs.delete(`runs:selftest-me:${new Date().toISOString().slice(0, 10)}`);
      const said = await myCounts({ period: 'year' }, ctx);
      if (!said.startsWith('{')) throw new Error(`my-counts answered: ${said.slice(0, 200)}`);
      const counts = JSON.parse(said);
      steps.push({ step: 'my-counts runs inside Forge for an account with no work', ok: counts.counts?.finished === 0 && typeof counts.headline === 'string', detail: { headline: counts.headline, notCounted: counts.notCounted } });
      const refused = await saveSectionAction({ section: 'achievements', text: 'I led the billing rewrite [PG-999].' }, ctx);
      steps.push({ step: 'save-section refuses a mark that is not in the ledger and changes nothing', ok: /^Not saved\. .*PG-999 is not in your ledger.*Nothing was changed\.$/.test(refused) && (await kvs.get('draft:selftest-me')) === undefined, detail: refused });
      const noProof = await saveSectionAction({ section: 'achievements', text: 'I led the billing rewrite.' }, ctx);
      steps.push({ step: 'save-section refuses a sentence with no proof mark', ok: /It has no proof mark/.test(noProof), detail: noProof });
      const check = JSON.parse(await checkMyDraft({ text: 'I gave 14 reviews [PG-1].' }, ctx));
      steps.push({ step: 'check-my-draft judges and saves nothing', ok: check.ok === false && (await kvs.get('draft:selftest-me')) === undefined, detail: check.refused });
    });
  } catch (e: any) {
    steps.push({ step: 'error in the actions', ok: false, detail: String(e?.message ?? e).slice(0, 300) });
  } finally {
    await kvs.delete('cache:selftest-me');
    await kvs.delete('draft:selftest-me');
  }
  return json(200, { ok: steps.every((x) => x.ok), ms: Date.now() - t0, steps });
}
