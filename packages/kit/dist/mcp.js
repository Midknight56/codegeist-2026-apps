export function toolResult(fields, sources, appLink) {
    const payload = {
        ...fields,
        sources,
    };
    if (appLink !== undefined) {
        payload.appLink = appLink;
    }
    return JSON.stringify(payload);
}
export function rovoOff() {
    return 'Rovo is off on this site. Every screen still works.';
}
