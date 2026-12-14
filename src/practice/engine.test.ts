import { describe, expect, it } from "vitest";
import {
  apply,
  available,
  connected,
  display,
  expected,
  restore,
  save,
  schedule,
  start,
  tripped,
  type Command,
  type Session
} from "./engine";
import { boardAt, mftStart, steps, type Pair, type Range } from "./lesson";

function run(session: Session, ...commands: Command[]) {
  return commands.reduce(apply, session);
}

function connect(session: Session, range: Range, [red, black]: Pair) {
  let s = apply(session, { type: "park" });
  if (range !== "Indicator") s = apply(s, { type: "mode", mode: range });
  return run(s, { type: "place", lead: "red", point: red }, { type: "place", lead: "black", point: black });
}

function blocked(s: Session, command: Command) {
  const rejected = apply(s, command);
  expect(rejected).toMatchObject({ ...s, errors: s.errors + 1, message: expect.any(String) });
  expect(rejected.message).not.toBe("");
}

function atRange(range: Range): Session {
  const index = steps.findIndex((step) => step.kind === "read" && step.range === range);
  expect(index).toBeGreaterThanOrEqual(0);
  return { ...start(), index };
}

// Drive the same controls available to a learner. Checks after each operation
// make a missing prerequisite fail on its own step, even in a long exercise.
function complete(session: Session, end = steps.length) {
  let s = session;
  for (let index = session.index; index < end; index++) {
    const step = steps[index];
    switch (step.kind) {
      case "action":
        s = apply(s, { type: "operate", id: step.control ?? "confirm" });
        break;
      case "entry":
        blocked(s, { type: "enter", reading: "" });
        blocked(s, { type: "enter", reading: "100" });
        s = apply(s, { type: "enter", reading: String(step.value).replace(".", ",") });
        break;
      case "choice":
        s = apply(s, { type: "answer", option: step.answer });
        break;
      case "link":
        s = apply(s, { type: "link", point: step.pair[0] });
        expect(s.pending).toBe(step.pair[0]);
        s = apply(s, { type: "link", point: step.pair[1] });
        break;
      case "null":
        s = run(s, { type: "mode", mode: "Ω" }, { type: "short" });
        expect(display(s)).toBe("0.18 Ω");
        s = apply(s, { type: "null" });
        expect(display(s)).toBe("0.00 Ω");
        break;
      case "read":
        s = connect(s, step.range, step.pair);
        if (step.range !== "Indicator" && step.range !== "V~") s = apply(s, { type: "test" });
        expect(expected(s), step.title).toBe(true);
        s = apply(s, { type: "record" });
        break;
    }
    expect(s.index, step.title + " — " + s.message).toBe(index + 1);
    expect(s.errors).toBe(session.errors);
  }
  return s;
}

