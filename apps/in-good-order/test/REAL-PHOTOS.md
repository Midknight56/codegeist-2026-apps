# The checks on real phone photos

None of these photos set a limit. The sample was drawn at random (seed 7) and fixed before the first run.

* Source: SmartDoc-QA, Nayef, Luqman, Prum, Eskenazi, Chazalon and Ogier, CBDAR 2015. Licence CC BY 4.0. https://zenodo.org/records/5293201
* Sample: 150 photos, 25 for each of 2 phones and 3 kinds (no added blur, motion blur, out of focus).
* Truth: the set's own character accuracy from the FineReader text recognition program.
* The photos are not in this repository.

Command:

    npx vite-node packages/engines/in-good-order/bench/real-photos.ts <folder with the 150 photos and labels.json>

Output, 8 December 2026, default limits:

    photos 150; refused as blurred: readable 1 of 20, half readable 11 of 21, unreadable 75 of 109
    none: refused as blurred 16 of 50; of the unreadable 12 of 29; of the readable 0 of 15
    motion: refused as blurred 36 of 50; of the unreadable 31 of 43; of the readable 0 of 0
    focus: refused as blurred 35 of 50; of the unreadable 32 of 37; of the readable 1 of 5
    other failures {"T5":87}
    slowest ms 530

## A "cannot tell" band, added 9 December 2026

The score cannot tell a readable photo from an unreadable one between 20 and 40: readable photos scored 20 to 119, unreadable ones 2 to 193, and 34 of the 109 unreadable photos scored 20 or more. A photo from the least score (20) up to a second setting (40) is now neither refused nor passed: it is marked "cannot tell", and a person looks. Same 150 photos, default settings:

| Text a reader program got from the photo | Photos | Refused as blurred | Marked "cannot tell" | Passed with no look |
| --- | --- | --- | --- | --- |
| 90% or more (usable) | 20 | 1 | 6 | 13 |
| 50% to 90% | 21 | 11 | 10 | 0 |
| Under 50% (not usable) | 109 | 75 | 15 | 19 |

Before the band, 34 of the 109 unreadable photos (31%) passed with no look; now 19 (17%). The price: 6 of the 20 readable photos, which were passed before, now need a person to look, and none of the 21 half readable photos passes unseen. The refusals are unchanged. The second limit is a setting ("Blur: look at photos up to this score"); set it equal to the least score for no band. Test: `packages/engines/in-good-order/test/blur-band.test.ts`.

## A second signal we tried and do not use

How steep the steepest edge in each patch of writing is, against that patch's own contrast. Its limit was chosen on one half of the 150 photos so that no further readable photo was refused there, then counted on the other half, 200 times:

    on the half not used to choose the limit, on average over 200 splits, the second signal refused 2.5 more unreadable, 1.0 more readable and 1.3 more half readable photos
    it refused at least one more readable photo in 105 of 200 splits

A readable file sent back costs the customer a round, which is what this app is meant to remove, so one signal stays. Command:

    npx vite-node packages/engines/in-good-order/bench/second-signal.ts <folder with the 150 photos and labels.json>

"readable" is 90% or more of the characters, "unreadable" is under 50%. The time is on a desktop computer, not inside Forge.
