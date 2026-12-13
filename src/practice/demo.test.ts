import { describe, expect, it } from "vitest";
import { demoFrame, demonstration } from "./demo";
import { apply, available, display, expected, restore, save, start, tripped, type Session } from "./engine";
import { boardAt, mftStart, steps, terminals } from "./lesson";

// Validate each animation frame against the same interlocks as an actual attempt.
// The learner's checkpoint, including a possible return point, must stay untouched.
function preview(learner: Session) {
  const original = structuredClone(learner);
  const cues = demonstration(learner);
  expect(learner).toStrictEqual(original);
  expect(cues.length).toBeGreaterThanOrEqual(2);
  let simulated: Session = { ...original, message: "", resume: undefined };
  for (const cue of cues) {
    expect(cue.title.trim()).not.toBe("");
    expect(cue.why.trim()).not.toBe("");
    expect(cue.target).toBeTruthy();
    if (cue.target in terminals) expect(available(cue.before)).toContain(cue.target);
    expect(cue.before).not.toBe(learner);
    expect(cue.after).not.toBe(learner);
    expect(cue.before).toEqual(simulated);
    if (cue.command) {
      expect(simulated.index).toBe(original.index);
      expect(["record", "report", "revisit", "resume"]).not.toContain(cue.command.type);
      simulated = apply(simulated, cue.command);
    }
    expect(simulated.errors, simulated.message).toBe(original.errors);
    expect(cue.after).toEqual(simulated);
  }
  return cues;
}

