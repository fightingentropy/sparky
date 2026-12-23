import type { BoardState } from "./board";
import {
  boardAt,
  mftStart,
  modes,
  steps,
  terminals,
  type Fault,
  type Lead,
  type Mode,
  type Pair,
  type Terminal
} from "./lesson";

type Checkpoint = {
  index: number;
  fault: Fault | null;
  repaired: boolean;
  errors: number;
  mode: Mode;
  red: Terminal | null;
  black: Terminal | null;
  selected: Lead;
  pending: Terminal | null;
  shorted: boolean;
  result: string;
  message: string;
};
// Replaying a check never replaces the learner's original work. There is only
// one return point, even when several earlier steps are opened in succession.
export type Session = Checkpoint & { resume?: Checkpoint };
export type Command =
  | { type: "revisit"; index: number }
  | { type: "resume" }
  | { type: "place"; lead: Lead; point: Terminal | null }
  | { type: "select"; lead: Lead }
  | { type: "link"; point: Terminal; from?: Terminal }
  | { type: "mode"; mode: Mode }
  | { type: "operate"; id: string }
  | { type: "answer"; option: number }
  | { type: "enter"; reading: string }
  | { type: "park" | "short" | "test" | "null" | "record" | "report" };

const parked = { pending: null, red: null, black: null, shorted: false, selected: "red" as const };
export const start = (fault: Fault | null = null): Session => ({
  index: 0,
  fault,
  repaired: false,
  errors: 0,
  mode: "OFF",
  ...parked,
  result: "",
  message: ""
});
export const saveKey = "sparky-practice-ring-v1";
function checkpoint(s: Checkpoint) {
  const { index, fault, repaired, errors, mode } = s;
  return { index, fault, repaired, errors, mode, pendingTrip: tripped(s) };
}
export function save(s: Session) {
  return JSON.stringify({ ...checkpoint(s), resume: s.resume && checkpoint(s.resume) });
}

// A repaired job replays the retest from lead nulling onwards, whether
// reached directly, by advancing through isolation, or from an older save.
function repairedAt(job: Checkpoint, index: number) {
  return job.repaired && index >= mftStart;
}

function restoreCheckpoint(saved: ReturnType<typeof checkpoint>): Checkpoint | null {
  const { index, fault, repaired, errors, mode, pendingTrip } = saved;
  if (
    !Number.isInteger(index) ||
    index < 0 ||
    index > steps.length ||
    ![null, "cpc", "insulation"].includes(fault) ||
    typeof repaired !== "boolean" ||
    !Number.isSafeInteger(errors) ||
    errors < 0 ||
    !modes.includes(mode)
  )
    return null;
  if (repaired && (!fault || index < mftStart)) return null;
  if (fault && !repaired && steps.slice(0, index).some((s) => s.kind === "read" && s.fault === fault)) return null;
  const session = { ...start(fault), index, repaired, errors, mode };
  if (pendingTrip === true) {
    const step = steps[index];
    if (step?.kind !== "read" || step.range !== "RCD" || mode !== "RCD") return null;
    const [red, black] = step.pair;
    return { ...session, red, black, result: measure(session, step.pair) };
  }
  return session;
}
export function restore(raw: string | null): Session {
  if (!raw) return start();
  try {
    const saved = JSON.parse(raw);
    const active = restoreCheckpoint(saved);
    const resume = saved.resume && restoreCheckpoint(saved.resume);
    if (!active) return resume || start();
    if (!resume || resume.index <= active.index || resume.fault !== active.fault || tripped(resume)) return active;
    return { ...active, repaired: repairedAt(resume, active.index), resume };
  } catch {
    return start();
  }
}

export function available(s: Session): Terminal[] {
  const { split, link, halfLink } = boardAt(s.index);
  return (Object.keys(terminals) as Terminal[]).filter((id) => {
    if (id.startsWith("P")) return s.index < mftStart;
    if (id.startsWith("R")) return !split;
    if (split && link !== "none" && /\d/.test(id)) {
      if (halfLink) return id !== "L1" && id !== (link === "ln" ? "N2" : "E2");
      return id[0] === (link === "ln" ? "E" : "N");
    }
    return split || !/\d/.test(id);
  });
}

export function samePair(a: Terminal | null, b: Terminal | null, [x, y]: Pair) {
  return (a === x && b === y) || (a === y && b === x);
}

