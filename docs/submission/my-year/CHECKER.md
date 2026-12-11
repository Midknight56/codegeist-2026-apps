# My Year: the checker, with examples

The starter year inside the app is made up. Every line below is what the code answers for it, and `apps/my-year/test/before-and-after.test.ts` checks each against the code.

## The same year, written from memory and with My Year

A review written from memory keeps to recent months, and these are its first lines, all from June on:

> I delivered the travel policy review notes [SAM-106].
> I took the new starter pack speedup from first ticket to done [SAM-107].
> I shipped the budget forecast rollout [SAM-108].

My Year puts back the largest work it left out, from January, February and March, each with its proof:

> I finished the supplier onboarding rewrite [SAM-101].
> I finished the invoice approvals fix [SAM-102].
> I finished the benefits sign up handover [SAM-103].


## What the checker refuses

| Rule | Refused |
| --- | --- |
| Work sentences need a mark | I cleared the backlog. |
| "I finished" needs work you finished | citing work you only commented on |
| "I led" or "I managed": no work item can show it | I led the supplier onboarding rewrite |
| "I built" needs a title that shows it | I built the pricing strategy, citing "Supplier invoice reminders" |
| Said but not shown is marked "Needs a look" | I did a lovely job; I built it, on work that only says it was yours |
| A number is the count of that thing | I finished 187 things, when 187 is the number touched |

What a title cannot show passes only with (my words) after it, and a figure of your own only with (my figure), so a reader sees whose it is. The agent is refused if it writes either one.


## What a free writing assistant might offer

| A line a free writing assistant might offer | What My Year says |
| --- | --- |
| "I closed 200 tickets [SAM-101]." | The number 200 is not a count in your ledger |
| "I single-handedly finished the supplier onboarding rewrite [SAM-101]." | The work cannot show "single-handedly" |
| "I led the contract renewal [PG-999]." | PG-999 is not in your ledger |


## Size, said plainly

"Largest" is the days an item was in progress while it was yours. Many business workflows have no such step, so then it is the days the item was yours before it was done, labelled "days yours", and no sentence may claim them as time spent. Teams with story points can use those. A search reads at most 1,000 items, and what could not be read is named on screen.

