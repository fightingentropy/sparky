# Performance

Web app only, measured on 23 December 2026 on a MacBook Pro (M4 Pro, 48 GB) with macOS 27.2.1, Chrome 159, Node 26.14 and Bun 1.4.3. The baseline is commit 87b38a3.

Run it with `bun run build && bun run bench`. To compare builds, copy an older `dist` somewhere and run `bun run bench -- old-dist dist`. The script serves the built files on this Mac with brotli and opens them in headless Chrome as a phone: 393 x 852, CPU slowed 4x, 1.6 Mbps and 150 ms latency. Safari and a real iPhone were not measured.

The work was done by one agent and checked by a second, which rebuilt both versions, measured the final build again and corrected this file. Figures only the first agent has seen are marked (first agent).

## Results

Final build against the baseline, five interleaved runs of each, median ± half the interquartile range.

| | Before | After |
| --- | ---: | ---: |
| **First visit, until the first question shows** | | |
| Time | 8,637 ±17 ms | 1,691 ±1 ms |
| CPU, all Chrome processes | 7,572 ±145 ms | 1,644 ±16 ms |
| Download | 1,314 kB | 188 kB |
| JavaScript heap | 17.5 MB | 2.9 MB |
| **First visit to Practice, until the 3D board is drawn** | | |
| Time | 4,041 ±9 ms | 2,511 ±4 ms |
| CPU, all Chrome processes | 3,841 ±32 ms | 2,584 ±6 ms |
| Download | 595 kB | 292 kB |
| JavaScript heap | 8.2 MB | 6.4 MB |
| **Offline start of the exam page, third visit, no network limit** | | |
| Time | 1,786 ±20 ms | 431 ±1 ms |
| CPU, all Chrome processes | 2,059 ±20 ms | 520 ±1 ms |
| JavaScript heap | 17.5 MB | 2.9 MB |

An earlier version of the benchmark gave 1,325 ms and 140 kB for the first visit. It left out the exam file, which the new service worker handed over at full speed. That version measured a second copy of the baseline as well, and the two copies were 2 ms apart on the first visit and 5 ms on the board (first agent).

Counted from the built files, with brotli level 9:

| | Before | After |
| --- | ---: | ---: |
| Offline install (service worker), uncompressed | 1,696 KiB | 711 KiB |
| Whole `dist` folder | 14.9 MB | 11.0 MB |
| Exam page's own script | 910 kB | 22 kB |
| Scripts the 3D board adds | 208 kB | 170 kB |

Worse than before:

| | Before | After |
| --- | ---: | ---: |
| 18th Edition exam file, which now carries its explanations | 151 kB | 250 kB |
| Opening the exam menu for the first time, which loads the six visible exams | 387 kB | 499 kB |
| Learn page's own script | 6 kB | 43 kB |
| Consumer unit trainer scripts | 265 kB | 269 kB |

The two inspection exams, Fundamental and Initial Verification, used to share one file. Each now has its own, so opening one no longer makes the other available offline. Opening the exam menu still fetches all six.

## What changed

1. **Exams are finished at build time.** The scripts carried the corrections and explanations for every exam, plus second copies of the question banks, and matched them up on the phone at each start. The build now writes one finished file per exam. All 4,038 served questions, their 16,152 option explanations, and the copied, Markdown and PDF versions are identical to the old code's; `src/deliveredExams.test.ts` keeps checking the questions and explanations.
2. **The Learn reading copy loads with Learn.** The search palette only needs the titles. This took 39 kB gzip off the scripts every page loads. Together with the first change they went from 427 to 103 kB gzip.
3. **The 3D board has its own share of three.js.** It no longer downloads the parts only the consumer unit trainer uses.
4. **React and the exam page are part of the offline install.** After a single visit, opening Sparky offline used to give a blank page. Now the exam page opens, but on a slow line it says it could not load the exam and offers Retry, because the exam file arrived before the service worker was ready to keep it. From the second visit the questions are there, as before.

`scripts/check-pwa-output.ts` runs in every build and fails if explanations return to the scripts, the three.js split is lost, or the offline install misses React or the exam page. Each of these was broken on purpose and caught.

Screenshots of all pages, a marked test, the board and both trainers, on phone and desktop, differ from the baseline by at most 0.002% of pixels. Two runs of the baseline differ by as much on the trainers. The exam, Learn, board, unit trainer and marked test were also compared in the light theme. An installed old version updates to the new one with its answers kept, and a failed exam download can be retried.

## Tried and dropped (first agent)

- Preloading the exam page's script from `index.html`: the first question came later, about 1,450 to 1,600 ms against 1,330 ms, because it competed with the files needed first. (Checked outside the quiet measuring slot, with the earlier benchmark.)
- Splitting three.js with the bundler's default grouping: the result changed from one build to the next. Groups now take only the packages they name.

## Left to do

- The exam menu downloads all visible exams just to count their tests. The counts could come from the build, saving 499 kB, but opening the menu also makes those exams available offline today.
- The first exam could be saved for offline use during the first visit, so that the questions are there and not only the page.
- `styles.css` is 124 kB (21 kB gzip) and loads on every page. The App Store branch edits it, so it was left alone.
- Files under `/assets/` have hashed names but no long cache header. One in `public/_headers` would spare revisits without a service worker.
