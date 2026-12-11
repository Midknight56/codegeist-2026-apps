import { matchDeclaration } from '@cg/engine-step-out';
import { withApp } from './jira';
import { loadIssue } from './panel';
import { clearLookupFailed, getDecls, getSettings, noteLookupFailed } from './store';

/** The words Jira shows to the person making the change. The same as the expression rule, so a person meets one message. */
export const CONFLICT_REFUSAL = 'You stepped out of this decision. Someone else must make this change.';
/** What Jira shows when the keeper chose to hold a change that could not be checked. */
export const HELD_MESSAGE = 'Step Out could not check this change, so it is held. Try again in a minute, or ask the person who looks after the register.';
const KEY = /^[A-Z][A-Z0-9_]+-\d+$/;
const ACCOUNT = /^[0-9a-zA-Z:_-]{3,128}$/;

/**
 * The function validator "step-out-conflict-check". The one press in Settings adds it to every step into Done of a project's own workflow
 * (Jira's workflow API takes it with the same rule key as the expression validator), or an admin adds it by hand in the workflow editor. It looks up the declarations of the person making the change, and
 * only theirs, and refuses the change when one of them matches the vendor of this work item and the person is one of its approvers. It needs
 * no Hand over and writes nothing: the approver list and the work item are left as they were. Only the person who tries sees the refusal.
 * When the lookup fails it lets the change through (or holds it, if the keeper turned on "hold the change"), logs a short line and remembers the time, so a fault here never stops a team's work and
 * the keeper sees a red line on the work item until a later check reads.
 */
export async function conflictValidate(args: any): Promise<{ result: boolean; errorMessage?: string }> {
  const actorId = String(args?.user?.accountId ?? '');
  const key = String(args?.issue?.key ?? '');
  if (!ACCOUNT.test(actorId) || !KEY.test(key)) return { result: true };
  try {
    return await withApp(async () => {
      const settings = await getSettings();
      const issue = await loadIssue(key, settings);
      if (!issue.counterparty || !issue.approvers.includes(actorId)) return { result: true };
      const mine = await getDecls(actorId);
      if (!Array.isArray(mine)) throw new Error('declarations unreadable');
      const day = new Date().toISOString().slice(0, 10);
      await clearLookupFailed(key);
      return matchDeclaration(actorId, issue.counterparty, mine, day, settings.rules).blocking ? { result: false, errorMessage: CONFLICT_REFUSAL } : { result: true };
    });
  } catch (e) {
    console.log(`STEPOUT conflict check: not read, change allowed: ${String((e as Error)?.message ?? e).slice(0, 120)}`);
    // The keeper is told on the work item. Remembering is itself allowed to fail: the change goes through either way.
    await noteLookupFailed(key).catch(() => undefined);
    const closed = await getSettings().then((s) => s.failClosed === true).catch(() => false);
    return closed ? { result: false, errorMessage: HELD_MESSAGE } : { result: true };
  }
}
