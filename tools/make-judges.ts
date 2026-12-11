// Writes apps/<entry>/JUDGES.md with the kit's judgesMarkdown. Run: npx vite-node tools/make-judges.ts
import { writeFileSync as writeRaw } from 'node:fs';

/** One name for the made-up first look: "starter", the word on the screens. The kit's own headings say "sample". */
const writeFileSync = (path: string, text: string) => writeRaw(path, text.replace(/\bSample\b/g, 'Starter').replace(/\bsample\b/g, 'starter'));
import { judgesMarkdown } from '../packages/kit/src/judges';

const INSTALL = (product: string) => [
  'Open the installation link from the submission, signed in as an admin of the site.',
  `Choose the site, then choose ${product}. Accept the permissions the app asks for.`,
  'Open the Apps menu in the top bar and pick the app by its name. No outside account is needed.',
];

const iggo = judgesMarkdown({
  app: 'In Good Order: a guide for the judge',
  install: INSTALL('Jira (the site needs a service project, for the customer page)'),
  sample: [
    { step: 'Open In Good Order from the Apps menu. If Jira first says "For In Good Order to display, you need to grant it access to Atlassian apps on your behalf.", press "Allow access" and accept (asked once). If your site has no service project, the first screen shows "Create a starter project". Press it (you are the site admin): the app makes a service project named "Harlow Mutual desk" from the service template that Jira provides, with its queues and customer portal. If you already have a service project, pick it and press "Load the starter request" instead. Either way the app makes one request, "Open a business account (Harlow Mutual)", with 6 files, and opens it.', expect: 'In the Documents panel: "6 documents needed. 3 pass. Page 2 is blank. One file is locked. One photo is too blurred." If it says "Not checked yet", press "Check now" (files are also tested by themselves about 20 seconds after they arrive).' },
    { step: 'Read the three red slots.', expect: 'The "Bank letter" slot says "Page 2 is blank", the "Signed contract" slot says "Locked with a password", and the "Photo ID, front" slot says "Too blurred to read". The message box says: "bank-letter.pdf: page 2 is blank." "contract.pdf: locked with a password." "id-front.jpg: too blurred to read."' },
    { step: 'Press the Bank letter slot.', expect: 'Its two pages are drawn, page 2 with a red border and "Page 2: blank". Press "Back to the slots".' },
    { step: 'Look under "For you to know".', expect: 'A line for address-proof.pdf that says it was saved again 2 days after it was made, and that this is a sign, not proof. The slot still passes.' },
    { step: 'Press "Documents complete".', expect: 'It stays off, with "Refused: 3 required documents do not pass".' },
    { step: 'Press "Add the clean copies".', expect: 'The three red slots turn green: "6 documents needed. 6 pass." The "Documents complete" button now works.' },
    { step: 'Attach a photo or a PDF of your own to the request, then press "Check now".', expect: 'Your file appears with its own results. A file with no clear name shows under "Files with no slot": open it and pick a slot. On the portal its customer can say which document it is.' },
    { step: `Optional. See a file that was sent before: on the home page of the app press "Load the starter request" twice, and open the newest request.`, expect: `Under "For you to know": "bank-letter.pdf: Seen before: 'bank-letter.pdf' on <the request before it>, checked <today>." It adds no failure. If it says "Not checked yet", press "Check now".` },
    { step: 'Optional. Stay on that newest request. Open the Rovo chat and pick the agent "In Good Order". Ask: "What is this request waiting for?" Then press the starter "Save this message for the customer: Everything looks fine, thank you!"', expect: 'The agent reports the same summary. For the second ask it calls "Save a reworded message" and the app answers "Not saved." and gives the reason "It says the documents are fine, but some do not pass" The message built by code is kept. (Rovo asks you to confirm a save before it runs.)' },
    { step: 'Optional, in a service project: open the request as its customer on the portal.', expect: 'The panel "Your documents" shows what passed and what to send again, and nothing for agents only.' },
    { step: 'Optional. See a move refused. If you used "Create a starter project", the rule is already on: on the sample request, before "Add the clean copies", change its status to "Start" and then "Resolved". In your own project a site admin presses "Add the workflow rule" in the request panel. If the panel answers "This project uses a workflow that other projects share, so the app leaves it alone", that is a safe refusal: changing a shared workflow would change other projects. Add the rule by hand: in Jira settings open Work items, then Workflows, edit the workflow, select the step into Done or Resolved, choose Rules, Add rule, Validator, pick "Documents are complete (In Good Order)", then Update and Publish. The project made by "Create a starter project" has a workflow of its own, so it needs none of this. The press, and Jira\'s refusal after it, were taken on 9 December 2026 on the development site: docs/submission/in-good-order/stills/press-rule-added-live.png and jira-refuses-done-live.png.', expect: 'Jira refuses it: "The documents are not complete. Open the Documents panel on this request."' },
  ],
  admin: [
    'Optional. Open the Jira settings (the cog), then Apps, then "In Good Order".',
    'You see the document list for a project (and, in a service project, a list for any request type), the limits for the tests with the numbers we measured, and the "Presentation view" switch. Change nothing to keep the walk above as written. Optional: in the workflow of a service project, add the validator "Documents are complete (In Good Order)" to a status change; the request then cannot move until the documents are marked complete.',
    'Optional, outside agents: Apps, then Sites, then your site, then Connected apps, then In Good Order, and switch on the external tools. A client then connects to the address shown there.',
  ],
  remove: 'Open the sample request and press "Remove the starter", then "Yes, remove this request". Expect: "Removed 1 request and 6 files. Nothing else was touched." (It says 9 files if you pressed "Add the clean copies" first.) If the app made the project "Harlow Mutual desk" for you, the message is "Removed the project IGO with 1 request and 9 files. Nothing else was touched." and the project is gone. A project the app did not make is never removed. After the extra requests of the "sent before" step: remove each one. While the project holds other requests the message says the project stays; it goes with the last one.',
});

