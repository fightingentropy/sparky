# Developing Sparky

## Local sign-in and sync

The [web app](../README.md#run-it-locally) uses Vite on port 4173. Vite forwards `/api` requests to the Pages Functions on port 8788. To test accounts and progress sync, run these commands in a second terminal.

```sh
bun run migrate:local
bun run pages:dev
```

## Tests and builds

| Command | What it checks |
| --- | --- |
| `bun run test src/practice` | The 3D board, circuit model, faults and guided steps |
| `bun run check:web` | Lint, web tests and the production build |
| `bun run bench` | First visit, 3D board and offline start of `dist` on a simulated phone; see [PERF.md](../PERF.md) |
| `bun run test:ios` | Regenerates the Xcode project and runs Swift tests on an available iPhone simulator |
| `bun run check:content` | Compares the committed iOS content with a fresh export without overwriting it |
| `bun run check` | Runs the same content, web and native checks as CI |

For iOS interface changes, test the interaction in the integrated simulator as well. See [the local verification instructions](../AGENTS.md#native-ios-verification).

## How exams reach the web app

The build applies corrections, sources and reviewed answer explanations to the question bank and writes one finished JSON file per exam ([exam-assets.ts](../scripts/exam-assets.ts) runs [deliverExams](../src/deliveredExams.ts)). The app only downloads the exam it opens. The build fails if explanations end up in a script. In development, Vite builds the same files on first request and reloads the page when the content changes.

## The practice board

The web and iOS apps share [the same exercise](../src/practice). The web app loads it when you open Practice and caches the 3D assets on first use. On iOS, XcodeGen runs [the offline build script](../scripts/build-ios-practice.ts) to bundle the board in `ios/.build/practice.html`. The other interactive trainers are web-only.

The exercise models one single-phase TN-C-S training rig. It covers isolation and proving dead, inspection, bonding, ring continuity, insulation, polarity, supply checks, automatic disconnection, RCBO operation and handover. It assumes guarded test ports and instructor preparation. Other supply arrangements, special locations and real installations need a separate assessment.

- Use **Points** or the controls below the board instead of dragging the probes.
- Choose **Previous** or a completed check in the **Job log** to replay it. **Resume** takes you back to your saved step without changing the original results.
- In **Show me**, pause or step through each action. With reduced motion enabled, the arrows move between still poses.

The app generates the equipment, case and lighting locally. Practice and playback share the same geometry and contact positions. The tests check probe tips, cable attachments, meter visibility and the state of the board after playback in both layouts.

## iOS project and study content

Run `bun run ios:project` after changing [the project spec](../ios/project.yml), the practice board, `src/theme.css`, the offline build script or the shared study content. To update just the bundled JSON, run `bun run ios:content`.

The [exporter](../scripts/export-ios-content.ts) reads the exam JSON and TypeScript content modules. It checks IDs, answer choices, source records, image references and schemas. The iOS app verifies the generated SHA-256 manifest before loading the content.

Erlin Hoxha owns the practice questions. Questions marked `needsEditorialConfirmation` still need review against the relevant official edition before assessment or safety-critical use. See [content provenance](../CONTENT_PROVENANCE.md) for source records, licensing and what each hash covers.

## Private study library

The [App Store archive workflow](../.github/workflows/app-store-archive.yml) sets `SPARKY_APP_STORE` in `SWIFT_ACTIVE_COMPILATION_CONDITIONS`. Swift omits the **Materials** shelf, private reader and exam book links for every account. The app ignores the account service’s optional `materials` field. The shared content manifest still includes the question-to-page index for integrity checks.

Local development, Mac mini builds and the web app keep the private library for the admin account. The books stay in the private `sparky-library` R2 bucket, outside the repository, static assets and app bundle.

[The materials endpoint](../functions/api/materials/%5Bid%5D.ts) checks access against [the admin list](../src/userAccess.ts). The web client exchanges its token at `POST /api/materials/session` for a short-lived HttpOnly cookie so a book can open in a separate tab. The iOS reader sends the token directly.

[Exam references](../src/exam-book-references) map a fingerprint of each question to a page and section such as `68|2.6.7`. When adding or rewording a question, add its reference or `null` if the book doesn't cover it. [The reference test](../src/examBookReferences.test.ts) catches missing entries.

To load your own copy into the local bucket, run the following command.

```sh
bun run library:seed -- --local ~/path/to/guidance-note-3.html
```

Use `--remote` in place of `--local` only when you intend to upload or replace the production copy.
