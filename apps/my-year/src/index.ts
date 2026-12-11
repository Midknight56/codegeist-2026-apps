// Every function the manifest can start is here, and each one goes through the monthly fair use count first.
import * as actions from './actions';
import { FAIR_USE_REACHED, charged, fairUseLeft } from './fairuse';
import { handler as screens } from './resolvers';
import { getDraft } from './store';
import { weeklyReport as report } from './weekly';

/** Past the cap a person can still read and erase their own draft. Neither calls Jira. */
export async function handler(request: any, context: any): Promise<any> {
  const run = () => charged(async () => (screens as any)(request, context));
  if (await fairUseLeft()) return run();
  const name = request?.call?.functionKey;
  if (name === 'deleteDraft') return run();
  const accountId = context?.principal?.accountId;
  if (name === 'start' && typeof accountId === 'string' && accountId) return { fairUseReached: FAIR_USE_REACHED, draft: await getDraft(accountId) };
  throw new Error(FAIR_USE_REACHED);
}

type Action = (payload: any, context: any) => Promise<string>;
const asked = (action: Action): Action => async (payload, context) => ((await fairUseLeft()) ? charged(() => action(payload, context)) : FAIR_USE_REACHED);

export const myLedger = asked(actions.myLedger);
export const myCounts = asked(actions.myCounts);
export const myForgottenWork = asked(actions.myForgottenWork);
export const checkMyDraft = asked(actions.checkMyDraft);
export const saveSectionAction = asked(actions.saveSectionAction);

/** Atlassian requires the weekly personal data report, so it runs whatever the count says. Past the cap no reminder is sent. */
export async function weeklyReport(): Promise<void> {
  const remind = await fairUseLeft();
  await charged(() => report(remind));
}
