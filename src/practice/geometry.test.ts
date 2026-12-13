import { Group, Mesh, Raycaster, Vector3 } from "three";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createBoard } from "./board";
import { available, start } from "./engine";
import { createInstruments } from "./instruments";
import { boardAt, mftStart, steps, terminals, type Terminal } from "./lesson";
import type { Position } from "./parts";

// Test the actual mesh positions without a WebGL context. Only canvas paint
// operations are stubbed. All model construction and ray intersections are real.
beforeAll(() => {
  const noop = () => undefined;
  const getContext = () => ({
    fillRect: noop,
    strokeRect: noop,
    fillText: noop,
    save: noop,
    restore: noop,
    translate: noop,
    rotate: noop,
    transform: noop,
    beginPath: noop,
    moveTo: noop,
    lineTo: noop,
    closePath: noop,
    fill: noop,
    createLinearGradient: () => ({ addColorStop: noop })
  });
  vi.stubGlobal("document", { createElement: () => ({ getContext }) });
});
afterAll(() => vi.unstubAllGlobals());

function surface(group: Group, [x, y]: Position) {
  const meshes: Mesh[] = [];
  group.updateMatrixWorld();
  group.traverseVisible((o) => {
    if (o instanceof Mesh) meshes.push(o);
  });
  const ray = new Raycaster(new Vector3(x, y, 4), new Vector3(0, 0, -1));
  return ray.intersectObjects(meshes, false)[0]?.point.z;
}

