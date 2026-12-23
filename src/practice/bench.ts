import {
  BasicShadowMap,
  Group,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  PCFShadowMap,
  PerspectiveCamera,
  Plane,
  Raycaster,
  RingGeometry,
  Scene,
  Vector2,
  Vector3,
  type Material,
  type Texture,
  WebGLRenderer
} from "three";
import { installWorkshop } from "./workshop";
import { createBoard } from "./board";
import { demoFrame, demoTiming, type DemoCue } from "./demo";
import { createInstruments } from "./instruments";
import { available, connected, display, tripped, type Command, type Session } from "./engine";
import { boardAt, mftStart, modes, steps, type Lead, type Terminal } from "./lesson";
import type { Position } from "./parts";
import { cableMesh, probe, side } from "./probes";

const leads: Lead[] = ["black", "red"];
const up = new Vector3(0, 1, 0);
const vec = (p: Position) => new Vector3(...p);
const sideBySide = [22.05, 9.52];
const stacked = [11.25, 13.04];

function halo(colour: string) {
  const ring = new Mesh(
    new RingGeometry(0.28, 0.325, 48),
    new MeshBasicMaterial({ color: colour, transparent: true, depthTest: false, opacity: 0.96 })
  );
  ring.renderOrder = 2;
  return ring;
}
export type View = "all" | "board" | "tester";
export function createBench(canvas: HTMLCanvasElement, send: (command: Command) => void) {
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  // WebKit's depth comparison sampler can shade the entire shadow camera
  // rectangle on iOS. Use an explicit depth lookup in the native board.
  renderer.shadowMap.type = canvas.closest?.(".practice-ios") ? BasicShadowMap : PCFShadowMap;
  const scene = new Scene();
  const camera = new PerspectiveCamera(29, 1, 0.1, 120);
  const board = createBoard();
  const kit = createInstruments();
  const probes = { red: probe("red", kit.group.position), black: probe("black", kit.group.position) };
  const guides = [halo("#74ffb7"), halo("#74ffb7")];
  guides[0].name = "demo-guide";
  const hover = halo("#ffce5c");
  const { mesh: patch, bend: bendPatch } = cableMesh("#ffb12b", 18, 0.055);
  patch.visible = false;
  scene.add(patch);
  const lighting = installWorkshop(scene, kit.group);
  scene.add(board.group, kit.group, ...guides, hover);
  for (const lead of leads) scene.add(probes[lead].grip, probes[lead].cable, probes[lead].plug);

  let width = 1,
    height = 1,
    wide = false,
    view: View = "all",
    zoom = 1,
    azimuth = 0.103,
    elevation = 0.15;
  let current: Session,
    testing = false,
    hints = true;
  let frame = 0;
  let mechanism: ((time: number) => boolean) | undefined;
  const pointers = new Map<number, Vector2>();
  const points = new Map<Terminal, Vector3>();
  const controls = new Map<string, Vector3>();
  const pan = new Vector3();
  let savedView:
    | { view: View; zoom: number; azimuth: number; elevation: number; pan: Vector3; cursor: string }
    | undefined;
  let demo: { cue: DemoCue; fraction: number; render: (t: number) => Vector2; mark: Vector2 } | undefined;
  let disposed = false;
  type Drag = { start: Vector2; lead?: Lead; control?: string; point?: Terminal; dragged?: boolean };
  let gesture: Drag | undefined;
  let dragTip: Vector3 | undefined;
  const world = (group: Group, p: Position) => group.localToWorld(vec(p));
  const dragPlane = new Plane(new Vector3(0, 0, 1), -1.65);
  const panelPlane = new Plane(new Vector3(0, 0, 1), -1);
  const ray = new Raycaster();

  // Draw only on change. The trainer can stay open between tests without
  // a continuous WebGL animation loop or a second copy of the scene.
  function draw() {
    if (!frame && !disposed)
      frame = requestAnimationFrame((now) => {
        frame = 0;
        if (mechanism) {
          if (mechanism(now)) draw();
          else mechanism = undefined;
        }
        renderer.render(scene, camera);
      });
  }

  function visibleHeight(span: number[]) {
    return Math.max(span[1], span[0] / camera.aspect);
  }
  function cameraPosition() {
    let span = wide ? sideBySide : stacked;
    const target = new Vector3(0, 0, 0.65);
    if (view !== "all") {
      const tester = view === "tester";
      target.copy(tester ? kit.group.position : board.group.position);
      target.z += 0.6;
      span = tester ? [10.94, 6.6] : [10.75, 7.65];
      // The joined tips sit above the case and closer to the camera than the dial.
      if (tester) target.y += 0.5;
    }
    const distance = visibleHeight(span) / (2 * Math.tan(MathUtils.degToRad(camera.fov / 2)) * zoom);
    target.add(pan);
    camera.position
      .set(Math.sin(azimuth) * Math.cos(elevation), Math.sin(elevation), Math.cos(azimuth) * Math.cos(elevation))
      .multiplyScalar(distance)
      .add(target);
    camera.lookAt(target);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    draw();
  }
  function focus(next: View) {
    if (demo) return;
    view = next;
    azimuth = next === "all" ? 0.103 : 0;
    elevation = next === "all" ? 0.15 : 0;
    zoom = 1;
    pan.set(0, 0, 0);
    cameraPosition();
  }

  function instrumentState(s: Session, busy = false, mode = s.mode) {
    return {
      indicator: s.index < mftStart,
      mode,
      testing: busy,
      display: busy || mode !== s.mode ? "" : display(s),
      nulled: s.index > mftStart
    };
  }

  function showInstrument(mode = current.mode) {
    kit.update(instrumentState(current, testing, mode));
  }

  function boardState(s: Session) {
    const state = boardAt(s.index);
    if (tripped(s)) state.rcbo = false;
    return state;
  }

  function contact(id: Terminal) {
    const unit = id.startsWith("P") ? kit : board;
    return world(unit.group, unit.points[id]);
  }

  function sync() {
    if (!current) return;
    const step = steps[current.index];
    const state = boardState(current);
    board.update(state);
    const indicator = current.index < mftStart;
    showInstrument();
    points.clear();
    controls.clear();
    for (const id of available(current)) points.set(id, contact(id));
    for (const [id, p] of Object.entries(board.controls)) {
      const position = world(board.group, p);
      if (id === "main" || id === "rcbo") position.y += state[id] ? 0.21 : -0.221;
      controls.set(id, position);
    }
    if (!indicator) for (const [id, p] of Object.entries(kit.controls)) controls.set(id, world(kit.group, p));

    const targets =
      step?.kind === "read" || step?.kind === "link"
        ? step.pair.map((id) => points.get(id))
        : step?.kind === "action" && step.control
          ? [controls.get(step.control)]
          : [];
    guides.forEach((ring, i) => {
      const target = targets[i];
      ring.visible = Boolean(hints && target && !testing);
      if (target) {
        ring.position.copy(target);
        ring.scale.setScalar(step?.kind === "action" ? 1.32 : 1);
      }
    });
    hover.visible = Boolean(current.pending);
    if (current.pending) hover.position.copy(points.get(current.pending)!);
    patch.visible = false;
    for (const lead of leads) poseProbe(lead);
    draw();
  }

  function restingPose(lead: Lead, session: Session) {
    const id = session[lead];
    const dir = side(lead);
    if (session.shorted)
      return { tip: world(kit.group, [0, 2.74, 1.93]), axis: new Vector3(dir * 0.95, 0.14, 0.2), parked: 0 };
    if (id) {
      // Splay out from the pair, even when the user swaps the lead colours.
      // Anticipate the second point so the first handle is already clear.
      const tip = contact(id);
      const step = steps[session.index];
      const mate =
        session[lead === "red" ? "black" : "red"] ??
        (step?.kind === "read" && step.pair.includes(id) ? step.pair.find((p) => p !== id) : undefined);
      const separation = mate ? tip.x - contact(mate).x : 0;
      const outward = Math.abs(separation) > 0.12 ? Math.sign(separation) : dir;
      return { tip, axis: new Vector3(outward * 0.33, -0.47, 0.89), parked: 0 };
    }
    return { tip: world(kit.group, [dir * 4.39, 1, 0.82]), axis: new Vector3(dir * 0.045, -1, 0.05), parked: 1 };
  }

  function poseProbe(lead: Lead) {
    const jack = world(kit.group, kit.anchors[lead]);
    if (dragTip && gesture?.lead === lead) {
      probes[lead].pose(dragTip, new Vector3(side(lead) * 0.35, -0.62, 0.83), jack, 0);
    } else {
      const { tip, axis, parked } = restingPose(lead, current);
      probes[lead].pose(tip, axis, jack, parked);
    }
  }

  function stretchLink(a: Vector3, end: Vector3) {
    patch.visible = a.distanceTo(end) > 0.1;
    if (!patch.visible) return;
    const centre = a.clone().lerp(end, 0.5);
    centre.z = Math.max(centre.z + 0.4, 1.49);
    bendPatch([a, centre, end]);
  }

  function probeMotion(before: Session, after: Session) {
    const motions = leads.map((lead) => {
      const a = restingPose(lead, before),
        b = restingPose(lead, after);
      return { lead, a, b, distance: a.tip.distanceTo(b.tip) };
    });
    return (f: number) => {
      const slide = MathUtils.smootherstep(f, 0.12, 0.88);
      const lift = MathUtils.smoothstep(f, 0, 0.22) - MathUtils.smoothstep(f, 0.78, demoTiming.contactMake);
      for (const { lead, a, b, distance } of motions) {
        const jack = world(kit.group, kit.anchors[lead]);
        if (f >= demoTiming.contactMake) {
          probes[lead].pose(b.tip, b.axis, jack, b.parked);
          continue;
        }
        const axis = a.axis.clone().lerp(b.axis, slide);
        const tip = a.tip.clone().lerp(b.tip, slide);
        if (distance > 0) {
          tip.addScaledVector(axis, 0.21 * lift);
          tip.z += 0.46 * lift + Math.min(1.32, distance * 0.13) * 4 * slide * (1 - slide);
        }
        probes[lead].pose(tip, axis, jack, MathUtils.lerp(a.parked, b.parked, slide));
      }
    };
  }

  // Only accepted state changes drive the hardware. The lesson, live
  // readings and hit targets never wait for a cosmetic animation to finish.
  function mechanicalTravel(before: Session, after: Session, busy: boolean) {
    const forward = after.index === before.index + 1;
    if (!forward && after.index !== before.index) return;
    const step = steps[before.index];
    const boardChanged = (forward && step?.after) || (!tripped(before) && tripped(after));
    const zeroing = forward && step?.kind === "null" && before.shorted;
    if (!boardChanged && !zeroing && before.mode === after.mode && busy === testing) return;
    const start = boardState(before),
      end = boardState(after);
    end.tripPressed = forward && step.kind === "action" && step.control === "trip";
    const from = instrumentState(before, testing),
      to = instrumentState(after, busy);
    const release = zeroing ? probeMotion(before, after) : undefined;
    const fitting = start.locked !== end.locked || start.tagged !== end.tagged || start.split !== end.split;
    const duration = zeroing ? 550 : fitting ? 420 : busy !== testing ? 155 : 225;
    let began: number | undefined;
    return (now: number) => {
      began ??= now;
      const t = MathUtils.clamp((now - began) / duration, 0, 1);
      if (boardChanged) board.update(end, start, t);
      if (!to.indicator && !from.indicator) kit.update(to, from, t);
      release?.(Math.max(0, (t - demoTiming.releaseTips) / (1 - demoTiming.releaseTips)));
      return t < 1;
    };
  }

  // Reconstruct the start and end of a cue independently of the live session.
  // A seek, replay or resize can therefore render any fraction directly.
  function prepareDemo(cue: DemoCue) {
    const { before, after, target, command } = cue;
    const { testStart, testResult, releaseTips, linkReached } = demoTiming;
    const start = boardState(before),
      end = boardState(after);
    end.tripPressed = command?.type === "operate" && command.id === "trip";
    const previous = instrumentState(before),
      next = instrumentState(after);
    const measuring = instrumentState(before, true);
    const link =
      command?.type === "link" && command.from ? { start: contact(command.from), end: contact(command.point) } : null;
    const moveProbes = probeMotion(before, after);
    const ringOpen = start.split || end.split;
    const labelY = start.bypass || end.bypass ? -2.18 : -0.84;
    const outlines: Partial<Record<DemoCue["target"], [number, number]>> = {
      schedule: [2.36, 0.97],
      panel: [4.88, 1.1],
      ring: ringOpen ? [1.3, 1.3] : [4.4, 1.08],
      test: [3.86, 1.78],
      null: [2.65, 1.68],
      main: [2.32, 1.11],
      lock: [1.5, 1.58],
      kit: [2.53, 1.09]
    };
    const radius = Math.max(1.1, (radii[target] ?? 0.36) / 0.3);
    const [sx, sy] = outlines[target] ?? [radius, radius];

    function lever(id: "main" | "rcbo", t: number) {
      const point = world(board.group, board.controls[id]);
      const travel = end.tripPressed ? MathUtils.smoothstep(t, 0.38, 0.66) : MathUtils.smoothstep(t, 0.18, 0.76);
      point.y += 0.431 * MathUtils.lerp(+start[id], +end[id], travel) - 0.221;
      return point;
    }

    function aim(t: number) {
      if (target in board.points || target in kit.points) return contact(target as Terminal);
      if (target in kit.controls) return world(kit.group, kit.controls[target]);
      if (target === "main" || target === "rcbo") return lever(target, t);
      if (target in board.controls) return world(board.group, board.controls[target]);
      const indicator = t < 0.5 ? previous.indicator : next.indicator;
      switch (target) {
        case "red":
        case "black":
          return probes[target].grip.position.clone().lerp(probes[target].tail, 0.56);
        case "tips":
          return world(kit.group, [0, 2.74, 1.93]);
        case "display":
          return world(kit.group, kit.readout.centre);
        case "kit":
          return world(kit.group, indicator ? [-2.03, 1.42, 1.04] : [-0.55, 1.43, 1.03]);
        case "ring":
          return world(board.group, [0, ringOpen ? -1.61 : labelY, 0.79]);
        case "panel":
          return world(board.group, [-0.1, 2.38, 0.81]);
        case "schedule":
          return world(board.group, [-3.63, 2.84, 0.68]);
        default:
          return world(board.group, [-1.56, 1.72, 0.68]);
      }
    }

    return (t: number) => {
      const transition = link
        ? MathUtils.clamp((t - linkReached) / (1 - linkReached), 0, 1)
        : command?.type === "test"
          ? MathUtils.clamp((t - 0.48) / 0.4, 0, 1)
          : t;
      board.update(end, start, transition);
      if (command?.type === "test") {
        if (t < testStart) kit.update(previous);
        else if (t < testResult) kit.update(measuring, previous, Math.min(1, (t - testStart) / 0.22));
        else kit.update(next, measuring, (t - testResult) / (1 - testResult));
      } else if (command?.type === "place" || command?.type === "short" || command?.type === "park") {
        kit.update(demoFrame(cue, t).state === before ? previous : next);
      } else kit.update(next, previous, t);

      // Withdraw along the probe axis, swing clear of the panel, then seat
      // the tip. During NULL keep the tips touching until compensation ends.
      const f = command?.type === "null" ? Math.max(0, (t - releaseTips) / (1 - releaseTips)) : t;
      moveProbes(f);
      patch.visible = false;
      if (link && t <= linkReached) {
        const extend = MathUtils.smoothstep(t, 0.06, linkReached);
        const plug = link.start.clone().lerp(link.end, extend);
        plug.z += 1.36 * extend * (1 - extend);
        stretchLink(link.start, plug);
      }

      // The fixed ring identifies the exact destination. A second ring expands
      // once during the motion, then vanishes for the explanation.
      const mark = aim(transition);
      kit.highlightReading(target === "display");
      guides[0].material.visible = target !== "display";
      guides[0].visible = true;
      guides[0].position.copy(mark);
      guides[0].scale.set(sx, sy, 1);
      const opening = start.rcbo && !end.rcbo && t > 0.35;
      guides[1].visible = Boolean(link || opening);
      if (guides[1].visible) {
        guides[1].position.copy(link?.start ?? lever("rcbo", transition));
        guides[1].scale.setScalar(opening ? 1.43 : 1.1);
      }
      hover.visible = target !== "display" && t < 1;
      hover.position.copy(mark);
      hover.scale.copy(guides[0].scale).multiplyScalar(1.1 + 0.65 * t);
      hover.material.opacity = 0.92 * (1 - t);
      draw();
      return screen(mark);
    };
  }

  function demonstrate(cue: DemoCue, fraction: number) {
    if (disposed) return { x: 0, y: 0 };
    if (!savedView) {
      mechanism = undefined;
      savedView = { view, zoom, azimuth, elevation, pan: pan.clone(), cursor: canvas.style.cursor };
      for (const id of pointers.keys()) if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
      pointers.clear();
      gesture = dragTip = undefined;
      canvas.style.cursor = "default";
      focus("all");
    }
    if (demo?.cue !== cue) demo = { cue, render: prepareDemo(cue), fraction: -1, mark: new Vector2() };
    const t = MathUtils.clamp(fraction, 0, 1);
    if (demo.fraction !== t) {
      demo.fraction = t;
      demo.mark = demo.render(t);
    }
    const { x, y } = demo.mark;
    if (cue.target !== "display") return { x, y };
    const { centre, width, height } = kit.readout;
    const corner = world(kit.group, centre).add(new Vector3(width / 2 + 0.14, height / 2 + 0.14, 0));
    const edge = screen(corner);
    return { x, y, clearanceX: Math.abs(edge.x - x) + 14, clearanceY: Math.abs(edge.y - y) + 14 };
  }

  function endDemo() {
    if (!savedView) return;
    ({ view, zoom, azimuth, elevation } = savedView);
    pan.copy(savedView.pan);
    canvas.style.cursor = savedView.cursor;
    savedView = demo = undefined;
    kit.highlightReading(false);
    guides[0].material.visible = true;
    hover.scale.setScalar(1);
    hover.material.opacity = 0.96;
    cameraPosition();
  }

  function resize() {
    if (disposed) return;
    mechanism = undefined;
    width = Math.max(canvas.clientWidth, 1);
    height = Math.max(canvas.clientHeight, 1);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    // Pick the layout that makes the equipment largest without clipping it.
    wide = visibleHeight(sideBySide) < visibleHeight(stacked);
    lighting.fit(wide);
    board.group.position.set(wide ? -5.09 : 0, wide ? 0 : 2.47, 0);
    kit.group.position.set(wide ? 5.09 : 0, wide ? -0.18 : -3.76, 0.03);
    board.group.updateMatrixWorld();
    kit.group.updateMatrixWorld();
    cameraPosition();
    if (demo) {
      demo.render = prepareDemo(demo.cue);
      demo.mark = demo.render(demo.fraction);
    } else sync();
  }
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();
  function screen(v: Vector3) {
    const p = v.clone().project(camera);
    return new Vector2(((p.x + 1) * width) / 2, ((1 - p.y) * height) / 2);
  }
  function xy(e: PointerEvent) {
    const rect = canvas.getBoundingClientRect();
    return new Vector2(e.clientX - rect.left, e.clientY - rect.top);
  }
  function onPlane(p: Vector2, plane: Plane) {
    ray.setFromCamera(new Vector2((p.x / width) * 2 - 1, 1 - (p.y / height) * 2), camera);
    return ray.ray.intersectPlane(plane, new Vector3());
  }
  function panCamera(from: Vector2, to: Vector2, scale = 1) {
    // Keep the point on the equipment under the fingers as their midpoint
    // moves. A fixed screen-to-world ratio drifts with aspect and camera tilt.
    const anchor = onPlane(from, panelPlane);
    if (scale !== 1) {
      zoom = MathUtils.clamp(zoom * scale, 0.72, 2.7);
      cameraPosition();
    }
    const end = onPlane(to, panelPlane);
    if (anchor && end) {
      pan.x = MathUtils.clamp(pan.x + anchor.x - end.x, -7, 7);
      pan.y = MathUtils.clamp(pan.y + anchor.y - end.y, -6, 6);
      cameraPosition();
    }
  }
  // Touch targets have a minimum screen size, but also follow each piece
  // of equipment as the camera zooms in. Resolve overlaps by nearest centre.
  const radii: Record<string, number> = {
    dial: 0.85,
    test: 0.99,
    null: 0.65,
    main: 0.56,
    rcbo: 0.39,
    P1: 0.57,
    P2: 0.57
  };
  function nearest<T extends string>(candidates: Map<T, Vector3>, p: Vector2, minimum: number) {
    let result: T | undefined;
    let best = Infinity;
    for (const [key, v] of candidates) {
      const origin = screen(v);
      const d = origin.distanceTo(p);
      const radius = radii[key] ?? 0.29;
      const pixels = origin.distanceTo(screen(v.clone().addScaledVector(up, radius)));
      if (d < best && d < Math.max(minimum, pixels)) {
        result = key;
        best = d;
      }
    }
    return result;
  }
  function probeAt(p: Vector2) {
    let best = 20,
      lead: Lead | undefined;
    for (const id of leads) {
      const probe = probes[id];
      const a = screen(probe.grip.position),
        delta = screen(probe.tail).sub(a);
      const t = MathUtils.clamp(p.clone().sub(a).dot(delta) / Math.max(1, delta.lengthSq()), 0, 1);
      const distance = p.distanceTo(a.addScaledVector(delta, t));
      if (distance < best) {
        best = distance;
        lead = id;
      }
    }
    return lead;
  }
  function hit(p: Vector2) {
    const point = nearest(points, p, 21);
    const control = nearest(controls, p, 26);
    const lead = probeAt(p);
    const d = point ? p.distanceTo(screen(points.get(point)!)) : Infinity;
    const c = control ? p.distanceTo(screen(controls.get(control)!)) : Infinity;
    if (control && c < d && (c < 12 || !lead)) return { control };
    if (point && (d < 12 || !lead)) {
      const attached = leads.find((id) => current[id] === point);
      return { point, lead: attached };
    }
    return { lead };
  }

  function dialMode(p: Vector2) {
    const centre = screen(controls.get("dial")!);
    const angle = (Math.atan2(p.x - centre.x, centre.y - p.y) * 180) / Math.PI;
    return modes[MathUtils.clamp(Math.round((angle + 125) / 50), 0, modes.length - 1)];
  }
  function down(e: PointerEvent) {
    if (demo || !current || e.button !== 0 || testing) return;
    if (mechanism) {
      mechanism = undefined;
      sync();
    }
    canvas.setPointerCapture(e.pointerId);
    const start = xy(e);
    pointers.set(e.pointerId, start);
    gesture = pointers.size === 1 ? { start, ...hit(start) } : undefined;
    if (!gesture) cancelDrag();
  }
  function move(e: PointerEvent) {
    if (demo || !current || testing) return;
    const p = xy(e),
      last = pointers.get(e.pointerId);
    if (!last) {
      const pick = hit(p);
      canvas.style.cursor = pick.lead ? "grab" : pick.point || pick.control ? "pointer" : "move";
      return;
    }
    pointers.set(e.pointerId, p);
    if (pointers.size > 1) {
      const other = [...pointers.values()].find((v) => v !== p)!;
      const scale = p.distanceTo(other) / Math.max(1, last.distanceTo(other));
      panCamera(last.clone().lerp(other, 0.5), p.clone().lerp(other, 0.5), scale);
      return;
    }
    if (!gesture || (!gesture.dragged && p.distanceTo(gesture.start) < 5)) return;
    gesture.dragged = true;
    if (gesture.lead || (gesture.point && steps[current.index]?.kind === "link")) {
      dragTip = onPlane(p, dragPlane) ?? undefined;
      const id = nearest(points, p, 24);
      hover.visible = !!id;
      if (id) hover.position.copy(points.get(id)!);
      if (gesture.lead) poseProbe(gesture.lead);
      else if (gesture.point && dragTip) stretchLink(points.get(gesture.point)!, id ? points.get(id)! : dragTip);
      draw();
    } else if (gesture.control === "dial" && !connected(current)) {
      showInstrument(dialMode(p));
      draw();
    } else {
      // A drag on the locked dial moves the camera. Releasing it must not
      // also change the range or clear an existing reading.
      gesture.control = undefined;
      if (zoom > 1.06 || e.shiftKey) panCamera(last, p);
      else {
        azimuth = MathUtils.clamp(azimuth - (p.x - last.x) * 0.006, -0.65, 0.65);
        elevation = MathUtils.clamp(elevation + (p.y - last.y) * 0.006, -0.43, 0.6);
        cameraPosition();
      }
    }
  }
  function cancelDrag() {
    dragTip = undefined;
    showInstrument();
    hover.visible = Boolean(current.pending);
    if (current.pending) hover.position.copy(points.get(current.pending)!);
    patch.visible = false;
    for (const lead of leads) poseProbe(lead);
    draw();
  }
  function release(e: PointerEvent) {
    if (demo || !pointers.delete(e.pointerId) || !gesture) return;
    const { lead, control, point, dragged } = gesture;
    const p = xy(e);
    gesture = undefined;
    cancelDrag();
    if (e.type !== "pointerup" || testing) return;
    if (steps[current.index]?.kind === "link" && point) {
      const end = dragged ? nearest(points, p, 24) : point;
      if (end) send({ type: "link", point: end, from: dragged ? point : undefined });
    } else if (dragged && lead) {
      const other = probes[lead === "red" ? "black" : "red"];
      if (current.index === mftStart && p.distanceTo(screen(other.grip.position)) < 27) send({ type: "short" });
      else send({ type: "place", lead, point: nearest(points, p, 24) ?? null });
    } else if (control === "dial") {
      const mode = dragged ? dialMode(p) : modes[(modes.indexOf(current.mode) + 1) % modes.length];
      send({ type: "mode", mode });
    } else if (dragged) return;
    else if (control === "test" || control === "null") send({ type: control });
    else if (control) send({ type: "operate", id: control });
    else if (!dragged && lead) send({ type: "select", lead });
    else if (!dragged && point) send({ type: "place", lead: current.selected, point });
  }
  function wheel(e: WheelEvent) {
    if (demo) return;
    e.preventDefault();
    zoom = MathUtils.clamp(zoom * Math.exp(-e.deltaY * 0.002), 0.72, 2.7);
    cameraPosition();
  }
  canvas.addEventListener("pointerdown", down);
  canvas.addEventListener("pointermove", move);
  canvas.addEventListener("pointerup", release);
  canvas.addEventListener("pointercancel", release);
  canvas.addEventListener("wheel", wheel, { passive: false });
  canvas.addEventListener("webglcontextrestored", draw);
  return {
    focus,
    demonstrate,
    update(s: Session, busy: boolean, guided: boolean, animate = false) {
      if (disposed) return;
      mechanism = animate && current && !demo ? mechanicalTravel(current, s, busy) : undefined;
      endDemo();
      // A second finger can change steps while a probe is still being dragged.
      if (current?.index !== s.index) {
        pointers.clear();
        gesture = undefined;
        dragTip = undefined;
      }
      current = s;
      testing = busy;
      hints = guided;
      sync();
    },
    dispose() {
      disposed = true;
      endDemo();
      observer.disconnect();
      cancelAnimationFrame(frame);
      canvas.removeEventListener("pointerdown", down);
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerup", release);
      canvas.removeEventListener("pointercancel", release);
      canvas.removeEventListener("wheel", wheel);
      canvas.removeEventListener("webglcontextrestored", draw);
      const materials = new Set<Material>();
      const maps = new Set<Texture>();
      scene.traverse((object) => {
        if (!(object instanceof Mesh)) return;
        object.geometry.dispose();
        materials.add(object.material);
        if (object.material.map) maps.add(object.material.map);
        if (object.material.normalMap) maps.add(object.material.normalMap);
      });
      for (const map of maps) map.dispose();
      for (const material of materials) material.dispose();
      lighting.dispose();
      renderer.dispose();
    }
  };
}
