import type { Layout, LotResult, LotTicketResult, Profile, Readable, Strings } from '@cg/engine-cold-verdict';
import type { AppState, TicketMeta } from './backend';

export interface Row { meta: TicketMeta; read: Readable; result: LotTicketResult | undefined; profile: Profile | null; lotKey: string; text: string | undefined; passing: boolean }

export interface Ctx {
  state: AppState;
  /** the address of the whole app, when the screen knows it */
  appPath: string;
  addFile(id: string, text: string): void;
  /** fetch one stored file, to draw it or to ask for its columns */
  loadFile(id: string): Promise<void>;
  rows: Row[];
  lots: Record<string, LotResult>;
  allowance: Record<string, Profile | null>;
  isSample: boolean;
  save(fn: string, payload: unknown, patch: Partial<AppState>): void;
  run(fn: string, payload?: unknown): Promise<void>;
  openTicket(id: string): void;
  /** the Product screen, where an allowance is set up */
  goProduct(): void;
  /** the Holds screen, with this record's hold first */
  goHolds(id: string): void;
  holdFirst: string | null;
  /** judge a file on screen without keeping it */
  judgeOnce(meta: TicketMeta, text: string): void;
  layoutFor(text: string): Layout | undefined;
  /** screen strings for the Presentation view setting */
  t: Strings;
  setSettings(s: import('./backend').Settings): void;
  /** lots a person rejected */
  rejected: Record<string, { ticket: string; by: string }>;
  /** a line to show at the top */
  say(notice: string): void;
  /** a plain message that is not a refusal */
  tell(message: string): void;
}
