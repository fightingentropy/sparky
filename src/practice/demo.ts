import { apply, connected, display, prospective, tripped, type Command, type Session } from "./engine";
import { modes, steps, terminals, type Control, type Range, type Terminal } from "./lesson";
import { notesFor } from "./demoNotes";

export type DemoTarget =
  | Terminal
  | Control
  | "dial"
  | "test"
  | "null"
  | "display"
  | "tips"
  | "panel"
  | "board"
  | "kit"
  | "schedule"
  | "ring"
  | "red"
  | "black";

export type DemoCue = {
  before: Session;
  after: Session;
  target: DemoTarget;
  title: string;
  why: string;
  command?: Command;
  readonly frames: ReturnType<typeof prepareFrames>;
};

type Frame = { state: Session; testing: boolean };

// Fractions of the same movement used by the bench, independent of playback speed.
export const demoTiming = {
  contactBreak: 0.04,
  contactMake: 0.94,
  testStart: 0.1,
  testResult: 0.8,
  releaseTips: 0.62,
  linkReached: 0.8
} as const;

// Allocate the discrete readouts once per cue. Repeated frames, pausing and
// seeking reuse the same references and never advance the learner's attempt.
function prepareFrames(before: Session, after: Session, command?: Command) {
  const first = { state: before, testing: false };
  const last = before === after || after.index >= steps.length ? first : { state: after, testing: false };
  const during =
    command?.type === "test"
      ? { state: before, testing: true }
      : command?.type === "null"
        ? { state: { ...after, shorted: true }, testing: false }
        : first;
  const dial =
    command?.type === "mode" && before.mode !== after.mode
      ? modes.map((mode) => {
          if (mode === before.mode && !before.result) return first;
          if (mode === after.mode) return last;
          return { state: { ...after, mode }, testing: false };
        })
      : null;
  return { first, last, during, dial };
}

export function demoFrame(cue: DemoCue, fraction: number): Frame {
  const { first, last, during, dial } = cue.frames;
  const { command, before, after } = cue;
  if (fraction <= 0 || first === last) return first;
  if (fraction >= 1) return last;
  switch (command?.type) {
    case "park":
      return fraction < demoTiming.contactBreak ? first : last;
    case "place":
    case "short":
      return fraction < demoTiming.contactMake ? first : last;
    case "test":
      return fraction < demoTiming.testStart ? first : fraction < demoTiming.testResult ? during : last;
    case "null":
      // The display zeroes while the tips are still touching.
      return fraction < 0.36 ? first : fraction < demoTiming.releaseTips ? during : last;
    case "mode": {
      if (!dial) return last;
      // Match the dial's smoothstep between mechanical stops in instruments.ts.
      if (fraction <= 0.08) return first;
      if (fraction >= 0.92) return last;
      const x = (fraction - 0.08) / (0.92 - 0.08);
      const turn = x * x * (3 - 2 * x);
      return dial[Math.round((1 - turn) * modes.indexOf(before.mode) + turn * modes.indexOf(after.mode))];
    }
    case "link":
      return fraction < (command.from ? demoTiming.linkReached + 0.1 : 0.5) ? first : last;
    case "operate":
      // The pushbutton trips later than the manual toggles. The lock shackle
      // must seat before the board can be described as locked off.
      if (command.id === "trip") return fraction < 0.52 ? first : last;
      if (command.id === "lock") return fraction < 0.9 ? first : last;
      if (command.id !== "confirm") return fraction < 0.47 ? first : last;
  }
  return fraction < 0.5 ? first : last;
}

const ranges: Record<Exclude<Range, "Indicator">, string> = {
  Ω: "The low-resistance range measures continuity on the isolated circuit.",
  "500 V": "The cleared ring is isolated. This range checks the insulation with a DC test voltage.",
  "V~": "The trainer’s supply ports carry AC. This range reads voltage as soon as both probes touch.",
  LOOP: "The trainer measures the impedance of the path a fault current would take.",
  RCD: "This setting times the RCBO at its rated residual current of 30 mA."
};

const tests: Record<Exclude<Range, "Indicator" | "V~">, string> = {
  Ω: "The meter passes a small current through the path to measure its resistance.",
  "500 V": "Keep clear of the probes. Wait for the tester to finish and discharge the circuit before moving them.",
  LOOP: "The trainer uses a brief test load to work out the impedance at its enclosed supply ports.",
  RCD: "The simulated test current should trip the RCBO. Watch the lever open as the timer stops."
};

