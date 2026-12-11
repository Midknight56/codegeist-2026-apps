import React from 'react';
import { createRoot } from 'react-dom/client';
import App, { IssuePanel } from './App';
import './styles.css';

// the same files serve the app's page and the panel on a work item
async function inPanel(): Promise<boolean> {
  if (import.meta.env.VITE_MOCK) return new URLSearchParams(location.search).has('panel');
  try {
    const { view } = await import('@forge/bridge');
    // the site says light or dark, and the style sheet follows it
    await view.theme.enable().catch(() => {});
    return (await view.getContext()).extension?.type === 'jira:issuePanel';
  } catch {
    return false;
  }
}

const root = createRoot(document.getElementById('root')!);
void inPanel().then((panel) => root.render(panel ? <IssuePanel /> : <App />));
