// One door to the server. In a picture build (vite --mode mock) the same calls go to a built in backend.
export async function call<T = any>(name: string, payload: unknown = {}): Promise<T & { ok: boolean; error?: string }> {
  if (import.meta.env.VITE_MOCK) {
    const { mockCall } = await import('./mock');
    return mockCall(name, payload) as Promise<T & { ok: boolean; error?: string }>;
  }
  const { invoke } = await import('@forge/bridge');
  return (await invoke(name, payload as never)) as T & { ok: boolean; error?: string };
}

export async function openTicket(key: string) {
  if (import.meta.env.VITE_MOCK) return;
  const { router } = await import('@forge/bridge');
  await router.open(`/browse/${encodeURIComponent(key)}`);
}

export async function copy(text: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(text); return true; } catch { return false; }
}