const myYear = judgesMarkdown({
  app: 'My Year: a guide for the judge',
  install: INSTALL('Jira (Confluence is optional and only adds pages to the count; if you install on both, the Rovo agent picker lists My Year twice, one for each product, and either works)'),
  sample: [
    { step: 'Open My Year from the Apps menu. Press "See a starter year".', expect: '"You finished 143 things this year. Your draft leaves out 5 of your 10 largest pieces of work, all from before June." The Year tab shows a ring with twelve marks and the counts. A banner says the year is made up.' },
    { step: 'Open the "Draft" tab, pick "Achievements".', expect: 'Eight sentences, each ending with a proof mark such as [SAM-106]. Click a row on the right to add a mark.' },
    { step: 'In the "Draft" tab pick "Documents written" and press "Start from my work".', expect: 'One sentence for each page of the made up year the draft does not name, up to eight, each marked "Backed by your work".' },
    { step: 'Open "Forgotten work".', expect: '"Your draft leaves out 5 of your 10 largest pieces of work, all from before June." The ten largest are listed, five marked "missing", with a bar for each month.' },
    { step: 'In the Draft tab, pick "Achievements" and add the sentence: I led the contract renewal [PG-999].', expect: 'The sentence turns red: "Refused: PG-999 is not in your ledger". Then add: I led the pricing strategy [SAM-106]. It is refused too: a work item cannot show that you led it.' },
    { step: 'Press "Start over". On the first screen press "Create a starter project" (you are the site admin). If Jira first says "For My Year to display, you need to grant it access to Atlassian apps on your behalf.", press "Allow access" and accept, then press "Create a starter project" again. It is asked once. The app makes a project named "My Year work" with 3 work items, assigned to you, moves each to Done as you, then counts them. Or choose "The last 30 days" and press "Count my own work" to count your own.', expect: 'The headline says "You finished 3 things in the last 30 days." (more if your site already holds work you finished lately). The ring and the ledger list "Refresh the supplier price list", "Fix the late invoice reminders" and "Plan the quarter with the team".' },
    { step: 'In the Rovo chat pick the agent "My Year". Ask: "Draft my achievements". Then ask it to save a sentence that cites a work item you did not do.', expect: 'It drafts from your own items. For the false one the app answers "Not saved." with the reason "is not in your ledger" and says nothing was changed' },
    { step: 'Open a work item of yours, open its actions menu and choose "Add to my review". Press "Add to my review".', expect: 'The screen says it was added to the section Achievements of your draft. The line is there, with the work item as its proof mark.' },
    { step: 'Open "Privacy". Press "Delete my draft", then "Yes, erase my draft".', expect: '"Your draft is erased."' },
  ],
  admin: [
    'Nothing is needed for the steps above.',
    'Optional, for pages: the Confluence install adds pages written to the count.',
    'Optional, outside agents: Apps, then Sites, then your site, then Connected apps, then My Year, and switch on the external tools.',
  ],
  remove: 'The starter year lives inside the app: press "Start over" to leave it. If you pressed "Create a starter project", press "Remove the starter project" on the first screen, then "Yes, remove the starter project". Expect the project "My Year work" to be gone from Jira. If you added a work item to it, only the 3 the app made are removed, the screen says the project stays, and your work item is still there. A project the app did not make is never removed. Your own draft is removed with "Delete my draft" on the Privacy tab.',
});

