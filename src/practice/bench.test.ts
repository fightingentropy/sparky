import {
  Box3,
  Mesh,
  Ray,
  TubeGeometry,
  Vector2,
  Vector3,
  type BufferGeometry,
  type PerspectiveCamera,
  type Scene,
  type Texture
} from "three";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createBench } from "./bench";
import * as boards from "./board";
import { demonstration, demoTiming, type DemoCue } from "./demo";
import { apply, start } from "./engine";
import * as instruments from "./instruments";
import { mftStart, steps, terminals, type Lead, type Terminal } from "./lesson";

// Capture the real scene graph without a GPU, DOM or image output.
const renderer = vi.hoisted(() => ({
  render: vi.fn<(scene: Scene, camera: PerspectiveCamera) => void>(),
  dispose: vi.fn()
}));
vi.mock("three", async (original) => ({
  ...(await original<typeof import("three")>()),
  WebGLRenderer: class {
    shadowMap = {};
    setSize() {}
    setPixelRatio() {}
    render = renderer.render;
    dispose = renderer.dispose;
  }
}));

afterEach(() => {
  vi.restoreAllMocks();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

function rig(width: number, height: number) {
  const noop = () => undefined;
  const gradient = () => ({ addColorStop: noop });
  const getContext = () =>
    new Proxy(
      { createLinearGradient: gradient, createRadialGradient: gradient },
      { get: (obj, key) => Reflect.get(obj, key) ?? noop }
    );
  const canvas = Object.assign(new EventTarget(), {
    clientWidth: width,
    clientHeight: height,
    getBoundingClientRect: () => ({ left: 0, top: 0 }),
    setPointerCapture: noop as HTMLCanvasElement["setPointerCapture"],
    style: { cursor: "grab" }
  });
  vi.stubGlobal("document", { createElement: () => ({ getContext }) });
  vi.stubGlobal("window", { devicePixelRatio: 2 });
  let frame: FrameRequestCallback | undefined;
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
    frame = callback;
    return 1;
  });
  vi.stubGlobal("cancelAnimationFrame", () => {
    frame = undefined;
  });
  function flush(time: number) {
    const draw = frame;
    frame = undefined;
    draw?.(time);
  }
  const disconnect = vi.fn();
  let resize!: () => void;
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(callback: () => void) {
        resize = callback;
      }
      observe() {}
      disconnect = disconnect;
    }
  );

  // Spy through to the actual factories so expected positions come from the
  // physical models, independently of the bench's own hit and guide maths.
  const boardFactory = vi.spyOn(boards, "createBoard");
  const kitFactory = vi.spyOn(instruments, "createInstruments");
  const send = vi.fn();
  const bench = createBench(canvas as HTMLCanvasElement, send);
  flush(0);
  const [scene, camera] = renderer.render.mock.calls[0];
  const board = boardFactory.mock.results[0].value as ReturnType<typeof boards.createBoard>;
  const kit = kitFactory.mock.results[0].value as ReturnType<typeof instruments.createInstruments>;
  const guide = scene.getObjectByName("demo-guide")!;
  const probe = (lead: Lead) => scene.getObjectByName(lead + "-probe")!;
  // Before the first pose the matching handles are upright. Measure the actual
  // guard diameter and tip-to-boot length, independent of their profile details.
  const size = new Box3().setFromObject(probe("red")).getSize(new Vector3());
  const resources = new Set<BufferGeometry>();
  const maps = new Set<Texture>();
  if (scene.environment) maps.add(scene.environment);
  scene.traverse((node) => {
    if (!(node instanceof Mesh)) return;
    resources.add(node.geometry);
    if (node.material.map) maps.add(node.material.map);
    if (node.material.normalMap) maps.add(node.material.normalMap);
  });
  for (const map of maps) map.addEventListener("dispose", () => maps.delete(map));
  for (const geometry of resources) geometry.addEventListener("dispose", () => resources.delete(geometry));
  const flexible = [...resources].filter((item) => item instanceof TubeGeometry);

  // The first and last cross-sections follow the instrument jack and strain
  // relief. Average their vertices, excluding the duplicate seam vertex.
  const cables = (["red", "black"] as const).map((lead) => {
    const cable = scene.getObjectByName(lead + "-cable") as Mesh<TubeGeometry>;
    const { position } = cable.geometry.attributes;
    const sides = cable.geometry.parameters.radialSegments;
    function centre(offset: number) {
      const sum = new Vector3();
      const vertex = new Vector3();
      for (let i = 0; i < sides; ++i) sum.add(vertex.fromBufferAttribute(position, offset + i));
      return cable.localToWorld(sum.divideScalar(sides));
    }
    const grip = probe(lead);
    return () => {
      const jack = kit.group.localToWorld(new Vector3(...kit.anchors[lead]));
      expect(centre(0).distanceTo(jack)).toBeLessThan(0.01);
      const tail = grip.worldToLocal(centre(position.count - sides - 1));
      expect(tail.distanceTo(new Vector3(0, size.y, 0))).toBeLessThan(0.01);
    };
  });

  function contact(id: Terminal) {
    const model = id in kit.points ? kit : board;
    return model.group.localToWorld(new Vector3(...model.points[id]));
  }

  function screen(position: Vector3) {
    const { x, y } = position.clone().project(camera);
    return new Vector2(((1 + x) * canvas.clientWidth) / 2, ((1 - y) * canvas.clientHeight) / 2);
  }
  function pointer(type: "down" | "move" | "up" | "cancel", pointerId: number, p: Vector2) {
    canvas.dispatchEvent(
      Object.assign(new Event("pointer" + type), { button: 0, pointerId, clientX: p.x, clientY: p.y })
    );
  }
  const dial = () => screen(kit.group.localToWorld(new Vector3(...kit.controls.dial)));

  function checkReadout() {
    const { centre, width, height } = kit.readout;
    const glass = kit.group.localToWorld(new Vector3(...centre));
    const eye = camera.position;
    const p = new Vector3();
    for (const lead of ["red", "black"]) {
      const cable = scene.getObjectByName(lead + "-cable") as Mesh<TubeGeometry>;
      const tube = cable.geometry.attributes.position;
      let extent = 0;
      for (let i = 0; i < tube.count; i++) {
        p.fromBufferAttribute(tube, i);
        if (p.z >= glass.z) {
          // Intersect the line of sight through the sleeve with the actual
          // display plane. A point inside the glass would obscure a reading.
          const at = (glass.z - eye.z) / (p.z - eye.z);
          const x = eye.x + (p.x - eye.x) * at - glass.x;
          const y = eye.y + (p.y - eye.y) * at - glass.y;
          if (Math.abs(x) < width / 2 && Math.abs(y) < height / 2) throw Error(lead + " cable over display");
        }
        p.project(camera);
        extent = Math.max(extent, Math.abs(p.x), Math.abs(p.y));
      }
      expect(extent, lead + " cable outside default view").toBeLessThan(1);
    }
  }

  function seated(red: Terminal, black: Terminal) {
    const a = probe("red").getWorldPosition(new Vector3());
    const b = probe("black").getWorldPosition(new Vector3());
    expect(a.distanceTo(contact(red))).toBeLessThan(0.01);
    expect(b.distanceTo(contact(black))).toBeLessThan(0.01);
    // A conservative clearance test along the complete grip, including its
    // widest guard. Crossed handles can collide even when the tips are apart.
    const axis = probe("red")
      .localToWorld(new Vector3(0, size.y, 0))
      .sub(a)
      .normalize();
    const end = probe("black").localToWorld(new Vector3(0, size.y, 0));
    const clearance = Math.sqrt(new Ray(a, axis).distanceSqToSegment(b, end));
    expect(clearance, red + " / " + black).toBeGreaterThan(Math.max(size.x, size.z));
    for (const check of cables) check();
    checkReadout();
  }

  function pose(time = 0) {
    flush(time);
    scene.updateMatrixWorld();
    for (const check of cables) check();
    const values = [...camera.matrixWorld.elements, ...camera.projectionMatrix.elements];
    scene.traverseVisible((node) => {
      if (node instanceof Mesh) values.push(node.id, ...node.matrixWorld.elements);
    });
    return values;
  }

  function sample(cue: DemoCue, fraction: number) {
    const mark = bench.demonstrate(cue, fraction);
    flush(0);
    const target = guide.getWorldPosition(new Vector3());
    const ndc = target.clone().project(camera);
    expect(guide.visible).toBe(true);
    expect(Math.max(Math.abs(ndc.x), Math.abs(ndc.y))).toBeLessThan(1);
    expect(mark.x).toBeCloseTo(((1 + ndc.x) * canvas.clientWidth) / 2);
    expect(mark.y).toBeCloseTo(((1 - ndc.y) * canvas.clientHeight) / 2);
    expect(kit.readout.frame.visible).toBe(cue.target === "display");
    if (cue.target === "display") {
      expect(target.distanceTo(kit.readout.frame.getWorldPosition(new Vector3()))).toBeLessThan(0.01);
      expect(mark.clearanceX).toBeGreaterThan(14);
      expect(mark.clearanceY).toBeGreaterThan(14);
    }
    if (cue.target in terminals) {
      expect(target.distanceTo(contact(cue.target as Terminal))).toBeLessThan(0.01);
    }
    if (cue.command?.type === "place") {
      const tip = probe(cue.command.lead).getWorldPosition(new Vector3());
      if (fraction === 0.5) expect(tip.z).toBeGreaterThan(target.z + 0.1);
      if (fraction >= demoTiming.contactMake) expect(tip.distanceTo(target)).toBeLessThan(0.01);
    }
    if (cue.command?.type === "short" && fraction === 1) {
      expect(probe("red").position.distanceTo(probe("black").position)).toBeLessThan(0.05);
    }
    for (const check of cables) check();
    for (const { attributes } of flexible) {
      const { position, normal } = attributes;
      expect(position.array.every(Number.isFinite) && normal.array.every(Number.isFinite)).toBe(true);
    }
  }

  function dispose() {
    // Changing tasks and replaying movements should reuse the initial geometry.
    scene.traverse((node) => {
      if (node instanceof Mesh) expect(resources.has(node.geometry)).toBe(true);
    });
    bench.dispose();
    expect(send).not.toHaveBeenCalled();
    expect(resources.size).toBe(0);
    expect(maps.size).toBe(0);
    expect(disconnect).toHaveBeenCalledOnce();
    expect(renderer.dispose).toHaveBeenCalledOnce();
    expect(frame).toBeUndefined();
  }

  return {
    bench, pose, sample, seated, dispose, canvas, resize, screen, contact, probe, dial, pointer, send, checkReadout
  };
}

