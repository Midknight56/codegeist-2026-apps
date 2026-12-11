# Out for Delivery: gallery captions

In story order. One line for each picture in this folder.

01-the-route.png: aiohttp pull request 13830 was merged on master, the 4.0 line with no release. The fix shipped only as a copy in 3.14.4, on PyPI on 5 Oct 2026; the app finds it through the release notes. Below, a Rails fix merged on 25 Sep 2026 that no release holds yet. Saved live reads of 8 and 9 Dec 2026.
02-the-story.png: The wait was real: vitro-crate kept its own patch 40 days after the fix it waited for reached PyPI. A counterfactual: the team did not use the app; the dates are from the public record.
03-track-it-on-a-work-item.png: After a route is shown: name the work item, choose when it wakes, and press "Track".
04-the-wake-comment.png: The comment the app leaves on the work item the day the fix can be installed: a crop of a live capture in Jira on the production install (still 00).
05-a-wake-in-an-ordinary-project.png: A live run in an ordinary project, from the work item's history. The work item carried a flag: the app set the "Upstream fix" field to On the registry at 3.8 seconds and took the flag off at 4.9 seconds. Its comment came at 4.3 seconds (records/live-wake-mob-22.txt). Drawn from Jira API output.
06-the-field.png: On a work item whose project screens lack the "Upstream fix" field, the panel shows an administrator one button: "Add to 2 screens".
07-the-gadget.png: The dashboard gadget with the starter project: no fix arrived that week, 2 fixes that arrived earlier each with its install line, and 2 work items still waiting. filelock 4.3.0 was on PyPI on 22 Nov 2026, 13 days before the advisory that names it was published on 4 Dec 2026: the fix shipped first.
08-the-verdict.png: Vite releases about once a week, so for a fix merged on 9 Dec 2026 the app says Wait: by its usual gap the next release is due in about 6 days. The share of past cases like it that shipped within 30 days is behind "Why".
09-the-panel.png: The panel on a work item: where the fix is, the dates and the verdict, without leaving Jira.
10-a-wrong-number-is-refused.png: Track on an issue number that does not exist in a public project: the panel says "Not tracked. Not found: pydantic/pydantic has no issue or pull request 99999999. Check the number." and stores nothing. A link to a project that is not public gets "Only public links can be tracked." instead. The words are the server's own.
11-a-read-that-failed.png: When a read fails, the card keeps the last good read and says what failed and when that read was made. The failure here is set for the picture, with the server's own words for a paused read.
12-after-track-your-first-fix.png: On a new install, "Track your first fix" shows a live fix that is merged and not released. Type a work item key and press "Track": the app tracks it on that work item and says what it waits for. The message is the server's own words; the picture copy holds the saved read of 9 Dec 2026.
