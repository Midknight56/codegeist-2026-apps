// True in the Marketplace listing copy, which works in Jira only: it offers no page read.
declare const __LISTING__: boolean;
export const LISTING = typeof __LISTING__ !== 'undefined' && __LISTING__;
