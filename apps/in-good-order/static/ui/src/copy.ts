import { FAIR_USE_FULL } from '../../../src/fair-use';
// Every sentence on screen that holds an outside brand, product or tool name, or a word about the sample, lives here.
// "Presentation view" (a setting, off by default) swaps the outside names for plain words and drops the sample words, for filming.
// Numbers and behaviour do not change. test/presentation.test.ts checks that no other file of the screens holds such a name.

/** The outside names the screens could show. The test looks for each of these. */
export const OUTSIDE_NAMES = ['Rovo', 'Jira', 'Atlassian', 'Confluence', 'Forge', 'Teamwork Graph', 'Marketplace', 'pdf.js', 'Slack'];
/** Words that tell a viewer the data is made up. */
export const SAMPLE_WORDS = ['sample', 'made up', 'Sample'];

export interface Copy {
  sampleBanner: string | null;
  sampleBannerRest: string | null;
  addCleanCopies: string | null;
  removeSample: string | null;
  removeSampleYes: string | null;
  messageNote: string;
  rewordTitle: string;
  askReword: string;
  rewordedNote: string;
  adminProposeTitle: string;
  adminPrivacy: string;
  adminSample: string | null;
  sampleTag: string | null;
  homeChoiceSample: string | null;
  homeSetupHint: string;
  homeAdminOnly: string;
  /** The admin note about how the limits were set; {files}, {wrong} and {judged} are filled in. */
  adminBench: string;
  homeSampleButton: string | null;
  /** An empty site: a button that makes a project to try the app in. Null in Presentation view. */
  homeMakeProject: string | null;
  homeMakeProjectHint: string | null;
  portalHeading: string;
  firstRunLine: string;
}

export function copy(presentation: boolean): Copy {
  if (presentation) {
    return {
      sampleBanner: null,
      sampleBannerRest: null,
      addCleanCopies: null,
      removeSample: null,
      removeSampleYes: null,
      messageNote: 'The text is built from the check results. The assistant is not needed.',
      rewordTitle: 'To have it reworded, ask the assistant in chat. Code checks every file it names.',
      askReword: 'Ask the assistant to reword',
      rewordedNote: 'Reworded by the assistant. Code confirmed every file, page and reason in it.',
      adminProposeTitle: 'The assistant can propose a list from your policy. It is used only after you accept it here.',
      adminPrivacy: 'No file and no file content is stored. Only the results and a short code for each file are, so a file the same customer sends again can be named. Nothing leaves the platform. No model sees a file.',
      adminSample: null,
      sampleTag: null,
      homeChoiceSample: null,
      adminBench: 'These are the default limits. Real photos differ. Move a limit if your customers\' files need it.',
    homeSetupHint: 'Pick the documents a request type needs, under the app settings.',
    homeAdminOnly: 'An admin of the site sets the document list.',
      homeSampleButton: null,
      homeMakeProject: null,
      homeMakeProjectHint: null,
      portalHeading: 'Your documents',
      firstRunLine: 'A request moves on only when every document sent can be read and is complete.',
    };
  }
  return {
    sampleBanner: 'Starter request.',
    sampleBannerRest: 'Harlow Mutual, a made up firm. The files were drawn and written for this starter request.',
    addCleanCopies: 'Add the clean copies',
    removeSample: 'Remove the starter',
    removeSampleYes: 'Yes, remove this request',
    messageNote: 'The text is built from the check results. Rovo is not needed.',
    rewordTitle: 'To have it reworded, ask the In Good Order agent in Rovo chat. Code checks every file it names.',
    askReword: 'Ask Rovo to reword',
    rewordedNote: 'Reworded by the Rovo agent. Code confirmed every file, page and reason in it.',
    adminProposeTitle: 'The In Good Order agent can propose a list from your policy. It is used only after you accept it here.',
    adminPrivacy: 'No file and no file content is stored. Only the results and a short code for each file are, so a file the same customer sends again can be named. Nothing leaves Atlassian. No model sees a file.',
    adminSample: 'The starter. The home page loads a starter request. Its panel has "Remove the starter", which deletes only what the starter made.',
    sampleTag: ' (starter)',
    homeChoiceSample: 'Makes one request, "Open a business account", with 6 files in the project you pick. Everything it makes is marked, and one button takes it all away.',
    adminBench: 'These are our defaults, set on {files} files we made ourselves ({wrong} wrong calls out of {judged}).',
    homeSetupHint: 'Pick the documents a request type needs. Open Jira settings, then Apps, then In Good Order.',
    homeAdminOnly: 'A Jira admin sets the document list.',
    homeSampleButton: 'Load the starter request',
    homeMakeProject: 'Create a starter project',
    homeMakeProjectHint: 'No service project was found on this site. This makes one named Harlow Mutual desk (with a number if that name is taken), with its queues and customer portal, and puts the starter request in it. "Remove the starter" takes the project away again. Requests you add are kept, and then the project stays.',
    portalHeading: 'Your documents',
    firstRunLine: 'A request moves on only when every document sent can be read and is complete.',
  };
}

/** A note about a file. With Presentation view on, the editing tool is not named. */
export const shownInfo = (info: string, presentation: boolean): string => (presentation ? info.replace(/ \(last tool: [^)]*\)/, '') : info);

/** What a failed call says on screen: the platform's own prefix ("There was an error invoking the function - ") is dropped. */
export { FAIR_USE_FULL };
/** The pause is a notice, not a fault. */
export const bannerOf = (text: string) => (text === FAIR_USE_FULL ? 'banner info' : 'banner error');
export function plainError(e: unknown): string {
  const text = String((e as { message?: string })?.message ?? e).replace(/^.*?There was an error invoking the function\s*-\s*/s, '').trim();
  return text;
}
