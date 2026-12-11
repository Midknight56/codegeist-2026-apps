A buyer declares a share in a supplier. Months later the same buyer is asked to approve that supplier's order, and nothing checks. The firm learns too late.

Step Out checks on the Jira work item, before the approval. The line on the item reads "Dana must step out. Declared a 12% share in Northwind on 3 Mar 2026. Omar decides instead." One button, Hand over, moves the approval to a deputy (a person who decides instead), and Jira refuses the person who stepped out if they try to approve anyway. On five real NHS bodies' public lists, 65 firms were name matches, declared and paid (not conflicts).

In the gallery, picture 1: The work item: who must step out, who decides instead, one button

**For:** the compliance or purchasing lead who answers for clean approvals in Jira.

**Try it:** install from the installation link in this submission. Then press "Create a starter project" in Step Out, open its work item and the Step Out panel (apps button under the title), press "Hand over", set Done. Jira refuses.

**What the site needs:** a Jira Cloud site admin to install. The agent and outside tools need Rovo on (Atlassian: "you must have Rovo activated"), and an admin turns outside tools on under Connected apps. A service project shows approvals. Screens and the workflow rule work without Rovo.

## Judging criteria at a glance

**Technological Implementation.** One press makes Jira refuse a conflicted approver even if they never press Hand over: 400 live. If the rule cannot read the declarations it lets the change through, so a fault here never stops a team's work, and the person who looks after the register sees a red "Could not read" line.

**Design.** One line, a small picture of who leaves and who steps in, and one button, where the decision is made.

**Potential Impact.** On five NHS bodies' public registers and payments, 65 firms were name matches in both lists. No team uses it yet, so there is no before and after: the proxy shows the name match runs on real lists, and the 65 are matches, not conflicts.

**Innovation/Idea.** The check runs at each approval, and the reason stays private to the person and the one who looks after the register. No comparable tool we read does both.

**Presentation.** One work item, from vendor to Jira's refusal, in a few lines.

## The closest neighbours, and what we did not find in them

Read from their public pages in December 2026. A search that finds nothing is not proof that a feature does not exist.

