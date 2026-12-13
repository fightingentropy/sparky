import {
  BoxGeometry,
  CanvasTexture,
  CatmullRomCurve3,
  CylinderGeometry,
  ExtrudeGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Path,
  PlaneGeometry,
  Shape,
  TubeGeometry,
  Vector3
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { type createParts, type Position } from "./parts";

export type Batch = ReturnType<ReturnType<typeof createParts>["batch"]>;
export const white = "#f4f4f0";
export const shell = "#d4d9dc";
export const ink = "#18232c";
export const rubber = "#34414d";
export const steel = "#adb9c4";
export const red = "#dd2c22";
export const yellow = "#ffbc1f";
export const blue = "#0d6dc3";
export const green = "#129455";
export const socketX = 3.21;
const brass = "#e3ba6b";

// Stamped sheet, moulding or machined face. The depth includes the rolled
// edges so the next component can sit flush on the front of the solid.
export function solid(profile: Shape, depth: number, bevel: number) {
  return new ExtrudeGeometry(profile, {
    depth: depth - 2 * bevel,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: 5
  }).translate(0, 0, bevel);
}

export function polygon(vertices: [number, number][]) {
  const profile = new Shape();
  profile.moveTo(...vertices[0]);
  for (const p of vertices.slice(1)) profile.lineTo(...p);
  profile.closePath();
  return profile;
}

export function screw(b: Batch, x: number, y: number, z: number, radius = 0.07) {
  b.disc(x, y, z, radius * 1.19, 0.012, "#626b72", "steel", 20);
  b.disc(x, y, z + 0.008, radius, 0.012, ink, "steel", 20);
  // A real, recessed slot through both edges of the head.
  const cheek = new Shape();
  cheek.absarc(0, 0, radius * 0.94, 0.126, Math.PI - 0.126, false);
  cheek.closePath();
  const angle = Math.sin(x * 14 + y * 9) * 1.48;
  const half = solid(cheek, 0.017, 0.003);
  for (const rotation of [angle, angle + Math.PI]) {
    b.shape(
      half
        .clone()
        .rotateZ(rotation)
        .translate(x, y, z + 0.013),
      "#e1e4e8",
      "steel"
    );
  }
}

function collar(
  b: Batch,
  x: number,
  y: number,
  z: number,
  radius: number,
  height: number,
  horizontal = false,
  sides = 20,
  colour = steel
) {
  const shape = new CylinderGeometry(radius, radius, height, sides);
  if (horizontal) shape.rotateZ(Math.PI / 2);
  b.shape(shape.translate(x, y, z), colour, "steel");
}

// Divide one continuous cable jacket into longitudinal strips. Both colours
// share exactly the same circular cross section, including through the bends.
function sleeved(b: Batch, path: Position[], radius: number) {
  const curve = new CatmullRomCurve3(path.map((p) => new Vector3(...p)));
  const tube = new TubeGeometry(curve, path.length * 4, radius, 16);
  const faces = tube.index!;
  const strips: [number[], number[]] = [[], []];
  for (let i = 0; i < faces.count; i += 6) {
    const j = faces.getX(i);
    const stripe = Math.abs(tube.attributes.normal.getZ(j)) > 0.71 ? 1 : 0;
    for (let k = 0; k < 6; k++) strips[stripe].push(faces.getX(i + k));
  }
  b.shape(tube.clone().setIndex(strips[0]), "#00874a", "vinyl");
  b.shape(tube.setIndex(strips[1]), "#ffe42c", "vinyl");
}

// Transparent inspection windows sit over the insulated ring legs. Use a
// single translucent mesh, keeping all wiring in the opaque equipment batch.
export function cableWindows() {
  const geometry = mergeGeometries(
    [-0.94, 0.94].map((x) => new BoxGeometry(0.482, 0.6, 0.016).translate(x, -0.085, 0.259))
  );
  return new Mesh(
    geometry,
    new MeshStandardMaterial({
      color: "#bcd8e1",
      transparent: true,
      opacity: 0.18,
      roughness: 0.15,
      depthWrite: false
    })
  );
}

// Bake the narrow contact shadows into a transparent sheet just above the
// stippled enamel. Moving parts still cast their own shadows in the scene.
export function plateShading() {
  const canvas = document.createElement("canvas");
  canvas.width = 1000;
  canvas.height = 700;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#04080d";
  ctx.shadowColor = "#02070daa";
  ctx.shadowBlur = 19;
  ctx.shadowOffsetX = 2;
  ctx.shadowOffsetY = 6;
  function shade(x: number, y: number, w: number, h: number) {
    ctx.fillRect((5 + x - w / 2) * 100, (3.5 - y - h / 2) * 100, w * 100, h * 100);
  }
  shade(-1.56, 1.72, 5.89, 2.74);
  shade(0, -1.637, 3.15, 2.23);
  shade(2.251, 1.61, 1.3, 0.88);
  for (const s of [-1, 1]) shade(s * socketX, -1.62, 2.144, 2.087);
  ctx.shadowBlur = 9;
  ctx.shadowOffsetY = 3;
  shade(4.05, 1.68, 0.189, 2.707);
  shade(0, -3.09, 5.967, 0.139);
  for (const s of [-1, 1]) {
    shade(s * 0.94, -0.08, 0.468, 0.817);
    shade(s * 1.83, -1.62, 0.512, 0.134);
    shade(s * socketX, -2.821, 0.131, 0.362);
  }
  const map = new CanvasTexture(canvas);
  const material = new MeshBasicMaterial({ map, transparent: true, opacity: 0.68, depthWrite: false });
  return new Mesh(new PlaneGeometry(10, 7).translate(0, 0, 0.003), material);
}

function feed(b: Batch, x: number) {
  b.box(x, -0.08, 0.078, 0.542, 0.91, 0.129, ink, 0.014, "rubber");
  for (const dx of [-0.25, 0.25]) {
    b.box(x + dx, -0.08, 0.15, 0.045, 0.86, 0.238, steel, 0.009, "steel");
  }
  for (const dx of [-0.151, 0, 0.151]) {
    const cable: Position[] = [
      [x + dx, 0.301, 0.187],
      [x + dx, 0.1, 0.197],
      [x + dx - 0.015, -0.247, 0.191],
      [x + dx, -0.46, 0.185]
    ];
    if (dx === 0) sleeved(b, cable, 0.059);
    else b.tube(cable, 0.068, dx < 0 ? "#97502d" : "#0075ba", "vinyl");
  }
  for (const y of [-0.404, 0.238]) {
    b.box(x, y, 0.153, 0.612, 0.157, 0.291, steel, 0.023, "steel");
    b.box(x, y, 0.304, 0.541, 0.094, 0.015, "#727e86", 0, "steel");
    for (const side of [-1, 1]) screw(b, x + side * 0.191, y, 0.315, 0.041);
  }
}

export function chassis(b: Batch) {
  b.box(0, 0, -0.1125, 9.91, 6.91, 0.225, "#404c55", 0.055, "paint");
  for (const s of [-1, 1]) {
    // Aluminium channel edges, rubber extrusion and the pressed corner caps.
    b.box(0, 3.413 * s, -0.053, 9.955, 0.17, 0.313, steel, 0.029, "steel");
    b.box(4.914 * s, 0, -0.053, 0.17, 6.676, 0.313, steel, 0.029, "steel");
    b.box(0, 3.413 * s, 0.105, 9.58, 0.04, 0.014, ink, 0, "rubber");
    b.box(4.914 * s, 0, 0.105, 0.04, 6.588, 0.014, ink, 0, "rubber");
    for (const t of [-1, 1]) {
      const x = 4.679 * s,
        y = 3.147 * t;
      const edge = polygon([
        [0, 0],
        [0.514, 0],
        [0.514, 0.305],
        [0.311, 0.514],
        [0, 0.514]
      ]);
      const cap = solid(edge, 0.061, 0.019)
        .rotateY(s > 0 ? Math.PI : 0)
        .rotateX(t > 0 ? Math.PI : 0);
      b.shape(cap.translate(4.96 * s, 3.461 * t, s === t ? 0.116 : 0.177), rubber, "rubber");
      screw(b, x, y, 0.179, 0.092);
    }
    feed(b, 0.94 * s);
    collar(b, 1.838 * s, -1.62, 0.17, 0.128, 0.61, true);
    for (const x of [1.68, 2.049]) {
      collar(b, x * s, -1.62, 0.17, 0.167, 0.091, true, 6);
      collar(b, (x === 1.68 ? x + 0.074 : x - 0.074) * s, -1.62, 0.17, 0.147, 0.047, true);
    }
    collar(b, socketX * s, -2.73, 0.169, 0.171, 0.103, false, 6);
    collar(b, socketX * s, -2.811, 0.169, 0.146, 0.058);
  }
  // The conduit follows the ring from A to B below the test panel.
  b.tube(
    [
      [-socketX, -2.631, 0.169],
      [-socketX, -2.853, 0.169],
      [-3.136, -3.024, 0.169],
      [-2.97, -3.09, 0.169],
      [-2.44, -3.09, 0.169],
      [2.44, -3.09, 0.169],
      [2.97, -3.09, 0.169],
      [3.136, -3.024, 0.169],
      [socketX, -2.853, 0.169],
      [socketX, -2.631, 0.169]
    ],
    0.12,
    "#cbd2d8",
    "steel"
  );
  for (const x of [-2.229, 0, 2.229]) {
    b.box(x, -3.09, 0.029, 0.171, 0.467, 0.054, steel, 0.021, "steel");
    collar(b, x, -3.09, 0.169, 0.142, 0.172, true, 24, "#939da5");
    for (const y of [-2.91, -3.27]) screw(b, x, y, 0.059, 0.046);
  }
  b.box(-2.94, -0.091, 0.034, 2.734, 0.433, 0.054, "#bac6ca", 0.026, "steel");
  b.label(-3.537, -0.091, 0.064, 0.966, 0.249, "SPARKY", ink);
  b.label(-2.399, -0.171, 0.064, 1.104, 0.119, "TRAINING RIG   /   01", ink);
  for (let i = 0; i < 31; i++) {
    b.box(-2.892 + i * 0.033, -0.004, 0.063, 0.01 + ((i * 7) % 9) * 0.0022, 0.103, 0.003, ink);
  }
  for (const x of [-4.161, -1.715]) screw(b, x, -0.091, 0.062, 0.045);
}

function outletPlate(b: Batch, x: number, id: string) {
  b.box(x, -1.62, 0.194, 2.183, 2.16, 0.384, "#c7cbce", 0.076, "paint");
  b.box(x, -1.62, 0.381, 2.21, 2.18, 0.051, "#444e57", 0.022, "rubber");
  const profile = new Shape();
  profile.moveTo(-1, -1.082);
  profile.lineTo(1, -1.082);
  profile.quadraticCurveTo(1.104, -1.082, 1.104, -0.978);
  profile.lineTo(1.104, 0.978);
  profile.quadraticCurveTo(1.104, 1.082, 1, 1.082);
  profile.lineTo(-1, 1.082);
  profile.quadraticCurveTo(-1.104, 1.082, -1.104, 0.978);
  profile.lineTo(-1.104, -0.978);
  profile.quadraticCurveTo(-1.104, -1.082, -1, -1.082);
  // British socket apertures, behind the fitted three-pin test adaptor.
  for (const [dx, dy, w, h] of [
    [0, 0.169, 0.184, 0.279],
    [-0.296, -0.428, 0.24, 0.168],
    [0.296, -0.428, 0.24, 0.168]
  ]) {
    const opening = new Path();
    opening.moveTo(dx - w / 2, dy - h / 2);
    opening.lineTo(dx - w / 2, dy + h / 2);
    opening.lineTo(dx + w / 2, dy + h / 2);
    opening.lineTo(dx + w / 2, dy - h / 2);
    opening.closePath();
    profile.holes.push(opening);
    b.box(x + dx, -1.62 + dy, 0.531, w - 0.108, h - 0.108, 0.173, ink, 0.012, "rubber");
  }
  b.shape(solid(profile, 0.185, 0.042).translate(x, -1.62, 0.392), white);
  for (const side of [-1, 1]) {
    b.disc(x + side * 0.831, -1.62, 0.577, 0.128, 0.011, "#ced1d2");
    screw(b, x + side * 0.831, -1.62, 0.585, 0.083);
  }
  b.label(x - 0.724, -0.913, 0.582, 0.491, 0.438, id, white, "#154977");
  b.label(x - 0.027, -0.837, 0.582, 0.768, 0.259, "13 A", ink);
  b.label(x - 0.027, -1.065, 0.582, 0.768, 0.154, "250 V ~", "#606568");
  b.box(x + 0.706, -0.918, 0.585, 0.555, 0.678, 0.071, shell, 0.034);
  b.box(x + 0.706, -0.918, 0.61, 0.49, 0.609, 0.084, ink, 0.027);
}

export function outlet(b: Batch, x: number, id: string) {
  outletPlate(b, x, id);
  // Tapered shoulders leave both mounting screws and the switch accessible.
  const body = polygon([
    [-0.307, 0.646],
    [0.307, 0.646],
    [0.702, 0.106],
    [0.702, -0.529],
    [0.609, -0.623],
    [-0.609, -0.623],
    [-0.702, -0.529],
    [-0.702, 0.106]
  ]);
  for (const [z, depth, scale, bevel, colour] of [
    [0.574, 0.217, 0.924, 0.036, ink],
    [0.764, 0.078, 1, 0.032, yellow],
    [0.831, 0.155, 0.982, 0.059, rubber]
  ] as const) {
    b.shape(solid(body, depth, bevel).scale(scale, scale, 1).translate(x, -1.924, z), colour);
  }
  for (const side of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      b.box(x + side * 0.748, -1.947 - i * 0.084, 0.87, 0.048, 0.046, 0.178, "#1b232a", 0.013, "rubber");
    }
  }
  // Moulded three-pin identifier on the front of the adaptor.
  b.box(x, -2.112, 0.989, 0.059, 0.133, 0.024, "#a0a6aa");
  for (const side of [-1, 1]) b.box(x + side * 0.085, -2.218, 0.989, 0.11, 0.056, 0.024, "#a0a6aa");
  b.label(x, -2.433, 0.992, 0.484, 0.096, "4 mm", shell);
}