// Unit-current nodal analysis. Ideal links are modelled with negligible
// contact resistance. Solve only the connected component of the red lead.
export function continuity(board: BoardState, [from, to]: Pair, broken = false) {
  const edges: [string, string, number][] = [];
  function wire(a: string, b: string, r = 1e-6) {
    edges.push([a, b, r]);
  }
  wire("MET", "bond", 0.03);
  wire("MET", "E");
  if (!board.split) wire("MET", "RE", 0.01);
  for (const core of ["L", "N", "E"]) {
    const r = core === "E" ? 0.52 : 0.32;
    // The outlets lie at 1/8 and 1/2 of the ring length. Switches act
    // on the spur to the socket contact, never on the through conductor.
    wire(core + "1", core + "a", r / 8);
    if (!(broken && core === "E")) wire(core + "a", core + "b", (3 * r) / 8);
    wire(core + "b", core + "2", r / 2);
    if (board.a || core !== "L") wire("A" + core, core + "a");
    if (board.b || core !== "L") wire("B" + core, core + "b");
    if (!board.split) {
      wire(core + "1", "R" + core);
      wire(core + "2", "R" + core);
    }
  }
  if (board.split && board.link !== "none") {
    const other = board.link === "ln" ? "N" : "E";
    wire("L1", other + "2");
    if (!board.halfLink) wire("L2", other + "1");
  }
  const nodes = new Set<string>([from]);
  for (const node of nodes) {
    for (const [a, b] of edges) {
      if (node === a) nodes.add(b);
      if (node === b) nodes.add(a);
    }
  }
  if (!nodes.has(to)) return Infinity;
  nodes.delete(to); // black lead is the voltage reference
  const ids = [...nodes];
  const n = ids.length;
  const matrix = ids.map(() => new Float64Array(n + 1));
  for (const [a, b, r] of edges) {
    const i = ids.indexOf(a),
      j = ids.indexOf(b);
    if (i >= 0) matrix[i][i] += 1 / r;
    if (j >= 0) matrix[j][j] += 1 / r;
    if (i >= 0 && j >= 0) {
      matrix[i][j] -= 1 / r;
      matrix[j][i] -= 1 / r;
    }
  }
  if (!n) return 0;
  matrix[0][n] = 1;
  // A grounded, connected resistor network has a positive definite matrix.
  for (let k = 0; k < n; k++) {
    const pivot = matrix[k][k];
    for (let j = k; j <= n; j++) matrix[k][j] /= pivot;
    for (let i = 0; i < n; i++) {
      if (i === k) continue;
      const scale = matrix[i][k];
      for (let j = k; j <= n; j++) matrix[i][j] -= scale * matrix[k][j];
    }
  }
  return matrix[0][n];
}

function voltage(b: BoardState, [x, y]: Pair): string {
  if (samePair(x, y, ["P1", "P2"])) return "230 V";
  if (x.startsWith("P") || y.startsWith("P")) return "";
  const lineLive = (pin: Terminal) => {
    if (pin === "L") return b.source || b.main;
    return b.main && b.rcbo && (pin === "RL" || (pin === "AL" && b.a) || (pin === "BL" && b.b));
  };
  return lineLive(x) !== lineLive(y) ? "230 V" : "0 V";
}

function measure(s: Session, pair: Pair): string {
  const b = boardAt(s.index);
  const [x, y] = pair;
  const fault = s.repaired ? null : s.fault;
  switch (s.mode) {
    case "Ω": {
      const resistance = continuity(b, pair, fault === "cpc");
      return Number.isFinite(resistance) ? resistance.toFixed(2) + " Ω" : "OL";
    }
    case "500 V":
      if (x.slice(-1) === y.slice(-1)) return "0 MΩ";
      if (fault === "insulation" && [x.slice(-1), y.slice(-1)].sort().join("") === "EL") return "0.35 MΩ";
      return ">999 MΩ";
    case "LOOP":
      if (samePair(x, y, ["L", "E"])) return "0.23 Ω";
      if (samePair(x, y, ["L", "N"])) return "0.19 Ω";
      return "NO V";
    case "RCD":
      return "24 ms";
    default:
      return "";
  }
}

export function display(s: Session): string {
  if (s.result) return s.result;
  if (s.shorted) return "0.18 Ω";
  if ((s.index < mftStart || s.mode === "V~") && s.red && s.black) {
    return voltage(boardAt(s.index), [s.red, s.black]);
  }
  return "";
}

export function tripped(s: Session) {
  return s.mode === "RCD" && Boolean(s.result);
}

export function connected(s: Session) {
  return Boolean(s.red || s.black || s.shorted);
}

function reject(s: Session, message: string): Session {
  return { ...s, message, errors: s.errors + 1 };
}

