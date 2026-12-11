import React from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';
import { view } from '@forge/bridge';
import { App } from './App';
import { Note } from './Note';

const root = createRoot(document.getElementById('root')!);
// "Add to my review" on a work item has its own small screen.
Promise.resolve((view as any)?.getContext?.())
  .catch(() => null)
  .then((ctx: any) => root.render(ctx?.extension?.type === 'jira:issueAction' ? <Note /> : <App />));
