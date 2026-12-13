import {
  CatmullRomCurve3,
  LatheGeometry,
  MathUtils,
  Mesh,
  MeshStandardMaterial,
  TubeGeometry,
  Vector2,
  Vector3
} from "three";
import type { Lead } from "./lesson";
import { createParts, type Finish } from "./parts";

const up = new Vector3(0, 1, 0);
export const side = (lead: Lead) => (lead === "red" ? 1 : -1);

// Keep the tube's topology and GPU buffers while the cable flexes. Only its
// centreline, vertex positions and normals change during a drag or a replay.
export function cableMesh(colour: string, segments: number, radius: number) {
  const geometry = new TubeGeometry(undefined, segments, radius, 10);
  const mesh = new Mesh(geometry, new MeshStandardMaterial({ color: colour, roughness: 0.38 }));
  mesh.castShadow = mesh.receiveShadow = true;
  const { position, normal } = geometry.attributes;
  const section = Array.from({ length: 11 }, (_, i) => [-Math.cos((i * Math.PI) / 5), Math.sin((i * Math.PI) / 5)]);
  const centre = new Vector3(),
    n = new Vector3();
  function bend(path: Vector3[]) {
    const curve = new CatmullRomCurve3(path);
    const frames = curve.computeFrenetFrames(segments, false);
    let vertex = 0;
    for (let i = 0; i <= segments; i++) {
      curve.getPointAt(i / segments, centre);
      for (const [x, y] of section) {
        n.copy(frames.normals[i]).multiplyScalar(x).addScaledVector(frames.binormals[i], y);
        normal.setXYZ(vertex, n.x, n.y, n.z);
        n.multiplyScalar(radius).add(centre);
        position.setXYZ(vertex++, n.x, n.y, n.z);
      }
    }
    normal.needsUpdate = position.needsUpdate = true;
    geometry.boundingSphere = null;
  }
  return { mesh, bend };
}

// All dimensions are measured from the working end. Turning the complete
// profile keeps the finger guard and the flexible boot rounded in side views.
function handle(lead: Lead) {
  const parts = createParts();
  const body = parts.batch();
  const rubber = "#202630";
  const colour = lead === "red" ? "#ec3028" : "#38414b";
  const accent = lead === "red" ? "#ad171a" : "#121920";
  function turn(batch: typeof body, profile: number[][], tint: string, finish: Finish) {
    batch.shape(
      new LatheGeometry(
        profile.map(([y, r]) => new Vector2(r, y)),
        24
      ),
      tint,
      finish
    );
  }
  turn(
    body,
    [
      [0, 0],
      [0.008, 0.018],
      [0.039, 0.034],
      [0.085, 0.034]
    ],
    "#e9edf1",
    "steel"
  );
  turn(
    body,
    [
      [0.075, 0.031],
      [0.079, 0.052],
      [0.12, 0.06],
      [0.47, 0.073],
      [0.6, 0.096],
      [0.69, 0.132],
      [0.78, 0.14]
    ],
    colour,
    "vinyl"
  );
  turn(
    body,
    [
      [0.6, 0.096],
      [0.614, 0.104],
      [0.635, 0.107]
    ],
    accent,
    "rubber"
  );
  turn(
    body,
    [
      [0.748, 0.134],
      [0.766, 0.209],
      [0.782, 0.25],
      [0.805, 0.261],
      [0.858, 0.261],
      [0.872, 0.254],
      [0.9, 0.209],
      [0.946, 0.172],
      [1.14, 0.148],
      [1.55, 0.145],
      [1.79, 0.155],
      [1.88, 0.15],
      [1.953, 0.11],
      [1.975, 0.078]
    ],
    colour,
    "plastic"
  );
  turn(
    body,
    [
      [0.799, 0.255],
      [0.806, 0.268],
      [0.847, 0.268],
      [0.854, 0.26]
    ],
    rubber,
    "rubber"
  );
  turn(
    body,
    [
      [1.055, 0.157],
      [1.09, 0.161],
      [1.2, 0.156],
      [1.54, 0.153],
      [1.737, 0.16],
      [1.764, 0.151]
    ],
    accent,
    "rubber"
  );
  for (let i = 0; i < 7; i++) {
    const y = 1.066 + i * 0.102;
    turn(
      body,
      [
        [y, 0.152],
        [y + 0.012, 0.164],
        [y + 0.023, 0.171],
        [y + 0.053, 0.17],
        [y + 0.07, 0.152]
      ],
      rubber,
      "rubber"
    );
  }
  turn(
    body,
    [
      [1.819, 0.152],
      [1.835, 0.156],
      [1.86, 0.153],
      [1.878, 0.15]
    ],
    accent,
    "vinyl"
  );
  const boot = [
    [1.94, 0.115],
    [1.964, 0.11]
  ];
  for (let i = 0; i < 5; i++) {
    const y = 1.97 + i * 0.057,
      r = 0.1 - i * 0.007;
    boot.push([y, r], [y + 0.027, r], [y + 0.04, r - 0.016], [y + 0.055, r - 0.016]);
  }
  turn(body, [...boot, [2.27, 0.062], [2.285, 0.059], [2.285, 0.045]], colour, "rubber");
  const connector = parts.batch();
  turn(
    connector,
    [
      [-0.02, 0.067],
      [0.017, 0.087],
      [0.065, 0.087],
      [0.08, 0.074],
      [0.134, 0.074],
      [0.149, 0.065],
      [0.21, 0.065],
      [0.238, 0.053],
      [0.238, 0.043]
    ],
    colour,
    "rubber"
  );
  return { grip: body.finish(), plug: connector.finish() };
}

