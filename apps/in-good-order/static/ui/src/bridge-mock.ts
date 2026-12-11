// A stand-in for @forge/bridge, used only by `vite build --mode mock`, so a headless browser can photograph the
// real screens. The states come from the real engine (scripts/make-mock-state.ts).
import state from './mock-state.json';

const params = new URLSearchParams(location.search);
const screen = params.get('screen') ?? 'panel';

const EXT: Record<string, string> = { panel: 'jira:issuePanel', empty: 'jira:issuePanel', error: 'jira:issuePanel', refused: 'jira:issuePanel', home: 'jira:globalPage', admin: 'jira:adminPage', detail: 'jira:issuePanel', green: 'jira:issuePanel' };

export const view = {
  getContext: async () => ({ extension: { type: EXT[screen] ?? 'jira:issuePanel', issue: { key: 'PLAT-1' } } }),
};
export const router = { navigate: async () => {}, open: async () => {} };
export const rovo = { isEnabled: async () => true, open: async () => {} };

export async function invoke(fn: string, _payload?: unknown): Promise<unknown> {
  const s: any = state;
  if (fn === 'getState' || fn === 'testNow' || fn === 'moveFile' || fn === 'addCleanCopies' || fn === 'markComplete') {
    if (screen === 'error') throw new Error('Could not download "contract.pdf": the file is not there any more');
    if (screen === 'empty') return s.empty;
    if (screen === 'green') return s.green;
    return s.sample;
  }
  if (fn === 'home') return s.home;
  if (fn === 'getAdmin') return s.admin;
  if (fn === 'saveSettings') return { settings: s.admin.settings };
  if (fn === 'saveSlots') return { slots: [] };
  return {};
}
