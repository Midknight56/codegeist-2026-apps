// The Marketplace listing copy works in Jira only. The server build bakes this in from VITE_LISTING=1 (scripts/bundle-server.mjs),
// the same flag the screens use. The judges' app is built without it.
export const listing = (): boolean => process.env.MY_YEAR_LISTING === '1';