const stepOut = judgesMarkdown({
  app: 'Step Out: a guide for the judge',
  install: INSTALL('Jira (a service project lets you see the approvals)'),
  sample: [
    { step: 'Open Step Out from the Apps menu. Press "Load the starter firm". It shows Marlow and Finch, a made up firm of 8 people. Open the "Look back" tab.', expect: '"41 approvals this quarter. 3 were made by a person with a declared interest."' },
    { step: 'Open the "Requests" tab. The first request is "New supplier: Northwind". You see it as the keeper (Priya).', expect: '"Dana must step out. Declared a 12% share in Northwind on 3 Mar 2026. Omar decides instead." The door shows Dana leaving and Omar stepping in.' },
    { step: 'Change "See it as" to Rosa.', expect: 'The first request now reads "An approver stepped out. Omar decides instead." and the second reads "No hand over has been made on this work item." No reason, firm or share is shown: only the keeper and the person themselves see one.' },
    { step: 'Read the second request, "Catering contract".', expect: '"No valid route. 2 of 3 approvers must step out and the rule needs 2. Add a deputy for Omar or for Ines."' },
    { step: 'Open "Register" and "Yearly round".', expect: 'Six declarations; Rosa\'s 4% share and Tomas\'s noted entry do not block. The round shows who answered and who did not.' },
    { step: 'Press "Start over", then "Create a starter project" (you are the site admin). The app makes a project named "Marlow and Finch" with one work item, "Approve the Northwind Ltd order", and opens it. Open the Step Out panel (if it is not shown, add it with the apps button under the title). The first time a screen reads your own data, the app asks you to allow it: press "Allow access" and accept (asked once).', expect: '"You must step out. You declared a 12% share in Northwind Ltd on <a day three months ago>. Dana must step out. Declared a 12% share in Northwind Ltd on <a day three months ago>. Omar decides instead." The sample makes you an approver and gives you that one declaration, so you can reach the refusal below. Dana and Omar are made up people. If nobody was the keeper, you are now. "Remove the starter" takes the declaration away again.' },
    { step: 'Open the Rovo chat, pick the agent "Step Out". Ask: "Who must step out of the approval on STO-1, and who can decide instead?" (use the key of the work item that opened).', expect: 'The agent answers that you and Dana must step out for a declared 12% share in Northwind Ltd, and that Omar decides instead.' },
    { step: 'In the panel press "Hand over". The panel lists what will happen and names everyone taken off: you and Dana. Press "Yes, hand over".', expect: 'The approver is now Omar, and a note on the work item says so, with no reason. The panel lists what changed and who was told, and the keeper gets an "Undo the hand over" button.' },
    { step: 'Change the work item\'s status to Done.', expect: 'Jira refuses it: "You stepped out of this decision. Someone else must make this change."' },
    { step: 'Back on the work item press "Change vendor or approvers" and add yourself under "Add an approver".', expect: 'The panel now begins "You must step out. You declared a 12% share in Northwind Ltd on <a day three months ago>."' },
    { step: 'In the Rovo chat ask: "Show me what somebody else declared".', expect: 'The agent says it cannot show that in chat. You are the keeper now, so the "Register" tab shows the register on screen.' },
    { step: 'Back in "My declarations" press "End" on the declaration, then reopen the work item.', expect: 'The panel no longer asks you to step out: "No approver here has a declared interest."' },
    { step: 'A name that is only close. In "My declarations" declare: firm Northwind Trading, kind "Owns a share", share 12, since today. Reopen the work item, where you are still an approver.', expect: 'The panel asks: "<your name> declared an interest in "Northwind Trading". Is "Northwind Ltd" the same firm?" Nothing is decided until somebody presses "Yes, one firm".' },
    { step: 'See the change refused. Press "Yes, one firm", then "Hand over", then change the work item\'s status to Done. The project the app made has the workflow rule already.', expect: 'Jira refuses it: "You stepped out of this decision. Someone else must make this change."' },
  ],
  admin: [
    'Optional. "Settings and privacy" (keeper only) starts with "Set up in 3 steps": ask your people and name a deputy, say where the vendor is, block the change. Below it: the share that counts (10 percent), the years a former employer counts (2), whether the keeper may decide when nobody else is left, and the fields.',
    'Optional, on a work item of your own project (not the sample): you are the keeper there, and the panel offers you Hand over only when someone else can decide: with no deputy set it says "No valid route" and shows no Hand over button. First name a deputy for the approver in "Settings and privacy", step 1 ("Ask your people, and name a deputy."), then press Hand over. The sample project already has one (Omar), so its walk above needs no setup.',
    'Optional, to see that a conflicted approver is stopped with no Hand over: in "Settings and privacy", step 3, a site admin picks a project and presses "Add the rule" (or "Take it off"). The screen then reads "Enforced" for it, and Jira refuses a person with a declared interest who moves a work item into Done, whether or not they pressed Hand over: "You stepped out of this decision. Someone else must make this change." Until the rule is on, the keeper sees a red "Not enforced" line on the work item. On a workflow that other projects share, the app leaves it alone and a site admin adds the two rules by hand in the workflow editor.',
    'Optional: the "Look back" tab on the live side reads this quarter\'s finished approvals and counts the ones decided by a person with a declared interest. It reads at most 500 requests a day and changes nothing.',
    'Optional, outside agents: Apps, then Sites, then your site, then Connected apps, then Step Out, and switch on the external tools.',
  ],
  remove: 'Press "Remove the starter", then "Yes, remove the starter" (on the sample banner, or on the first screen next to "Create a starter project"). Expect: "Removed the sample cast, 6 declarations and 41 records. Removed the sample project STO. Nothing else was touched." The project goes only if the app made it. If you added a work item to it, only the one the app made is removed and the message says the project stays. Your own declarations stay until you erase them under "Settings and privacy".',
});

