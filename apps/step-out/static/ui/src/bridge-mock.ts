// A stand-in for @forge/bridge, used only by `vite build --mode mock`, so a headless browser can photograph the screens.
// The lines come from the real engine.
import { checkRoute, panelLine, sampleCast } from '@cg/engine-step-out';

const params = new URLSearchParams(location.search);
const screen = params.get('screen') ?? 'page';
export const view = { getContext: async () => ({ extension: { type: screen === 'panel' || screen === 'panel-other' ? 'jira:issuePanel' : 'jira:globalPage' } }) };
export const router = { navigate: async () => {}, open: async () => {} };
export const rovo = { isEnabled: async () => true, open: async () => {} };

export async function invoke(fn: string, _payload?: any): Promise<unknown> {
  const c = sampleCast();
  if (fn === 'init') {
    if (screen === 'error') throw new Error('Could not read your account. Sign in and open the page again.');
    if (screen === 'full') return { fairUseReached: 'This site reached its monthly fair use. Step Out starts again next month.', accountId: 'priya', myCount: 1 };
    return { accountId: 'priya', isKeeper: false, keeperSet: true, isAdmin: false, settings: { rules: c.rules, defaultNeeded: 1 }, myCount: 0, round: null };
  }
  if (fn === 'myDeclarations') return { declarations: [] };
  if (fn === 'removeSample') return { message: 'Removed 6 declarations and 41 records. Nothing else was touched.' };
  if (fn === 'panel') {
    const req = c.requests[0];
    const r = checkRoute({ counterparty: req.counterparty, day: c.today, approvers: req.approvers, needed: req.needed, decls: c.declarations, rules: c.rules, deputies: {}, groupMembers: req.groupMembers, keepers: c.keepers, names: c.names });
    const viewer = screen === 'panel-other' ? 'rosa' : 'priya';
    return {
      key: 'SO-1', counterparty: req.counterparty, counterpartySource: 'property', approvers: req.approvers.map((a) => c.names[a]), needed: 1,
      line: panelLine(r, viewer, c.keepers, c.names, true), mustStepOut: false, viewerIsKeeper: viewer === 'priya', valid: r.valid, decides: r.decides.map((a) => c.names[a]),
      canHandOver: viewer === 'priya', noted: false,
    };
  }
  return {};
}
