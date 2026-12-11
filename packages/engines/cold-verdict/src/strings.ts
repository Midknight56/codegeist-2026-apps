import { HEAT_NOTE } from './analysis';

/** Outside brand, regulator and product names. With Presentation view on, no screen shows one. */
export const OUTSIDE_NAMES = [
  'Health Canada', 'GUI-0069', 'WHO', 'World Health', 'IQVIA', 'ICH', 'Pharmacopoeia', 'Teamwork Graph', 'Jira', 'Confluence', 'Rovo', 'Atlassian', 'Forge',
  'Sensitech', 'Berlinger', 'Testo', 'LogTag',
];
/** Words that mark data as made up. With Presentation view on, no screen shows one. */
export const SAMPLE_WORDS = ['sample', 'made up', 'fake', 'simulated', 'pretend', 'test data', 'demo data'];

/** The outside names and sample words found in a text, whatever their case. */
export function leaks(text: string): string[] {
  const out: string[] = [];
  // an acronym such as WHO is matched in capitals only, so the word "who" is not a leak
  for (const n of OUTSIDE_NAMES) {
    const flags = n === n.toUpperCase() ? '' : 'i';
    if (new RegExp('\\b' + n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', flags).test(text)) out.push(n);
  }
  for (const w of SAMPLE_WORDS) if (new RegExp('\\b' + w + '\\b', 'i').test(text)) out.push(w);
  return out;
}

export interface Strings {
  loadSample: string;
  firstRunNote: string;
  removeTitle: string;
  removeButton: string;
  removedHint: string;
  presentationTitle: string;
  presentationNote: string;
  /** the note beside the heat figure */
  heatNote: string;
  /** the Method page: why the heat figure is not the verdict */
  methodHeat: string;
  /** the Method page: where the words come from */
  sources: string[];
}

const FULL_SOURCES = [
  'Health Canada, GUI-0069: "All excursions must be investigated and any decision to retain or dispose of affected stock must be based on evidence such as stability data, with technical justification."',
  'WHO Technical Report Series 961, Annex 9, section 8.2.2: "Do not release until checks have been completed satisfactorily."',
  'WHO Technical Report Series 961, Annex 9, section 6.2: "Product stability data must demonstrate the acceptable temperature excursion time during transport."',
  'The statuses release, hold and reject are the words of the WHO guide.',
];
const PLAIN_SOURCES = [
  'A national regulator\'s guide for good distribution practice. "All excursions must be investigated and any decision to retain or dispose of affected stock must be based on evidence such as stability data, with technical justification."',
  'A global health agency\'s report on the transport of vaccines, on release: "Do not release until checks have been completed satisfactorily."',
  'The same report, on transport: "Product stability data must demonstrate the acceptable temperature excursion time during transport."',
  'The statuses release, hold and reject are the words of that report.',
];

/** Every screen string that can hold an outside name or a sample word, in one place. */
export function strings(presentation: boolean): Strings {
  return {
    loadSample: 'Load lot L-2291',
    firstRunNote: `Lot L-2291 is one product and three temperature records. ${presentation ? 'Clear them' : 'Remove them'} with one click in Settings.`,
    removeTitle: presentation ? 'Clear the records' : 'Remove the sample',
    removeButton: presentation ? 'Clear the records' : 'Remove the sample',
    removedHint: presentation ? 'The loaded records and product are removed. Your own records stay.' : 'Only what the sample made is removed. Nothing else is touched.',
    presentationTitle: 'Presentation view',
    presentationNote: 'For sharing your screen. Shows plain words in place of outside names and hides the data banners. Numbers and behaviour do not change.',
    heatNote: presentation ? 'This figure may not be appropriate for this kind of product (the national regulator\'s guide).' : HEAT_NOTE,
    methodHeat: presentation
      ? 'One temperature that stands for the whole period. Kept that long, it gives the same heat load as the temperatures that were seen. The formula uses readings in kelvin. T = (H/R) / (-ln( (sum of w_i x exp(-H / (R x T_i))) / (sum of w_i) )), with H/R = 10,000 K. Each w_i is the time each reading stands for. It is a supporting number and never the verdict. For fridge, frozen and biologic products it is shown in grey. The national regulator\'s guide says it may not suit products that need a fridge or a freezer, or biologics.'
      : 'One temperature that stands for the whole period. Kept that long, it gives the same heat load as the temperatures that were seen. The formula uses readings in kelvin. T = (H/R) / (-ln( (sum of w_i x exp(-H / (R x T_i))) / (sum of w_i) )), with H/R = 10,000 K. Each w_i is the time each reading stands for. It is a supporting number and never the verdict. For fridge, frozen and biologic products it is shown in grey. The Health Canada guide GUI-0069 says it may not suit products that need a fridge or a freezer, or biologics.',
    sources: presentation ? PLAIN_SOURCES : FULL_SOURCES,
  };
}

/** With Presentation view on, outside names in a line that came from the server are swapped for plain words. */
export function plain(text: string, presentation: boolean): string {
  if (!presentation) return text;
  const swaps: [string, string][] = [['added to Confluence', 'added to your pages'], ['Jira admins, and', 'Admins, and'], ['asks Jira', 'asks the site'], ['the Jira groups', 'your groups'], ['Teamwork Graph', 'work graph'], ['Confluence page history', 'page history'], ['Confluence pages', 'pages'], ['Confluence', 'page'], ['Jira groups', 'your groups'], ['Jira', 'site']];
  return swaps.reduce((t, [from, to]) => t.split(from).join(to), text);
}
