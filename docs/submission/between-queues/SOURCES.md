# Between Queues: sources and credit

## XWiki release 16.10.0 (shipped inside the app; the first screen on an empty site)

| | |
| --- | --- |
| What the app ships | `packages/engines/between-queues/src/fixtures/xwiki-release.json`: the 90 tickets fixed in XWiki 16.10.0 (projects XCOMMONS, XRENDERING, XWIKI). Per ticket only: key, the day it was made, its work type, its components as they were at 5:00 PM UTC on 11 Feb 2025 |
| The filter | XWiki's own saved filter 16837, "Issues fixed in XWiki 16.10.0", read word for word from `https://jira.xwiki.org/rest/api/2/filter/16837` on 9 Dec 2026, owned by the 16.10.0 release manager. It is on the public release dashboard `https://jira.xwiki.org/secure/Dashboard.jspa?selectPageId=15815`. The app's first queue is its plain opposite, `component = "Development Issues only"` |
| How the day is rebuilt | `packages/engines/between-queues/tools/extract-xwiki.py` reads the release with each ticket's change log (`expand=changelog`, Jira Server 9.3, anonymous) and puts each component back as it was at the cut. 4 tickets were Confidential at the cut and became public later; they are left out, so the count matches the forum's 65 |
| What happened | Forum thread "Issues fixed with no component aren't counted or listed in release dashboards", `https://forum.xwiki.org/t/issues-fixed-with-no-component-arent-counted-or-listed-in-release-dashboards/16442`, 11 Feb 2025: the 3 tickets were set by hand the same day. Rule post "Jira components must be set", `https://forum.xwiki.org/t/jira-components-must-be-set/16623`, 4 Mar 2025 |
| Today | `packages/engines/between-queues/tools/xwiki-release-filters.py`, 9 Dec 2026: 421 public dashboards, 204 release filters of the same shape, 35 drop tickets, 49 tickets in all; 2,433 tickets fixed since 4 Mar 2025, 14 with no component |
| Name | Between Queues is not made by or tied to the XWiki project. The presentation view does not name it |

## Moodle's public filters (read only; not shipped in the app)

`packages/engines/between-queues/tools/moodle-filters.py` read `https://moodle.atlassian.net/rest/api/3/filter/search?expand=jql` and `rest/api/3/search/jql` anonymously on 9 Dec 2026: 61 public filters, 8 exclude a value of a field that can be empty (4 guarded: 10404, 10403, 10534, 28897; 4 not: 10039, 10040, 10400, 10043). Raw: `raw/moodle-public-filters.json`.

## The Atlassian Community threads: how they were picked

The 10 threads below were picked by hand from web searches for the `!=` and `NOT IN` empty field trap. Every rule posted in them was run, with none left out. They are threads where someone already had a problem, so their share of wrong rules is not a rate for all teams.

## The week of Apache Hadoop tickets (shipped inside the app; under More)

The dates, in order: the tickets were made 6 to 12 May 2019; a research archive copied them from issues.apache.org in January 2022, while still open; we read them again there on 9 Dec 2026, and the 4 in neither queue are still open, with no component. The tickets are real; the queue rules on them are our example, because Hadoop's own queues are not public.


| | |
| --- | --- |
| What the app ships | `packages/engines/between-queues/src/fixtures/hadoop-week.json`: 10 tickets. Per ticket only: key, the day it was made, its work type, its components. The queue rules the app runs on them are its own example; Hadoop's own queues are not public |
| Taken from | The Public Jira Dataset, Lloyd Montgomery, Clara Lüders, Walid Maalej, Zenodo record 15719919, file `2025-06-23 ThePublicJiraDataset.zip` (5,813,135,238 bytes, downloaded 9 Dec 2026), MongoDB dump `mongodump-JiraReposAnon.archive`, collection `Apache` |
| Which rows | every HADOOP ticket made in ISO week 19 of 2019 (6 to 12 May) and unresolved in the dataset's copy, January 2022 (`tools/extract-hadoop.py` in the engine rebuilds the file) |
| Licence | Creative Commons Attribution 4.0 International (CC BY 4.0); the zip holds `LICENSE-CCBY4.0.md`, and the Zenodo record's licence field reads `cc-by-4.0` (read 9 Dec 2026 from `https://zenodo.org/api/records/15719919`) |
| Read again | On 9 Dec 2026 the 10 keys were read on issues.apache.org (`GET /rest/api/2/search`, HTTP 200): status, resolution, work type and components, plus three counts on all open Hadoop tickets. REAL-DATA.md, section 6. Apache Hadoop is a trademark of the Apache Software Foundation; Between Queues is not made by or tied to it |

## The public sprint records (shipped inside the app; "Try other rules")

The public sprints run the owner pair as someone who owns none of the tickets.

