import {
  CatmullRomCurve3,
  CylinderGeometry,
  DirectionalLight,
  Group,
  HemisphereLight,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PCFShadowMap,
  PerspectiveCamera,
  Plane,
  PlaneGeometry,
  Raycaster,
  RingGeometry,
  Scene,
  ShadowMaterial,
  TubeGeometry,
  Vector2,
  Vector3,
  WebGLRenderer
} from "three";
import { createBoard } from "./board";
import { createInstruments } from "./instruments";
import { available, connected, display, tripped, type Command, type Session } from "./engine";
import { boardAt, mftStart, modes, steps, type Lead, type Terminal } from "./lesson";
import { createParts, type Position } from "./parts";

const leads: Lead[] = ["black", "red"];
const up = new Vector3(0, 1, 0);
const side = (lead: Lead) => (lead === "red" ? 1 : -1);
const vec = (p: Position) => new Vector3(...p);

function probe(lead: Lead) {
  const ink = "#14191f";
  const colour = lead === "red" ? "#e32726" : "#303843";
  const parts = createParts().batch();
  // Local +Y runs from the exposed tip to the cable strain relief.
  function section(y: number, len: number, bottom: number, top: number, tint: string, metal = false) {
    parts.shape(new CylinderGeometry(top, bottom, len, 24).translate(0, y + len / 2, 0), tint, metal);
  }
  section(0, 0.115, 0.024, 0.034, "#dadbdb", true);
  section(0.115, 0.47, 0.046, 0.085, colour);
  section(0.585, 0.19, 0.085, 0.135, colour);
  section(0.775, 0.1, 0.233, 0.23, ink);
  section(0.875, 0.08, 0.22, 0.166, colour);
  section(0.955, 0.95, 0.154, 0.131, colour);
  for (let i = 0; i < 6; i++) section(1.13 + i * 0.109, 0.048, 0.16, 0.16, ink);
  section(1.905, 0.12, 0.13, 0.083, ink);
  section(2.025, 0.26, 0.081, 0.06, colour);
  const grip = parts.finish();
  const cable = new Mesh(
    new TubeGeometry(undefined, 2),
    new MeshStandardMaterial({
      color: lead === "red" ? "#dc1e21" : "#141920",
      roughness: 0.46
    })
  );
  cable.castShadow = true;
  const tail = new Vector3();
  function pose(tip: Vector3, axis: Vector3, jack: Vector3) {
    grip.position.copy(tip);
    grip.quaternion.setFromUnitVectors(up, axis.normalize());
    tail.copy(tip).addScaledVector(axis, 2.285);
    const sag = Math.min(1.35, 0.3 + tail.distanceTo(jack) * 0.16);
    const parked = axis.y < -0.95;
    // Parked cables run around the case instead of crossing the proving ports.
    const curve = new CatmullRomCurve3([
      jack,
      jack.clone().add(new Vector3(side(lead) * 0.12, 0.3, 0.48)),
      jack.clone().add(new Vector3(side(lead) * 0.94, 0.6, 0.92)),
      ...(parked
        ? [
            new Vector3(tail.x - side(lead) * 0.12, jack.y + 0.98, 1.85),
            new Vector3(tail.x + side(lead) * 0.49, jack.y - 0.47, 1.35),
            tail.clone().add(new Vector3(side(lead) * 0.4, -0.46, 0.22))
          ]
        : [
            jack
              .clone()
              .lerp(tail, 0.58)
              .add(new Vector3(side(lead) * 0.74, -sag, 0.36))
          ]),
      tail.clone().addScaledVector(axis, 0.42),
      tail
    ]);
    cable.geometry.dispose();
    cable.geometry = new TubeGeometry(curve, 42, 0.048, 10);
  }
  return { grip, cable, tail, pose };
}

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
  renderer.shadowMap.type = PCFShadowMap;
  const scene = new Scene();
  const camera = new PerspectiveCamera(29, 1, 0.1, 120);
  const board = createBoard();
  const kit = createInstruments();
  const probes = { red: probe("red"), black: probe("black") };
  const guides = [halo("#74ffb7"), halo("#74ffb7")];
  const hover = halo("#ffce5c");
  const patch = new Mesh(new TubeGeometry(undefined, 2), new MeshStandardMaterial({ color: "#ffb12b" }));
  patch.visible = false;
  scene.add(patch);
  const lamp = new DirectionalLight(0xfff6ea, 2.18);
  lamp.position.set(-6, 8, 16);
  lamp.castShadow = true;
  lamp.shadow.mapSize.set(1024, 1024);
  Object.assign(lamp.shadow.camera, { left: -12, right: 12, top: 10, bottom: -10, near: 1, far: 45 });
  lamp.shadow.camera.updateProjectionMatrix();
  lamp.shadow.normalBias = 0.016;
  lamp.shadow.bias = -0.00025;
  lamp.shadow.radius = 3;
  const rim = new DirectionalLight(0xd2e6ff, 0.72);
  rim.position.set(7, 2, 4);
  const floor = new Mesh(new PlaneGeometry(50, 50), new ShadowMaterial({ opacity: 0.36 }));
  floor.position.z = -0.25;
  floor.receiveShadow = true;
  scene.add(board.group, kit.group, lamp, rim, new HemisphereLight(0xf4f8ff, 0xd8e2ef, 1.55), floor, ...guides, hover);
  for (const lead of leads) scene.add(probes[lead].grip, probes[lead].cable);

  let width = 1,
    height = 1,
    wide = false,
    view: View = "all",
    zoom = 1,
    azimuth = 0.075,
    elevation = 0.115;
  let current: Session,
    testing = false,
    hints = true;
  let frame = 0;
  const pointers = new Map<number, Vector2>();
  const points = new Map<Terminal, Vector3>();
  const controls = new Map<string, Vector3>();
  const pan = new Vector3();
  type Drag = { start: Vector2; lead?: Lead; control?: string; point?: Terminal; dragged?: boolean };
  let gesture: Drag | undefined;
  let dragTip: Vector3 | undefined;
  const world = (group: Group, p: Position) => group.localToWorld(vec(p));
  const plane = new Plane(new Vector3(0, 0, 1), -1.65);
  const ray = new Raycaster();

  // Draw only on change. The trainer can stay open between tests without
  // a continuous WebGL animation loop or a second copy of the scene.
  function draw() {
    if (!frame)
      frame = requestAnimationFrame(() => {
        frame = 0;
        renderer.render(scene, camera);
      });
  }

  function cameraPosition() {
    let span = wide ? [20.5, 8.65] : [11.05, 12.55];
    const target = new Vector3(0, 0, 0.65);
    if (view !== "all") {
      const tester = view === "tester";
      target.copy(tester ? kit.group.position : board.group.position);
      target.z += 0.6;
      span = tester ? [10.2, 5.85] : [10.75, 7.65];
    }
    const distance =
      Math.max(span[1], span[0] / camera.aspect) / (2 * Math.tan(MathUtils.degToRad(camera.fov / 2)) * zoom);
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
    view = next;
    azimuth = next === "all" ? 0.075 : 0;
    elevation = next === "all" ? 0.115 : 0;
    zoom = 1;
    pan.set(0, 0, 0);
    cameraPosition();
  }

  function showInstrument(mode = current.mode) {
    kit.update({
      indicator: current.index < mftStart,
      mode,
      testing,
      display: testing || mode !== current.mode ? "" : display(current),
      nulled: current.index > mftStart
    });
  }

  function sync() {
    if (!current) return;
    const step = steps[current.index];
    const state = boardAt(current.index);
    if (tripped(current)) state.rcbo = false;
    board.update(state);
    const indicator = current.index < mftStart;
    showInstrument();
    points.clear();
    controls.clear();
    for (const id of available(current)) {
      const unit = id.startsWith("P") ? kit : board;
      points.set(id, world(unit.group, unit.points[id]));
    }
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

  function poseProbe(lead: Lead) {
    const id = current[lead];
    const dir = side(lead);
    let tip = world(kit.group, [dir * 4.39, 1, 0.82]);
    const axis = new Vector3(dir * 0.045, -1, 0.05);
    if (current.shorted) {
      tip = world(kit.group, [0, 2.74, 1.93]);
      axis.set(dir * 0.95, 0.14, 0.2);
    } else if (id) {
      tip = points.get(id)!.clone();
      axis.set(dir * 0.34, -0.47, 0.89);
    }
    if (dragTip && gesture?.lead === lead) {
      tip = dragTip;
      axis.set(dir * 0.35, -0.62, 0.83);
    }
    probes[lead].pose(tip, axis, world(kit.group, kit.anchors[lead]));
  }

  function resize() {
    width = Math.max(canvas.clientWidth, 1);
    height = Math.max(canvas.clientHeight, 1);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    wide = camera.aspect > 1.38;
    board.group.position.set(wide ? -4.85 : 0, wide ? 0 : 2.47, 0);
    kit.group.position.set(wide ? 5.33 : 0, wide ? -0.18 : -3.76, 0.03);
    board.group.updateMatrixWorld();
    kit.group.updateMatrixWorld();
    cameraPosition();
    sync();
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
    if (!current || e.button !== 0 || testing) return;
    canvas.setPointerCapture(e.pointerId);
    const start = xy(e);
    pointers.set(e.pointerId, start);
    gesture = pointers.size === 1 ? { start, ...hit(start) } : undefined;
    if (!gesture) cancelDrag();
  }
  function move(e: PointerEvent) {
    if (!current || testing) return;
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
      zoom = MathUtils.clamp((zoom * p.distanceTo(other)) / Math.max(1, last.distanceTo(other)), 0.72, 2.7);
      pan.x = MathUtils.clamp(pan.x - ((p.x - last.x) * 5) / width / zoom, -6, 6);
      pan.y = MathUtils.clamp(pan.y + ((p.y - last.y) * 5) / height / zoom, -5, 5);
      cameraPosition();
      return;
    }
    if (!gesture || (!gesture.dragged && p.distanceTo(gesture.start) < 5)) return;
    gesture.dragged = true;
    if (gesture.lead || (gesture.point && steps[current.index]?.kind === "link")) {
      ray.setFromCamera(new Vector2((p.x / width) * 2 - 1, 1 - (p.y / height) * 2), camera);
      dragTip = ray.ray.intersectPlane(plane, new Vector3()) ?? undefined;
      const id = nearest(points, p, 24);
      hover.visible = !!id;
      if (id) hover.position.copy(points.get(id)!);
      if (gesture.lead) poseProbe(gesture.lead);
      else if (gesture.point && dragTip) {
        const a = points.get(gesture.point)!;
        const end = id ? points.get(id)! : dragTip;
        patch.visible = a.distanceTo(end) > 0.1;
        if (patch.visible) {
          const centre = a.clone().lerp(end, 0.5);
          centre.z = Math.max(centre.z + 0.4, 1.49);
          patch.geometry.dispose();
          patch.geometry = new TubeGeometry(new CatmullRomCurve3([a, centre, end]), 18, 0.055, 10);
        }
      }
      draw();
    } else if (gesture.control === "dial" && !connected(current)) {
      showInstrument(dialMode(p));
      draw();
    } else {
      if (zoom > 1.06 || e.shiftKey) {
        pan.x = MathUtils.clamp(pan.x - ((p.x - last.x) * 11) / width / zoom, -7, 7);
        pan.y = MathUtils.clamp(pan.y + ((p.y - last.y) * 11) / height / zoom, -6, 6);
      } else {
        azimuth = MathUtils.clamp(azimuth - (p.x - last.x) * 0.006, -0.65, 0.65);
        elevation = MathUtils.clamp(elevation + (p.y - last.y) * 0.006, -0.43, 0.6);
      }
      cameraPosition();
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
    if (!pointers.delete(e.pointerId) || !gesture) return;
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
    update(s: Session, busy: boolean, guided: boolean) {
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
      observer.disconnect();
      cancelAnimationFrame(frame);
      canvas.removeEventListener("pointerdown", down);
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerup", release);
      canvas.removeEventListener("pointercancel", release);
      canvas.removeEventListener("wheel", wheel);
      canvas.removeEventListener("webglcontextrestored", draw);
      scene.traverse((object) => {
        if (!(object instanceof Mesh)) return;
        object.geometry.dispose();
        object.material.map?.dispose();
        object.material.dispose();
      });
      lamp.shadow.dispose();
      renderer.dispose();
    }
  };
}
