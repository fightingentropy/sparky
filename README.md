# Sparky

I built Sparky for electricians revising for UK exams. You can [take a practice test](https://electrics.pages.dev/) or [try the 3D test board](https://electrics.pages.dev/practice) in your browser. There's also a SwiftUI app for iPhone and iPad.

## Try the test board

The job is to check a new ring final circuit with two sockets. Choose **Start the job** for a guided session, or **Try a hidden fault** to work out what's wrong from the meter readings.

Move the probes around the board and record your readings in the **Job log**. If you get stuck, **Show me** demonstrates the check on the same board. Select **My turn** to pick up where you left off.

On iPhone and iPad, tap **Practice** in the bottom bar or open **Learn → 3D test board**. Both open the same offline board and resume your last completed step on that device.

This is a simulation for supervised practice. The readings are illustrative and the job log can't certify an installation.

## Revision

There are 100 tests across 12 subjects, with over 4,000 questions. You can see why an answer was wrong, flag questions to revisit and keep your scores offline. Sign in if you want to sync exam progress between the web and iOS.

There are also searchable notes and calculators for containment bends and angle drops. Drag the diagram to see how the measurements change.

## Run it locally

Install [Bun](https://bun.sh/) and a [supported version of Node.js](package.json), then run these commands from the project root.

```sh
bun install
bun run dev
```

Open [localhost:4173](http://localhost:4173) or the address Vite prints. Use `bun run build` for a production build.

For iOS, install Xcode 27 and [XcodeGen](https://github.com/yonaskolb/XcodeGen), then generate the project.

```sh
bun run ios:project
open ios/Sparky.xcodeproj
```

Select the `Sparky` scheme and an iPhone simulator. The app requires iOS 27 or later on iPhone and iPadOS 27 or later on iPad.

See the [development notes](docs/development.md) for tests, local sign-in and the shared study content. The [source notes](CONTENT_PROVENANCE.md) explain where the questions and figures come from and what still needs checking.