| | |
| --- | --- |
| What the app ships | `packages/engines/between-queues/src/fixtures/public-sprints.json`: 5 sprints, 61 ticket rows, 44 distinct ticket keys. Per ticket only: key, whether it had an owner (yes or no), its story points. Per sprint: id, start and end date |
| Taken from | Jira Sprint Delivery (as-of replay), <https://huggingface.co/datasets/ma-pmo/jira-sprint-delivery>, revision `8f00be06725ea5d017223bd88e66c2cd5298c97b`, file `train.parquet` |
| Which rows | every complete `JSWSERVER` sprint in the first 100 rows of that file: sprints 4, 5, 6, 8 and 12 (`tools/extract-public.py` in the engine rebuilds the file and prints the same JSON) |
| Original source | The Public Jira Dataset, Lloyd Montgomery, Clara Lüders, Walid Maalej, Zenodo record 15719919 (version of 2025-06-23), DOI 10.5281/zenodo.15719919 |
| Licence | Creative Commons Attribution 4.0 International (CC BY 4.0), <https://creativecommons.org/licenses/by/4.0/legalcode> |

### The licence, quoted (read 8 Dec 2026)

From the dataset's [DATA_PROVENANCE.md](https://huggingface.co/datasets/ma-pmo/jira-sprint-delivery/blob/8f00be06725ea5d017223bd88e66c2cd5298c97b/DATA_PROVENANCE.md) at the revision above:

> | License | Creative Commons Attribution 4.0 International, as shown on the Zenodo record: <https://creativecommons.org/licenses/by/4.0/legalcode> |

> CC BY 4.0 allows copying, adapting and redistributing, also commercially, under these conditions; it does not grant trademark or privacy rights (Section 2(b))

The dataset card's metadata says `license: cc-by-4.0`. The Zenodo record itself, read through its API on 8 Dec 2026
(`https://zenodo.org/api/records/15719919`), answers `"license": {"id": "cc-by-4.0"}`, creators Montgomery, Lüders, Maalej.

### How the conditions are met

| CC BY 4.0, Section 3(a) | Where |
| --- | --- |
| Credit the creators | Help page (Presentation view off), `help.md`, the write up, the film description |
| Link to the licence | the same places |
| Say that changes were made | "Only the ticket key, whether it had an owner and its story points are kept" (Help, `help.md`) |
| No added restrictions | none |

### Privacy of the records

