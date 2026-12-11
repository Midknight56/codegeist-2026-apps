# Made By on real game projects

Read on 8 December 2026. Scripts and file lists are in `docs/evidence/made-by/`. No file of either game is copied and no person is named: only counts and paths.

## What was read

| Project | Commit | Its own record of who made what |
| --- | --- | --- |
| Space Station 14 (github.com/space-wizards/space-station-14) | 7cef1962909dbafa18f7126318cd1f99b3913ac0 | a `meta.json` in each sprite set and `attributions.yml` files beside other assets |
| Battle for Wesnoth (github.com/wesnoth/wesnoth), sound only | af72251ec08c2a1b8a99b0048e34bef12d0b9bfd | `copyrights.csv` |

Both projects keep such records on purpose. This is the careful case, not a careless one.

## What was found

| | Files shipped | With no record |
| --- | --- | --- |
| Space Station 14, all pictures, sounds and fonts | 26,523 | 1,128 (4.3%) |
| of these, sound | 1,330 | 379 (28.5%) |
| of these, pictures and fonts | 25,193 | 749 (3.0%) |
| Battle for Wesnoth, sound | 396 | 0, and 25 name the author as unknown |

The app's screen groups the files by folder, so it shows `Resources/Textures` 749 of 25,177 and `Resources/Audio` 379 of 1,330. The 16 files of `Resources/Fonts`, all recorded, are the rest of the 25,193.

4 shipped files of Space Station 14 have "placeholder" in their own name.

## What Made By did with it

The game's real file list went into Made By's gate as a build list, with a record that holds exactly the files the project's own records name (`run-gate.ts`). Those records say who made a file, not how, so the record gives no file an origin. No person is read in this run, so the 14 day credit review is off.

- Files in the build: 26,523. The app takes build lists up to 30,000 files.
- Gate: CHECK. "1128 files in this build are not in the record." and "25395 assets in this build have no origin."
- The picture (`stills/real-data-space-station-14.png`) is a local copy of the app: its own screens and server code, with the Jira site stood in. It is not a run on a real site.
- Time to read the list, match it and decide: under 2 seconds.

The 1,128 are unrecorded by construction: the record was built from the game's own records, so this counts what those records leave out. It does not say anyone did wrong.

This is the step a producer cannot do by eye: the record grows file by file, the build is what ships, and nothing compares the two unless something is made to.

## The people half: the roll on the history of Battle for Wesnoth

The files above say nothing of people. This run does. Battle for Wesnoth (commit `af72251e`, the same one) shows credits in the game, in `data/core/about.cfg`, and its whole history is public. `run-credits.ts` builds the record (the app's own `mergeWork`) and `shoot-wesnoth-roll.mjs` puts that record through the app itself: its screens and server code, the site stood in, every name replaced by "Author N", the credit rule set to 30 days of work and the credit review off. The gate there reads "485 people worked on it. The credits list 246. 19 with 30 days of work or more are missing." (`stills/real-data-wesnoth-roll.png`). The figures below are from the same roll (`computeRoll`) with default rules, which give one day of work for each day an author made a commit, with authors told apart by e-mail, and treats a person as credited when an author's name, a handle in a credit line or the e-mail name matches the credits file. No person is named in the saved result (`credits-run.json`).

| | People |
| --- | --- |
| Authors in 87,895 commits (by e-mail, one bot left out) | 485 |
| Credit entries in the game | 497 |
| Authors with 30 days or more of commits | 122 |
| of these, matched to a credit entry by name, handle or e-mail name | 103 |
| of these, the roll says missing from the credits | 19 |
| Authors with 100 days or more | 71, of whom the roll says 8 are missing |

I read the 19 missing authors with 30 days or more one by one against the credit lines that share a word with them. 3 are old version control account numbers with no name and no e-mail, which no credit file can match, so 16 carry a name:

| What the reading found | Authors |
| --- | --- |
| The same person under another spelling or a nickname (for example "Dave" for "David", a changed spelling of a family name): the credit exists | 5 |
| A credit line with the same family name and another given name, which may be the same person renamed: not settled | 2 |
| No credit line shares a word with the author's name or e-mail name (one person has two e-mail addresses, so 9 rows are 8 people) | 9 rows |

So the roll found 8 named people with 30 days or more, up to 269 days of commits, that no credit line names by any word of their git name. A producer would check each one; the game may list them under a name the history does not show. Across all 485 authors, 239 did not match, and 58 of those share a word with a credit line: the names the history holds and the names a credits file holds are not the same text, and this is why the roll asks a person instead of deciding.

What this shows: the people half of the claim has a measured example. The step "who worked and is not on the credits" produces a short list a person can settle, from public data, in one run. What it does not show: that any of these people is owed a credit. A commit is a stand in for work, as in Jira, and a person who left no commit (art, music, translation outside git) is not seen at all.

## What this does not show

- "No record" is not a finding that a file is used without permission. A project may cover files by a statement the script does not read.
- Ten of the 1,128 were checked by hand, by searching every record file for the name. None was named.
- The first measure is of files. The people run above is a separate one and has its own limits: a commit is a stand in for work, and the same person under two e-mail addresses is counted twice.
- Neither project uses Made By or Jira, and neither was asked.

## Run it again

The commands are at the top of `docs/evidence/made-by/open-games.py` and `run-gate.ts`. `ss14-no-record.txt` lists all 1,128 paths.
