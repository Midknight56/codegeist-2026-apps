// Every function the manifest can start is here, and each one goes through the monthly fair use count first.
import * as actions from './actions';
import { BACKGROUND_CAP_GB_SECONDS, FAIR_USE_REACHED, charged, fairUseLeft } from './fairuse';
import { handler as screens } from './resolvers';
import { getDecls } from './store';
import { conflictValidate as conflictRule } from './validator';
import * as warn from './warn';
import { weeklyReport as report } from './weekly';

/** Past the cap the page still opens, and a person can still delete what they declared. Neither calls Jira. */
export async function handler(request: any, context: any): Promise<any> {
  const run = () => charged(async () => (screens as any)(request, context));
  if (await fairUseLeft()) return run();
  const name = request?.call?.functionKey;
  if (name === 'deleteMyDeclarations') return run();
  const accountId = context?.principal?.accountId;
  if (name === 'init' && typeof accountId === 'string' && accountId) return { fairUseReached: FAIR_USE_REACHED, accountId, myCount: (await getDecls(accountId)).length };
  throw new Error(FAIR_USE_REACHED);
}

type Action = (payload: any, context: any) => Promise<string>;
const asked = (action: Action): Action => async (payload, context) => ((await fairUseLeft()) ? charged(() => action(payload, context)) : FAIR_USE_REACHED);

export const whoCanApprove = asked(actions.whoCanApprove);
export const routeIsValid = asked(actions.routeIsValid);
export const explainRoute = asked(actions.explainRoute);
export const mustIStepOutAction = asked(actions.mustIStepOutAction);
export const declareInterest = asked(actions.declareInterest);
export const proposeSameName = asked(actions.proposeSameName);
export const roundStatusAction = asked(actions.roundStatusAction);

/** Past the cap the rule lets the change through: Step Out never blocks a person because of its own limit. */
export async function conflictValidate(args: any): Promise<{ result: boolean; errorMessage?: string }> {
  if (await fairUseLeft()) return charged(() => conflictRule(args));
  console.log('STEPOUT conflict check: monthly fair use reached, change allowed');
  return { result: true };
}

const automatic = (work: (event: any) => Promise<void>) => async (event: any): Promise<void> => {
  if (await fairUseLeft(BACKGROUND_CAP_GB_SECONDS)) await charged(() => work(event));
};
export const onIssueChanged = automatic(warn.onIssueChanged);
export const warnConsumer = automatic(warn.warnConsumer);

/** Atlassian requires the weekly personal data report, so it runs whatever the count says. */
export async function weeklyReport(): Promise<void> {
  await charged(() => report());
}