describe("Show me", () => {
  it.each(steps.map((step, index) => ({ step, index })))("demonstrates $step.title", ({ step, index }) => {
    const cues = preview({ ...start(), index });
    const commands = cues.flatMap((cue) => (cue.command ? [cue.command] : []));
    const last = cues.at(-1)!;
    if (step.kind === "read") {
      const [red, black] = step.pair;
      const automatic = step.range === "Indicator" || step.range === "V~";
      expect(commands).toEqual([
        ...(step.range === "Indicator" ? [] : [{ type: "mode", mode: step.range }]),
        { type: "place", lead: "red", point: red },
        { type: "place", lead: "black", point: black },
        ...(automatic ? [] : [{ type: "test" }])
      ]);
      expect(cues.filter((cue) => cue.command?.type === "place").map((cue) => cue.target)).toEqual(step.pair);
      expect(last.target).toBe("display");
      expect(last.after.index).toBe(index);
      expect(expected(last.after)).toBe(true);
      return;
    }

    expect(last.after.index).toBe(index + 1);
    if (step.kind === "null") {
      expect(cues.map((cue) => cue.target)).toEqual(["dial", "tips", "null", "display"]);
      expect(display(cues[1].after)).toBe("0.18 Ω");
      expect(display(last.after)).toBe("0.00 Ω");
      return;
    }
    if (step.kind === "link") {
      expect(cues.map((cue) => cue.target)).toEqual(step.pair);
      expect(cues[0].after.pending).toBe(step.pair[0]);
      expect(last.after.pending).toBeNull();
      expect(boardAt(last.after.index)).toMatchObject(step.after!);
      return;
    }

    expect(cues).toHaveLength(2);
    expect(cues[0].title).not.toBe(cues[1].title);
    expect(cues[0].why).not.toBe(cues[1].why);
    if (step.kind === "choice") expect(commands).toEqual([{ type: "answer", option: step.answer }]);
    if (step.kind === "entry") expect(commands).toEqual([{ type: "enter", reading: String(step.value) }]);
    if (step.kind === "action") {
      expect(commands).toEqual([{ type: "operate", id: step.control ?? "confirm" }]);
      if (step.control) expect(cues.find((cue) => cue.command)?.target).toBe(step.control);
    }
  });

  it("offers no more actions after handover", () => {
    expect(steps).toHaveLength(76);
    expect(demonstration({ ...start(), index: steps.length })).toEqual([]);
  });

  it("parks the stray black probe on the first L–N check without clearing the learner's rejected attempt", () => {
    const index = steps.findIndex((step) => step.title === "Main output · L–N");
    const misplaced = apply({ ...start(), index }, { type: "place", lead: "black", point: "P2" });
    const learner = apply(misplaced, { type: "record" });
    expect(learner).toMatchObject({ index: 8, red: null, black: "P2", errors: 1 });
    expect(learner.message).not.toBe("");
    const cues = preview(learner);
    expect(cues[0]).toMatchObject({ target: "black", command: { type: "park" }, after: { red: null, black: null } });
    expect(cues[0].why).toContain("proving unit");
    expect(cues.at(-1)?.after).toMatchObject({ index, red: "L", black: "N" });
    expect(cues.at(-1)?.title).toMatch(/no indication/i);
    const repeat = preview(learner);
    expect(repeat).toEqual(cues);
    expect(repeat[0].after).not.toBe(cues[0].after);
  });

  it("does not rejoin the learner's next check when a replay demonstrates NULL", () => {
    const learner = apply({ ...start(), index: mftStart + 1, mode: "Ω" }, { type: "place", lead: "red", point: "MET" });
    const replay = apply(learner, { type: "revisit", index: mftStart });
    const shorted = apply(apply(replay, { type: "mode", mode: "Ω" }), { type: "short" });
    const cues = preview(shorted);
    expect(cues[0].command).toEqual({ type: "park" });
    expect(cues.at(-1)?.after).toMatchObject({ index: learner.index, red: null, result: "0.00 Ω" });
    expect(display(shorted)).toBe("0.18 Ω");
    expect(apply(shorted, { type: "resume" })).toEqual(learner);
  });

  it("explains the intact earth path before the ring has been split", () => {
    const index = steps.findIndex((step) => step.kind === "read" && step.pair.join() === "MET,RE");
    const cues = preview({ ...start(), index });
    expect(boardAt(index).split).toBe(false);
    const reason = cues.find((cue) => cue.target === "RE")?.why;
    expect(reason).toMatch(/CPC|earth/i);
    expect(reason).not.toMatch(/cross-link/i);
  });

  it("parks both retained voltage probes before turning the dial for the loop test", () => {
    const index = steps.findIndex((step) => step.kind === "read" && step.range === "LOOP");
    const learner = apply({ ...start(), index: index - 1, mode: "V~", red: "N", black: "E" }, { type: "record" });
    expect(learner).toMatchObject({ index, mode: "V~", red: "N", black: "E" });
    const cues = preview(learner);
    expect(cues.slice(0, 2).map((cue) => cue.command)).toEqual([{ type: "park" }, { type: "mode", mode: "LOOP" }]);
    expect(cues.at(-1)?.why).toContain("PEFC 1.00 kA");
  });

  it("clears an unfinished link and fits the opposite-leg link only in the preview", () => {
    const index = steps.findIndex((step) => step.kind === "link");
    const pending = apply({ ...start(), index }, { type: "link", point: "N1" });
    const cues = preview(pending);
    expect(cues.map((cue) => cue.target)).toEqual(["N1", "L1", "N2"]);
    expect(cues[0].after.pending).toBeNull();
    expect(boardAt(cues.at(-1)!.after.index)).toMatchObject({ link: "ln", halfLink: true });
    expect(pending.pending).toBe("N1");
    expect(boardAt(pending.index).link).toBe("none");
  });

  it("explains a pending trip after reload without repeating the test, resetting or recording it", () => {
    const index = steps.findIndex((step) => step.kind === "read" && step.range === "RCD");
    const replay = apply({ ...start(), index: steps.length }, { type: "revisit", index });
    const timed = preview(replay).reduce((s, cue) => (cue.command ? apply(s, cue.command) : s), replay);
    const pending = restore(save(timed));
    expect(tripped(pending)).toBe(true);
    const cues = preview(pending);
    expect(cues.map((cue) => cue.target)).toEqual(["rcbo", "display"]);
    expect(cues.every((cue) => !cue.command)).toBe(true);
    expect(cues.at(-1)?.title).toContain("24 ms");
    expect(pending.resume?.index).toBe(steps.length);
    expect(tripped(pending)).toBe(true);
  });

  it.each([
    ["cpc", "OL", "0.52 Ω"],
    ["insulation", "0.35 MΩ", ">999 MΩ"]
  ] as const)("identifies the %s fault, then shows a satisfactory retest only after repair", (fault, bad, good) => {
    const index = steps.findIndex((step) => step.kind === "read" && step.fault === fault);
    const learner = { ...start(fault), index };
    const warning = preview(learner).at(-1)!;
    expect(warning.title).toMatch(/report/i);
    expect(display(warning.after)).toBe(bad);
    expect(warning.after).toMatchObject({ index, repaired: false });
    expect(boardAt(warning.after.index)).toMatchObject({ main: false, locked: true });

    const repaired = apply(warning.after, { type: "report" });
    expect(repaired).toMatchObject({ index: mftStart, repaired: true });
    const retest = preview({ ...repaired, index }).at(-1)!;
    expect(display(retest.after)).toBe(good);
    expect(retest.title).toMatch(/record/i);
    expect(display(preview(learner).at(-1)!.after)).toBe(bad);
  });
});

