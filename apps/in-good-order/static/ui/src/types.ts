import type { RequestReport, Settings, Slot, LockResult, Override } from '@cg/engine-in-good-order';

export interface Attachment { id: string; fileName: string; size: number; mimeType: string; created: string }
export interface State {
  issueKey: string;
  summary: string;
  projectKey: string;
  isSample: boolean;
  ruleOn?: boolean;
  canAddRule?: boolean;
  slots: Slot[];
  slotSource: 'sample' | 'project' | 'default';
  settings: Settings;
  attachments: Attachment[];
  stale: boolean;
  testedAt: string | null;
  report: RequestReport | null;
  summaryLine: string | null;
  message: string | null;
  lock: LockResult | null;
  override: Override | null;
  completed: { at: string; overridden: boolean } | null;
  fairUse: { ok: boolean; usedGbSeconds: number; usedRuns: number; capGbSeconds: number; capRuns?: number };
  /** The saved result of a spent month: nothing more is asked of the server for it. */
  saved?: boolean;
  reworded: { text: string; at: string } | null;
  handTo: { label: string; from: 'graph' | 'fallback' } | null;
  couldNotRead: string | null;
  presentation: boolean;
  sentAt?: string | null;
}
export interface PortalView {
  /** A plain sentence instead of the documents, when they cannot be shown. */
  note?: string;
  seenBefore?: string[];
  /** Said above the list when the app is stopped for the month. */
  note?: string;
  tested: boolean;
  allIn: boolean;
  slots: { name: string; status: 'pass' | 'fail' | 'waiting' | 'check'; why: string | null; todo?: string; required?: boolean }[];
  message: string | null;
  optionalFailed?: boolean;
  accepted?: boolean;
  place?: { file: string; choices: { id: string; name: string }[] }[];
}
export interface QueueRow {
  key: string;
  summary: string;
  daysWaiting: number;
  line: string;
  missing: number;
}
export interface HomeData {
  projects: { key: string; name: string }[];
  items: { key: string; summary: string; attachments: number; sample: boolean; summaryLine: string | null }[];
  fairUse: { ok: boolean };
  presentation?: boolean;
  canMakeSampleProject?: boolean;
  isAdmin?: boolean;
}
export interface AdminData {
  siteAdmin?: boolean;
  settings: Settings;
  defaults: Settings;
  projects: { key: string; name: string }[];
  requestTypes?: { id: string; name: string }[];
  slots: Slot[];
  fairUse: { ok: boolean; usedGbSeconds: number; usedRuns: number; capGbSeconds: number; capRuns?: number; month: string };
  presentation: boolean;
  proposal: { slots: Slot[]; at: string; requestTypeId?: string; requestTypeName?: string } | null;
}
