# Sparky Toolkit

Sparky is an electrician toolkit and study companion with a Bun/React web app and a native SwiftUI iOS app.

The iOS app includes:

- a 3D test board for supervised UK inspection and testing practice
- two site calculators (containment bend cut and angle drop) with draggable, live diagrams
- searchable, saveable technical notes
- 12 exam subjects, 100 tests, and 4,038 deterministic served questions
- per-option answer feedback, question flags, scores, and offline progress
- optional sign-in that syncs exam progress with the web app
- native navigation, Dynamic Type, haptics, and light/dark appearances

## 3D testing practice

Open **Practice** in the web navigation or **Learn → Practice → 3D test board** on iOS. The web route is [/practice](http://localhost:4173/practice). The other interactive trainers remain web-only.

Choose **Previous** to repeat the last step, or select any completed check in the **Job log**. Replays leave your original results intact. Choose **Resume** to return to your saved step, or work through the checks until you catch up.

Choose **Show me** beside any task to watch the demonstration on the same board. The instructions stay alongside it, and the probe labels and meter readings follow each action. Use the playback controls above the board to pause or review an action. **My turn** restores your setup without changing your job log or progress. With reduced motion enabled, use the arrows to move through still poses.

The exercise covers a new two-outlet ring final on an existing single-phase TN-C-S training rig. Use the guided session or choose a hidden defect. Drag the probes, tap test points, fit links between the ring ends and operate the tester. The **Points** menu and the controls below the board provide alternatives to dragging. Use **Job log** to review the readings, fill in the calculated results and check your progress. Each client stores its own session locally.

The simulator covers safe isolation and proving dead, inspection, bonding, ring continuity, insulation, polarity, source checks, automatic disconnection, RCBO operation and simulated handover. The simulator uses guarded test ports and instructor-controlled preparation. The readings and equipment are illustrative. The job log has no certification status. Other supply arrangements, special locations and actual electrical work require a separate assessment.

The 3D equipment, tool case and lighting are generated locally. The practice session and **Show me** use the same model and contact positions. The bench tests check the probe tips, cable attachments, readout visibility and restoration after playback in both layouts.

The exercise in [src/practice](src/practice) is shared by the lazy-loaded web page and the offline iOS view. The web client caches the 3D assets after first use. XcodeGen runs [the offline bundler](scripts/build-ios-practice.ts) to regenerate `ios/.build/practice.html` during project generation. The iOS version has no runtime network dependency. Run `bun run test src/practice` for the workflow, fault, circuit and mesh tests.

## Run locally

Install dependencies:

```sh
bun install
```

Start the dev server:

```sh
bun run dev
```

Open [http://localhost:4173](http://localhost:4173).

## Build

```sh
bun run build
```

## Native iOS app

The generated Xcode project requires Xcode 26 and [XcodeGen](https://github.com/yonaskolb/XcodeGen). Regenerate it after changes to `project.yml`, `src/practice`, `src/theme.css`, the offline bundler or the shared study content.

```sh
bun run ios:project
open ios/Sparky.xcodeproj
```

Select the `Sparky` scheme and an iPhone simulator, then Run. The deployment target is iOS 17.

### Codex verification workflow

When working on Sparky in Codex:

1. Build and run automated tests with `xcodebuild`.
2. Launch the build in Codex's integrated iOS simulator.
3. Verify the exact changed UI and interaction in the integrated simulator.
4. If the integrated simulator is unavailable, report the blocker. Do not install or use Apple's standalone Simulator app without explicit approval.

Run the native tests with the newest available iPhone simulator:

```sh
bun run test:ios
```

Exam JSON and dedicated typed content modules are the source of truth. The exporter validates IDs, answer choices, provenance, image references and schema invariants, then writes a SHA-256 manifest that the native app verifies before decoding any study content. Refresh the bundled iOS JSON with:

```sh
bun run ios:content
```

Check that the committed export is exactly reproducible without rewriting it:

```sh
bun run check:content
```

The mandatory local/CI gate validates generated content, lints/tests/builds the web app, regenerates the Xcode project, and runs the Swift unit tests:

```sh
bun run check
```

### Content ownership and provenance

Every delivered question resolves at least one source record, and every calculator has one. Records include jurisdiction, document identifier, edition/amendment/effective date, classification (`law`, `standard`, `guidance`, or `exam-convention`), section/table locator, provenance profile and content versions, a scoped hash, and explicit licensed/editorial confirmation flags.

The practice questions are owned by Erlin Hoxha, as confirmed on 4 September 2026. Question-bank records are classified as exam convention and do not require question-ownership or licensing confirmation. Their SHA-256 values fingerprint the local JSON only. Focused standards records preserve existing section/table citations and hash the citation metadata, not the referenced publication. The generated manifest separately hashes the transformed delivered content.

Question ownership is separate from technical accuracy: records marked `needsEditorialConfirmation` still require checking against the applicable official edition before safety-critical or assessment use. Licensing flags on third-party standards references and standards-derived quick references concern those publications, not ownership of the practice questions.

## Private library (admin only)

The admin account has a private study library: a **Materials** shelf on the Learn tab, and a book button on exam questions that opens the book at the page covering that question. No other account sees either.

- The book files are not in this repository, the site's static assets or the app bundle. They live in the private `sparky-library` R2 bucket and are served only by `functions/api/materials/[id].ts`, to the admin account (the same list as `src/userAccess.ts`).
- The web app swaps its sign-in token for a short HttpOnly reading cookie (`POST /api/materials/session`) so a book can open in its own tab; the iOS app sends its token directly and shows the book in an in-app reader.
- `src/exam-book-references/<book>.json` maps each question, by a fingerprint of its wording, to a page of the book (`"68|2.6.7"`) or to `null` when the book does not cover it. It holds page and section numbers only. `src/examBookReferences.test.ts` fails if a delivered question has no entry, so new or reworded questions need a page (or `null`) added.

Upload or replace a book from your own copy:

```sh
bun run library:seed -- --local ~/path/to/guidance-note-3.html    # local dev (wrangler pages dev)
bun run library:seed -- --remote ~/path/to/guidance-note-3.html   # production bucket
```