- **Tender software.** [Panacea](https://panaceaapplications.freshdesk.com/support/solutions/articles/15000062046-conflict-of-interest) asks an evaluator to declare a conflict before scoring, and a moderator can bar them from that supplier. It works for tender scoring in that product, not inside the approvals of a work tracker like Jira.
- **Procurement suites (Coupa, SAP Ariba, Jaggaer).** We searched their public help pages and found no declaration, kept private, that makes the tracker refuse one conflicted approver on one approval.

## Proof for judges

This adds what the lines above do not say. Open [`TEST-RUN.md`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/step-out/TEST-RUN.md) first: it is what ran.

- **Keeper**: the person who looks after the register of declared interests.
- **Hand over**: the button that moves the approval to someone without an interest.
- **Deputy**: a person who decides instead when an approver steps out.
- **The door**: the small picture of who leaves and who steps in.
- **Look back**: the screen that counts past approvals made by a person with a declared interest.

### Technological Implementation

- **The rule.** A close name is only a question to that person and the keeper, because a look alike match would be a guess about a person. One press in Settings puts two rules on every step into Done of a project's own workflow, and taking the rule off puts the project back ([`TEST-RUN.md`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/step-out/TEST-RUN.md)). The screen says "Enforced" or "Not enforced".
- **On real lists.** Five English NHS bodies' registers against their published payments (2,183 declared interests, 176,982 payment rows) ([`REAL-REGISTERS.md`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/step-out/REAL-REGISTERS.md)).
- **Close names.** On a body no rule was made from, the two steps caught 14 of 22 names of the same firm and every close name was worth asking (6 of 6). That score is from before two rules we added after reading its misses (a short form such as "St" for "Saint", and names that differ only in words such as "NHS" or "Foundation Trust"), and it is the one score on unseen names that we claim. One reader, two bodies, so the number is rough. Later rules and the other figures are in [`REAL-REGISTERS-HELDOUT.md`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/step-out/REAL-REGISTERS-HELDOUT.md).

### Design

- **The approver, on the work item:** the line, the door and one button, where the decision is made. Set up is done once: the register has a keeper (the person who looks after it), the keeper names a deputy, and a site admin adds the Jira rule. With no deputy, the keeper takes the decision or names who does. By default, if the register cannot be read, the change is let through and the keeper sees a red line; the keeper can switch that to hold the change. A bystander sees only that an approver stepped out; the reason shows to the person and the keeper.
- **The keeper:** Register, Yearly round, Look back, Log and Settings, with a 3 step setup. **No valid route** is red and names who needs a deputy. An empty site gets a starter project.
- **Why nobody is moved until Hand over:** moving a person tells others they were kept out.

### Potential Impact

The Auditor General of Canada found 90 cases at Sustainable Development Technology Canada where its conflict of interest policies were not followed, tied to approvals of nearly $76 million. The foundation relied on directors to speak up before each meeting and "did not consider, or follow up on, previous disclosures" (report 6 of 2024, paragraphs 6.40 to 6.43). A Statistics Canada audit found "no processes are currently in place to proactively check existing conflict of interest declarations", and an employee who had sat on a bid evaluation that included a bidder they had already declared (that bidder did not get the contract).

A replay of a match from The Christie, a sixth body that is not one of the 65: its public register lists a declared interest in "University of Manchester", and its payment file lists "UNIVERSITY OF MANCHESTER" (the same name once case is ignored). As a work item with that vendor, the line on the item for that approver reads "<name> must step out. Declared an interest in University of Manchester on <date>. <deputy> decides instead." The register does not name the person, so we cannot show a real approver; the payment file does not say who approved, so no match is a conflict, and a keeper would ask the declarer.

### Innovation/Idea

Other tools hold one half. None of the pages we read checks a declared interest at the approval of each work item, and none mentions keeping the reason private.

| | What its own page says | A declared interest in this vendor |
| --- | --- | --- |
| [Business Sign-off & Approval for Jira](https://cahabaforge.com/jira-separation-of-duties-approvals.html) | Stops reporters and assignees approving their own work | Not mentioned |
| [Approval Path for Jira](https://marketplace.atlassian.com/apps/1220490) | Routes sign offs by user, group, manager, role or field, with delegation | Not mentioned |
| [Dynamics 365 workflow](https://learn.microsoft.com/en-us/dynamics365/fin-ops-core/fin-ops/organization-administration/configure-approval-process-workflow) | Can stop the person who submits a document from approving it | Not mentioned |
| [NAVEX disclosure management](https://www.navex.com/en-us/platform/coi-disclosure-management) | Collects declarations and sends them to a reviewer | Reviewed there, not at a purchase approval |
| Step Out | Names who decides instead, and keeps the reason private: only the person and the keeper see it | The whole job |

A field match in Jira automation leaves a comment everyone who can see the work item can read. Step Out holds a private register and picks a deputy in a fixed order.

### Presentation

The story runs on one work item: the vendor "Northwind Ltd" and two approvers, Dana and Omar. The line names who must step out, one press hands over, and Jira refuses the person who stepped out. The gallery has eleven pictures, in this order: the line on the work item; the reason only the person sees; what everyone else sees; a case with no valid route; a close name that is only a question; the screen before a hand over; Jira refusing Done; the agent answering on a live site; the supplier list check; the look back; the set up in 3 steps.

## What it does

1. Keeps a register: who, which firm, what kind of interest, the share and its dates. Ownership counts from 10% and a former employer for 2 years, as in public procurement policies (UC Irvine, Minnesota policy 21 02). A firm can change both.
2. Tells a named approver to step out. They press Hand over and see what will change first, then what changed and who was told. The keeper can undo it. A keeper can also turn on a hand over by itself with no click. "No valid route" shows when too few can decide.
3. Runs a yearly round that shows who has not answered, because an interest nobody declares cannot be found.
4. Looks back at this quarter's approvals and keeps a log to copy into an audit file. In the starter firm the look back counts 3 of 41 approvals; the firm is made up, so that is not a measured rate.

A person who is not the keeper gets a view built from the work item and their own list (4 ways a colleague's declaration could show through were found in review, and each became a test). The Rovo agent has 7 actions and 3 skills. It writes a person's own declaration from a plain sentence, after they confirm, and has no action that returns anyone else's. The picture [20-rovo-chat](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/step-out/stills/20-rovo-chat.png) in the stills folder of the code repository is its answer on a live site. A Rovo MCP module offers 4 tools ([`manifest.yml`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/apps/step-out/manifest.yml), rovo:mcp).

## What it refuses to do, and why

The register holds who has an interest in what, so what the app will not say matters as much as what it says. The first four came back from their own check inside Forge ([`TEST-RUN.md`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/step-out/TEST-RUN.md)). Where a line rests on a test or on the manifest instead, it names it.

- **A kind of interest it does not know.** The save is turned down, nothing is stored, and the answer lists the six kinds it takes: ownership, a relative, a former employer, being paid by the firm, an outside business, or other.
- **One firm out of two names, for other people.** Only the keeper may say that two names are one firm for everyone. A person can say it about their own declaration only, for a name close to one they declared ([`near-names-and-reminders.test.ts`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/apps/step-out/test/near-names-and-reminders.test.ts)).
- **A question from someone who is not affected.** They get one line and no more. After a person's own hand over it is "An approver stepped out. The person who decides is set by the register keeper." After a hand over by the keeper or by the app, the line names who decides instead, such as "An approver stepped out. Omar decides instead." (gallery picture 3).
- **A reason on the work item.** The note the app writes there names no reason, because everyone who can open the item can read it.
- **Clearing a person.** The agent will not clear anyone or approve anything. None of its 7 actions approves or clears, and its instructions tell it to say it cannot ([`manifest.yml`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/apps/step-out/manifest.yml)). Code decides every match.

## What is not built

The Teamwork Graph is not used: Atlassian's gateway refused every query on the live site ("DataFetchingException: Permission checks are temporarily unavailable. Please retry after a short delay."), so it is off, no Graph permission is asked, and we do not enter that prize. No warning email has been seen arrive, because our test site sends none. A workflow other projects share is left alone, and the rules are added there by hand.

## What is next

Send the yearly round by message as well as on the work item, and see a warning email arrive on a site that sends email.

## Proof in this folder

[`TEST-RUN.md`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/step-out/TEST-RUN.md) (every test run fresh, the 21 steps inside Forge, the NHS runs in short), [`PROOF.md`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/step-out/PROOF.md), [`REAL-REGISTERS.md`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/step-out/REAL-REGISTERS.md), [`REAL-REGISTERS-HELDOUT.md`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/step-out/REAL-REGISTERS-HELDOUT.md).

## Fair use

The app is free, so the server counts what each site uses and stops at 500 GB seconds a month. Automatic checks stop first, at 400, so screens keep working. Past the limit no workflow rule blocks anyone because of it. Work item changes that touch no approver or custom field are dropped by Atlassian before the app runs.

## What it costs to run

The sum behind that limit ([`fairuse.ts`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/apps/step-out/src/fairuse.ts) in the code repository): Atlassian gives each Forge app 200,000 GB seconds of server time a month, all sites together, and charges $0.000025 for each one after that.

| What | The sum |
| --- | --- |
| One automatic check of a new work item, measured on our own site | about 0.65 GB seconds, between 0.43 and 0.88 ([`check-cost-metrics.json`](https://github.com/Midknight56/codegeist-2026-apps/blob/main/docs/submission/step-out/check-cost-metrics.json)) |
| Automatic checks in a month, if nothing else used server time | 400 / 0.65, about 600 |
| Sites that can use their whole limit at no cost to us | 200,000 / 500 = 400 |
| Cost of each full site after that | 500 x $0.000025 = $0.0125 a month |

## Built with

Atlassian Forge, Jira, Jira Service Management, Rovo agent, Rovo actions, Rovo skills, Rovo MCP, Forge Custom UI, Forge Key Value Store, Forge scheduled triggers, Jira REST API, Jira Service Management REST API, React, TypeScript, Node.js, Vite, Vitest.

## Category and bonus prizes

Category: Apps for Business Teams. Bonus prize: Best Agents.

It also uses a rovo:mcp module that offers 4 tools to outside agents.

## Sources

Statistics Canada, Audit of Procurement, https://www.statcan.gc.ca/en/about/audit/pn-80590-140

Auditor General of Canada, 2024, Report 6, Sustainable Development Technology Canada, https://www.canada.ca/en/auditor-general/our-work/audit-reports/parl-oag-202406-06-e.html