The source authors replaced every person with a mask before publishing (Zenodo record, quoted in the dataset's
[PRIVACY.md](https://huggingface.co/datasets/ma-pmo/jira-sprint-delivery/blob/8f00be06725ea5d017223bd88e66c2cd5298c97b/PRIVACY.md)). The adapted dataset keeps no free text and no user ids. Between Queues keeps less still: no owner at all,
only whether a ticket had one.

### Credit line (paste as is)

```text
Public sprint records: The Public Jira Dataset by Lloyd Montgomery, Clara Lüders and Walid Maalej (Zenodo, doi:10.5281/zenodo.15719919), as adapted by MA-PMO in Jira Sprint Delivery (Hugging Face, revision 8f00be0). Licensed CC BY 4.0, https://creativecommons.org/licenses/by/4.0/. Between Queues keeps only the ticket key, whether a ticket had an owner and its story points.
```

## People who hit the leak (all read 8 Dec 2026, each answered HTTP 200)

| Source | Facts used |
| --- | --- |
| <https://jira.atlassian.com/browse/JRACLOUD-23030> | Read through `https://jira.atlassian.com/rest/api/2/issue/JRACLOUD-23030`: summary "Not equals operator (!=) excludes results with empty values in JQL", 199 votes, 143 watchers, status Gathering Interest, created 2010-11-15 |
| <https://jira.atlassian.com/browse/JRASERVER-23030> | Same read: 131 votes, 103 watchers, Closed, resolution Won't Do |
| <https://community.atlassian.com/forums/Jira-questions/Query-quot-assignee-currentUser-quot-doesn-t-return-the-right/qaq-p/1044092> | Query "assignee != currentUser()" doesn't return the right issues |
| <https://community.atlassian.com/forums/Jira-questions/Is-it-possible-to-filter-by-Assignee-is-NOT-User/qaq-p/965038> | Is it possible to filter by Assignee is NOT User? |
| <https://community.atlassian.com/forums/Jira-questions/JQL-show-all-issues-But-not-assigned-Jack-Jill-and-also/qaq-p/2558877> | JQL show all issues (But not assigned Jack, Jill) and also unassigned |
| <https://community.atlassian.com/forums/Jira-questions/to-exclude-values-also-excludes-the-empty-value/qaq-p/1465320> | != to exclude values also excludes the empty value |
| <https://community.atlassian.com/forums/Jira-questions/Jira-filter-doesn-t-show-items-with-empty-parameter-if-use/qaq-p/1821003> | Jira filter doesn't show items with empty parameter if use '!=' |
| <https://community.atlassian.com/forums/Jira-questions/Why-my-JQL-search-with-quot-not-in-quot-or-quot-quot-not-equals/qaq-p/2970535> | Why my JQL search with "not in" or "!=" (not equals) operators has issues missing |
| <https://community.atlassian.com/forums/Jira-questions/JQL-for-component-does-not-equal-quot-quot-but-includes-all/qaq-p/2276735> | JQL for component does not equal "" but includes all other components, as well as empty |
| <https://community.atlassian.com/forums/discussion/393249/why-in-jql-not-equal-value-does-not-return-fields-that-are-empty> | Why in JQL not equal value does not return fields that are empty? |
| <https://community.atlassian.com/forums/discussion/1230564/jira-filtering-out-empty-when-using-not-in> | JIRA filtering out EMPTY when using not in |
| <https://community.atlassian.com/t5/Jira-Software-questions/How-do-I-create-JQL-filter-that-excludes-certain-values-in-a/qaq-p/1343713> | How do I create JQL filter that excludes certain values in a field, but includes "blank" values? |

On 9 Dec 2026 the same 10 Community threads were read again, each HTTP 200, by `apps/between-queues/tools/community-rules.py`, so the app could run the JQL rules posted in them. Atlassian's Community terms (https://www.atlassian.com/legal/community-platform-terms-of-use, sections 1 and 9) do not let us copy or pass on posts. So the post text is in no file we ship. The rules as run (`records/community-checked.json`, `raw/community-checked.json`) are in this judging pack, not in the public copy, and the two scripts that read and run them are in the private repository only. The public copy keeps, per thread, only the link, the title, the day read and our own counts and note (`records/community-threads-index.json`). REAL-DATA.md, section 5 gives each rule's shape in our own words and the app's verdict. The app keeps no poster profiles and names no poster. The JQL lines read from GitHub (`raw/rules-in-the-wild-jql.json`, `raw/rules-in-the-wild-checked.json`) are other people's text too, so they are also in this judging pack, not in the public copy.

That is 10 Community threads. The write up quotes only their titles.

## Permissions, from the Jira API spec

`https://dac-static.atlassian.com/cloud/jira/platform/swagger-v3.v3.json`, read 8 Dec 2026: `POST /rest/api/3/project` takes `manage:jira-configuration` or the set `write:project:jira`, `read:project:jira`; `DELETE /rest/api/3/project/{projectIdOrKey}` takes `manage:jira-configuration` or `delete:project:jira`; `POST /rest/api/3/issue/bulk`, `PUT /rest/api/3/issue/{issueIdOrKey}`, `POST` and `PUT /rest/api/3/filter` take `write:jira-work`. Since version 7 the app asks for no project scope at all: it never makes or deletes a project, so the person makes an empty one in Jira. Its scopes are listed in `apps/between-queues/manifest.yml` and in `listing.md`, "Permissions an admin approves".

## Other facts the app and the write up use

| Fact | Source |
| --- | --- |
| `!=` does not match an empty field; `field != value` is the same as `NOT field = value`; `NOT IN` does not match an empty field | Atlassian, JQL operators, <https://support.atlassian.com/jira-software-cloud/docs/jql-operators/> (read 8 Dec 2026): "The "!=" operator will not match a field that has no value", "typing field != value is the same as typing NOT field = value" |
| A Jira user asked about "assignee is not user" | Atlassian Community, <https://community.atlassian.com/forums/discussion/965038/is-it-possible-to-filter-by-assignee-is-not-user> (cited by the idea pass; the shape of this thread's rules is in REAL-DATA.md, section 5, in our words; the engine's own example `assignee = currentUser()` beside `assignee != currentUser()` has the same shape) |
| Search API, pages by `nextPageToken` | `POST /rest/api/3/search/jql`, Jira Cloud REST v3 |

## Outside sources and their terms (read 10 December 2026)

- The public datasets keep the licences named above.
- Atlassian Community threads: for each we keep and show only its link, its title, the day read and our own counts. No post text is kept or shown. The Community terms (atlassian.com/legal/community-platform-terms-of-use): "you may not copy, frameset, enclose or otherwise sell, distribute, transmit or broadcast any part of the Platform (including Submissions posted by other users of the Platform".
- Atlassian Marketplace: searched by hand on the public site, 10 December 2026, words `queue coverage`, `filter overlap`, `missing issues filter`, `saved filter audit`, `filter change monitor`, `JQL gap`, and two searches by app name. No script and no API. Its terms (6.3) bar scraping, crawling, data mining and other bulk collection from the Marketplace. We keep names, vendors, install counts and, for the apps we compare with, their summary line (`records/marketplace-hand-search-2026-12-10.md`).
- Rovo: "To add a new Agent to Rovo, you must have Rovo activated." (developer.atlassian.com/platform/forge/build-a-hello-world-rovo-agent/) "To expose tools to Rovo, you must have Rovo activated." (.../platform/forge/build-a-hello-world-rovo-mcp/) "External MCP exposure is disabled by default." (.../platform/forge/manifest-reference/modules/rovo-mcp/)
