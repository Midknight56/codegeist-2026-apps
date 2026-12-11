# Cold Verdict help

## What it does

Cold Verdict reads the file from a temperature logger and says release, hold or reject, with the rule that decided. It adds the time outside the range to a running total for each lot, so earlier shipments count too. It does not replace your quality system.

## Install

An organization admin installs Cold Verdict on a Jira site, because of its Teamwork Graph permissions (Atlassian: "Installing apps with the Teamwork Graph scopes requires organization administrator permissions"). Two ways in, the same app: an installation link, and the Atlassian Marketplace listing once it is live. It needs no other account.

It asks to:

* keep its own data in the app storage Atlassian hosts for your site
* read work items, to check whether you are an admin and to read a logger file attached to one when you ask
* write a work item for a hold you send there, and comments with a decision or a record on the work items you chose
* read your user details, to put your name on a decision and to list your groups when you ask
* read your teams, when you ask for them
* report stored accounts to Atlassian, so closed ones can be erased

Open it from the Apps menu.

## First steps

On a new site you see the name **Cold Verdict** and the line "A temperature record becomes release, hold or reject, with the rule shown."

Under it are three steps and two buttons: `Load lot L-2291`, an example lot, and "Judge a file". The example can be removed with one click in Settings.

To use your own data, press "Judge a file". Give a lot number and choose one or more logger files, or drop them on the form. A file attached to a work item can be read from there, with the same lot and product: open "Or read a file from a work item", type the key and press "List its files". It reads commas, semicolons or tabs, and PDF reports whose readings are text, in Celsius or Fahrenheit. Check a PDF's count against the report. If the columns are not clear, or a date could be read two ways, you say which. The Cold Verdict box on a work item lists the files attached there and answers for each.

Until an allowance is on file, the answer is "Hold for quality." On a new site the first form already asks for those hours, before the file, so the first answer can be a verdict. On the first record you can type the hours your maker's letter allows above 8 degrees under "Get a verdict now", name the letter and press "Accept as (your name) and judge". Time above the upper number you give, or below 2 degrees, then holds. "Product" holds the full allowance.

An admin can name projects under Settings whose new logger files are listed on Records. You still give the lot.

## Add your product's limits

Open Product and press a shape such as "Fridge product", which gives bands and no hours, or "Or start with an empty allowance". Enter the hours of each band, a total if your document gives one, and the maker's document. Tick the label's handling rules: one time out only, not back in the fridge, days to use it within. Then accept it. Cold Verdict never invents a limit. Press "Add another product" for each further product, and say which product a file belongs to.

## Everyday use

### Records

One line for each record, with the lot, the hours used and left, and the verdict. Open a line to see the temperature chart, each stretch outside the range and the rule that decided. Under "Correct this record" you change its lot or product, or remove it, until a person has decided it. "Check a note", under "More", tries the agent's check. Refused notes are listed there.

### Lots

See one lot's total for each band over all its records. A lot a person rejected says so. "The lot record" is every shipment as one text. Under "Plan the next trip" give hours and a temperature to see what the rules would say. Nothing is saved.

### Product

The accepted allowance, its source, who accepted it and the team that takes its holds.

### Holds

A held lot waits here. A Jira administrator, or a person an administrator named, records release or reject with a reason. A rejected lot cannot be released. Pick a project and press "Open a work item" to put the hold where your team looks. You can give it to a person first. The decision is written on it as a comment. Open a record and press "Copy the record" to hand it on, or "Write the record on" its work item.

### Method

The seven rules, in order. The same file with the same limits gives the same verdict. "Accepted versions" lists every allowance a person accepted, with the day and the name.

## The Rovo agent

Pick the agent "Cold Verdict" in Rovo chat. You can ask:

* How many hours does lot `L-2291` have left?
* Write the deviation note for record `NWD-103`
* What stops lot `L-2291` from being released?

It can also propose columns for a file, or limits from a letter you paste, for a person to accept.

It never changes a verdict. A note with another number or verdict is refused.

## Settings

* Company: its name.
* Who may accept a profile and decide a hold: administrators find other people by name and add them.
* Notice new logger files: projects where an attached file is listed on Records and noted on its work item. On a service project that note is internal, so the customer gets nothing from the app by itself. The list names a file only to a person who can see it in Jira.
* Fair use: how much of the month's server time your site has used.
* Presentation view: shows plain words in place of outside names.

## Fair use

Each site has 500 units (GB seconds) of server time a month, which keeps the app free. When they are used up:

* The saved records and their files still open. The app asks Jira nothing: no lookups, no new work items and no comments.
* A logger file attached then is not noticed. Pick it from its work item next month.
* Changes are off. The screens, the chat assistant and outside tools say: "Monthly fair use reached. Saved records still open. Changes start again next month."
* The weekly removal of closed accounts still runs.

It starts again on the first day of the next month (UTC).

## Remove the sample and uninstall

"Remove the sample" in Settings removes the sample records and the sample product. Records of your own stay.

When you uninstall, Atlassian keeps the app's storage for 28 days and then deletes it.

## Privacy

Your data stays in Atlassian's storage for your site and is not sold or tracked: https://midknightltd.com/legal/cold-verdict-privacy

## Contact

adrian@midknightltd.com
