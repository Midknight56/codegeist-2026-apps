// What a build already says, offered as answers. Only a "yes" is ever offered: a build can show that a kit is in it, not that
// none is. The team confirms them; a question the team has answered is never touched.
import type { Answers, AnswerValue, Context } from './types';

/** The questions a kit in a build can answer. Every other question needs a person. */
export const IMPLIABLE = ['google.dataFormAds', 'google.dataFormAnalytics', 'apple.hasLogin', 'apple.thirdPartyLogin'] as const;

export interface Implied { id: string; value: AnswerValue; because: string }

export function impliedAnswers(ctx: Pick<Context, 'ios' | 'android'> & { answers: Answers }): Implied[] {
  const out: Implied[] = [];
  const offer = (id: string, because: string) => { if (!ctx.answers[id] && !out.some((o) => o.id === id)) out.push({ id, value: true, because }); };
  const has = (kits: { kind: string }[] | undefined, kind: string) => (kits ?? []).some((k) => k.kind === kind);
  if (has(ctx.android?.kits, 'ads')) offer('google.dataFormAds', 'The build holds an ads kit.');
  if (has(ctx.android?.kits, 'analytics')) offer('google.dataFormAnalytics', 'The build holds an analytics kit.');
  if (has(ctx.ios?.kits, 'login')) {
    offer('apple.hasLogin', 'The build holds a third party login kit.');
    offer('apple.thirdPartyLogin', 'The build holds a third party login kit.');
  }
  return out;
}
