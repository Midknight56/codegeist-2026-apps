# Out for Delivery: a guide for the judge

A work item that waits on a fix in someone else's project. Out for Delivery follows that fix from the report to the version you can install, and wakes the work item when it arrives. Every stop shows its date and where it was read.

## The quick path: 3 steps, about 2 minutes

The app must be on the site first. The install link is in the Devpost "Try it out" field. Installing any app needs a site admin, once (Appendix A of `docs/submission/out-for-delivery/JUDGES-MORE.md`). After that, anyone can do this:

1. Open any work item you can edit.
2. In its description, write `Blocked by https://github.com/pydantic/pydantic/issues/13993` and save.
3. Wait a few seconds, then reload the work item.
   Expect: the app's comment "The fix this work item waits for can be installed now.", each stop with its date, and `pip install pydantic==2.14.2` as code. The "Out for Delivery" panel on the right shows the four stops.

The same result on any day: the pydantic fix reached PyPI on 29 Oct 2026.

Or open Out for Delivery from the Apps menu and press "Track your first fix".

## Answers that change with the day

Everything else in the guide is the same on any day. These four depend on when you look.

| What you look at | What decides it | What we saw on 9 Dec 2026 |
| --- | --- | --- |
| Vite pull request 24322, and OFDS-3, the third work item of the starter project, that tracks it | Whether a Vite release holds the fix yet (Vite releases about once a week) | "Fixed", with the label "Advice from this project's history:" and the verdict "Wait.", and no comment. Once a release holds it: "On the registry", one wake comment that names the release and gives its install line. Either answer is right |
| The Vite work item in the gadget | The same | Under "Still waiting". Once a release holds it: under the arrived fixes, with its install line |
| TypeScript issue 63769 | Whether it is still open (open since March 2025) | "Reported", and the reason "2 in 100 of 84 issues this old in this project were fixed within 30 days" |
| Rails pull request 58875 | Its next release | "It releases only about every 33 days, too seldom to count on", then "In past cases like this, 3 to 5 in 10 fixes shipped within 30 days" |

Each card is read again when its last read is over an hour old, so the read times can differ.

More to try, the full walk, the administrator steps and how to remove the sample: `docs/submission/out-for-delivery/JUDGES-MORE.md`. The tests, and the same checks run live on a development site, are in `docs/submission/out-for-delivery/TEST-RUN.md`.
