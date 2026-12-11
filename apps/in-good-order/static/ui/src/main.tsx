import React from 'react';
import { createRoot } from 'react-dom/client';
import { view } from '@forge/bridge';
import './styles.css';
import { Panel } from './Panel';
import { Home } from './Home';
import { Admin } from './Admin';
import { Portal } from './Portal';
import { Queue } from './Queue';

async function start() {
  let type = 'jira:issuePanel';
  try {
    const ctx: any = await view.getContext();
    type = ctx?.extension?.type ?? type;
  } catch {
    /* use the default */
  }
  try {
    // Follows the person's light or dark setting.
    await (view as any).theme?.enable?.();
  } catch {
    /* light */
  }
  const root = createRoot(document.getElementById('root')!);
  if (type === 'jiraServiceManagement:portalRequestDetailPanel') {
    // the narrow column beside the customer's request has its own tight layout
    document.body.classList.add('portal');
    root.render(<Portal />);
  }
  else if (type === 'jiraServiceManagement:queuePage') root.render(<Queue />);
  else if (type === 'jira:globalPage') root.render(<Home />);
  else if (type === 'jira:adminPage' || type === 'jira:projectSettingsPage') root.render(<Admin />);
  else root.render(<Panel />);
}
start();
