# Sparky on the App Store

## Next update

The next release requires iOS 27.0 or iPadOS 27.0. Generate a fresh archive from the updated [project.yml](../ios/project.yml) using the [iOS 27 SDK workflow](../.github/workflows/app-store-archive.yml). The earlier local export of build 5 predates this change.

## Local SDK verification • 13 December 2026

[GitHub Actions run 49126279065](https://github.com/fightingentropy/sparky/actions/runs/49126279065) archived Sparky 1.0 (5) from `1e56872` on `codex/app-store-december`. The [archive workflow](../.github/workflows/app-store-archive.yml) now checks for iOS SDK 27 or later and verifies the SDK recorded in the app. The signed export passed signature and content checks. Its executable links against iOS 27.0 and still supports iOS 17.

Build 5 was exported locally only. Apple’s submission and the [listing record](metadata.en-GB.json) still refer to build 4. For a future release, use the updated workflow and set the marketing version in [project.yml](../ios/project.yml) to match the App Store version being prepared.

## Sparky 1.0 (4) • 13 December 2026

[App Store Connect](https://appstoreconnect.apple.com/apps/6808803044/distribution/reviewsubmissions/details/24dae446-9c84-4bff-be4b-6f85667d3a2d) confirmed **Waiting for Review** at 05:58 GMT. The submission contains one item, iOS App 1.0 (4). Release is automatic on approval. The existing plan is free UK distribution, with Education and Reference as the categories. The age rating stayed at 13+ after completing the shared location and dating questions.

Apple rejected [September’s build 2](2026-09-submission.md) under Guideline 2.1 on 6 September. The reviewer requested additional information because the developer account had limited review history. The message did not identify a crash or cite the reference tables as the reason for rejection.

The [English listing and review notes](metadata.en-GB.json) cover the physical walkthrough, purpose, audience, test steps, external services, regional availability and content rights. Apple received the same information and video in the original review thread. The dedicated review account was verified separately. Its credentials remain in App Review Information and outside version control.

### Release verification

- [GitHub Actions run 49072989290](https://github.com/fightingentropy/sparky/actions/runs/49072989290) archived commit `a5c4c75` with Xcode 26.3 and the iOS 26.2 SDK. Minimum OS is iOS 17. The [upload receipt](evidence/upload-2026-12-13.txt) records a successful upload and Apple’s April 2027 SDK warning. Build 3 was superseded before submission.
- The unsigned archive and distribution export matched all hashes in the generated content manifest. The signed export passed strict signature verification for `com.erlinhoxha.sparky`. It contains the privacy manifest and third-party licence notices for the bundled board. The private reader is excluded.
- [Content audit](../CONTENT_PROVENANCE.md) covers the removal of 11 reference tables, 106 individual answer lookups and related lists in Learn. The packaged app contains 4,038 questions and 43 notes. The build checks reject reference tables in exported content.
- The production web build, lint and 487 web tests passed. Native tests passed in the default configuration (95) and with `SPARKY_APP_STORE` (93). All eight screenshot and interaction tests passed on each of three simulator devices.
- Cloudflare Pages deployed the same source to production as `9b3d3bcc`. The [web app](https://electrics.pages.dev/), [privacy policy](https://electrics.pages.dev/privacy), [deletion page](https://electrics.pages.dev/delete-account) and [support page](https://electrics.pages.dev/support) matched the release files.

### Physical-device review video

The Mac mini installed the signed public configuration of build 4 on an iPhone 17 Pro running iOS 27.2.1. A separate development-signed copy of the same Release source and content isolated the recording from the owner’s data. The walkthrough passed on the physical phone. It starts at launch and covers questions, Notes, the 3D demonstration, optional sign-in, sync and the deletion form. Sparky has no in-app registration or paid features.

The review video excludes unrelated screens and the status bar. The account deletion service confirmed deletion of both disposable test accounts after testing. The temporary device app and test runner were removed. The reviewed video is stored locally under `ios/Screenshots/AppReview-2026-12/`. Keep raw recordings and test diagnostics private.

### Screenshots

The December release used an explicitly approved headless XCTest run because the integrated simulator was unavailable. Follow [the project’s simulator rules](../AGENTS.md) for future releases. The isolated screenshot target uses its own bundle identifier and the public feature set. Its scheme is separate from production archives.

The [screenshot tests](../ios/SparkyStoreTests/StoreScreenshots.swift) ran on iPhone 17 Pro Max, iPhone 17 Pro and 13-inch iPad Pro, all on iOS 27. Generate the optional scheme with `xcodegen generate --spec ios/store-tests.yml`. The project is `ios/SparkyStore.xcodeproj` and the scheme is `SparkyStore`. Keep parallel testing disabled within each device. Export the PNG attachments with `xcrun xcresulttool export attachments` and pass the output directories to [the exporter](../scripts/export-store-screenshots.ts), oldest first.

App Store Connect accepted ten images each for the 6.3-inch and 6.9-inch iPhone and the 13-inch iPad. The original PNGs for upload are in the ignored local directory `ios/Screenshots/AppStore-2026-12/`. The exporter checks the [Apple screenshot sizes](https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications/), colour space and absence of transparency. Review the content of each set before upload.