export function probe(lead: Lead, kit: Vector3) {
  const { grip, plug } = handle(lead);
  const { mesh: cable, bend } = cableMesh(lead === "red" ? "#e21b23" : "#1c232c", 72, 0.049);
  grip.name = `${lead}-probe`;
  cable.name = `${lead}-cable`;
  const tail = new Vector3(),
    lastJack = new Vector3(),
    lastAxis = new Vector3();
  const dir = side(lead);
  const plugAxis = new Vector3(dir * 0.07, 0.24, 1).normalize();
  plug.quaternion.setFromUnitVectors(up, plugAxis);
  let lastParked = -1;
  function pose(tip: Vector3, axis: Vector3, jack: Vector3, parked: number) {
    if (grip.position.equals(tip) && lastAxis.equals(axis) && lastJack.equals(jack) && lastParked === parked) return;
    lastAxis.copy(axis);
    lastJack.copy(jack);
    lastParked = parked;
    grip.position.copy(tip);
    plug.position.copy(jack);
    const direction = axis.clone().normalize();
    grip.quaternion.setFromUnitVectors(up, direction);
    tail.copy(tip).addScaledVector(direction, 2.285);

    // Follow both strain reliefs. Slack drops away below the chord as the
    // ends move closer together. Keep the bight above the raised dial and
    // terminals, then fold it into the outside channel when the tip returns.
    const reach = MathUtils.smoothstep(tail.distanceTo(jack), 2, 12);
    const sag = MathUtils.lerp(1.55, 0.46, reach);
    const across = MathUtils.smoothstep(kit.x - tip.x, 4.6, 6.2);
    const nearCase = (1 - MathUtils.smoothstep(Math.abs(tip.y - kit.y), 1, 2.6)) * (1 - across);
    const exit = jack.clone().add(new Vector3(MathUtils.lerp(dir * 0.47, -0.41, across), 0.68, 0.69));
    const relief = tail.clone().addScaledVector(direction, 0.31);
    const fromCase = (x: number, y: number, z: number) => new Vector3(kit.x + x, kit.y + y, z);
    const loop = (f: number, spread: number, drop: number) => {
      const p = exit.clone().lerp(relief, f);
      p.x += dir * spread * (1 - 0.52 * reach);
      p.y = Math.max(p.y - sag * drop, kit.y + 2.15 + 0.19 * spread);
      p.z += 0.24 * Math.sin(f * Math.PI);
      return p;
    };
    const guide = [
      loop(0.14, 1, 0.11),
      loop(0.38, 1.25, 0.72),
      loop(0.66, 0.88, 1),
      loop(0.9, 0.45, 0.55),
      relief.clone().addScaledVector(direction, 0.26)
    ];
    // Route over the upper edge before falling towards a side-by-side
    // board. The short lead to the proving unit wraps below the display.
    if (across) {
      const shoulder = fromCase(-4.44, 2.01 + dir * 0.35, 1.94 + dir * 0.19);
      guide[0].lerp(
        exit
          .clone()
          .lerp(shoulder, 0.56)
          .add(new Vector3(0, 0.34, 0.19)),
        across
      );
      guide[1].lerp(shoulder, across);
      guide[2].lerp(
        shoulder
          .clone()
          .lerp(relief, 0.4)
          .add(new Vector3(-0.16, -sag, 0.35)),
        across
      );
      guide[3].lerp(
        shoulder
          .clone()
          .lerp(relief, 0.81)
          .add(new Vector3(-0.03, -sag, 0.28)),
        across
      );
    }
    if (nearCase) {
      guide[0].lerp(fromCase(dir * 3.45, 1.84, 1.68), nearCase);
      guide[1].lerp(fromCase(dir * 3.92, 0.35, 1.51), nearCase);
      guide[2].lerp(fromCase(dir * 3.68, -1.65, 1.76), nearCase);
      guide[3].lerp(fromCase(MathUtils.lerp(dir * 3.68, tail.x - kit.x, 0.66), -2.11 + dir * 0.21, 2.08), nearCase);
    }
    if (parked) {
      const edge = (x: number, y: number, z: number) => new Vector3(tail.x + dir * x, y, z);
      guide[0].lerp(edge(-0.53, jack.y + 0.81, 1.58), parked);
      guide[1].lerp(edge(0.34, jack.y + 0.29, 1.08), parked);
      guide[2].lerp(edge(0.48, tail.y + 0.46, 0.39), parked);
      guide[3].lerp(edge(0.4, tail.y - 0.44, 0.57), parked);
      guide[4].lerp(edge(0.19, tail.y - 0.61, 0.79), parked);
    }
    bend([jack, jack.clone().addScaledVector(plugAxis, 0.26), exit, ...guide, relief, tail]);
  }
  return { grip, cable, plug, tail, pose };
}
