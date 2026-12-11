// The rule "documents are complete" on the workflow of the project the app made, so a request there cannot be resolved with a broken
// file. Only a workflow Jira made for that project is touched: its name starts with the project's key. Anything else is left alone.
const MODULE = 'iggo-documents-complete';
const RULE = 'forge:expression-validator';

/** This install's name for the rule, from the app's own id and the id of the environment it runs in. */
export function ruleAri(appId: string, environmentId: string): string | null {
  const id = /^[0-9a-f-]{36}$/;
  return id.test(appId) && id.test(environmentId) ? `ari:cloud:ecosystem::extension/${appId}/${environmentId}/static/${MODULE}` : null;
}

/** What to send back to Jira so every step into a done status asks for the rule, or null when there is nothing to add. */
export function guarded(answer: any, projectKey: string, ari: string, newId: () => string, ours?: (w: any) => boolean): { statuses: any[]; workflows: any[] } | null {
  const done = new Set((answer?.statuses ?? []).filter((s: any) => s.statusCategory === 'DONE').map((s: any) => s.statusReference));
  let added = 0;
  const workflows = (answer?.workflows ?? [])
    .filter((w: any) => (ours ? ours(w) : String(w.name ?? '').startsWith(`${projectKey}:`)))
    .map((w: any) => ({
      id: w.id,
      version: w.version,
      description: w.description ?? '',
      statuses: w.statuses,
      transitions: w.transitions.map((t: any) => {
        if (!done.has(t.toStatusReference) || (t.validators ?? []).some((v: any) => v.parameters?.key === ari)) return t;
        added++;
        return { ...t, validators: [...(t.validators ?? []), { ruleKey: RULE, parameters: { key: ari, config: '', id: newId(), disabled: 'false' } }] };
      }),
    }));
  return added > 0 ? { statuses: answer.statuses, workflows } : null;
}