export function bonding(b: Batch) {
  const pipe = (y: number, r: number, h: number, colour: string, finish: "brass" | "copper" | "steel", sides = 28) =>
    b.shape(new CylinderGeometry(r, r, h, sides).translate(4.05, y, 0.276), colour, finish);
  pipe(1.676, 0.177, 2.867, "#df8957", "copper", 40);
  for (const y of [0.436, 2.875]) {
    const sign = y < 1 ? -1 : 1;
    b.box(4.05, y, 0.062, 1.097, 0.225, 0.105, steel, 0.021, "steel");
    pipe(y, 0.215, 0.195, steel, "steel");
    for (const x of [3.629, 4.471]) screw(b, x, y, 0.116, 0.082);
    for (const dy of [-0.073, 0.073]) pipe(y + dy, 0.223, 0.016, "#dde1e4", "steel");
    pipe(y + sign * 0.161, 0.194, 0.095, "#b86d47", "copper");
    pipe(y + sign * 0.218, 0.211, 0.024, "#f3b282", "copper");
  }
  // Compression union, machined flats and a short run of visible thread.
  pipe(0.71, 0.206, 0.217, "#b68238", "brass");
  for (let j = 0; j < 4; j++) pipe(0.647 + j * 0.031, 0.22, 0.015, brass, "brass");
  pipe(0.841, 0.25, 0.169, brass, "brass", 6);
  pipe(0.588, 0.232, 0.081, brass, "brass", 6);
  b.box(4.05, 1.109, 0.468, 0.851, 0.224, 0.038, "#164873", 0.015, "vinyl");
  b.label(4.05, 1.109, 0.492, 0.776, 0.207, "WATER", white);

  // Adjustable band with a turned-back end, clamping screw and warning plate.
  pipe(1.644, 0.199, 0.333, "#d2d4cd", "steel");
  for (const y of [1.505, 1.784]) pipe(y, 0.206, 0.026, "#858e90", "steel");
  b.box(3.906, 1.631, 0.397, 0.863, 0.435, 0.198, brass, 0.029, "brass");
  b.box(3.61, 1.619, 0.372, 0.263, 0.484, 0.283, "#c5954f", 0.039, "brass");
  screw(b, 3.61, 1.624, 0.516, 0.093);
  b.box(4.361, 1.611, 0.36, 0.161, 0.269, 0.414, steel, 0.021, "steel");
  for (const y of [1.531, 1.61, 1.689]) b.box(4.361, y, 0.573, 0.064, 0.045, 0.013, ink);
  b.box(3.93, 1.968, 0.413, 0.211, 0.469, 0.051, "#b0b7bc", 0.009, "steel");
  b.box(4.006, 2.22, 0.491, 1.406, 0.558, 0.045, "#cfcfca", 0.017, "steel");
  b.box(4.006, 2.22, 0.524, 1.359, 0.513, 0.021, "#a0221f", 0.006, "paint");
  b.label(4.006, 2.326, 0.539, 1.299, 0.129, "SAFETY ELECTRICAL", white);
  b.label(4.006, 2.214, 0.539, 1.299, 0.128, "CONNECTION", white);
  b.label(4.006, 2.075, 0.539, 1.299, 0.169, "DO NOT REMOVE", white);

  // Main earthing terminal on a moulded stand-off with captured brass bolts.
  b.box(2.251, 1.611, 0.128, 1.372, 0.973, 0.231, ink, 0.044, "rubber");
  b.box(2.251, 1.611, 0.236, 1.317, 0.864, 0.103, rubber, 0.033);
  b.box(2.251, 1.61, 0.337, 1.264, 0.509, 0.157, "#e9bc6a", 0.025, "brass");
  for (const x of [1.813, 2.689]) {
    b.disc(x, 1.61, 0.433, 0.172, 0.048, "#a97a39", "brass");
    b.disc(x, 1.61, 0.472, 0.149, 0.059, brass, "brass", 6);
    screw(b, x, 1.61, 0.503, 0.096);
    b.shape(new CylinderGeometry(0.103, 0.081, 0.146, 12).translate(x, 1.324, 0.33), "#deab51", "brass");
    for (const y of [1.94, 1.282]) screw(b, x === 1.813 ? 1.665 : 2.837, y, 0.289, 0.04);
  }
  b.box(2.251, 2.417, 0.043, 1.268, 0.44, 0.079, "#e1e5e6", 0.024, "paint");
  b.label(2.251, 2.417, 0.088, 0.894, 0.356, "MET", ink);
  for (const x of [1.734, 2.769]) screw(b, x, 2.417, 0.083, 0.047);
  b.label(2.468, 2.898, 0.009, 1.712, 0.207, "MAIN EARTHING", white);

  // The incoming earth exits through a side gland. Both bonding tails have
  // insulated crimp collars and generous bends before their terminations.
  collar(b, 1.486, 0.93, 0.27, 0.143, 0.207, true, 6);
  sleeved(
    b,
    [
      [1.329, 0.93, 0.27],
      [1.585, 0.93, 0.27],
      [1.74, 1.003, 0.291],
      [1.813, 1.149, 0.322],
      [1.813, 1.319, 0.33]
    ],
    0.088
  );
  sleeved(
    b,
    [
      [2.689, 1.343, 0.33],
      [2.689, 0.845, 0.303],
      [2.941, 0.591, 0.253],
      [3.317, 0.591, 0.253],
      [3.568, 0.845, 0.299],
      [3.609, 1.131, 0.351],
      [3.609, 1.447, 0.365]
    ],
    0.077
  );
  for (const x of [1.813, 2.689]) collar(b, x, 1.231, 0.33, 0.098, 0.119);
  collar(b, 3.609, 1.361, 0.366, 0.106, 0.167);
  b.box(3.135, 0.588, 0.112, 0.125, 0.464, 0.189, shell, 0.024);
  collar(b, 3.135, 0.588, 0.25, 0.094, 0.127, true);
  screw(b, 3.135, 0.432, 0.209, 0.044);
}
