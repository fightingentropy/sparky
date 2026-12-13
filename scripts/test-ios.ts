import { resolve } from "node:path";

const ROOT_DIR = resolve(import.meta.dirname, "..");

async function run(command: string[], environment = process.env): Promise<void> {
  const child = Bun.spawn(command, {
    cwd: ROOT_DIR,
    env: environment,
    stdout: "inherit",
    stderr: "inherit",
  });
  const exitCode = await child.exited;
  if (exitCode !== 0) process.exit(exitCode);
}

async function output(command: string[]): Promise<string> {
  const child = Bun.spawn(command, {
    cwd: ROOT_DIR,
    env: process.env,
    stdout: "pipe",
    stderr: "inherit",
  });
  const text = await new Response(child.stdout).text();
  const exitCode = await child.exited;
  if (exitCode !== 0) process.exit(exitCode);
  return text;
}

type Simulator = {
  deviceTypeIdentifier?: string;
  isAvailable?: boolean;
  name?: string;
  state?: string;
  udid?: string;
};

const specPath = resolve(ROOT_DIR, "ios/project.yml");
await run(["xcodegen", "generate", "--spec", specPath]);
const spec = Bun.YAML.parse(await Bun.file(specPath).text()) as {
  options: { deploymentTarget: { iOS: string } };
};
const minimumOS = spec.options.deploymentTarget.iOS;
const versions = new Intl.Collator("en-GB", { numeric: true });

const simulatorList = JSON.parse(
  await output(["xcrun", "simctl", "list", "devices", "available", "-j"]),
) as { devices?: Record<string, Simulator[]> };
const runtimeEntries = Object.entries(simulatorList.devices ?? {})
  .filter(([runtime]) => {
    const version = runtime.split(".iOS-")[1]?.replaceAll("-", ".");
    return version && versions.compare(version, minimumOS) >= 0;
  })
  // Test the oldest supported runtime available in CI, even on multi-SDK hosts.
  .sort(([left], [right]) =>
    process.env.CI ? versions.compare(left, right) : versions.compare(right, left),
  );
const candidates = runtimeEntries.flatMap(([, devices]) =>
  devices.filter(
    (device) =>
      device.isAvailable !== false &&
      // Integrated simulators can use a project name instead of the model name.
      (device.deviceTypeIdentifier?.startsWith("com.apple.CoreSimulator.SimDeviceType.iPhone-") ??
        device.name?.startsWith("iPhone")) &&
      typeof device.udid === "string",
  ),
);
const simulator =
  candidates.find((candidate) => candidate.state === "Booted") ?? candidates[0];

if (!simulator?.udid) {
  throw new Error(
    `No available iPhone simulator running iOS ${minimumOS} or later was found.`,
  );
}

// -quiet leaves test assertions out of the log, so CI asks for a result bundle
// to keep when a test fails.
const resultBundle = process.env.SPARKY_TEST_RESULT_BUNDLE;

console.log(`Running Sparky tests on ${simulator.name} (${simulator.udid}).`);
await run([
  "xcodebuild",
  "test",
  "-quiet",
  "-project",
  "ios/Sparky.xcodeproj",
  "-scheme",
  "Sparky",
  "-destination",
  `platform=iOS Simulator,id=${simulator.udid}`,
  ...(resultBundle ? ["-resultBundlePath", resultBundle] : []),
  "CODE_SIGNING_ALLOWED=NO",
]);