describe("initial verification exercise", () => {
  it("goes from the job brief to handover and reconstructs the accepted schedule offline", () => {
    const finished = complete(start());
    const log = schedule(finished);
    expect(log).toHaveLength(steps.length);
    expect(schedule(restore(JSON.stringify(finished)))).toEqual(log);
    expect(boardAt(finished.index)).toMatchObject({
      locked: false,
      tagged: false,
      main: true,
      rcbo: true,
      a: true,
      b: true,
      split: false,
      link: "none",
      bypass: false,
      source: false
    });

    const readings = (range: Range) =>
      log.flatMap(({ value }, i) => {
        const step = steps[i];
        return step.kind === "read" && step.range === range ? [step.pair.join("-") + " " + value] : [];
      });
    const isolation = readings("Indicator");
    expect(isolation[0]).toBe("P1-P2 230 V");
    expect(isolation.at(-1)).toBe("P1-P2 230 V");
    for (const point of ["", "R", "A", "B"]) {
      for (const [a, b] of ["LN", "LE", "NE"]) {
        expect(isolation.slice(1, -1)).toContain(point + a + "-" + point + b + " No indication");
      }
    }
    expect(readings("Ω")).toEqual(
      expect.arrayContaining([
        "MET-bond 0.03 Ω",
        "MET-RE 0.01 Ω",
        "L1-L2 0.32 Ω",
        "N1-N2 0.32 Ω",
        "E1-E2 0.52 Ω",
        "AL-AN 0.16 Ω",
        "BL-BN 0.16 Ω",
        "AL-AE 0.20 Ω",
        "BL-BE 0.21 Ω",
        "RL-AL 0.04 Ω",
        "RL-AL OL",
        "RL-BL 0.08 Ω",
        "RL-BL OL"
      ])
    );
    expect(readings("500 V")).toEqual(expect.arrayContaining(["RL-RN >999 MΩ", "RL-RE >999 MΩ", "RN-RE >999 MΩ"]));
    expect(readings("V~")).toEqual(expect.arrayContaining(["L-N 230 V", "L-E 230 V", "N-E 0 V"]));
    expect(readings("LOOP")).toEqual(expect.arrayContaining(["L-E 0.23 Ω", "L-N 0.19 Ω"]));
    expect(readings("RCD")).toContain("RL-RE 24 ms");
    expect(log.flatMap((row) => (row.calculation ? [row.calculation] : []))).toEqual(["PEFC 1.00 kA", "PSCC 1.21 kA"]);
    expect(log.map((row) => row.value)).toEqual(expect.arrayContaining(["0.21 Ω", "1.21 kA", "0.44 Ω", "2 %"]));
    expect(log.map((row) => row.value)).toContain("Electrical Installation Certificate");
  });

  it("requires both opposite-leg links and rejects a same-leg connection", () => {
    const index = steps.findIndex((step) => step.kind === "link");
    const s = { ...start(), index };
    blocked(s, { type: "link", from: "L1", point: "N1" });
    const first = apply(s, { type: "link", from: "L1", point: "N2" });
    expect(boardAt(first.index)).toMatchObject({ link: "ln", halfLink: true });
    expect(available(first)).not.toContain("N2");
    expect(available(first)).toContain("N1");
    const second = apply(first, { type: "link", from: "N1", point: "L2" });
    expect(boardAt(second.index)).toMatchObject({ link: "ln", halfLink: false });
    expect(available(second)).not.toContain("N1");
    blocked(second, { type: "link", from: "L2", point: "E1" });
  });

  it("requires isolation, the dedicated indicator and the correct pair even with zero voltage", () => {
    blocked(start(), { type: "operate", id: "rcbo" });
    const index = steps.findIndex((step) => step.kind === "choice");
    const question = steps[index];
    if (question.kind !== "choice") throw new Error("Missing supply check");
    blocked({ ...start(), index }, { type: "answer", option: (question.answer + 1) % question.options.length });
    const prove = atRange("Indicator");
    expect(boardAt(prove.index)).toMatchObject({ main: false, locked: true, tagged: true });
    blocked(prove, { type: "operate", id: "main" });
    blocked(prove, { type: "mode", mode: "V~" });
    blocked(prove, { type: "place", lead: "red", point: "L1" });
    const live = connect(prove, "Indicator", ["P2", "P1"]);
    expect(display(live)).toBe("230 V");
    const check = apply(live, { type: "record" });
    blocked(check, { type: "record" });
    const wrong = connect(check, "Indicator", ["AN", "AE"]);
    expect(display(wrong)).toBe("0 V");
    blocked(wrong, { type: "record" });
    const next = apply(connect(check, "Indicator", ["L", "N"]), { type: "record" });
    expect(next).toMatchObject({ red: "L", black: "N" });
    expect(expected(apply(next, { type: "place", lead: "black", point: "E" }))).toBe(true);
  });

  it("requires the lead check and invalidates a reading if either probe moves", () => {
    const check = { ...start(), index: mftStart };
    blocked(check, { type: "short" });
    blocked(apply(check, { type: "mode", mode: "Ω" }), { type: "null" });
    const bond = atRange("Ω");
    expect(available(bond)).not.toContain("P1");
    const connectedBond = connect(bond, "Ω", ["bond", "MET"]);
    blocked(connectedBond, { type: "record" });
    blocked(connectedBond, { type: "mode", mode: "500 V" });
    const measured = apply(connectedBond, { type: "test" });
    expect(display(measured)).toBe("0.03 Ω");
    expect(expected(measured)).toBe(true);
    const unchanged = apply(measured, { type: "mode", mode: "Ω" });
    expect(display(unchanged)).toBe("0.03 Ω");
    expect(apply(unchanged, { type: "record" }).index).toBe(measured.index + 1);
    blocked(measured, { type: "report" });
    const moved = apply(measured, { type: "place", lead: "red", point: "RE" });
    expect(display(moved)).toBe("");
    blocked(apply(moved, { type: "test" }), { type: "record" });
    blocked(apply(moved, { type: "place", lead: "black", point: null }), { type: "test" });
  });

  it("blocks unsafe tests and prevents recording readings on the wrong range", () => {
    const dead = atRange("Ω");
    blocked(connect(dead, "V~", ["MET", "bond"]), { type: "record" });
    blocked(connect(dead, "500 V", ["RL", "RN"]), { type: "test" });
    blocked(connect(dead, "LOOP", ["L", "E"]), { type: "test" });
    blocked(connect(atRange("500 V"), "500 V", ["L", "E"]), { type: "test" });
    const source = atRange("V~");
    blocked(connect(source, "Ω", ["L", "N"]), { type: "test" });
    blocked(connect(source, "500 V", ["L", "E"]), { type: "test" });
    blocked(connect(source, "LOOP", ["RL", "RE"]), { type: "test" });
    blocked(connect(atRange("RCD"), "Ω", ["RL", "RE"]), { type: "test" });
  });

  it("holds the trip reading until recorded, then leaves the protective device open", () => {
    const live = atRange("RCD");
    blocked(connect(live, "RCD", ["RL", "RN"]), { type: "test" });
    const timed = apply(connect(live, "RCD", ["RL", "RE"]), { type: "test" });
    expect(tripped(timed)).toBe(true);
    expect(tripped(restore(save(timed)))).toBe(true);
    expect(apply(restore(save(timed)), { type: "record" }).index).toBe(live.index + 1);
    blocked(timed, { type: "operate", id: "rcbo" });
    const recorded = apply(timed, { type: "record" });
    expect(boardAt(recorded.index).rcbo).toBe(false);
    expect(connected(recorded)).toBe(false);
  });

  it.each([
    ["cpc", "OL", "0.52 Ω"],
    ["insulation", "0.35 MΩ", ">999 MΩ"]
  ] as const)("keeps a %s fault isolated until repair and retesting", (fault, bad, good) => {
    const index = steps.findIndex((step) => step.kind === "read" && step.fault === fault);
    const step = steps[index];
    if (step?.kind !== "read") throw new Error("Missing challenge reading");
    const ready = complete(start(fault), index);
    if (fault === "cpc") expect(available(ready)).not.toContain("RL");
    blocked(ready, { type: "report" });
    const failed = apply(connect(ready, step.range, step.pair), { type: "test" });
    expect(display(failed)).toBe(bad);
    blocked(failed, { type: "record" });
    blocked(failed, { type: "operate", id: "main" });
    expect(restore(JSON.stringify({ ...failed, index: index + 1 }))).toEqual(start());
    const repaired = apply(failed, { type: "report" });
    expect(repaired).toMatchObject({ index: mftStart, repaired: true, fault, mode: "OFF" });
    expect(boardAt(repaired.index)).toMatchObject({ locked: true, main: false, split: false, bypass: false });
    expect(connected(repaired)).toBe(false);
    const log = schedule(complete(restore(JSON.stringify(repaired))));
    expect(log[index].value).toBe(good);
  });

  it("resumes accepted work with parked probes and ignores invalid saves", () => {
    const previous = apply(connect(atRange("Ω"), "Ω", ["MET", "bond"]), { type: "test" });
    const resumed = restore(JSON.stringify({ ...previous, errors: 2, main: true }));
    expect(resumed).toEqual({ ...start(), index: previous.index, mode: "Ω", errors: 2 });
    expect(boardAt(resumed.index).main).toBe(false);
    blocked(resumed, { type: "record" });
    for (const raw of [null, "{", "null", "[]"]) expect(restore(raw)).toEqual(start());
    for (const patch of [
      { index: -1 },
      { index: steps.length + 1 },
      { index: 0.5 },
      { errors: -1 },
      { repaired: true },
      { fault: "other" },
      { repaired: "yes" },
      { mode: "auto" }
    ]) {
      expect(restore(JSON.stringify({ ...previous, ...patch }))).toEqual(start());
    }
  });
});

