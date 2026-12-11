// The Marketplace listing copy works in Jira only, so its screens say nothing about the wiki. One build flag, VITE_LISTING=1, set by
// tools/deploy-listing-bz.sh. The judges' app is built without it.

export const listing = (): boolean => import.meta.env.VITE_LISTING === '1';

const TILES = [
  ['finished', 'Work you finished'], ['given', 'Work you were given'], ['reported', 'Work you reported'], ['touched', 'Work you touched'],
  ['helped', 'Help on other people\'s work'], ['loggedHours', 'Hours you logged'], ['pagesWritten', 'Pages you wrote'], ['pagesImproved', 'Pages you improved'],
  ['reviews', 'Pull requests you worked on'], ['goals', 'Goals your work fed'], ['teams', 'Your teams'],
] as const;

/** Which "could not read" entries a count depends on. A 0 beside one of them is not a 0. */
const SOURCES: Record<string, RegExp> = {
  reviews: /^reviews/, goals: /^reviews, goals and teams$|^goals$/, teams: /^reviews, goals and teams$|^teams$/,
  pagesWritten: /^Confluence pages$/, pagesImproved: /^Confluence pages$|^pages you improved$/, loggedHours: /^time logged$/,
};
export const notRead = (key: string, couldNotRead: { source: string }[]): boolean => couldNotRead.some((x) => SOURCES[key]?.test(x.source));

/** The tiles of the Year tab. Pull requests, goals and teams are not every team's, so each shows only when there are some. */
export const shownTiles = (counts: { reviews: number; goals: number; teams: number }) => countTiles().filter(([key]) => !((key === 'reviews' || key === 'goals' || key === 'teams') && !counts[key]));

/** The counts on the Year tab. */
export const countTiles = () => TILES.filter(([key]) => !listing() || !key.startsWith('pages'));