describe("3D practice on a phone", () => {
  it("does not change range when dragging the camera from a connected dial", () => {
    const { bench, dial, pointer, send, dispose } = rig(358, 160);
    const parked = { ...start(), index: mftStart + 1, mode: "Ω" as const };
    const measured = apply({ ...parked, red: "MET", black: "bond" }, { type: "test" });
    expect(measured.result).not.toBe("");
    bench.update(measured, false, true);
    bench.focus("tester");
    const centre = dial();
    const end = centre.clone().add(new Vector2(-30, 0));
    pointer("down", 1, centre);
    pointer("move", 1, end);
    pointer("up", 1, end);
    expect(send).not.toHaveBeenCalled();
    expect(dial().distanceTo(centre)).toBeGreaterThan(0);

    bench.update({ ...parked, mode: "OFF" }, false, true);
    bench.focus("tester");
    pointer("down", 2, centre);
    pointer("move", 2, end);
    pointer("up", 2, end);
    expect(send).toHaveBeenCalledExactlyOnceWith({ type: "mode", mode: "Ω" });
    send.mockClear();
    dispose();
  });

  it.each([160, 250])("keeps a terminal under the fingers when pinching and panning at 358 × %i", (height) => {
    const { bench, contact, pointer, screen, dispose } = rig(358, height);
    bench.update(start(), false, true);
    const target = () => screen(contact("L"));
    const centre = target();
    const before = screen(contact("N")).distanceTo(centre);
    const left = centre.clone().add(new Vector2(-30, 10));
    const right = centre.clone().add(new Vector2(50, 10));
    pointer("down", 1, centre.clone().add(new Vector2(-20, 0)));
    pointer("down", 2, centre.clone().add(new Vector2(20, 0)));
    pointer("move", 1, left);
    pointer("move", 2, right);
    pointer("up", 1, left);
    pointer("up", 2, right);
    expect(target().distanceTo(left.lerp(right, 0.5))).toBeLessThan(1);
    expect(screen(contact("N")).distanceTo(target())).toBeGreaterThan(before * 1.9);

    const moved = target().add(new Vector2(18, 12));
    pointer("down", 3, target());
    pointer("move", 3, moved);
    pointer("up", 3, moved);
    expect(target().distanceTo(moved)).toBeLessThan(1);
    dispose();
  });

  it("stacks the equipment when that gives larger targets and frames joined tips after Show me", () => {
    const { bench, canvas, contact, screen, resize, checkReadout, sample, probe, pose, dispose } = rig(358, 250);
    bench.update(start(), false, true);
    const gap = () => screen(contact("L")).distanceTo(screen(contact("N")));
    const stacked = gap();
    expect(screen(contact("P1")).y - screen(contact("L")).y).toBeGreaterThan(100);
    const learner = { ...start(), index: mftStart, mode: "Ω" as const };
    const joined = apply(learner, { type: "short" });
    bench.update(joined, false, true);
    bench.focus("tester");
    const motion = demonstration(learner).find((cue) => cue.command?.type === "short")!;
    sample(motion, 1);
    checkReadout();
    canvas.clientHeight = 160;
    resize();
    sample(motion, 1);
    checkReadout();
    expect(stacked).toBeGreaterThan(gap() * 1.1);
    bench.update(joined, false, true);
    for (const height of [160, 250, 475]) {
      canvas.clientHeight = height;
      resize();
      pose();
      for (const lead of ["red", "black"] as const) {
        const bounds = new Box3().setFromObject(probe(lead), true);
        expect(screen(bounds.max).y).toBeGreaterThan(0);
        expect(screen(bounds.min).y).toBeLessThan(height);
      }
      checkReadout();
    }
    dispose();
  });
});

