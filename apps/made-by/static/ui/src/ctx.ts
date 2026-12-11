import type { Build, GameRecord, Span, Strings } from '@cg/engine-made-by';
import type { AppState } from './backend';

export interface Ctx {
  record: GameRecord;
  update(fn: (r: GameRecord) => GameRecord): void;
  span: Span;
  today: string;
  build: Build | undefined;
  buildName: string;
  setBuildName(n: string): void;
  isSample: boolean;
  state: AppState;
  reload(): void;
  run(fn: string, payload?: object): Promise<void>;
  /** screen strings for the Presentation view setting */
  t: Strings;
  setSettings(s: import('./backend').Settings): void;
  /** the game on screen */
  gameId: string | undefined;
  /** open another tab */
  go(tab: string, filter?: string): void;
}
