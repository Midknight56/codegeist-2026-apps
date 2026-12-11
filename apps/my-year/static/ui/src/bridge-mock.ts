// A stand-in for @forge/bridge, used only by `vite build --mode mock`, so a headless browser can photograph the screens.
import mock from './mock-state.json';

const params = new URLSearchParams(location.search);
export const view = { getContext: async () => ({ extension: { type: 'jira:globalPage' } }) };
export const router = { navigate: async () => {}, open: async () => {} };
export const rovo = { isEnabled: async () => true, open: async () => {} };

export async function invoke(fn: string, payload?: any): Promise<unknown> {
  const m: any = mock;
  if (fn === 'start' && params.get('full')) return { fairUseReached: 'This site reached its monthly fair use. My Year starts again next month.', draft: m.sample.draft };
  if (fn === 'start') return { draft: null, template: m.sample.template, usingDefaultTemplate: true, maxRunsPerDay: 6, formFrom: 'default', canSetFormForAll: !!params.get('admin'), canMakeSampleProject: !!params.get('admin'), sampleProject: null };
  if (fn === 'spaces') return { spaces: [{ key: '~me', name: 'My own space' }, { key: 'TEAM', name: 'Payments team' }] };
  if (fn === 'exportPage') return { title: payload?.title || 'My review 2026', url: '/spaces/TEAM/pages/1' };
  if (fn === 'sample') {
    if (params.get('bad')) return { ...m.sample, draft: { sections: { ...m.sample.draft.sections, achievements: m.sample.draft.sections.achievements + ' I led the billing rewrite [PG-999]. I finished 14 things [SAM-101].' } } };
    return m.sample;
  }
  if (fn === 'countMine') {
    if (params.get('screen') === 'empty') return m.empty;
    if (params.get('screen') === 'error') throw new Error('You have used your 6 full counts for today. Try again tomorrow.');
    return m.mine;
  }
  if (fn === 'saveDraft') return { savedAt: 'now' };
  if (fn === 'deleteDraft') return { message: 'Your draft is erased.' };
  if (fn === 'saveTemplate') return { template: [] };
  return {};
}