describe("3D practice demonstrations", () => {
  it.each([
    [390, 475],
    [1024, 540]
  ])("seats every probe and restores the original scene at %i × %i", (w, h) => {
    const { bench, pose, sample, seated, dispose } = rig(w, h);
    let learner = start();
    for (const [index, step] of steps.entries()) {
      expect(learner.index).toBe(index);
      bench.update(learner, false, false);
      const original = pose();
      const cues = demonstration(learner);
      for (const cue of cues) {
        for (const t of [0, 0.5, demoTiming.contactMake, 1]) sample(cue, t);
      }
      if (step.kind === "read") seated(...step.pair);
      bench.update(learner, false, false);
      expect(pose(), step.title).toEqual(original);
      const result = cues.at(-1)!.after;
      if (step.kind === "read") {
        const [black, red] = step.pair;
        bench.update({ ...result, red, black }, false, false);
        seated(red, black);
      }
      // Keep any probes the learner would retain between consecutive readings.
      learner = step.kind === "read" ? apply(result, { type: "record" }) : result;
    }
    expect(learner.index).toBe(steps.length);
    dispose();
  });

  it("settles manual switches, range changes and the NULL key into their exact reduced-motion poses", () => {
    const { bench, pose, sample, dispose } = rig(735, 695);
    const on = { ...start(), index: steps.findIndex((step) => step.kind === "action" && step.control === "main") };
    const off = apply(on, { type: "operate", id: "main" });
    const dial = { ...start(), index: mftStart };
    const ohms = apply(dial, { type: "mode", mode: "Ω" });
    const joined = apply(ohms, { type: "short" });
    const nulled = apply(joined, { type: "null" });
    for (const [from, to] of [
      [on, off],
      [dial, ohms],
      [joined, nulled]
    ]) {
      bench.update(to, false, false, false);
      const instant = pose();
      bench.update(from, false, false, false);
      const initial = pose();
      bench.update(to, false, false, true);
      expect(pose(10)).toEqual(initial);
      const travelling = pose(120);
      expect(travelling).not.toEqual(initial);
      expect(travelling).not.toEqual(instant);
      expect(pose(620)).toEqual(instant);
    }
    // Starting a demonstration cancels any unfinished manual movement.
    bench.update(dial, false, true);
    bench.update(ohms, false, true, true);
    pose(0);
    sample(demonstration(ohms)[0], 0.5);
    bench.update(ohms, false, true, true);
    const restored = pose();
    expect(pose(1000)).toEqual(restored);
    dispose();
  });

  it.each(["probe", "link"])("recomputes a moving %s on resize and clears it on an interrupted replay", (part) => {
    const { bench, pose, sample, dispose, canvas, resize } = rig(390, 475);
    const learner =
      part === "link"
        ? { ...start(), index: steps.findIndex((step) => step.kind === "link") }
        : { ...start(), index: steps.findIndex((step) => step.title === "Main output · L–N"), black: "P2" as const };
    bench.update(learner, false, true);
    bench.focus("board");
    const original = pose();
    const motion = demonstration(learner).find((cue) =>
      cue.command?.type === "link" ? cue.command.from : cue.command?.type === "place"
    )!;
    sample(motion, 0.5);
    canvas.clientWidth = 900;
    resize();
    sample(motion, 0.5);
    sample(motion, 1);
    canvas.clientWidth = 390;
    resize();
    sample(motion, 0.5);
    bench.update(learner, false, true);
    expect(pose()).toEqual(original);
    expect(canvas.style.cursor).toBe("grab");
    dispose();
  });
});
