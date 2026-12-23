# Performance

Web app only, measured on 23 December 2026 on a MacBook Pro (M4 Pro, 48 GB) with macOS 27.2.1, Chrome 159, Node 26.14 and Bun 1.4.3. The baseline is commit 87b38a3.

Run it with `bun run build && bun run bench`. To compare builds, copy an older `dist` somewhere and run `bun run bench -- old-dist dist`. The script serves the built files on this Mac with brotli and opens them in headless Chrome as a phone: 393 x 852, CPU slowed 4x, 1.6 Mbps and 150 ms latency. Safari and a real iPhone were not measured.

## Results

Five interleaved runs of each build, median ± half the interquartile range. A second copy of the baseline ran alongside to show the noise: it gave 8,560 ms against 8,558 ms.

| First visit, until the first question shows | Before | After |
| --- | ---: | ---: |
| Time | 8,558 ±63 ms | 1,325 ±6 ms |
| CPU, all Chrome processes | 7,696 ±110 ms | 1,408 ±26 ms |
| Download | 1,293 kB | 140 kB |
| JavaScript heap | 17.5 MB | 2.9 MB |

These runs used a build whose three.js chunks were split differently from the final one. Nothing on this page loads them.

Counts from the final build, which other programs on the Mac can't disturb:

| | Before | After |
| --- | ---: | ---: |
| Download until the 3D board is drawn, first visit | 595 kB | 292 kB |
| JavaScript heap with the board open | 8.2 MB | 6.4 MB |
| JavaScript heap after an offline start | 17.5 MB | 2.9 MB |
| Offline install (service worker) | 1,696 KiB | 711 KiB |
| Whole `dist` folder | 14.9 MB | 11.0 MB |
| Opens offline after a single visit | no, blank page | yes |

Worse than before, because each exam's file now carries its own explanations (brotli):

| | Before | After |
| --- | ---: | ---: |
| 18th Edition exam file | 151 kB | 250 kB |
| Opening the exam menu for the first time, which loads the six visible exams | 387 kB | 499 kB |
| Learn page script | 6 kB | 43 kB |
| Consumer unit trainer scripts | 265 kB | 269 kB |

The exam page's own script went from 910 to 22 kB, so the first exam anyone opens is still a far smaller download in total.

## What changed

1. **Exams are finished at build time.** The exam page carried the corrections and explanations for every exam, plus second copies of the question banks, and matched them up on the phone at each start. The build now writes one finished file per exam. All 4,038 served questions and 16,152 option explanations were compared with the old code and are identical; `src/deliveredExams.test.ts` keeps checking this.
2. **The Learn reading copy loads with Learn.** The search palette only needs the titles. The main script went from 138 to 99 kB gzip.
3. **The 3D board has its own share of three.js.** It no longer downloads the parts only the consumer unit trainer uses: 208 to 170 kB brotli of scripts.
4. **React and the exam page are part of the offline install.** React was left out by accident, because its file was named like the 3D ones.

`scripts/check-pwa-output.ts` runs in every build and fails if explanations return to the scripts, the three.js split is lost, or the offline install misses React or the exam page.

Screenshots of the main pages, the board and the unit trainer in light and dark, phone and desktop, matched the baseline to within 0.001% of pixels. The board and trainer differed by as much from the baseline itself. The text and HTML of 18 test pages with every explanation open, across the six default exams, and of four palette searches, were the same.

## Tried and dropped

- Preloading the exam page's script from `index.html`: the first question came later, about 1,450 to 1,600 ms against 1,330 ms, because it competed with the files needed first. (Checked outside the quiet measuring slot.)
- Splitting three.js with the bundler's default grouping: the result changed from one build to the next. Groups now take only the packages they name.

## Not measured

- Time to draw the board in the final build. An earlier build that downloaded 331 kB took 2,791 ±2 ms, against 4,116 ±12 ms for the baseline.
- Time to an offline start. The quiet run stopped when one page never showed its question, and the script did not record which build that was. Afterwards both builds started offline 40 times out of 40 in a separate check.

## Left to do

- The exam menu downloads all visible exams just to count their tests. The counts could come from the build, saving 499 kB, but opening the menu also makes those exams available offline today.
- `styles.css` is 124 kB (21 kB gzip) and loads on every page. The App Store branch edits it, so it was left alone.
- Files under `/assets/` have hashed names but no long cache header. One in `public/_headers` would spare revisits without a service worker.
