// Every sentence on screen that holds an outside brand, product or tool name, or a word about the sample, lives here.
// "Presentation view" (the person's own switch, off by default) swaps the outside names for plain words and drops the sample words, for filming.
// Numbers and behaviour do not change. test/presentation.test.ts checks that no other screen file holds such a name.

import { listing } from './listing';

export const OUTSIDE_NAMES = ['Rovo', 'Jira', 'Atlassian', 'Confluence', 'Forge', 'Teamwork Graph', 'Marketplace', 'Slack'];
export const SAMPLE_WORDS = ['sample', 'made up'];

/** Words from the server (a "Could not read" line, an error) with the outside names and the words about made up data swapped in Presentation view. */
export function scrub(text: string, presentation: boolean): string {
  if (!presentation) return text;
  const swaps: [RegExp, string][] = [
    [/\bthe Teamwork Graph\b/gi, 'the work graph'], [/\bTeamwork Graph\b/gi, 'work graph'],
    [/\bno Confluence\b/gi, 'no wiki'], [/\bConfluence pages\b/gi, 'wiki pages'], [/\bConfluence\b/gi, 'the wiki'],
    [/\bJira\b/gi, 'the work tracker'], [/\bAtlassian\b/gi, 'the platform'], [/\bRovo\b/gi, 'the assistant'],
    [/\bForge\b/gi, 'the platform'], [/\bMarketplace\b/gi, 'the app store'], [/\bSlack\b/gi, 'chat'],
    [/\bthe sample /gi, 'the '], [/\b(sample|made up|fake)\b/gi, 'example'], [/\btest(s|ed|ing)?\b/gi, 'check$1'],
  ];
  return swaps.reduce((out, [re, to]) => out.replace(re, to), text);
}

export interface Copy {
  introCount: string;
  sampleChoice: { title: string; text: string; button: string } | null;
  /** An empty site: a project to count in. Null in Presentation view. */
  projectChoice: { title: string; text: string; button: string; remove: string; removeYes: string } | null;
  sampleBanner: { head: string; text: string } | null;
  draftForMeTitle: string;
  askDraft: string;
  confluenceButtonTitle: string;
  confluenceButton: string;
  privacyOnly: string;
  privacyStored: string;
  presentationLabel: string;
  sampleDraftNotSaved: string | null;
  sampleFormNotSaved: string | null;
  sampleLooking: string | null;
}

/** In the listing copy (Jira only) no sentence names the wiki. */
function jiraOnly(c: Copy): Copy {
  const only = (s: string) => s.replace('your work tracker and your wiki', 'your work tracker').replace('Jira and Confluence', 'Jira');
  return { ...c, introCount: only(c.introCount), privacyOnly: only(c.privacyOnly) };
}

export function copy(presentation: boolean): Copy {
  const c = fullCopy(presentation);
  return listing() ? jiraOnly(c) : c;
}

function fullCopy(presentation: boolean): Copy {
  const shared = { presentationLabel: 'Show plain words instead of product names. Numbers and behaviour do not change.' };
  if (presentation) {
    return {
      ...shared,
      introCount: 'Counts what you finished in your work tracker and your wiki, as you. Your ledger is counted fresh. A copy is kept for ten minutes, for follow up questions.',
      sampleChoice: { title: 'See a starter year', text: 'A year of 143 finished things, with a draft that left the largest ones out. Nothing in it is saved.', button: 'See a starter year' },
      projectChoice: { title: 'Create a starter project', text: 'This makes a starter project named My Year work with 3 finished work items assigned to you, then counts them. You can take it away again.', button: 'Create a starter project', remove: 'Remove the starter project', removeYes: 'Yes, remove the starter project' },
      sampleBanner: null,
      draftForMeTitle: 'Each sentence needs proof: click your work on the right. "Start from my work" or the assistant writes a first draft.',
      askDraft: 'Ask the assistant to draft this',
      confluenceButtonTitle: 'Writes your draft to a new page in a space you name.',
      confluenceButton: 'Write to a wiki page',
      privacyOnly: 'Every count runs as you, so you see only what you may see in your work tracker and your wiki. There is no manager view and no ranking.',
      privacyStored: 'Under your own account: the draft you choose to save, your form and your view setting, and your count of runs for two days. Your ledger is not stored. It is counted again each time. A copy is kept for ten minutes so the assistant can answer follow up questions, then it is erased. A draft you do not open for 365 days is erased. A closed account has all of it erased.',
      sampleDraftNotSaved: null,
      sampleFormNotSaved: null,
      sampleLooking: null,
    };
  }
  return {
    ...shared,
    introCount: 'Counts what you finished in Jira and Confluence, as you. Your ledger is counted fresh. A copy is kept for ten minutes, for follow up questions.',
    sampleChoice: { title: 'See a starter year', text: 'A made up person, Sam Rivera, with 143 finished items. Look around first. It is marked as a starter on every screen.', button: 'See a starter year' },
    projectChoice: { title: 'Create a starter project', text: 'Nothing of yours to count yet? This makes a project named My Year work (with a number if that name is taken) with 3 finished work items assigned to you, then counts them. "Remove the starter project" takes it away again. Work items you add are kept, and then the project stays.', button: 'Create a starter project', remove: 'Remove the starter project', removeYes: 'Yes, remove the starter project' },
    sampleBanner: { head: 'Starter year.', text: 'Sam Rivera is made up. Nothing here is yours, and nothing you type here is saved.' },
    draftForMeTitle: 'Each sentence needs proof: click your work on the right. "Start from my work" or the My Year agent writes a first draft.',
    askDraft: 'Ask Rovo to draft this',
    confluenceButtonTitle: 'Writes your draft to a new page in a space you name.',
    confluenceButton: 'Write to a Confluence page',
    privacyOnly: 'Every count runs as you, so you see only what you may see in Jira and Confluence. There is no manager view and no ranking.',
    privacyStored: 'Under your own account: the draft you choose to save, your form and your view setting, and your count of runs for two days. Your ledger is not stored. It is counted again each time. A copy is kept for ten minutes so the Rovo agent can answer follow up questions, then it is erased. A draft you do not open for 365 days is erased. A closed account has all of it erased.',
    sampleDraftNotSaved: 'A starter draft is not saved.',
    sampleFormNotSaved: ' (Not saved: this is the starter.)',
    sampleLooking: 'You are looking at the starter year. Count your own work to save or delete a draft.',
  };
}
