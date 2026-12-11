export function toolResult(
  fields: Record<string, unknown>,
  sources: { label: string; url?: string }[],
  appLink?: string,
): string {
  const payload: Record<string, unknown> = {
    ...fields,
    sources,
  };
  if (appLink !== undefined) {
    payload.appLink = appLink;
  }
  return JSON.stringify(payload);
}

export function rovoOff(): string {
  return 'Rovo is off on this site. Every screen still works.';
}
