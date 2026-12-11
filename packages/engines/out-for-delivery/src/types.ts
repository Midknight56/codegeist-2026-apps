// The words of Out for Delivery's engine. Plain data, no Forge.

/** What a person tracks. A GitHub or GitLab issue, pull request or merge request follows the full chain; a package or an
 * advisory waits for a version. A GitLab project is its full path on gitlab.com ("group/subgroup/project"). */
export type Target =
  | { host: 'github'; owner: string; repo: string; number: number }
  | { host: 'gitlab'; project: string; number: number; mr: boolean }
  | { host: 'npm' | 'pypi'; name: string; atLeast: string }
  | { host: 'osv'; id: string };

/** The four stops of a route, in order. */
export type Stop = 'reported' | 'fixed' | 'released' | 'registry';
export const STOPS: Stop[] = ['reported', 'fixed', 'released', 'registry'];

/** A route that ended away from the four stops. */
export type End = 'wontfix' | 'pulled' | 'untraced';

/** One outside answer, as the app's reader gives it. `status` 304 means "unchanged since the saved tag". */
export interface Answer { status: number; json: any; etag?: string; url?: string }
/** Reads one address. The app passes a reader with saved tags, a meter and a cap; tests pass saved real answers. */
export interface Source { get(url: string, etag?: string): Promise<Answer>; post?(url: string, body: unknown): Promise<Answer> }

/** npm and PyPI are read from their own registries; Go modules, crates and Maven artifacts through deps.dev. */
export type RegistrySystem = 'npm' | 'pypi' | 'go' | 'cargo' | 'maven';

export interface RegistryStop {
  system: RegistrySystem;
  name: string;
  version: string;
  at: string | null;
  url: string;
}

export interface Route {
  /** the address it was asked for, then the address it lives at now (a moved issue or a renamed project is followed) */
  asked: string;
  url: string;
  target: Target;
  kind: 'issue' | 'pull' | 'package' | 'advisory';
  title: string;
  /** the furthest stop reached */
  stop: Stop;
  end: End | null;
  /** an issue that was closed and opened again; it is back at Reported */
  reopened: boolean;
  reportedAt: string | null;
  fixed: { at: string; commit: string | null; pull: number | null; how: 'pull' | 'commit' | 'merged' | 'version' } | null;
  released: {
    tag: string; at: string; url: string; prerelease: boolean;
    /** how it is known: the release holds the commit, or the release notes name the fix (a fix copied to a release branch) */
    how: 'ancestry' | 'notes';
    /** false when the release list was too long to read back to the fix: an older release may hold it too */
    first: boolean;
  } | null;
  registry: RegistryStop | null;
  /** why the registry was not checked, when it was not */
  registryNote: string | null;
  /** releases already compared and found not to hold the fix, so a later check asks only about new ones */
  notHeldBy: string[];
  /** a short plain sentence for each thing worth saying under the route */
  notes: string[];
  /** when the outside world was last read with success */
  readAt: string;
  /** set when the last read failed: the route above is the last good read */
  couldNotRead: string | null;
}

export interface ResolveOptions {
  now: Date;
  /** count a prerelease as Released */
  prereleases?: boolean;
  /** the package to look for on a registry, when the person named one */
  pkg?: { system: RegistrySystem; name: string } | null;
  /** at most this many compare calls in one check */
  maxCompares?: number;
  /** at most this many pages of releases */
  maxReleasePages?: number;
}

export class ReadError extends Error {
  constructor(public kind: 'private' | 'limit' | 'failed' | 'bad-link' | 'missing', message: string) { super(message); }
}

/** One work item waiting on one upstream item. Many trackers may share one upstream key; the item is read once for all. */
export interface Tracker {
  key: string;
  workItem: string;
  /** wake the work item, or only show the route */
  wake: boolean;
  /** the stop that wakes it */
  wakeAt: Stop;
  createdAt: string;
  /** the account that started it */
  by: string;
  /** the fix that already woke it (its commit or its date), so one fix wakes once */
  wokenFix: string | null;
  wokenAt: string | null;
}