function next(s: Session): Session {
  const index = s.index + 1;
  const following = steps[index];
  const keep =
    following?.kind === "read" && steps[s.index].kind === "read" && following.chapter === steps[s.index].chapter;
  // If the next test shares one contact, leave that lead in place and
  // preselect the other handle so one tap is enough to make the new pair.
  const selected =
    keep && s.red && following.pair.includes(s.red)
      ? "black"
      : keep && s.black && following.pair.includes(s.black)
        ? "red"
        : s.selected;
  const repaired = repairedAt(s.resume ?? s, index);
  return { ...s, index, repaired, ...(keep ? { selected } : parked), message: "", result: "" };
}

export function expected(s: Session) {
  const step = steps[s.index];
  return (
    step?.kind === "read" &&
    samePair(s.red, s.black, step.pair) &&
    (step.range === "Indicator" || step.range === s.mode) &&
    Boolean(display(s))
  );
}

export function apply(s: Session, cmd: Command): Session {
  const updated = runCommand(s, cmd);
  // Rejoin after the entire command, including any final meter output.
  return s.resume && updated.index === s.resume.index ? s.resume : updated;
}

function runCommand(s: Session, cmd: Command): Session {
  if (tripped(s) && cmd.type !== "record") return reject(s, "Record the trip time before resetting the RCBO.");
  if (cmd.type === "resume") return s.resume ?? s;
  if (cmd.type === "revisit") {
    const resume = s.resume ?? s;
    const { index } = cmd;
    if (!Number.isInteger(index) || index < 0 || index >= resume.index || index === s.index) return s;
    // The board is derived from completed steps. Recreate the dial at the
    // start of this check, with probes parked and no retained test output.
    let mode: Mode = "OFF";
    for (const step of steps.slice(mftStart, index)) {
      if (step.kind === "null") mode = "Ω";
      if (step.kind === "read" && step.range !== "Indicator") mode = step.range;
    }
    return {
      ...start(resume.fault),
      index,
      mode,
      errors: resume.errors,
      repaired: repairedAt(resume, index),
      resume
    };
  }
  const step = steps[s.index];
  if (!step) return s;
  const b = boardAt(s.index);
  const indicator = s.index < mftStart;
  const dead = b.locked && !b.main && b.tagged && !b.source && !indicator;
  const clear = { ...s, result: "", message: "" };
  switch (cmd.type) {
    case "select":
      return { ...s, selected: cmd.lead, message: "" };
    case "park":
      return { ...clear, ...parked };
    case "link": {
      if (step.kind !== "link" || !dead || !b.split || connected(s)) {
        return reject(s, "Links can only be fitted to the separated, isolated ring during a cross-connection check.");
      }
      const from = cmd.from ?? s.pending;
      if (from === cmd.point) return { ...clear, pending: null };
      if (!from && available(s).includes(cmd.point) && /[12]$/.test(cmd.point)) return { ...clear, pending: cmd.point };
      if (!samePair(from, cmd.point, step.pair)) {
        return reject(
          { ...s, pending: null },
          "Check the line end and use the opposite leg. Never join two ends of the same leg for this test."
        );
      }
      return next(s);
    }
    case "place": {
      const { point, lead } = cmd;
      if (point && !available(s).includes(point)) return reject(s, "That point is behind a cover.");
      if (point && !dead && !indicator && (s.mode === "Ω" || s.mode === "500 V")) {
        return reject(s, "Select a suitable live test range before connecting to an energised system.");
      }
      if (point && step.kind !== "read" && step.kind !== "null")
        return reject(s, "Leave the probes parked for this task.");
      const other = lead === "red" ? "black" : "red";
      if (point && s[other] === point)
        return { ...s, selected: other, message: "That probe is selected. Tap a free point to move it." };
      return { ...clear, shorted: false, [lead]: point, selected: point ? other : lead };
    }
    case "mode":
      if (indicator) return reject(s, "Use the dedicated two-pole detector to prove dead.");
      if (cmd.mode === s.mode) return s;
      if (connected(s)) return reject(s, "Park both probes before changing range.");
      return { ...clear, mode: cmd.mode };
    case "short":
      if (!dead || s.mode !== "Ω" || step.kind !== "null")
        return reject(s, "Select Ω for the lead check on the isolated board.");
      return { ...clear, ...parked, shorted: true };
    case "null":
      if (!s.shorted || step.kind !== "null" || !dead || s.mode !== "Ω")
        return reject(s, "Touch the two tips together in Ω mode before pressing NULL.");
      return { ...next(s), result: "0.00 Ω" };
    case "test":
      if (indicator) return reject(s, "The two-pole indicator responds on contact. Check its indication.");
      if (step.kind !== "read") return reject(s, "Complete the current safety or setup task first.");
      if (!s.red || !s.black) return reject(s, "Connect both probes to test points.");
      if (s.mode === "OFF") return reject(s, "Turn the tester dial to the required range.");
      if (s.mode === "V~") return reject(s, "Voltage is displayed automatically on contact.");
      if ((s.mode === "Ω" || s.mode === "500 V") && !dead)
        return reject(s, "Blocked. Never apply a resistance test to a live or unverified circuit.");
      if (s.mode === "500 V" && (!b.bypass || ![s.red, s.black].every((p) => /^[RAB][LNE]$/.test(p)))) {
        return reject(s, "Insulation testing is restricted to the isolated ring with sensitive equipment removed.");
      }
      if (s.mode === "LOOP" && (!b.source || ![s.red, s.black].every((p) => p.length === 1))) {
        return reject(s, "Use the dedicated supply ports for this loop test.");
      }
      if (s.mode === "RCD" && (!b.rcbo || !b.main || step.range !== "RCD" || !samePair(s.red, s.black, step.pair))) {
        return reject(s, "Trip testing requires the energised RCBO and the protected output L and E ports.");
      }
      return { ...clear, result: measure(s, [s.red, s.black]) };
    case "record": {
      if (step.kind !== "read") return reject(s, "No reading required here.");
      if (!expected(s)) return reject(s, "Check the range, both test points and the indication before recording.");
      if (!s.repaired && step.fault === s.fault)
        return reject(s, "Unsatisfactory reading. Keep the circuit isolated and report the defect.");
      return next(s);
    }
    case "report":
      if (step.kind !== "read" || !expected(s)) return reject(s, "Take the specified reading before assessing it.");
      if (s.repaired || step.fault !== s.fault)
        return reject(s, "Review the expected value for this test. The simulated reading is satisfactory.");
      return {
        ...s,
        ...parked,
        index: mftStart,
        mode: "OFF",
        repaired: true,
        result: "",
        message:
          "Fault logged. The supervisor has repaired and reinspected the isolated ring. Repeat the affected tests, starting with lead nulling."
      };
    case "enter": {
      if (step.kind !== "entry") return s;
      const reading = cmd.reading.trim().replace(",", ".");
      if (!/^(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)$/.test(reading)) return reject(s, "Enter a number in " + step.unit + ".");
      return Number(reading) === step.value ? next(s) : reject(s, step.explain);
    }
    case "answer":
      if (step.kind !== "choice") return s;
      return cmd.option === step.answer ? next(s) : reject(s, step.explain);
    case "operate":
      if (step.kind !== "action" || (step.control ?? "confirm") !== cmd.id) {
        if (cmd.id === "main" && b.locked)
          return reject(s, "The main switch is locked. Keep it isolated until reinstatement is complete.");
        if (cmd.id === "rcbo" && !b.rcbo)
          return reject(s, "Do not energise an unverified circuit. Complete the safety checks first.");
        return reject(s, "That operation is out of sequence. Check the current task.");
      }
      if (connected(s)) return reject(s, "Park the probes before operating the board.");
      return next(s);
  }
}

