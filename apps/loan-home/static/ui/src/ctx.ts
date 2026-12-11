import type { GateConfig, Loan, Strings } from '@cg/engine-loan-home';
import type { AppState, Settings } from './backend';

export interface Ctx {
  state: AppState;
  loan: Loan;
  config: GateConfig;
  today: string;
  isSample: boolean;
  /** change the loan and save it */
  update(fn: (l: Loan) => Loan): void;
  saveConfig(c: GateConfig): void;
  /** a write the server makes, then back to the board */
  run(fn: string, payload?: object): Promise<void>;
  go(screen: string, objectNumber?: string): void;
  /** show another loan of the site */
  open(reference: string, screen: string): void;
  /** screen strings for the Presentation view setting */
  t: Strings;
  /** a write the server makes; its new state is shown on the same page */
  send(fn: string, payload?: object): Promise<void>;
  setSettings(s: Settings): void;
}