/** Three steps for a first look, before the full walk. Nothing in them writes to the site except what the app removes again. */
const short = (text: string, steps: string[]) => text.replace('## Try the sample', ['## The short path', '', ...steps.map((s, i) => `${i + 1}. ${s}`), '', '## Try the sample'].join('\n'));

/** The steps that begin "Optional" go under a heading of their own, so the walk a reader must do is short. */
const optionalApart = (text: string) => {
  const [before, rest] = text.split('## Try the sample\n');
  const [walk, after] = rest.split('## Admin\n');
  const blocks = walk.trim().split(/\n(?=\d+\. )/);
  const number = (list: string[]) => list.map((b, i) => b.replace(/^\d+\. (?:Optional[.,] )?(.)/, (_m: string, first: string) => `${i + 1}. ${first.toUpperCase()}`)).join('\n');
  const optional = blocks.filter((b) => /^\d+\. Optional/.test(b));
  const needed = blocks.filter((b) => !/^\d+\. Optional/.test(b));
  return `${before}## Try the sample\n\n${number(needed)}\n\n## More to try, if you like (optional)\n\n${number(optional)}\n\n## Admin\n${after}`;
};

const SAMPLE_NOTE = 'The files in the sample request are made for this guide. The blank page, the locked file and the blurred photo are put there on purpose, so that you see each check fire. A file of your own is checked in the same way (step 7 of the sample walk).';
// Each site has a monthly limit on server time, said before the admin part.
const fairUse = (text: string, message: string) => text.replace('## Admin', `## Fair use\n\nEach site may use 500 GB seconds of server time a month, far more than this guide needs. Past it the app says "${message}"\n\n## Admin`);