export function prospective(pair: Pair, impedance: string) {
  const quantity = pair.includes("E") ? "PEFC" : "PSCC";
  return quantity + " " + (230 / parseFloat(impedance) / 1000).toFixed(2) + " kA";
}

// Only completed, accepted readings enter the schedule. They are deterministic
// for this fixture, so they can be reproduced even after resuming offline.
type RecordRow = { chapter: number; title: string; value: string; calculation?: string };
export function schedule(s: Session) {
  return steps.slice(0, s.index).map((step, index): RecordRow => {
    if (step.kind === "read") {
      const value =
        step.range === "Indicator" || step.range === "V~"
          ? voltage(boardAt(index), step.pair)
          : measure({ ...s, index, mode: step.range }, step.pair);
      return {
        chapter: step.chapter,
        title: step.title,
        value: step.range === "Indicator" && value === "0 V" ? "No indication" : value,
        calculation: step.range === "LOOP" ? prospective(step.pair, value) : undefined
      };
    }
    if (step.kind === "entry") return { chapter: step.chapter, title: step.title, value: step.value + " " + step.unit };
    if (step.kind === "link") return { chapter: step.chapter, title: step.title, value: step.pair.join("–") };
    if (step.kind === "choice") return { chapter: step.chapter, title: step.title, value: step.options[step.answer] };
    return { chapter: step.chapter, title: step.title, value: step.kind === "null" ? "0.00 Ω" : "Done" };
  });
}
