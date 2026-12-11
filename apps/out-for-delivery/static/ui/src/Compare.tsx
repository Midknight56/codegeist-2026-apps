// Only in the picture copy (?compare): what a link or a simple automation rule can read, the issue's own state,
// beside the route the app proves. The routes are the engine's reading of saved real answers (server/compare-saved.json).
import React from 'react';
import { fmtDay, routeView, type Route } from '@cg/engine-out-for-delivery';
import { RouteCard } from './App';
import SAVED from '../../../server/compare-saved.json';

export default function Compare() {
  const routes = (SAVED as any).routes as Route[];
  const history = (SAVED as any).history as any[];
  const said = (r: Route) => (r.kind === 'pull' ? `Merged${r.fixed ? ` on ${fmtDay(r.fixed.at)}` : ''}.` : 'Closed.');
  const missing = (r: Route) => (r.released?.how === 'notes'
    ? 'Not said: the fix was copied to an older release line, and which version holds it.'
    : r.released ? 'Not said: which version holds it.' : 'Not said: no release holds it yet, so there is nothing to install.');
  return (
    <div className="shell compare">
      <div className="cmp-head"><span>What the issue itself says</span><span>What Out for Delivery proves, stop by stop</span></div>
      {routes.map((r, i) => (
        <div key={r.url} className="cmp-row">
          <div className="cmp-left">
            <div className="small muted">{r.kind === 'pull' ? 'The pull request' : 'The issue'}</div>
            <div className="cmp-state">{said(r)}</div>
            <div className="small">{missing(r)}</div>
          </div>
          {/* the stops only: the advice is not what this picture compares */}
          <RouteCard view={{ ...routeView(r, { presentation: false, now: new Date(r.readAt ?? Date.now()), ...history[i] }), advice: null }} />
        </div>
      ))}
    </div>
  );
}
