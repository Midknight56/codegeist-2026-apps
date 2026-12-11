# Out for Delivery: production

Ready for the lead to deploy to production on midknight-dev. Lane od does not deploy production.

## Deploy

```bash
bash tools/deploy-production.sh out-for-delivery
```

Dry run on 9 Dec 2026: `npm run build` and `npm run build:server` passed, `check-release.sh` printed `ok   out-for-delivery`,
the script printed `dry run: would deploy out-for-delivery to production`, and the manifest was put back. The clean manifest
has no web trigger, so the script removes nothing; the proof trigger is only added for development by
`apps/out-for-delivery/scripts/add-selftest.mjs`.

## The two variables on production

The app reads GitHub with an OAuth app's id and secret. Without them it still works, at 40 GitHub reads an hour for the
site in place of 1,200 (`apps/out-for-delivery/server/reader.ts:12`).

```bash
cd apps/out-for-delivery
../../tools/forge.sh variables set -e production GITHUB_CLIENT_ID <id>
../../tools/forge.sh variables set -e production --encrypt GITHUB_CLIENT_SECRET <secret>
```

Values: the client id and secret of your own GitHub OAuth app (github.com/settings/developers). `SELFCHECK_SECRET` is not needed on production.
Deploy again after setting them, so the running version reads them.

## Scopes an admin approves (7)

From `apps/out-for-delivery/manifest.yml`. Each REST call the code makes was checked against Atlassian's OpenAPI file
(`https://dac-static.atlassian.com/cloud/jira/platform/swagger-v3.v3.json`, read 9 Dec 2026).

| Scope | Calls that need it |
| --- | --- |
| `read:jira-work` | `GET /rest/api/3/issue/{id}`, `/issue/{id}/transitions`, `/issue/{id}/editmeta`, `/project/{key}`, `/project/search`, `/field`, `/mypermissions`; `POST /rest/api/3/search/jql`, `/permissions/check` |
| `write:jira-work` | `POST /rest/api/3/issue`, `/issue/{id}/comment`, `/issue/{id}/transitions`; `PUT /rest/api/3/issue/{id}`; `DELETE /rest/api/3/issue/{id}` (starter work items only); `DELETE /issue/{id}/comment/{id}` (the app's own note, only when Jira did not keep it internal) |
| `read:jira-user` | `GET /rest/api/3/myself` |
| `manage:jira-configuration` | `POST /rest/api/3/project` and `DELETE /rest/api/3/project/{id}` (the starter project); `GET /rest/api/3/issuetypescreenscheme/project`, `/issuetypescreenscheme/mapping` |
| `manage:jira-project` | `GET /rest/api/3/screenscheme`, `/screens`, `/screens/{id}/tabs`, `/screens/{id}/tabs/{tab}/fields`; `POST /rest/api/3/screens/{id}/tabs/{tab}/fields` (the "Upstream fix" field on the starter project's own screens) |
| `storage:app` | Forge key value storage |
| `report:personal-data` | the weekly report of stored account ids |

`manage:jira-project` was removed on 9 Dec 2026 (version 4), then taken back the same day (version 5) for one job: the
starter project puts the "Upstream fix" field on its own screens, so its work items show the field with no setup. Only
screens of a scheme no other project uses, named for the starter project. Proof on development, version 5: the starter
project OFDS got the field on "OFDS: Kanban Default Issue Screen (4)", "OFDS: Kanban Bug Screen (4)" and "OFDS: Kanban
Epic Screen (4)"; the team managed project MOB has no such scheme and was not touched (`records/screens-proof.txt`).
**Production needs a deploy of version 5 and an upgrade of each install, because a scope was added.**

Known limit: when a company managed project is deleted, Jira keeps the schemes and screens it made for that project.
Remove deletes the starter work items and the project; those screens stay, unused, with the field on them. On the
development site the earlier starter runs left their sets, so Jira named the newest ones with "(4)".

## Outside hosts (egress)

`api.github.com`, `registry.npmjs.org`, `pypi.org`, `api.deps.dev`, `api.osv.dev`. Only public links, package names and
advisory ids are sent. Forge says this makes the app not eligible for Runs on Atlassian.

## Pages and listing

| What | File | Check |
| --- | --- | --- |
| Help | `docs/submission/out-for-delivery/help.md` | `tools/help-check-sp.py` with the app added: 898 words, 19 quoted screen texts, 0 not in the code |
| Privacy | `docs/submission/out-for-delivery/privacy.md` | `personal_data: yes`, proof lines point at the code |
| Listing text | `docs/submission/out-for-delivery/listing/listing.md` | `tools/listing-check-sp.py` with the app added: all limits met, no dashes, 7 scopes listed and 7 in the manifest |
| Logo | `listing/logo.png` | 144x144 |
| Banner | `listing/banner.png` | 1120x548 |
| Highlights | `listing/highlight-1.png` to `highlight-3.png` | 1840x900 |
| Crops | `listing/crop-1.png` to `crop-3.png` | 580x330 |

Highlights 2 and 3 are taken at 1840x900 (a 1150x563 view at 1.6 pixel density). Highlight 1 is the capture of Jira's own screen,
placed on a 1840x900 page at 1.08 scale.

Install link details for the console (as for the other apps): privacy URL
`https://midknightltd.com/legal/out-for-delivery-privacy`, stores personal data: Yes, product Jira.
