import React from 'react';
import { createRoot } from 'react-dom/client';
import { view } from '@forge/bridge';
import './styles.css';
import { Page } from './Page';
import { Panel } from './Panel';

async function start() {
  let type = 'jira:globalPage';
  try {
    const ctx: any = await view.getContext();
    type = ctx?.extension?.type ?? type;
  } catch {
    /* default */
  }
  try {
    // Follows the person's light or dark setting.
    await (view as any).theme?.enable?.();
  } catch {
    /* light */
  }
  const root = createRoot(document.getElementById('root')!);
  root.render(type === 'jira:issuePanel' ? <Panel /> : <Page />);
}
start();
