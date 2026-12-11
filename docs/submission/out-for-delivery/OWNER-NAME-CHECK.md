<!-- Copy of docs/reports/out-for-delivery/OWNER-NAME-CHECK.md (made by apps/out-for-delivery/scripts/judge-files.mjs). -->
# Owner name check (9 Dec 2026)

A judge in round 22 reported the owner's name in stills 00, 13 or 15.

## Pictures

The first check (one pass of Windows' own text reader, Windows.Media.Ocr, over 36 files) said 0 pictures showed the
name. That was wrong. The old `listing/highlight-1.png` showed it as a white @mention on a blue badge at the start of
the wake comment, and `listing/crop-1.png` was cut from the same picture. The reader missed white text on blue, and
the listing pictures were not looked at by eye.

Fixes:

- Both listing pictures are now cropped from a production capture of OFDS-1 with no mention
  (`listing/highlight-1-production-raw.png`). Stills 00, 13 and 15 are new production captures with no name.
- `apps/out-for-delivery/scripts/picture-name-check.py` reads each picture four ways: as it is at 2x, grey at 2x,
  inverted at 2x (white text becomes dark text) and black and white at 3x. It finds the name in the old
  `highlight-1.png` taken from git (commit 185b78a8) and in no picture now.
- The rule 38 test runs that check on the old picture (it must fail) and on every still, gallery and listing picture
  (it must pass).
- Every still, gallery and listing picture was then looked at by eye at full size. None shows the name.

## Text files

Two judge copies held the name, as the assignee of a test work item and in the mention at the start of the wake
comment: `records/live-wake-mob-22.txt` and `records/wake-on-ofds-4.txt`. Both now say "(a person; name removed)". The development
route that writes such records (`itemRecord` in `apps/out-for-delivery/server/index.ts`) now removes every person's
name and keeps only the app's own.

The test `apps/out-for-delivery/test/no-owner-name.test.ts` (rule 38) fails if any text file a judge reads holds the
name. It failed on the old `records/live-wake-mob-22.txt` and passes now. A contact address in the privacy policy is allowed.
