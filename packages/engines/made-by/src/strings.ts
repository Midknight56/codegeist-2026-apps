/** Outside brand and product names. With Presentation view on, no screen shows one. */
export const OUTSIDE_NAMES = ['Teamwork Graph', 'Jira', 'Confluence', 'Rovo', 'Atlassian', 'Forge', 'Steam', 'itch', 'Epic', 'IGDA', 'Unity', 'Unreal', 'Godot', 'Midjourney', 'Photoshop', 'Meshy', 'ElevenLabs'];
/** Words that mark data as made up. With Presentation view on, no screen shows one. */
export const SAMPLE_WORDS = ['sample', 'made up', 'fake', 'simulated', 'pretend', 'test data', 'demo data'];

/** The outside names and sample words found in a text, whatever their case. */
export function leaks(text: string): string[] {
  const out: string[] = [];
  for (const n of OUTSIDE_NAMES) if (new RegExp('\\b' + n + '\\b', 'i').test(text)) out.push(n);
  for (const w of SAMPLE_WORDS) if (new RegExp('\\b' + w + '\\b', 'i').test(text)) out.push(w);
  return out;
}

export interface Strings {
  loadSample: string;
  firstRunNote: string;
  nextBuild(name: string): string;
  removeTitle: string;
  removeButton: string;
  removedHint: string;
  presentationTitle: string;
  presentationNote: string;
}

/** Every screen string that can hold an outside name or a sample word, in one place. */
export function strings(presentation: boolean): Strings {
  return {
    loadSample: 'Load Lanternfall',
    firstRunNote: presentation ? 'Lanternfall is one game with 214 assets and a cast of 64 people. Clear it with one click in Settings.' : 'Lanternfall is a made up game with 214 assets and a cast of 64 people. Remove it with one click in Settings.',
    nextBuild: (name) => `Use the file list of build ${name}`,
    removeTitle: presentation ? 'Clear the record' : 'Remove the sample',
    removeButton: presentation ? 'Clear the record' : 'Remove the sample',
    removedHint: presentation ? 'The loaded assets and cast are removed. Your own entries and other games stay.' : 'Only what the sample made is removed. Nothing else is touched.',
    presentationTitle: 'Presentation view',
    presentationNote: 'For sharing your screen. Shows plain words in place of outside names and hides the data banners. Numbers and behaviour do not change.',
  };
}

/** With Presentation view on, outside names in a line that came from the server are swapped for plain words. */
export function plain(text: string, presentation: boolean): string {
  if (!presentation) return text;
  const swaps: [string, string][] = [['added to Confluence', 'added to your pages'], ['Jira admins, and', 'Admins, and'], ['asks Jira', 'asks the site'], ['the Jira groups', 'your groups'], ['Teamwork Graph', 'work graph'], ['Confluence page history', 'page history'], ['Confluence pages', 'pages'], ['Confluence', 'page'], ['Jira groups', 'your groups'], ['Jira', 'site']];
  return swaps.reduce((t, [from, to]) => t.split(from).join(to), text);
}
