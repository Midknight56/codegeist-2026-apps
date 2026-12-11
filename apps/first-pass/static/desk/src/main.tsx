import React from 'react';
import { createRoot } from 'react-dom/client';
import App, { IssuePanel } from './App';
import './styles.css';

// the same files serve the project page and the panel on a work item
async function panelPlace(): Promise<{ key: string; project?: string } | null> {
  if (import.meta.env.VITE_MOCK) { const key = new URLSearchParams(location.search).get('panel'); return key === null ? null : { key, project: 'FPDEMO' }; }
  try {
    const { view } = await import('@forge/bridge');
    const ext = (await view.getContext()).extension;
    return ext?.type === 'jira:issuePanel' ? { key: String(ext.issue?.key ?? ''), project: ext.project?.key } : null;
  } catch {
    return null;
  }
}

const root = createRoot(document.getElementById('root')!);
void panelPlace().then((p) => root.render(p === null ? <App /> : <IssuePanel issueKey={p.key} projectKey={p.project} />));
