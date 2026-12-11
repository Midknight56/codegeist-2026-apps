// A stand in for @forge/bridge, used only by `vite build --mode live` (tools/stills.test.ts). Every call goes to the app's real server
// code over HTTP, so the pictures are of the real screens showing what the real code answers.
const here = () => location.search;

export const view = {
  getContext: async () => (await fetch(`/context${here()}`)).json(),
};
export const router = { navigate: async () => {}, open: async () => {} };
export const rovo = { isEnabled: async () => true, open: async () => {} };

export async function invoke(fn: string, payload?: unknown): Promise<any> {
  const res = await fetch(`/invoke${here()}`, { method: 'POST', body: JSON.stringify({ fn, payload: payload ?? {} }) });
  const body = await res.json();
  if (!res.ok) throw new Error(body.error);
  return body;
}
