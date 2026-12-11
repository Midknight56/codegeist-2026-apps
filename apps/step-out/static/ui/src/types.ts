import type { Declaration, Rules } from '@cg/engine-step-out';

export interface Init {
  /** Set when the site reached its monthly fair use: the one message, and nothing else can be done but erase. */
  fairUseReached?: string;
  accountId: string;
  isKeeper: boolean;
  keeperSet: boolean;
  isAdmin: boolean;
  canMakeSampleProject?: boolean;
  sampleProject?: string | null;
  settings: { rules: { ownershipThresholdPercent: number; formerEmployerYears: number; keeperIsDeputy: boolean }; counterpartyFieldId?: string; excludedFieldId?: string; approversFieldId?: string; autoExclude?: boolean; defaultNeeded: number };
  myCount: number;
  presentation?: boolean;
  round: { at: string; nothingNew: boolean } | null;
}
export interface PanelView {
  why?: string;
  nearOwn?: string[];
  roundDue?: number;
  presentation?: boolean;
  key: string;
  counterparty: string;
  counterpartySource: 'field' | 'property' | 'none';
  approvers: string[];
  needed: number;
  line: string;
  mustStepOut: boolean;
  viewerIsKeeper: boolean;
  valid: boolean;
  decides: string[];
  canHandOver: boolean;
  noted: boolean;
  couldNotRead?: string | null;
  leaving?: string;
  leavingAlso?: string;
  near?: { declared: string; name: string }[];
  incoming?: string;
  approversHidden?: boolean;
  approverIds?: string[];
  canUndo?: boolean;
  lookupFailed?: string;
  warning?: string | null;
}
export interface RegisterData {
  rows: { person: string; name: string; declarations: Declaration[] }[];
  round: { person: string; name: string; answer: { at: string; nothingNew: boolean } | null }[];
  deputies: Record<string, string[]>;
  keepers: string[];
  names?: Record<string, string>;
  rules: Rules;
  aliases?: [string, string][];
  roster?: string[];
}