function contact(point: Terminal) {
  if (point === "MET") return "The main earthing terminal gives us a reference for this continuity check.";
  if (point === "bond") return "The far end of the bond completes the path back to the main earthing terminal.";
  if (point === "P1") return "The proving unit supplies a known voltage so we can check the two-pole indicator.";
  if (point === "P2") return "Both tips need contact before the indicator can respond to the proving voltage.";
  if (/\d$/.test(point)) {
    const conductor = point[0] === "L" ? "line" : point[0] === "N" ? "neutral" : "CPC";
    return point.endsWith("1")
      ? "Start at one end of the separated " + conductor + " so we can test that core by itself."
      : "The other end completes a path through the full length of the " + conductor + ".";
  }
  const conductor = point.endsWith("L") ? "line" : point.endsWith("N") ? "neutral" : "earth";
  const location = point.startsWith("R")
    ? "the ring panel"
    : point.startsWith("A") || point.startsWith("B")
      ? "socket " + point[0]
      : "the upper test panel";
  return "Use the " + conductor + " terminal on " + location + " as the first point of this measurement.";
}

function pairReason(range: Range, red: Terminal, black: Terminal) {
  if (black === "P2" || black === "bond" || /\d$/.test(black)) return contact(black);
  const pair = red.slice(-1) + black.slice(-1);
  switch (range) {
    case "Indicator":
      if (pair === "LN")
        return "This checks for voltage between line and neutral. An open switch alone cannot prove isolation.";
      if (pair === "LE")
        return "Line could still be live even if the neutral path is broken. Check against earth as well.";
      return "Neutral can also be at a dangerous voltage. Check it against the protective conductor.";
    case "Ω":
      if (red === "MET")
        return "This checks that the ring CPC connects back to the main earthing terminal before we split the ring.";
      if (pair === "LL")
        return "This traces the line to the socket contact so we can check which conductor the switch breaks.";
      return pair === "LN"
        ? "With opposite ends linked, this tests the two paths through line and neutral at this socket."
        : "The cross-links let us measure the combined line and CPC resistance at this socket.";
    case "500 V":
      return pair === "LN"
        ? "This checks the insulation separating the two current-carrying conductors."
        : "This checks for leakage through the insulation between " +
            (pair === "LE" ? "line" : "neutral") +
            " and earth.";
    case "V~":
      if (pair === "NE") return "Compare neutral to earth with both line readings to assess the supply polarity.";
      return pair === "LN"
        ? "The supply voltage gives us a reference for the next two polarity checks."
        : "We expect the identified line to be at nominal supply voltage relative to earth.";
    case "LOOP":
      return pair === "LE"
        ? "The source fixture models the external earth fault path without parallel paths."
        : "The line-to-neutral loop gives the impedance needed to estimate short-circuit current.";
    case "RCD":
      return "Use the protected output on this rig so the test current passes through the RCBO.";
  }
}

function assessment(s: Session, range: Range, red: Terminal, black: Terminal): [string, string] {
  const reading = display(s);
  const step = steps[s.index];
  if (step.kind === "read" && step.fault === s.fault && !s.repaired) {
    return [
      "Report the fault",
      (reading === "OL" ? "OL means the CPC is open." : reading + " is below the 1 MΩ minimum here.") +
        " Leave the ring isolated and report it for repair."
    ];
  }
  if (range === "Indicator") {
    if (red === "P1") {
      return [
        "Confirm the 230 V indication",
        steps[s.index - 1]?.kind === "read"
          ? "The indicator still works. A failed re-check would invalidate the earlier checks."
          : "The full response confirms the indicator works before we use it to check for voltage."
      ];
    }
    return [
      "Confirm no indication",
      "No LEDs light for this pair. Stop if any light up. Check every pair and prove the indicator again."
    ];
  }
  if (range === "LOOP") {
    return [
      "Record " + reading,
      "230 V divided by this impedance gives " + prospective([red, black], reading) + ". Compare both fault currents."
    ];
  }
  if (range === "RCD")
    return [
      "Record " + reading,
      "The RCBO opened. Save the trip time before resetting it so you can assess its performance."
    ];
  if (range === "500 V")
    return [
      "Record " + reading,
      "This reading exceeds the meter’s display range and the 1 MΩ minimum for this circuit."
    ];
  if (range === "V~")
    return [
      "Record " + reading,
      red === "N"
        ? "The trainer models no voltage between neutral and earth here. Interpret all three readings together."
        : "The line reading matches this rig’s nominal supply. Polarity needs all three comparisons."
    ];
  if (reading === "OL")
    return ["Record the open circuit", "OL is expected here. The open socket switch has interrupted the line path."];
  let reason = "A low reading confirms a continuous path on this rig. Compare it with the design value.";
  if (red === "L1") reason = "This is the line resistance around the ring. Use it as a comparison for neutral.";
  if (red === "N1") reason = "Neutral matches line because the two conductors have the same length and cross-section.";
  if (red === "E1") reason = "This CPC has a smaller cross-section than line, so its higher resistance is expected.";
  if (red === "AL" || red === "BL")
    reason = black.endsWith("N")
      ? "This matches a quarter of the sum of the line and neutral end-to-end readings."
      : "The two sockets can differ slightly. Keep the higher line-to-CPC reading for R₁ + R₂.";
  if (red === "RL") reason = "The closed socket switch provides a continuous line path to this contact.";
  return ["Record " + reading, reason];
}

