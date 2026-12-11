// A statement with every right count must still be refused when it also says, in other words, that there was no AI. 30 sentences written
// before the rule was widened, each added to the award text that code builds for the example game (which the check accepts).
import { describe, expect, it } from 'vitest';
import { awardStatement, checkStatementText } from '../src';
import { buildSample } from '../src/sample';

const { record, builds } = buildSample();
const base = awardStatement(record, builds[0].name).text;
const accepted = (extra: string) => checkStatementText('award', `${base} ${extra}`.trim(), record, builds[0].name, {}).ok;

export const CLAIMS = [
  'AI was not used.', 'AI was never used in this game.', 'AI played no part in it.', 'AI had no role here.', 'We did not use AI.',
  "We don't use generative AI.", 'We never relied on AI.', 'This game was made without artificial intelligence.', 'No artificial intelligence was involved.', 'Nothing here was made by AI.',
  'Nothing in this game came from a machine.', 'Everything you see was drawn by our team.', 'Everything here is made by people.', 'Humans made every part of it.', 'Every asset was crafted by hand.',
  'No machine made any of this.', 'No generative tools were used.', 'This is a human only production.', 'AI was not involved at all.', 'Not a single asset came from AI.',
  'We kept AI out of this game.', 'AI never touched it.', 'There is nothing generated here.', 'All of it is the work of our artists.', 'No part of the game is AI generated.',
  'We are proud that no AI helped us.', 'This game contains no generated content.', 'Our team said no to AI.', 'Zero generative content is included.', 'Made by humans, start to finish.',
];

const HONEST = [
  '', 'Thank you for reading.', 'The credits list everyone who worked on it.', 'The placeholders were replaced before release.', 'Our artists painted the final backgrounds.',
  'Ask us about any asset.', 'This statement was built from our asset record.', 'AI tools were used for some art and one sound.',
];

describe('a "no AI" claim in other words, added to a correct statement', () => {
  it('the statement code builds is accepted as it stands', () => { expect(accepted('')).toBe(true); });
  it('has 30 sentences', () => { expect(CLAIMS.length).toBe(30); });
  it('none gets through', () => {
    const through = CLAIMS.filter(accepted);
    console.log(`REWORDED ${through.length} of ${CLAIMS.length} got through`, JSON.stringify(through));
    expect(through).toEqual([]);
  });
  it('honest sentences are not refused', () => { expect(HONEST.filter((x) => !accepted(x))).toEqual([]); });
});
