/**
 * Who may change the app. A Jira admin, checked by the server on every call, and the people an admin names.
 * Nobody else, and nobody can claim the app.
 */
export interface Delegate { accountId: string; name: string }
export type Role = 'admin' | 'delegate' | 'none';

export function roleOf(a: { isAdmin: boolean; delegates: Delegate[]; accountId: string }): Role {
  if (!a.accountId.trim()) return 'none';
  if (a.isAdmin) return 'admin';
  return a.delegates.some((d) => d.accountId === a.accountId) ? 'delegate' : 'none';
}
export const canWrite = (r: Role): boolean => r !== 'none';
/** Only an admin hands the role on. */
export const canManageDelegates = (r: Role): boolean => r === 'admin';

export function addDelegate(list: Delegate[], accountId: string, name: string): Delegate[] {
  const id = accountId.trim();
  if (!id) return list;
  const entry = { accountId: id, name: name.trim() || 'Named person' };
  return [...list.filter((d) => d.accountId !== id), entry];
}
export const removeDelegate = (list: Delegate[], accountId: string): Delegate[] => list.filter((d) => d.accountId !== accountId);
export const delegateName = (list: Delegate[], accountId: string): string | null => list.find((d) => d.accountId === accountId)?.name ?? null;