describe("demonstration readouts", () => {
  it("shows the first ring panel check in step 12 only after each probe seats", () => {
    const index = 11;
    expect(steps[index]).toMatchObject({ title: "Ring panel · L–N", pair: ["RL", "RN"] });
    const learner = { ...start(), index };
    const [red, black, explain] = demonstration(learner);
    expect(demoFrame(red, 0.91).state).toBe(red.before);
    const first = demoFrame(red, 0.94);
    expect(first.state).toMatchObject({ red: "RL", black: null });
    expect(display(first.state)).toBe("");
    expect(demoFrame(black, 0.93).state).toBe(first.state);
    const both = demoFrame(black, 0.94);
    expect(both.state).toMatchObject({ red: "RL", black: "RN" });
    expect(display(both.state)).toBe("0 V");
    expect(explain.title).toBe("Confirm no indication");
    expect(demoFrame(explain, 1).state).toBe(both.state);
    expect(demoFrame(black, 0.4).state).toBe(first.state);
    expect(demoFrame(black, 1)).toBe(both);
    expect(learner).toEqual({ ...start(), index });
  });

  it("clears the proving voltage when lifting the probes and restores it on rewind", () => {
    const index = steps.findIndex((step) => step.title === "Main output · L–N");
    const learner = apply({ ...start(), index: index - 1, red: "P1", black: "P2" }, { type: "record" });
    const saved = save(learner);
    const [park] = demonstration(learner);
    expect(display(demoFrame(park, 0.03).state)).toBe("230 V");
    expect(display(demoFrame(park, 0.04).state)).toBe("");
    expect(demoFrame(park, 0.9).state).toMatchObject({ red: null, black: null });
    expect(display(demoFrame(park, 0).state)).toBe("230 V");
    expect(save(learner)).toBe(saved);
  });

  it("holds the compensated reading while the tips are still touching", () => {
    const [, tips, press, check] = demonstration({ ...start(), index: mftStart });
    expect(display(demoFrame(tips, 0.9).state)).toBe("");
    expect(display(demoFrame(tips, 1).state)).toBe("0.18 Ω");
    expect(demoFrame(press, 0.35).state).toBe(press.before);
    const zeroed = demoFrame(press, 0.36);
    expect(zeroed.state.shorted).toBe(true);
    expect(display(zeroed.state)).toBe("0.00 Ω");
    expect(demoFrame(press, 0.61)).toBe(zeroed);
    expect(demoFrame(press, 0.62).state.shorted).toBe(false);
    expect(display(demoFrame(check, 1).state)).toBe("0.00 Ω");
    expect(display(demoFrame(press, 0.2).state)).toBe("0.18 Ω");
  });

  it("tracks intermediate dial positions in either playback direction", () => {
    const index = steps.findIndex((step) => step.kind === "read" && step.range === "RCD");
    const [dial] = demonstration({ ...start(), index });
    const positions = [0, 0.25, 0.4, 0.6, 0.7, 1].map((t) => demoFrame(dial, t));
    expect(positions.map((frame) => frame.state.mode)).toEqual(["OFF", "Ω", "500 V", "V~", "LOOP", "RCD"]);
    expect(demoFrame(dial, 0.41)).toBe(positions[2]);
    expect(demoFrame(dial, 0.01).state).toBe(dial.before);
    expect(demoFrame(dial, 0.99).state).toBe(dial.after);
  });

  it.each(["Ω", "500 V", "LOOP", "RCD"])("keeps %s readings hidden until TEST finishes", (range) => {
    const index = steps.findIndex((step) => step.kind === "read" && step.range === range);
    const test = demonstration({ ...start(), index }).find((cue) => cue.command?.type === "test")!;
    expect(demoFrame(test, 0.09).testing).toBe(false);
    const busy = demoFrame(test, 0.1);
    expect(busy.testing).toBe(true);
    expect(busy.state).toBe(test.before);
    expect(display(busy.state)).toBe("");
    expect(demoFrame(test, 0.79)).toBe(busy);
    const result = demoFrame(test, 0.8);
    expect(result.testing).toBe(false);
    expect(result.state).toBe(test.after);
    expect(display(result.state)).not.toBe("");
    expect(tripped(result.state)).toBe(range === "RCD");
    expect(demoFrame(test, 0.3)).toBe(busy);
    expect(demoFrame(test, 1)).toBe(result);
  });

  it("switches board state with the moving lever and holds the link until seated", () => {
    const isolate = steps.findIndex((step) => step.kind === "action" && step.control === "main");
    const main = demonstration({ ...start(), index: isolate }).find((cue) => cue.command)!;
    expect(boardAt(demoFrame(main, 0.2).state.index).main).toBe(true);
    expect(boardAt(demoFrame(main, 0.7).state.index).main).toBe(false);
    expect(boardAt(demoFrame(main, 0).state.index).main).toBe(true);
    const index = steps.findIndex((step) => step.kind === "link");
    const [, fit] = demonstration({ ...start(), index });
    expect(demoFrame(fit, 0.8).state.pending).toBe("L1");
    expect(boardAt(demoFrame(fit, 1).state.index)).toMatchObject({ link: "ln", halfLink: true });
  });

  it("retains a valid lesson step when previewing handover", () => {
    const index = steps.length - 1;
    const handover = demonstration({ ...start(), index }).at(-1)!;
    expect(handover.after.index).toBe(steps.length);
    expect(demoFrame(handover, 1).state.index).toBe(index);
  });
});