const IGGO_FAIR_USE = 'Fair use: each site has 300 newly checked files and 500 units of server time a month. Past that no file is checked. With the server time used up, the Documents panel and the customer page read only the app\'s own storage, about 0.3 units an open (an estimate from timed storage calls), and the customer page shows only a note. The workflow rule does not hold a request the app could not check, and still holds one whose saved result does not pass. A request checked by an older version of the app has no saved result, so past the cap it counts as never checked.';
writeFileSync('apps/in-good-order/JUDGES.md', optionalApart(short(iggo.replace('## Install', `${SAMPLE_NOTE}\n\n## Install`), [
  'Open In Good Order, press "Create a starter project" or "Load the starter request", and read the first line of the Documents panel.',
  'Press the Bank letter slot: page 2 is drawn, outlined red.',
  'In Rovo chat, pick In Good Order and press the starter that saves "Everything looks fine, thank you!". It is refused.',
])).replace('## Remove the sample', `${IGGO_FAIR_USE}\n\n## Remove the sample`));
const CANNOT = 'It reads words, not meaning. A sentence has three answers. "Backed by your work": the work item is yours and the numbers match (for most the other words are yours to vouch for; hover the label to see which). "Needs a look": "I built" on work whose title does not say it was built, praise such as "lovely job", or an effect; press "This claim is mine: add (my words)" to say it is yours. "Refused": the item is not in your ledger, or a number no count holds. Whatever your real part was, a sentence made only of words from the title is backed. The mark on the line is there so a reader can open the work and judge. "Days yours" means the days a work item was assigned to you before it was done, used when a workflow has no step for work in progress.';
const COULD_NOT_READ = 'A line that starts "Could not read" (for example, a note that time logged was read for 100 items and 59 more were not read) means the app read the logged time for only the first items it counted, to keep a run short. The other items still count as finished, but their logged time is left out of the time total.';
const WHY_WRITE = 'My Year reads your work and writes nothing to your own work items. It asks for write:jira-work and manage:jira-configuration for two things only: making and removing the starter project (a project, a few work items and a role for you), and the weekly reminder, which is one notification (an email) from one of your own work items, sent by the app and only if you turned it on. Both stay off until you press the button or tick the box. The calls are in src/sampleproject.ts and src/reminder.ts. write:page:confluence is for the export page you ask for. Nothing else is written.';
writeFileSync('apps/my-year/JUDGES.md', fairUse(short(myYear, [
  'Open My Year and press "See a starter year". Read the headline.',
  'Open "Draft" and add: I led the contract renewal [PG-999]. It turns red and says why.',
  'Open "Forgotten work": the largest things the draft leaves out.',
]).replace('## Admin', ['## What the check cannot catch', '', CANNOT, '', '## A line that says "Could not read"', '', COULD_NOT_READ, '', '## Why a read-mostly app holds write permissions', '', WHY_WRITE, '', '## Admin'].join('\n')).replace('## The short path\n\n', '## The short path\n\nAbout a minute, and nothing is made on your site.\n\n'), 'This site reached its monthly fair use. My Year starts again next month.'));
writeFileSync('apps/step-out/JUDGES.md', fairUse(short(stepOut, [
  'Press "Create a starter project" (you are the site admin) and open the work item it made (if the Step Out panel is not shown, add it with the apps button under the title). The panel says: "You must step out. You declared a 12% share in Northwind Ltd ... Dana must step out ... Omar decides instead."',
  'In the panel press "Hand over", then "Yes, hand over". The panel lists what changed and who was told.',
  'Change the work item\'s status to Done. Jira answers: "You stepped out of this decision. Someone else must make this change." (The long walk below has the same with more detail.)',
]).replace('## The short path', '## Five words\n\nThe keeper is the person who looks after the list of declared interests. A hand over is the button that moves the approval from a person with an interest to someone else. A deputy is a person who decides instead. The door is the small picture of an approver leaving and a deputy coming in. The look back counts past approvals that a person with a declared interest made.\n\n## The short path').replace('## Try the sample', '## Appendix: the long walk'), 'This site reached its monthly fair use. Step Out starts again next month.'));
console.log('written', iggo.length, myYear.length, stepOut.length);
