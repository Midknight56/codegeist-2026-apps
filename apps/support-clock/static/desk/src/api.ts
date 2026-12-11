export type Reply<T> = ({ ok: true } & T) | { ok: false; error: string; over?: boolean };

export async function call<T = Record<string, never>>(name: string, payload?: unknown): Promise<Reply<T>> {
  try {
    if (import.meta.env.VITE_MOCK) {
      const { mockCall } = await import('./mock');
      return (await mockCall(name, payload)) as Reply<T>;
    }
    // The bridge only works inside Jira, so it is loaded only here.
    const { invoke } = await import('@forge/bridge');
    return (await invoke(name, payload as Record<string, unknown>)) as Reply<T>;
  } catch (e) {
    return { ok: false, error: `Could not reach the app: ${(e as Error).message}` };
  }
}
