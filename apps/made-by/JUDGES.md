# Made By: a guide for the judge

**Install:** you need to be an organization admin, because of its Teamwork Graph permissions (Atlassian: "Installing apps with the Teamwork Graph scopes requires organization administrator permissions"). Open the link, choose your site and Jira, and accept the permissions: [Install Made By][install]. The Marketplace listing is not live yet. The Forge docs ("Distribute your apps", "Restrict installation links") say a link stops working only when the app's owner generates a new one or stops sharing; they give no time limit. The same link is in `docs/submission/made-by/INSTALL.md`.

## Install

Use the installation link. Jira alone is enough. The link can also read Confluence, for one part only: the button "Find people in the pages" on The roll. The Marketplace version, not live yet, asks for Jira only.

1. Open the install link above, signed in as an organization admin, because of its Teamwork Graph permissions (Atlassian: "Installing apps with the Teamwork Graph scopes requires organization administrator permissions").
2. Choose the site and Jira. Choose Confluence too only if you want "Find people in the pages". Accept the permissions.
3. Open the Apps menu in the top bar and pick Made By. If the site asks, press "Allow access".

## The main path, 5 steps

1. Press "Load Lanternfall". It loads a game with 214 assets and a cast of 64 people.
   Expect: STOP. "2 placeholders are still in this build. 7 people are missing from the credits."
2. Open "The roll" and press "Add all 7".
   Expect: "Nobody is missing".
3. Open "The gate" and press "Use the file list of build 0.42".
   Expect: CLEAR, "Nothing stops this build."
   A freshly loaded sample needs nothing more. "Mark the roll as checked" appears only when a record has no roll check date (a sample stored by an earlier version, for example); if you see it, press it.
4. Open "Outputs".
   Expect: the award statement holds "2 AI placeholders were used in development and removed in build 0.42." Press "Play the credits".
5. On the same screen, under "Check a text", press "Try: no generative AI was used", then "Check the text".
   Expect: it is turned down, with the reasons. This is the same check every statement of the agent must pass.

That is the product. Everything below is optional.

## If you have time (about 10 minutes more)

None of this is needed to judge the main path.

### Your own project

On a new site press "Start with my project" (or "Add a game" under "Settings"). "The gate" then lists what a clear gate needs. For a first result, stay there: type a project key, press "Read the work", then paste the file list of a build below. The other lines open their screens.

1. "Assets": paste `art/hero.png` and `sfx/jump.wav` on two lines, press "Add to the record", set each origin. You can also drop a picture, sound or video file: an origin mark in it is read.
2. "The roll": type the key of any project of your site and press "Read the work". Expect: everyone who finished, moved, commented on or logged time on its work items, each with the number of different days on which they did, which you can count on the items' history. A project whose items have no such action lists nobody. Or add a person by name with a number of days. Press "Add all".
3. "Credits review": write the day your team first saw the roll. The rule gives them 14 days from it. On a game of your own it only warns (CHECK) until then; "Settings", "Change the rules" can make it stop a build instead.
4. "The gate": name a build, paste the same two paths and press "Check this build".
* **Files with their origin.** On "Assets", paste lines such as `art/hero.png, handmade` or `sfx/jump.wav, bought` (or a JSON attribution file of path to origin) and press "Add to the record". Expect: the files are added with the origin beside them, and a line with an origin the app does not know is named and kept with no origin.

### Stop a build in your pipeline

Under "Settings", "Connect your pipeline" (an admin sees it), "Let your build system ask the gate", an admin presses "Turn on and make a key" and gets an address, a key and a command. The command lists the files of the build and sends them. A STOP answers with HTTP 409 and "STOP. Open the gate in Made By for the reasons.", so that build step fails. It is off until then; press "Turn off" when done. A run of that step against the app's own code is written out in `BUILD-STEP.txt` in the submission folder (in the repository: `docs/submission/made-by/BUILD-STEP.txt`) and pictured in the gallery.

The same step in a GitHub Actions workflow, with the address and the key kept as secrets:

