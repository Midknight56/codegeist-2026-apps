import { router } from '@forge/bridge';

/** A work item key that opens the work item in a new tab. */
export function IssueLink({ k }: { k: string }) {
  return <button className="link" onClick={() => void router.open(`/browse/${k}`)}>{k}</button>;
}
