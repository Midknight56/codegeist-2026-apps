# Support Clock: a guide for the judge

## What you will see

A list of 61 things a company runs, 14 of them past the day their maker stopped fixing them. You sign for one until a date, and a file check then names you and says nothing new should start on it. The starter data counts from 15 December 2026, so its numbers stay still; "Today" on the board counts from today. Without installing: the pictures docs/submission/support-clock/gallery/01-the-same-two-lines-without-and-with.png and docs/submission/support-clock/gallery/06-an-assistant-asks-before-it-writes.png show both answers. On the board, the starter day is 15 December 2026 and the counts in this guide are for that day. The link "Today" beside the date moves the board to the real day: the counts then differ from this guide, and that is expected.

## Install

1. Open the installation link from the submission, signed in as an organization admin, because of its Teamwork Graph permissions (Atlassian: "Installing apps with the Teamwork Graph scopes requires organization administrator permissions").
2. Choose the site, then choose Jira. Accept the permissions the app asks for.
3. Open Support Clock from the Apps menu. The screen says "What do you run, and when does it stop?" No outside account is needed. The app reads the public list at endoflife.date.

## The short path

1. Open Support Clock from the Apps menu and press "Create a starter project and load it". Read the first line of the board.
2. Open "Node.js 20 on the billing service" in the "Past support" lane (press "Show all 14" at its foot if it is not listed), press "Exception", give a reason and save.
3. Open "Check a file", paste FROM node:20-alpine under the name Dockerfile and press "Check it": your name and end date are in the answer.

## The full walk

1. Press the one button on the first screen: "Create a starter project and load it" (it reads "Load the starter data" when the site already has the Support Clock starter project). To use another project, open "Use my own project", choose it and press "Load the starter data into this project".
   Expect: "Making the sample." Then "61 components. 14 are past end of support. 9 more end within 90 days." The sample is set to 15 Dec 2026 and makes 23 upgrade work items. The pictures named real-site come from a site where two exceptions are signed (PostgreSQL 13 and Node.js 20), so they read 12 past support and 2 signed for.
2. On the board, open the red card "Node.js 20 on the billing service" in the "Past support" lane (if it is not listed, press "Show all 14" at the foot of the lane).
   Expect: "Support ended on 30 Apr 2026", with the public source. Three ways to end it: upgraded, retired, or an exception with an end date.
3. Press "Exception", give a reason and a date, and save.
   Expect: The approver is your account name. An end date past the limit is refused.
4. Open "Add", type "postgres 16" and press Enter. This is not part of the starter data.
   Expect: PostgreSQL 16 with "Support ends on 9 Nov 2028", the public list it came from and the day it was read (live, from endoflife.date). Nothing is added until you press "Add it".
5. Make a file named Dockerfile holding the one line FROM node:20-alpine and drop it on "Add".
   Expect: "Node.js 20" is read with its end date and the file line (with Presentation view on, names read as their kind, such as "Web runtime"). Nothing is added until you press "Add it".
6. Open "Check a file", paste FROM node:20-alpine under the name Dockerfile and press "Check it".
   Expect: The count line (1 runtime read, 1 past end of support, 1 held by an exception). Under it: "Do not start anything new on it.", then your name, your reason and your end date from step 3. Add a second line, FROM postgres:13: "Do not use." and "nobody has signed for it".
7. Optional, on your own PC: on the list copy the register with "Copy the register (CSV)", save it as register.csv, make a Dockerfile with the two lines of the last step, and run node apps/support-clock/tools/check-pull-request.mjs --register register.csv Dockerfile (the file is in the public repo).
   Expect: A line for each runtime. The node line passes with your name. The postgres line starts with FAIL and says nobody has signed for it. The count line says 1 not signed for and the exit code is 1, so a pipeline stops. The files used are in docs/submission/support-clock/pr-check and the printed run is in TEST-RUN.md.
8. Open the upgrade work item of that red card (its key is on the card) and add the Support Clock panel from the apps button of that work item.
   Expect: The component, "Support ended on 30 Apr 2026" and the public source. Typing 24 under it and pressing "Record the upgrade" records it; 18 is refused as out of support.
9. On any card, under "From the graph", press "Show your teams".
   Expect: Your teams, or the project lead with a plain line when the teams cannot be read.
10. Open the Rovo chat and pick the agent "Support Clock". Ask: "Is Node 20 still supported?"
   Expect: The end date from the public list with its source. Ask it to add "quantumdb 9": "Not saved."
11. In the same chat, ask: "Check this Dockerfile: FROM node:20-alpine".
   Expect: The count line (1 runtime read, 1 past end of support), then the answer for it: do not start on it, who signed and until when if your list holds an exception, and the release to use.

## Admin

1. Fair use, nothing to do here: the app stops itself at 500 GB seconds of its own server time a month on a site. Past it the screens and the agent say "Monthly fair use reached. The app works again next month."
2. Optional. Settings has the lead times, the exception limit, the project for work items, "Presentation view", and a switch that opens the upgrade work items once a day (it runs on a timer, so there is nothing to see at once).
3. Optional, outside agents: Apps, then Sites, then your site, then Connected apps, then the app, and switch on the external tools. A client then connects to the address shown there.

## Remove the sample

Settings tab, "Remove the starter data", then confirm. Expect: the app says it removed 61 components and 23 work items and touched nothing else.
