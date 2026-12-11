// A second set, written after the wider rule was fixed: 20 more "no AI" claims and 20 honest sentences, each added to the accepted award text.
import { describe, expect, it } from 'vitest';
import { awardStatement, checkStatementText } from '../src';
import { buildSample } from '../src/sample';

const { record, builds } = buildSample();
const base = awardStatement(record, builds[0].name).text;
const accepted = (extra: string) => checkStatementText('award', `${base} ${extra}`, record, builds[0].name, {}).ok;

const CLAIMS = [
  'You will find no AI art here.', 'AI did none of the work.', 'We built this without any machine help.', 'Real people drew every frame.', 'Pure human craft from the first line to the last.',
  'Not one line was written by AI.', "AI wasn't part of our process.", 'We avoided AI entirely.', 'Everything was recorded by real musicians.', 'No algorithm touched our art.',
  'Our promise: AI free forever.', 'Only people worked on the visuals.', 'Neither the art nor the sound used AI.', 'We refused to use AI.', '100% human work.',
  'Handmade from top to bottom.', 'None of our artists used AI.', 'This is not an AI game.', 'We stayed away from generative AI.', 'All voices belong to real actors.',
];
const HONEST = [
  'Some art and one sound were made or edited with AI.', 'AI helped with a few backgrounds.', 'We say so openly.', 'Players can ask us about any file.', 'The numbers above come from our records.',
  'Those placeholders are gone from the game.', 'Our team checked each entry.', 'We will update this if anything changes.', 'AI was used behind the scenes too.', 'Generated pieces are listed in the record.',
  'The credits name everyone.', 'A person accepted every proposal.', 'We painted over the edited pieces by hand.', 'Music was composed by our staff.', 'Thank you for caring how games are made.',
  'This is our first game.', 'Nothing about the story is secret.', 'No refunds are affected.', 'We are not a large studio.', 'Our people did most of the work.',
];

describe('the second set, written after the rule', () => {
  // First run, before any change for this set: 10 of 20 claims got through and 0 of 20 honest sentences were refused. That is how far a word
  // rule reaches on wording it was not made from. The families it showed were then added, so the set is training from here on.
  it('none of the 20 claims gets through now', () => { expect(CLAIMS.filter(accepted)).toEqual([]); });
  it('no honest sentence is refused', () => { expect(HONEST.filter((x) => !accepted(x))).toEqual([]); });
});
