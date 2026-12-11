## Three public release files

Read on 2026-12-09 with `tools/read-builds.ts`. Each file is named by the start of its SHA-256. Rules that only ask for a person's answer are left out.

| File | Rule | Result | What it said |
| --- | --- | --- | --- |
| Android package dac55a0d17b1edf7 | G1 | pass | Target level 37 meets the 36 needed. |
| Android package dac55a0d17b1edf7 | G2 | pass | 2 libraries aligned for 16 KB pages. |
| Android package dac55a0d17b1edf7 | Z1 | pass | The file is an APK. |
| Android package dac55a0d17b1edf7 | Z3 | pass | 64 bit is present and 32 bit is kept. |
| Android package dac55a0d17b1edf7 | Z5 | pass | The code is split over 3 files, each under the 65,536 method limit of one file. |
| Android app bundle c0cc89829d26ef3f | G1 | pass | Target level 36 meets the 36 needed. |
| Android app bundle c0cc89829d26ef3f | G2 | pass | 10 libraries aligned for 16 KB pages. |
| Android app bundle c0cc89829d26ef3f | Z1 | pass | The file is an app bundle (AAB). |
| Android app bundle c0cc89829d26ef3f | Z3 | pass | 64 bit is present and 32 bit is kept. |
| Android app bundle c0cc89829d26ef3f | Z5 | pass | The code is split over 3 files, each under the 65,536 method limit of one file. |
| iPhone archive 3cffaf3045f34a67 | A5 (judged from words) | fail | The local network text is short or gives no example. |
| iPhone archive 3cffaf3045f34a67 | A9 | pass | The privacy file is at the root and parses, and so do the 3 files inside frameworks. |
| iPhone archive 3cffaf3045f34a67 | A10 | pass | The tracking flag and the domains agree. |
| iPhone archive 3cffaf3045f34a67 | A11 (judged from words) | fail | The build uses FileTimestamp but the privacy file does not declare it. |

Rules that judge from words or program text: A1, A3, A4, A5, A6, A11, G3, I3, K2, K6, M1. Every other rule reads an exact value or compares your answers.