// Build a private sequence from the same validated commands as the controls.
// Demo playback never dispatches a command to the learner's session or its replay checkpoint.
export function demonstration(session: Session): DemoCue[] {
  const step = steps[session.index];
  if (!step) return [];
  let state: Session = { ...session, message: "", resume: undefined };
  const cues: DemoCue[] = [];
  function add(target: DemoTarget, title: string, why: string, command?: Command) {
    const before = state;
    if (command) state = apply(before, command);
    cues.push({ before, after: state, target, title, why, command, frames: prepareFrames(before, state, command) });
  }
  if (tripped(state)) {
    add(
      "rcbo",
      "Check the open RCBO",
      "The timed test has already tripped the device. Leave it open while you read the result."
    );
    add("display", ...assessment(state, "RCD", "RL", "RE"));
    return cues;
  }
  if (connected(state) || state.pending) {
    const onProver = (point: Terminal | null) => point === "P1" || point === "P2";
    const leavingProver =
      step.kind === "read" &&
      step.range === "Indicator" &&
      !onProver(step.pair[0]) &&
      (onProver(state.red) || onProver(state.black));
    add(
      state.pending ?? (state.black ? "black" : "red"),
      state.pending ? "Clear the link selection" : "Park the probes",
      state.pending
        ? "Start with a clear selection so both ends of the new link are easy to identify."
        : leavingProver
          ? "The proving unit only checks the indicator. Both probes need to move to the circuit for this check."
          : "Clear the previous connection so the next check starts with the probes free.",
      { type: "park" }
    );
  }
  if (step.kind === "link") {
    const [from, point] = step.pair;
    add(
      from,
      "Start the link at " + from,
      "Use the separated line end as the starting point for this cross-connection.",
      { type: "link", point: from }
    );
    add(
      point,
      "Join " + from + " to " + point,
      "The opposite leg creates the path we need for the socket checks. Keep the ring isolated.",
      { type: "link", from, point }
    );
  } else if (step.kind === "read" || step.kind === "null") {
    const range = step.kind === "read" ? step.range : "Ω";
    if (range !== "Indicator") {
      add("dial", (state.mode === range ? "Check the dial is on " : "Turn the dial to ") + range, ranges[range], {
        type: "mode",
        mode: range
      });
    }
    if (step.kind === "null") {
      add(
        "tips",
        "Touch the probe tips together",
        "The meter now sees only the leads. Their 0.18 Ω would otherwise add to the circuit reading.",
        { type: "short" }
      );
      add(
        "null",
        "Press NULL",
        "The tester compensates for the resistance of the leads so small measurements are meaningful.",
        { type: "null" }
      );
      add("display", "Check for 0.00 Ω", "The compensated reading confirms the tester is ready for continuity checks.");
    } else {
      const [red, black] = step.pair;
      add(red, "Red probe to " + terminals[red], contact(red), { type: "place", lead: "red", point: red });
      add(black, "Black probe to " + terminals[black], pairReason(range, red, black), {
        type: "place",
        lead: "black",
        point: black
      });
      if (range !== "Indicator" && range !== "V~") add("test", "Press TEST", tests[range], { type: "test" });
      add("display", ...assessment(state, range, red, black));
    }
  } else {
    const notes = notesFor(step);
    const command: Command =
      step.kind === "action"
        ? { type: "operate", id: step.control ?? "confirm" }
        : step.kind === "choice"
          ? { type: "answer", option: step.answer }
          : { type: "enter", reading: String(step.value) };
    // Operate the component while the callout points to it, then show the effect.
    const operation =
      step.kind === "action" && step.control
        ? notes.map((note) => note.target).lastIndexOf(step.control)
        : step.after?.tagged || step.after?.source === false
          ? 0
          : -1;
    const at = operation < 0 ? notes.length - 1 : operation;
    notes.forEach(({ target, title, why }, i) => add(target, title, why, i === at ? command : undefined));
  }
  return cues;
}