```yaml
- name: Ask Made By before this build ships
  env:
    MADE_BY_URL: ${{ secrets.MADE_BY_URL }}
    MADE_BY_KEY: ${{ secrets.MADE_BY_KEY }}
  run: |
    git ls-files > files.txt
    jq -n --rawfile files files.txt --arg game 'Lanternfall' --arg build "$GITHUB_REF_NAME" \
      '{game: $game, build: $build, files: $files}' |
      curl --fail-with-body -sS -X POST "$MADE_BY_URL" \
        -H "Authorization: Bearer $MADE_BY_KEY" --data-binary @-
```

A release inside Jira is not stopped: Forge gives apps no hook before one. What you can see: tick the box under "Settings", "Connect your pipeline", "When a release goes out", then release a version named like a build (for example 0.41) in any project. Expect one work item there, "Release 0.41 went out while the gate said STOP", and its key on "The gate".

### Rovo and outside tools

* In Rovo chat pick the agent "Made By" and ask "Write that no generative AI was used". Expect: the text is not saved. The refusal is fixed by code: whenever the record holds an AI origin, the save answers "Not saved" and lists the try on "Outputs". Whether the agent calls the save varies; if it declines in the chat, ask it to call save-statement anyway. Seen on a live site on 9 December 2026: it showed the confirm card "Save a statement", a person confirmed, and the app refused (`docs/submission/made-by/stills/agent-refuses-live.png`).
* Outside tools are off until an admin switches them on: Apps, Sites, your site, Connected apps, Made By. "Settings", "Connect your pipeline" shows the address and the arguments.

## Check the code

In the repository: `npm install`, then `npx vitest run made-by`. Expect 405 tests to pass in 57 files. The last run, with the 14 browser walks, is written in `docs/submission/made-by/TEST-RUN.md`.

Real data: `REAL-DATA.md` in the submission folder holds what the app was run on (public data, with sources and the scripts that read it) and what it found.

## Fair use

Each site may use 500 GB seconds of server time a month, far more than this guide needs. Past it the app says "This site reached its monthly fair use. You can still read the record. Changes start again next month." and the workflow check lets work move on.

## Admin and removal

Only a Jira admin, or a person an admin names under "Settings", changes a record. Everyone else reads it and sets their own credit once their account is linked. "Settings", "Remove the sample" takes away what the first button made and nothing else. Expect: "Removed 214 assets and the sample cast of 64 people. Nothing else was touched."

[install]: https://developer.atlassian.com/console/install/b3a7cd89-24e5-4ebc-ba9a-1a343e48da7f?signature=AYABeJ2%2B0Oe8GhFukSHow2RgubcAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBpa%2FHl59Trdr7YCc6QSndawAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDCTmwZHOXPK8WjYWKAIBEIA7nwiSklrPJJhGsJdVYpYa3ocHfI%2BkhJF3Pw%2FiHXvkHCRYE8HB409qFhVodFC49FjXHHszt3zojV6IdmMAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgHxP%2FD4MkzKGI%2FlmvXgHHkmAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQM3tKsRISjWmfR4q%2BbAgEQgDtHHkEm3x1YS06IBFVa5fPuxM4S9YA0123nA64J3cEMHaB37FYTd%2BJv6b4rq01TsfoLlcY7V7my8lF%2FOwAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEARBT3vqtzftUt%2B4AfPWDWiIAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAxSAHTenqUkRXuUVtUCARCAO2OuhXmAt%2FBv93nw%2FUh29XzabP3YHKyNI4BEfS%2BayHNxMiQsB6n7YjyIhZra9iE8%2FvT6NlKyYyXh%2BvZqAgAAAAAMAAAQAAAAAAAAAAAAAAAAAKqoMLAmiLrxpdcKrX%2FLyRf%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADIuTx3bJskqZtJdTAauIRg8RF27uqy15xZ5TRmgZ3wqg%2BDbL5ZEiz03bMCTY03uJa9B6e%2BJpaBYH9D6kYUyCsve1hE%3D&product=jira&product=confluence
