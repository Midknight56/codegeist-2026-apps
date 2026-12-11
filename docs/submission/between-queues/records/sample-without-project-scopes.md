# Making the sample without the project and component write scopes

Read on 9 December 2026. Question from the lead: can "Create a sample project" work without `write:project:jira`,
`delete:project:jira` and `write:project.component:jira`, which round 21 judges named as a Marketplace review risk?

## What each call needs (Jira's own OpenAPI spec)

Source: https://developer.atlassian.com/cloud/jira/platform/swagger-v3.v3.json, field `x-atlassian-oauth2-scopes`.

| Call | Classic scope | Granular scopes | Jira permission |
| --- | --- | --- | --- |
| POST /rest/api/3/project | manage:jira-configuration | write:project:jira, read:project:jira | Administer Jira |
| DELETE /rest/api/3/project/{key} | manage:jira-configuration | delete:project:jira | Administer Jira |
| POST /rest/api/3/component | manage:jira-project | write:project.component:jira and 6 read scopes | Administer projects |
| POST /rest/api/3/issue | write:jira-work | write:issue:jira and others | Browse projects, Create issues |
| DELETE /rest/api/3/issue/{key} | write:jira-work | delete:issue:jira | Delete issues |
| POST /rest/api/3/filter | write:jira-work | write:filter:jira and reads | Access Jira |

Scope page (https://developer.atlassian.com/cloud/jira/platform/scopes-for-oauth-2-3LO-and-forge-apps/):
write:jira-work is "Create and edit issues in Jira, post comments as the user, create worklogs, and delete issues."

## Options

| Option | Scopes dropped | What the person does | Cost |
| --- | --- | --- | --- |
| A. Optional or one-time scopes | all three | nothing new | Not available. The Forge permissions page (https://developer.atlassian.com/platform/forge/manifest-reference/permissions/) has no optional scopes. A web search found Atlassian's "Feedback requested: Optional Scopes in Forge" thread (https://community.developer.atlassian.com/t/feedback-requested-optional-scopes-in-forge/94132), which says manifest scopes are required by default. I did not open that thread myself |
| B. The person imports a CSV we ship | all three, and their read helpers | Jira settings, System, External system import, CSV; choose "new project" | Needs a Jira admin, about 10 screens, and they delete the project by hand. Atlassian's CSV page (https://support.atlassian.com/jira-cloud-administration/docs/import-data-from-a-csv-file/) says the importer can make the project; I did not test the component mapping |
| C. The person makes an empty project, the app adds 10 tickets and 2 filters | all three, and their read helpers | Create project in Jira (one dialog), then "Add sample tickets" in the app | The split moves from components to labels (`labels = common` and `labels != common`: an empty label is in neither queue, the same trap). Needs only write:jira-work, which the app already has. "Remove the sample" deletes the 10 tickets and 2 filters; the empty project stays for the person to delete. Film, stills and the BQ project on dev use components today |
| D. Keep today's scopes | none | one button | The review risk the judges named |

## My pick

C. It drops all three write scopes and keeps one button after one Jira dialog. Labels need no admin to create. Everything
else the app does stays the same. The film shot at 2:10 and stills 08 to 11 would be taken again on a labels sample.
