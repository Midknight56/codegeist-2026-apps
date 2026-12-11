// The app's own page inside a project, built from where the app is running (never typed in).

/** localId looks like "ari:cloud:ecosystem::extension/<appId>/<environmentId>/static/<module>".
 * Seen live: the address with "/c/" says the view does not exist; the one without it opens the app. */
export function projectPageUrl(localId: string | undefined, projectKey: string): string | null {
  const m = /^ari:cloud:ecosystem::extension\/([0-9a-f-]{36})\/([0-9a-f-]{36})\//i.exec(String(localId ?? ''));
  if (!m || !/^[A-Z][A-Z0-9_]{1,14}$/.test(projectKey)) return null;
  return `/jira/software/projects/${projectKey}/apps/${m[1]}/${m[2]}`;
}

export async function openProjectPage(projectKey: string): Promise<void> {
  if (import.meta.env.VITE_MOCK) return;
  const { view, router } = await import('@forge/bridge');
  const context = (await view.getContext()) as { localId?: string };
  await router.navigate(projectPageUrl(context.localId, projectKey) ?? `/browse/${projectKey}`);
}
