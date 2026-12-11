# First Pass

Checks a mobile build against the store rules before Submit, and keeps the answers on the store forms true.

## Judging criteria at a glance

**Technological Implementation.** Our own readers for the archive, the manifests, property lists and native libraries. 55 rules in a separate engine. A Rovo agent with 8 actions. 672 tests, and a second reader on 150 real builds.

**Design.** One screen and one stamp, with one main button, "Fix first", under it. The first blocker is open and the others fold under their titles. A loaded build offers the answers it already gives in one press. The desk says how many rules run: only the rules of the stores that are switched on.

**Potential Impact.** It catches, before you send, some of what a store sends back: a permission text left at its default (rule A5), a data form that disagrees with the build (rule G3) and a target level that is too old. On 150 real open source Android builds from F-Droid, 37% target an older level than Google Play now asks for (open source builds, not Play builds).

**Innovation/Idea.** An answer on a store form goes stale when a work item finished after it touches that answer. The stamp says so and the desk asks again, and a past rejection is held against every new build. The nearest tools are Xcode's upload validation (it checks the build you upload), the Play Console's data safety, target level and 16 KB page warnings (they check the build and the form once, in the console) and fastlane precheck. The nearest scanners of a build file are MobSF (a security research platform that reads APK, AAB and IPA files, GPL-3.0) and the APK Analyzer in Android Studio. They read the file you give them. None of them knows that finished work made a store answer old. That is the new part, and the stale pictures show it.

**Presentation.** The write-up opens with the problem in three sentences, shows the answer as one stamp, and gives a short try path with the stamp it should show at each step.

## Try it without building

Install the published app from the link in [docs/submission/INSTALL-LINKS.md](../../docs/submission/INSTALL-LINKS.md), then follow [JUDGES.md](JUDGES.md).

## Build and test

From the root of the repository, with Node 24 or later:

```bash
npm install
npm run build -w @cg/app-first-pass
npx vitest run apps/first-pass packages/engines/first-pass
```

## Deploy your own copy

You need the Forge CLI (`npm install -g @forge/cli`, version 16.1 or later) and a Jira site where you are an admin.

```bash
cd apps/first-pass
forge login
forge register
forge deploy -e development
forge install -e development --site <your-site>.atlassian.net --product jira
```

`forge register` gives the copy an app id of your own, so it does not clash with the published app.

## What is where

* `server/`: the server functions (Forge resolvers, Rovo actions, web triggers).
* `src/`: the server functions (Forge resolvers, Rovo actions, web triggers).
* `static/desk/src/`: the screens (React).
* `skills/`: what the Rovo agent is told for each of its skills.
* `../../packages/engines/first-pass/`: the rules, with no screen and no network, and their tests.
* `test/`: the app's own tests. `manifest.yml`: the Forge manifest (modules, scopes).
* `JUDGES.md`: a short path to try it, and a full walk.