describe("revisiting completed checks", () => {
  it("replays tagging and lock-off, then rejoins the indicator check with the original probe in place", () => {
    const prove = atRange("Indicator");
    const original = apply(prove, { type: "place", point: "P1", lead: "red" });
    const tag = apply(original, { type: "revisit", index: original.index - 1 });
    expect(boardAt(tag.index)).toMatchObject({ main: false, locked: true, tagged: false });
    expect(connected(tag)).toBe(false);
    const lock = apply(tag, { type: "revisit", index: tag.index - 1 });
    expect(boardAt(lock.index)).toMatchObject({ main: false, locked: false, tagged: false });
    const relocked = apply(lock, { type: "operate", id: "lock" });
    expect(relocked).toEqual(tag);
    expect(apply(relocked, { type: "operate", id: "confirm" })).toEqual(original);
  });

  it("allows navigation throughout the completed log without skipping unfinished checks", () => {
    const original = atRange("500 V");
    for (const index of [-1, 0.5, NaN, Infinity, original.index, original.index + 1, steps.length]) {
      const attempt = apply(original, { type: "revisit", index });
      expect(attempt.index).toBe(original.index);
      expect(attempt.resume).toBeFalsy();
    }
    const replay = apply(original, { type: "revisit", index: 0 });
    expect(replay.index).toBe(0);
    const last = apply(replay, { type: "revisit", index: original.index - 1 });
    expect(last.index).toBe(original.index - 1);
    expect(schedule(last.resume ?? last)).toEqual(schedule(original));
    expect(apply(last, { type: "revisit", index: original.index }).index).toBe(last.index);
    expect(apply(last, { type: "resume" })).toEqual(original);
  });

  it("rebuilds the earlier board and retains one return point through repeated steps back", () => {
    const insulation: Session = { ...atRange("500 V"), fault: "insulation" };
    const original = run(connect(insulation, "500 V", ["RL", "RN"]), { type: "test" }, { type: "report" });
    expect(original.errors).toBe(1);
    const index = steps.findIndex((step, i) => step.kind === "link" && boardAt(i).halfLink);
    const links = apply(original, { type: "revisit", index });
    expect(links.resume).toBeTruthy();
    expect(links).toMatchObject({ index, mode: "Ω", fault: "insulation", errors: 1, result: "", message: "", pending: null });
    expect(connected(links)).toBe(false);
    expect(boardAt(links.index)).toMatchObject({ split: true, halfLink: true, link: "ln", bypass: false });
    expect(available(links)).not.toContain("N2");
    const pending = apply(links, { type: "link", point: "L2" });
    expect(pending.pending).toBe("L2");
    const earlier = apply(pending, { type: "revisit", index: atRange("Indicator").index });
    expect(earlier).toMatchObject({ pending: null, mode: "OFF" });
    expect(available(earlier)).toContain("P1");
    const resumed = apply(earlier, { type: "resume" });
    expect(resumed).toEqual(original);
  });

  it("saves both positions and parks both sets of probes on reload", () => {
    const original = apply(connect(atRange("LOOP"), "LOOP", ["L", "E"]), { type: "test" });
    const index = atRange("Ω").index;
    const previous = apply(original, { type: "revisit", index });
    const replay = apply(connect(previous, "Ω", ["MET", "bond"]), { type: "test" });
    expect(display(replay)).toBe("0.03 Ω");
    expect(apply(replay, { type: "revisit", index })).toEqual(replay);
    const restored = restore(save(replay));
    expect(restored.resume).toBeTruthy();
    expect(restored).toMatchObject({ index, mode: "Ω", result: "" });
    expect(connected(restored)).toBe(false);
    expect(apply(restored, { type: "resume" })).toEqual(restore(save(original)));
  });

  it("keeps a replayed trip open until recorded and automatically returns to the completed job", () => {
    const finished = complete(start());
    const index = atRange("RCD").index;
    const live = apply(finished, { type: "revisit", index });
    const timed = apply(connect(live, "RCD", ["RL", "RE"]), { type: "test" });
    const restored = restore(save(timed));
    expect(tripped(restored)).toBe(true);
    for (const command of [{ type: "resume" }, { type: "revisit", index: 0 }] as const) {
      const attempt = apply(restored, command);
      expect(attempt.index).toBe(index);
      expect(tripped(attempt)).toBe(true);
    }
    const recorded = apply(restored, { type: "record" });
    expect(recorded.resume).toBeTruthy();
    expect(boardAt(recorded.index).rcbo).toBe(false);
    expect(complete(recorded)).toEqual(finished);
  });

  it("preserves the supervisor's repair when returning from an earlier isolation check", () => {
    const original: Session = { ...atRange("Ω"), fault: "cpc", repaired: true, errors: 2 };
    const earlier = apply(original, { type: "revisit", index: atRange("Indicator").index });
    expect(earlier).toMatchObject({ fault: "cpc", repaired: false });
    const restored = restore(save(earlier));
    expect(apply(restored, { type: "resume" })).toEqual(original);
    const check = complete(restored, mftStart);
    const resumed = run(check, { type: "mode", mode: "Ω" }, { type: "short" }, { type: "null" });
    expect(resumed).toEqual(original);
  });

  it.each(["cpc", "insulation"] as const)("preserves the %s repair on replay through lead nulling", (fault) => {
    const finished = complete({ ...start(fault), index: mftStart, repaired: true });
    const earlier = apply(finished, { type: "revisit", index: mftStart - 1 });
    expect(earlier.repaired).toBe(false);
    const check = complete(restore(save(earlier)), mftStart);
    expect(check).toEqual(apply(finished, { type: "revisit", index: mftStart }));
    expect(complete(check)).toEqual(finished);
    // Older saves could lose the repair when crossing into the meter checks.
    expect(restore(save({ ...check, repaired: false }))).toEqual(check);
  });
});