describe("practice equipment geometry", () => {
  it("puts every required contact on an exposed surface across the whole exercise", () => {
    const board = createBoard();
    const kit = createInstruments();
    const exercised = new Set<string>();
    steps.forEach((step, index) => {
      if (step.kind !== "read") return;
      const indicator = index < mftStart;
      const selectable = available({ ...start(), index });
      board.update(boardAt(index));
      kit.update({ indicator, mode: indicator ? "OFF" : step.range, display: "", testing: false, nulled: !indicator });
      for (const id of step.pair) {
        expect(selectable).toContain(id);
        const { group, points } = id in kit.points ? kit : board;
        expect(surface(group, points[id]), step.title + " · " + id).toBeCloseTo(points[id][2], 2);
        exercised.add(id);
      }
    });
    expect(exercised).toEqual(new Set(Object.keys(terminals)));
  });

  it("fits both links to the intended pair of conductors on the open panel", () => {
    const board = createBoard();
    for (const link of ["none", "ln", "le"] as const) {
      for (const partial of link === "none" ? [false] : [true, false]) {
        const index = steps.findIndex((_, i) => {
          const board = boardAt(i);
          return board.split && board.link === link && Boolean(board.halfLink) === partial;
        });
        expect(index).toBeGreaterThan(0);
        board.update(boardAt(index));
        const selectable = available({ ...start(), index });
        for (const core of ["L", "N", "E"]) {
          for (const leg of [1, 2]) {
            const linked =
              link !== "none" && link.includes(core.toLowerCase()) && (!partial || leg === (core === "L" ? 1 : 2));
            const id = (core + leg) as Terminal;
            const contact = board.points[id];
            expect(surface(board.group, contact) > contact[2] + 0.1).toBe(linked);
            expect(selectable.includes(id)).toBe(!linked);
          }
        }
      }
    }
  });

  it("changes both lead anchors with the detector and depresses the MFT test key", () => {
    const kit = createInstruments();
    const state = { indicator: true, mode: "OFF", display: "230 V", testing: false, nulled: false };
    kit.update(state);
    const original = { ...kit.anchors };
    for (const p of Object.values(original)) expect(surface(kit.group, p)).toBeCloseTo(p[2], 2);
    const mft = { ...state, indicator: false, mode: "Ω", display: "0.32 Ω", nulled: true };
    kit.update(mft);
    for (const lead of ["red", "black"] as const) {
      const p = kit.anchors[lead];
      expect(p).not.toEqual(original[lead]);
      expect(surface(kit.group, p)).toBeCloseTo(p[2], 2);
    }
    const { test, null: zero } = kit.controls;
    expect(surface(kit.group, test)).toBeCloseTo(test[2], 2);
    expect(surface(kit.group, zero)).toBeCloseTo(zero[2], 2);
    kit.update({ ...mft, testing: true });
    expect(surface(kit.group, test)).toBeLessThan(test[2] - 0.05);
  });

  it("turns the dial and presses the actual meter keys, then resets an interrupted demo", () => {
    const kit = createInstruments();
    const off = { indicator: false, mode: "OFF", display: "", testing: false, nulled: false };
    const { dial, null: zero, test } = kit.controls;
    const twelve: Position = [dial[0], dial[1] + 0.45, dial[2]];
    kit.update(off);
    const resting = surface(kit.group, twelve);
    kit.update({ ...off, mode: "RCD" }, off, 0.5);
    expect(surface(kit.group, twelve)).toBeGreaterThan(resting + 0.05);
    const ohms = { ...off, mode: "Ω", display: "0.18 Ω" };
    kit.update({ ...ohms, display: "0.00 Ω", nulled: true }, ohms, 0.5);
    expect(surface(kit.group, zero)).toBeLessThan(zero[2] - 0.05);
    kit.update({ ...ohms, testing: true }, ohms, 0.3);
    expect(surface(kit.group, test)).toBeCloseTo(test[2] - 0.107 / 2, 2);
    kit.update(off);
    expect(surface(kit.group, twelve)).toBeCloseTo(resting);
    expect(surface(kit.group, test)).toBeCloseTo(test[2], 2);
    expect(surface(kit.group, zero)).toBeCloseTo(zero[2], 2);
  });

  it("distinguishes pressing T from a timed trip while moving the same RCBO lever", () => {
    const board = createBoard();
    const { trip, rcbo } = board.controls;
    const on = { ...boardAt(0), rcbo: true };
    const off = { ...on, rcbo: false };
    board.update({ ...off, tripPressed: true }, on, 0.52);
    expect(surface(board.group, trip)).toBeLessThan(trip[2] - 0.04);
    expect(surface(board.group, rcbo)).toBeGreaterThan(1.18);
    board.update(off, on, 0.47);
    expect(surface(board.group, trip)).toBeCloseTo(trip[2], 2);
    expect(surface(board.group, rcbo)).toBeGreaterThan(1.18);
    board.update(on);
    expect(surface(board.group, rcbo)).toBeLessThan(1);
  });

  it("seats the lock on the open switch and clears it when an isolation preview stops", () => {
    const board = createBoard();
    const on = boardAt(0);
    const off = { ...on, main: false };
    const locked = { ...off, locked: true };
    const { main, lock } = board.controls;
    board.update(off, on, 0.47);
    expect(surface(board.group, main)).toBeGreaterThan(main[2]);
    board.update(locked, off, 0.12);
    expect(surface(board.group, lock)).toBeLessThan(lock[2]);
    board.update(locked);
    expect(surface(board.group, lock)).toBeCloseTo(lock[2], 2);
    board.update(on);
    expect(surface(board.group, lock)).toBeLessThan(1);
  });

  it("lowers a cross-link into the posts and restores the open panel on cancellation", () => {
    const board = createBoard();
    const i = steps.findIndex((step) => step.kind === "link");
    const panel = boardAt(i);
    const linked = boardAt(i + 1);
    const point = board.points.N2;
    board.update(linked, panel, 0.5);
    const raised = surface(board.group, point);
    board.update(linked);
    const seated = surface(board.group, point);
    expect(raised).toBeGreaterThan(seated);
    expect(seated).toBeGreaterThan(point[2] + 0.1);
    board.update(panel);
    expect(surface(board.group, point)).toBeCloseTo(point[2], 2);
  });
});
