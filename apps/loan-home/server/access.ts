import api, { route } from '@forge/api';
import { kvs } from '@forge/kvs';
import { addDelegate, canManageDelegates, canWrite, delegateName, removeDelegate, roleOf, type Delegate, type Role } from '@cg/engine-loan-home';

export type { Delegate, Role };
export { canManageDelegates, canWrite };
export const NOT_ALLOWED = 'Only an admin, or a person an admin named, can do that.';
const KEY = 'lh:delegates';

/** Is the caller a Jira admin? Asked of Jira, as the caller, on every call. A failed answer means no. */
async function jiraAdmin(): Promise<boolean> {
  try {
    const r = await api.asUser().requestJira(route`/rest/api/3/mypermissions?permissions=ADMINISTER`);
    if (!r.ok) return false;
    const b: any = await r.json();
    return b?.permissions?.ADMINISTER?.havePermission === true;
  } catch {
    return false;
  }
}

export async function displayName(): Promise<string | null> {
  try {
    const r = await api.asUser().requestJira(route`/rest/api/3/myself`);
    if (!r.ok) return null;
    const b: any = await r.json();
    return typeof b?.displayName === 'string' && b.displayName.trim() ? b.displayName.trim() : null;
  } catch {
    return null;
  }
}

export const accountOf = (req: any): string => String(req?.context?.accountId ?? req?.principal?.accountId ?? '');
export const delegatesOf = async (): Promise<Delegate[]> => ((await kvs.get(KEY)) as Delegate[] | undefined) ?? [];

export interface Caller { accountId: string; role: Role; name: string }

/** The role of the caller, worked out by the server from the account id and Jira, on every call. */
export async function callerOf(accountId: string): Promise<Caller> {
  const delegates = await delegatesOf();
  const role = accountId ? roleOf({ isAdmin: await jiraAdmin(), delegates, accountId }) : 'none';
  const name = role === 'none' ? '' : delegateName(delegates, accountId) ?? (await displayName()) ?? 'Admin';
  return { accountId, role, name };
}

export async function saveDelegates(caller: Caller, op: { add?: { accountId: string; name: string }; remove?: string }): Promise<Delegate[] | null> {
  if (!canManageDelegates(caller.role)) return null;
  let list = await delegatesOf();
  if (op.add) list = addDelegate(list, op.add.accountId, op.add.name);
  if (op.remove) list = removeDelegate(list, op.remove);
  await kvs.set(KEY, list);
  return list;
}
