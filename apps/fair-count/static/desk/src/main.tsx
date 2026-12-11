import React from 'react';
import { createRoot } from 'react-dom/client';
import App, { Gadget, IssuePanel } from './App';
import './theme.css';
import './styles.css';

// the same files serve the app's page, the panel on a work item and the gadget on a dashboard
type Place = { at: 'app' | 'panel' } | { at: 'gadget'; edit: boolean; projectKey: string };
async function place(): Promise<Place> {
  if (import.meta.env.VITE_MOCK) {
    const q = new URLSearchParams(location.search);
    if (q.has('gadget')) return { at: 'gadget', edit: q.get('gadget') === 'edit', projectKey: 'FCDEMO' };
    return { at: q.has('panel') ? 'panel' : 'app' };
  }
  try {
    const { view } = await import('@forge/bridge');
    const extension = (await view.getContext()).extension as { type?: string; entryPoint?: string; gadgetConfiguration?: { projectKey?: string } } | undefined;
    if (extension?.type === 'jira:dashboardGadget') return { at: 'gadget', edit: extension.entryPoint === 'edit', projectKey: String(extension.gadgetConfiguration?.projectKey ?? '') };
    return { at: extension?.type === 'jira:issuePanel' ? 'panel' : 'app' };
  } catch {
    return { at: 'app' };
  }
}

const root = createRoot(document.getElementById('root')!);
void place().then((p) => root.render(p.at === 'gadget' ? <Gadget edit={p.edit} projectKey={p.projectKey} /> : p.at === 'panel' ? <IssuePanel /> : <App />));
