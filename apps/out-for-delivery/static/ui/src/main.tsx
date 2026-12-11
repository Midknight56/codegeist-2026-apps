import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import Panel from './Panel';
import Gadget from './Gadget';
import './styles.css';

async function start() {
  let mode: 'page' | 'panel' | 'gadget' | 'compare' = 'page';
  let issue: { id: string; key: string } | null = null;
  if (!import.meta.env.VITE_MOCK) {
    try {
      const { view } = await import('@forge/bridge');
      // the site says light or dark, and the style sheet follows it
      await view.theme.enable().catch(() => {});
      const ctx: any = await view.getContext();
      const type = String(ctx?.extension?.type ?? '');
      if (type === 'jira:issueContext') { mode = 'panel'; issue = ctx.extension.issue; }
      else if (type === 'jira:dashboardGadget') mode = 'gadget';
    } catch { /* outside Jira */ }
  } else {
    const q = new URLSearchParams(location.search);
    if (q.has('dark')) document.documentElement.setAttribute('data-color-mode', 'dark');
    if (q.has('panel')) { mode = 'panel'; issue = { id: '10001', key: q.get('panel') || 'OFDS-1' }; }
    if (q.has('gadget')) mode = 'gadget';
    if (q.has('compare')) mode = 'compare';
  }
  const root = createRoot(document.getElementById('root')!);
  if (mode === 'compare') { const { default: Compare } = await import('./Compare'); root.render(<Compare />); return; }
  root.render(mode === 'panel' && issue ? <Panel issue={issue} /> : mode === 'gadget' ? <Gadget /> : <App />);
}
void start();
