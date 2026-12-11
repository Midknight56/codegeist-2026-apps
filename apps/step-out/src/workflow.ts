// The workflow rule "Who stepped out cannot move this", put on or taken off the steps into a done status.
const MODULE = 'step-out-not-decide';
/** The function validator: it looks up the acting person's own declarations, so it needs no Hand over. */
const CONFLICT_MODULE = 'step-out-conflict-check';
const RULE = 'forge:expression-validator';

/** This install's name for the rule, from the app's own id and the id of the environment it runs in. */
export function ruleAri(appId: string, environmentId: string): string | null {
  const id = /^[0-9a-f-]{36}$/;
  return id.test(appId) && id.test(environmentId) ? `ari:cloud:ecosystem::extension/${appId}/${environmentId}/static/${MODULE}` : null;
}

/** The names of both rules for this install. Jira takes and reads back the function validator with the same rule key as the other. */
export function ruleAris(appId: string, environmentId: string): { expression: string; conflict: string } | null {
  const expression = ruleAri(appId, environmentId);
  return expression ? { expression, conflict: expression.replace(`/static/${MODULE}`, `/static/${CONFLICT_MODULE}`) } : null;
}

/** Whether every step into a done status holds the function validator, which is what stops a person who never pressed Hand over. */
export function isEnforced(answer: any, conflictAri: string): boolean {
  const done = new Set((answer?.statuses ?? []).filter((s: any) => s.statusCategory === 'DONE').map((s: any) => s.statusReference));
  const steps = (answer?.workflows ?? []).flatMap((w: any) => w.transitions ?? []).filter((t: any) => done.has(t.toStatusReference));
  return steps.length > 0 && steps.every((t: any) => (t.validators ?? []).some((v: any) => v.parameters?.key === conflictAri));
}

/** What to send back to Jira with the rule (or both rules) on or off every step into a done status, or null when nothing would change. */
export function withRule(answer: any, rules: string | string[], on: boolean, newId: () => string): { statuses: any[]; workflows: any[] } | null {
  const aris = Array.isArray(rules) ? rules : [rules];
  const done = new Set((answer?.statuses ?? []).filter((s: any) => s.statusCategory === 'DONE').map((s: any) => s.statusReference));
  let changed = 0;
  const workflows = (answer?.workflows ?? []).map((w: any) => ({
    id: w.id,
    version: w.version,
    description: w.description ?? '',
    statuses: w.statuses,
    transitions: w.transitions.map((t: any) => {
      const validators: any[] = t.validators ?? [];
      const has = (ari: string) => validators.some((v) => v.parameters?.key === ari);
      if (on ? !done.has(t.toStatusReference) || aris.every(has) : !aris.some(has)) return t;
      changed++;
      return { ...t, validators: on ? [...validators, ...aris.filter((a) => !has(a)).map((a) => ({ ruleKey: RULE, parameters: { key: a, config: '', id: newId(), disabled: 'false' } }))] : validators.filter((v) => !aris.includes(v.parameters?.key)) };
    }),
  }));
  return changed > 0 ? { statuses: answer.statuses, workflows } : null;
}
