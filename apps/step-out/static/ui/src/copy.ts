// Every sentence on screen that holds an outside brand, product or tool name, or a word about the sample, lives here.
// "Presentation view" (the keeper's switch, off by default) swaps the outside names for plain words and drops the sample words, for filming.
// Numbers and behaviour do not change. test/presentation.test.ts checks that no other screen file holds such a name.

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
  intro: string;
  sampleChoice: { title: string; text: string; button: string } | null;
  /** An empty site: a project with one work item to try the live steps. Null in Presentation view. */
  projectChoice: { title: string; text: string; button: string; remove: string; removeYes: string } | null;
  sampleBanner: { head: string; text: string; remove: string; removeYes: string } | null;
  sampleHeader: string;
  /** Beside the look back count of the made up firm. Empty in Presentation view. */
  sampleLookBackNote: string;
  registerHint: string;
  keeperHint: (keeperSet: boolean) => string;
  helpWriteTitle: string;
  noKeeper: string;
  privacy: string;
  presentationLabel: string;
  proposalHint: string;
}

export function copy(presentation: boolean): Copy {
  const shared = { presentationLabel: 'Show plain words instead of product names. Numbers and behaviour do not change.' };
  if (presentation) {
    return {
      ...shared,
      intro: 'Spot declared interests before a deal is approved. Step Out knows who must stay out of it, and who decides instead.',
      sampleChoice: { title: 'Load the starter firm', text: 'A firm with 8 people, 6 declarations and 41 approvals. Nothing is written to your work tracker.', button: 'Load the starter firm' },
      projectChoice: { title: 'Create a starter project', text: 'This makes a starter project named Marlow and Finch with one work item, "Approve the Northwind Ltd order". Its approver has a declared share in Northwind Ltd, so you see who must step out. You can take it away again.', button: 'Create a starter project', remove: 'Remove the starter', removeYes: 'Yes, remove the starter' },
      sampleBanner: null,
      sampleHeader: 'Marlow and Finch. Purchasing approvals, as the compliance lead sees them.',
      sampleLookBackNote: '',
      registerHint: 'Declare your own interests.',
      keeperHint: (set) => (set ? 'A keeper is set.' : 'No keeper is set yet. An admin can name one under Settings.'),
      helpWriteTitle: 'Or ask the assistant in chat to write it from a plain sentence.',
      noKeeper: 'No keeper is set. An admin has to name the first keeper.',
      privacy: 'No declaration is sent outside this app. Step Out never sends your register to a model on its own: only the answers you ask for appear in chat. If an account is closed, its declarations are erased.',
      proposalHint: 'The assistant can propose that two names are one firm. You accept or reject each proposal.',
    };
  }
  return {
    ...shared,
    intro: 'Spot declared interests before a deal is approved. Step Out knows who must stay out of it, and who decides instead.',
    projectChoice: { title: 'Create a starter project', text: 'No work item to try it on? This makes a project named Marlow and Finch (with a number if that name is taken) with one work item, "Approve the Northwind Ltd order", and opens it. Its approver has a declared share in Northwind Ltd, so you see who must step out. If there is no keeper yet, you become the keeper. "Remove the starter" takes the project away again. Work items you add are kept, and then the project stays.', button: 'Create a starter project', remove: 'Remove the starter', removeYes: 'Yes, remove the starter' },
    sampleChoice: { title: 'Load the starter firm', text: 'A made up firm, Marlow and Finch: 8 people, 6 declarations, 41 approvals. It makes nothing in your Jira. Look around, then remove it.', button: 'Load the starter firm' },
    sampleBanner: { head: 'Starter.', text: 'Marlow and Finch is made up. Nothing here is in your Jira.', remove: 'Remove the starter', removeYes: 'Yes, remove the starter' },
    sampleHeader: 'Starter: Marlow and Finch. Purchasing approvals, as the compliance lead sees them.',
    sampleLookBackNote: 'This count is from a made up firm, Marlow and Finch. It is not a measured rate.',
    registerHint: 'Declare your own interests.',
    keeperHint: (set) => (set ? 'A keeper is set.' : 'No keeper is set yet. A Jira admin can name one under Settings.'),
    helpWriteTitle: 'Or ask the Step Out agent in Rovo chat to write it from a plain sentence.',
    noKeeper: 'No keeper is set. A Jira admin has to name the first keeper.',
    privacy: 'No declaration is sent outside this app. Step Out never sends your register to a model on its own: only the answers you ask for appear in chat. If an account is closed, its declarations are erased.',
    proposalHint: 'Rovo can propose that two names are one firm. You accept or reject each proposal.',
  };
}
