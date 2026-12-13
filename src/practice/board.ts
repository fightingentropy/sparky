import { BoxGeometry, CylinderGeometry, Group, LatheGeometry, MathUtils, Path, TorusGeometry, Vector2 } from "three";
import { createParts, type Position } from "./parts";
import {
  bonding,
  chassis,
  plateShading,
  cableWindows,
  outlet,
  polygon,
  solid,
  screw,
  socketX,
  white,
  shell,
  ink,
  rubber,
  red,
  yellow,
  blue,
  green,
  steel,
  type Batch
} from "./boardHardware";

export type BoardState = {
  main: boolean;
  rcbo: boolean;
  // Demo only. A timed trip opens the same lever without touching T.
  tripPressed?: boolean;
  locked: boolean;
  tagged: boolean;
  a: boolean;
  b: boolean;
  split: boolean;
  link: "none" | "ln" | "le";
  halfLink?: boolean;
  bypass: boolean;
  source: boolean;
};

const colours = { L: "#ad5126", N: blue, E: green };
const poles = ["L", "N", "E"] as const;

function hingeBar(b: Batch, x: number, y: number, z: number, length: number, finish: string) {
  b.shape(
    new CylinderGeometry(0.035, 0.035, length + 0.034, 16).rotateZ(Math.PI / 2).translate(x, y, z),
    steel,
    "steel"
  );
  for (let i = -2; i <= 2; i++) {
    b.shape(
      new CylinderGeometry(0.064, 0.064, length / 5 - 0.015, 16)
        .rotateZ(Math.PI / 2)
        .translate(x + (i * length) / 5, y, z),
      i % 2 ? steel : finish,
      "steel"
    );
  }
}

function warningSymbol(b: Batch, x: number, y: number, z: number) {
  const outline = polygon([
    [0, 0.145],
    [-0.157, -0.112],
    [0.157, -0.112]
  ]);
  b.shape(solid(outline, 0.006, 0).translate(x, y, z), ink);
  b.shape(
    solid(outline, 0.006, 0)
      .scale(0.81, 0.81, 1)
      .translate(x, y, z + 0.006),
    yellow
  );
  const bolt = polygon([
    [0.032, 0.081],
    [-0.047, -0.014],
    [0.002, -0.006],
    [-0.019, -0.085],
    [0.049, 0.019],
    [0, 0.012]
  ]);
  b.shape(solid(bolt, 0.005, 0).translate(x, y, z + 0.012), ink);
}

function deviceMarkings(b: Batch) {
  // The two poles on the isolator are mechanically linked.
  for (const x of [-4.154, -3.986]) {
    for (const y of [2.172, 2.427]) {
      b.disc(x, y, 0.872, 0.027, 0.004, ink, false, 12);
      b.disc(x, y, 0.876, 0.014, 0.005, white, false, 12);
      b.box(x, y + (y > 2.3 ? 0.046 : -0.046), 0.872, 0.016, 0.068, 0.004, ink);
    }
    b.shape(new BoxGeometry(0.018, 0.209, 0.004).rotateZ(0.36).translate(x - 0.034, 2.289, 0.872), ink);
  }
  for (let i = 0; i < 4; i++) b.box(-4.178 + i * 0.045, 2.269, 0.872, 0.028, 0.012, 0.004, ink);
  b.label(-3.45, 2.357, 0.873, 0.877, 0.296, "100 A", ink);
  b.label(-3.45, 2.098, 0.873, 0.888, 0.184, "DOUBLE POLE", ink);
  b.label(-2.117, 2.304, 0.873, 0.464, 0.292, "B32", ink);
  b.label(-2.117, 2.074, 0.873, 0.426, 0.156, "6 kA", white, ink);
  b.label(-2.34, 0.944, 0.873, 0.886, 0.171, "30 mA  Type A", ink);
  b.label(-2.34, 0.796, 0.873, 0.873, 0.113, "RCBO  1P + N", rubber);
  b.label(-3.62, 0.902, 0.873, 1.23, 0.195, "ISOLATOR", ink);
  for (const [x, w, color] of [
    [-3.62, 1.357, red],
    [-2.34, 0.864, blue]
  ] as const) {
    b.box(x, 2.554, 0.868, w, 0.037, 0.008, color);
  }
}

function enclosure(b: Batch) {
  // Pressed steel can, joint line, returned faceplate and folded rain lip.
  b.box(-1.56, 1.72, 0.252, 5.927, 2.789, 0.501, shell, 0.046, "paint");
  b.box(-1.56, 1.72, 0.495, 5.927, 2.79, 0.055, "#6f797f", 0.019, "rubber");
  b.box(-1.56, 1.72, 0.579, 5.97, 2.84, 0.188, "#eff1f0", 0.041, "paint");
  b.box(-1.56, 3.096, 0.713, 5.932, 0.074, 0.184, shell, 0.025, "paint");
  b.box(-1.56, 3.041, 0.714, 5.81, 0.022, 0.133, "#71808b", 0, "steel");
  for (const x of [-3.875, -2.297]) hingeBar(b, x, 3.078, 0.824, 0.624, "#e1e6e9");
  for (const s of [-1, 1]) {
    // Paired knock-outs are visible from the oblique side views.
    for (const y of [1.567, 2.432]) {
      const x = -1.56 + s * 2.964;
      for (const r of [0.136, 0.185])
        b.shape(new TorusGeometry(r, 0.008, 6, 24).rotateY(Math.PI / 2).translate(x, y, 0.249), "#a9b1b7", "steel");
    }
    for (const x of [-3.979, -3.431, -2.883]) {
      b.shape(
        new TorusGeometry(0.156, 0.01, 6, 24).rotateX(Math.PI / 2).translate(x, 1.72 + s * 1.394, 0.237),
        "#9ca9b0",
        "steel"
      );
    }
  }
  for (const x of [-4.32, 1.2]) {
    screw(b, x, 2.83, 0.676);
    screw(b, x, 0.54, 0.676);
  }
  warningSymbol(b, -2.846, 2.823, 0.675);
  b.label(-3.63, 2.838, 0.679, 1.04, 0.279, "DB 01", white, ink);
  b.label(-2.173, 2.838, 0.679, 1.031, 0.209, "230 V~   50 Hz", ink);
  b.label(-0.15, 2.838, 0.679, 2.32, 0.216, "TEST TERMINALS", ink);
  b.box(-3.105, 1.669, 0.685, 2.62, 2.024, 0.061, "#b0bac0", 0.026, "paint");
  b.box(-3.105, 1.669, 0.694, 2.56, 1.96, 0.071, ink, 0.03, "rubber");
  b.box(-3.62, 1.67, 0.76, 1.438, 1.89, 0.216, "#eeefeb", 0.018);
  b.box(-2.34, 1.67, 0.76, 0.945, 1.89, 0.216, "#eeefeb", 0.018);
  b.box(-2.856, 1.67, 0.764, 0.074, 1.89, 0.2, "#a6adb4", 0.014);
  b.box(-3.048, 0.514, 0.678, 2.297, 0.302, 0.033, steel, 0.012, "steel");
  b.label(-3.611, 0.517, 0.697, 1.094, 0.252, "MAIN", white, "#bd211b");
  b.label(-2.505, 0.517, 0.697, 1.085, 0.252, "01  RING", white, ink);
  deviceMarkings(b);
  for (const [x, width] of [
    [-2.34, 0.67],
    [-3.62, 1.12]
  ]) {
    b.box(x, 1.5, 0.874, width, 0.889, 0.039, "#9eaaaf", 0.012);
    for (const s of [-1, 1]) {
      b.box(x + s * (width / 2 + 0.027), 1.5, 0.892, 0.072, 0.901, 0.108, "#dadcd8", 0.025);
      b.box(x + s * (width / 2 + 0.027), 1.823, 0.949, 0.039, 0.128, 0.012, "#a72e20");
      b.box(x + s * (width / 2 + 0.027), 1.177, 0.949, 0.039, 0.128, 0.012, "#197957");
    }
    b.box(x, 1.5, 0.899, width - 0.088, 0.811, 0.034, ink, 0.014);
    b.label(x, 1.278, 0.921, width - 0.12, 0.23, "I ON", white, "#af3024");
    b.label(x, 1.71, 0.921, width - 0.12, 0.23, "O OFF", white, "#13774f");
  }
  b.disc(-2.57, 2.27, 0.881, 0.221, 0.079, rubber, "rubber");
  b.shape(new TorusGeometry(0.209, 0.017, 8, 32).translate(-2.57, 2.27, 0.919), steel, "steel");
  b.box(-0.1, 1.67, 0.706, 2.767, 1.987, 0.077, "#99a6af", 0.035, "steel");
  b.box(-0.1, 1.67, 0.753, 2.704, 1.914, 0.08, ink, 0.031, "paint");
  for (const x of [-1.291, 1.091]) screw(b, x, 0.893, 0.796, 0.053);
  b.label(-0.1, 0.982, 0.8, 2.121, 0.19, "4 mm   •   SHROUDED", shell);
  b.box(-0.1, 2.381, 0.794, 2.532, 0.368, 0.009, "#667784", 0, "steel");
  b.label(-0.127, 0.506, 0.68, 2.224, 0.151, "SINGLE PHASE   /   TN-C-S", ink);
}

function lever(b: Batch, main: boolean) {
  const w = main ? 1.154 : 0.734;
  const colour = main ? red : rubber;
  const stems = main ? [-0.287, 0.287] : [0];
  for (const x of stems) {
    b.box(x, 0, -0.073, main ? 0.418 : 0.531, 0.285, 0.27, colour, 0.045);
  }
  b.box(0, 0, 0.04, w, 0.341, 0.168, colour, 0.049);
  for (const y of [-0.099, -0.033, 0.033, 0.099])
    b.box(0, y, 0.126, w - 0.161, 0.032, 0.04, main ? "#f24832" : "#48555e", 0.014);
  for (const side of [-1, 1]) b.box((w / 2 - 0.059) * side, 0, 0.101, 0.043, 0.292, 0.067, colour, 0.016);
}

function lockClamp(b: Batch) {
  b.box(-3.62, 1.569, 1.065, 0.451, 0.49, 0.292, "#f14527", 0.049);
  for (const s of [-1, 1]) {
    b.box(-3.62 + s * 0.19, 1.35, 1.146, 0.112, 0.408, 0.174, red, 0.033);
    b.box(-3.62 + s * 0.19, 1.166, 1.094, 0.105, 0.074, 0.233, ink, 0.021, "rubber");
  }
  b.box(-3.62, 1.413, 1.199, 0.186, 0.296, 0.105, rubber, 0.025, "steel");
  b.disc(-3.62, 1.685, 1.209, 0.122, 0.04, "#932614");
  screw(b, -3.62, 1.685, 1.232, 0.084);
}

function shackle(b: Batch) {
  b.shape(new CylinderGeometry(0.049, 0.049, 0.36, 12).translate(-3.819, 0.821, 1.301), "#f6f9fa", "steel");
  b.tube(
    [
      [-3.819, 1, 1.301],
      [-3.819, 1.32, 1.301],
      [-3.76, 1.423, 1.293],
      [-3.62, 1.47, 1.207],
      [-3.48, 1.423, 1.293],
      [-3.421, 1.32, 1.301],
      [-3.421, 1, 1.301]
    ],
    0.049,
    "#f6f9fa",
    "steel"
  );
}

function padlock(b: Batch) {
  b.box(-3.62, 0.796, 1.285, 0.675, 0.713, 0.26, red, 0.062);
  b.box(-3.62, 1.096, 1.285, 0.676, 0.111, 0.267, "#b52014", 0.037);
  for (const s of [-1, 1]) {
    b.shape(new CylinderGeometry(0.074, 0.083, 0.044, 16).translate(-3.62 + s * 0.199, 1.149, 1.301), ink, "rubber");
    for (let i = 0; i < 7; i++)
      b.box(-3.62 + s * 0.334, 0.576 + i * 0.063, 1.285, 0.039, 0.028, 0.176, "#c22416", 0.012);
  }
  b.label(-3.62, 0.887, 1.419, 0.529, 0.19, "LOCKED", ink, white);
  b.label(-3.62, 0.731, 1.419, 0.529, 0.112, "OUT OF SERVICE", white, "#891d16");
  b.label(-3.62, 0.605, 1.419, 0.519, 0.133, "01", white);
  b.shape(new CylinderGeometry(0.097, 0.098, 0.024, 16).translate(-3.62, 0.441, 1.288), "#e1bb65", "brass");
  b.box(-3.62, 0.427, 1.288, 0.122, 0.009, 0.026, ink);
}

function warningTag(b: Batch) {
  b.tube(
    [
      [-0.271, 0.557, -0.202],
      [-0.263, 0.481, -0.09],
      [-0.112, 0.398, -0.064],
      [0, 0.425, -0.017],
      [0, 0.447, 0.047],
      [-0.152, 0.54, 0.05],
      [-0.274, 0.568, -0.099],
      [-0.269, 0.548, -0.204]
    ],
    0.017,
    ink,
    "vinyl"
  );
  const stock = polygon([
    [-0.422, -0.572],
    [0.422, -0.572],
    [0.422, 0.401],
    [0.251, 0.572],
    [-0.251, 0.572],
    [-0.422, 0.401]
  ]);
  const punched = new Path();
  punched.absarc(0, 0.437, 0.064, 0, Math.PI * 2, true);
  stock.holes.push(punched);
  b.shape(solid(stock, 0.026, 0.007).translate(0, 0, -0.013), white, "paint");
  b.shape(new TorusGeometry(0.068, 0.017, 8, 22).translate(0, 0.437, 0.012), steel, "steel");
  b.label(0, 0.22, 0.019, 0.794, 0.24, "DANGER", white, "#d51d14");
  b.label(0, -0.011, 0.019, 0.793, 0.211, "DO NOT", red);
  b.label(0, -0.211, 0.019, 0.788, 0.194, "SWITCH ON", ink);
  b.label(-0.235, -0.371, 0.019, 0.315, 0.09, "SIGNED", rubber);
  b.box(0, -0.438, 0.017, 0.762, 0.008, 0.005, ink);
  b.tube(
    [
      [-0.058, -0.381, 0.021],
      [0.122, -0.315, 0.021],
      [0.062, -0.418, 0.021],
      [0.161, -0.37, 0.021],
      [0.187, -0.394, 0.021],
      [0.261, -0.319, 0.021],
      [0.228, -0.409, 0.021],
      [0.365, -0.369, 0.021]
    ],
    0.005,
    "#174176"
  );
  for (let i = 0; i < 10; i++)
    b.shape(new BoxGeometry(0.043, 0.087, 0.005).rotateZ(-0.506).translate(-0.351 + i * 0.078, -0.512, 0.017), red);
}

function rocker(b: Batch, on: boolean) {
  b.box(0, 0, 0, 0.419, 0.551, 0.156, white, 0.049);
  b.box(0, on ? 0.146 : -0.146, 0.073, 0.31, 0.079, 0.015, "#848588", 0.006);
  b.box(0, on ? 0.146 : -0.146, 0.076, 0.286, 0.054, 0.014, on ? red : ink, 0.006);
  for (const dx of [-0.192, 0.192]) b.box(dx, 0, -0.018, 0.033, 0.408, 0.122, shell, 0.014);
  b.label(0, on ? -0.082 : 0.082, 0.083, 0.348, 0.162, on ? "ON" : "OFF", ink);
}

// Every pick coordinate comes from the same construction as its visible contact.
function post(b: Batch, x: number, y: number, z: number, colour: string, r = 0.26): Position {
  // Retaining nut and panel gasket are stationary while leads move in and out.
  b.disc(x, y, z, r * 1.133, 0.021, "#070d12", "rubber", 24);
  b.disc(x, y, z + 0.012, r * 1.107, 0.014, "#414956", "steel", 8);
  b.disc(x, y, z + 0.019, r * 0.771, 0.009, "#10151d", "rubber", 24);
  // Revolve a hollow, rolled shroud. The probe tip sinks into the brass
  // contact at the bottom of the well.
  const rim = new LatheGeometry(
    [
      new Vector2(r, 0.01),
      new Vector2(r, 0.037),
      new Vector2(r * 0.948, 0.047),
      new Vector2(r * 0.948, 0.057),
      new Vector2(r, 0.076),
      new Vector2(r * 0.958, 0.102),
      new Vector2(r * 0.884, 0.114),
      new Vector2(r * 0.736, 0.114),
      new Vector2(r * 0.626, 0.086),
      new Vector2(r * 0.626, 0.01)
    ],
    28
  );
  b.shape(rim.rotateX(Math.PI / 2).translate(x, y, z), colour, "vinyl");
  if (colour === green)
    b.shape(new TorusGeometry(r * 0.97, 0.007, 5, 28).translate(x, y, z + 0.05), "#fff430", "vinyl");
  b.disc(x, y, z + 0.021, r * 0.399, 0.01, "#dfb252", "brass");
  b.disc(x, y, z + 0.028, r * 0.25, 0.005, "#080e13");
  return [x, y, z + 0.031];
}

function jumper(b: Batch, points: Record<string, Position>, other: "N" | "E", leg: number) {
  const [left, y, z] = points["L" + leg];
  const [right, opposite] = points[other + (3 - leg)];
  const colour = leg === 1 ? "#f46623" : "#f7bf30";
  for (const [x, cy] of [
    [left, y],
    [right, opposite]
  ]) {
    b.disc(x, cy, z + 0.09, 0.139, 0.235, colour, "vinyl");
    b.disc(x, cy, z + 0.124, 0.182, 0.054, colour, "vinyl");
    b.disc(x, cy, z + 0.242, 0.104, 0.123, ink, "rubber");
    for (let i = 0; i < 3; i++) b.disc(x, cy, z + 0.171 + i * 0.034, 0.148 - i * 0.013, 0.022, colour, "vinyl");
  }
  const crest = leg === 1 ? 1.18 : 1.366;
  b.tube(
    [
      [left, y, z + 0.285],
      [left + 0.024, y, z + 0.36],
      [left + 0.141, y * 0.85 + opposite * 0.15, crest],
      [(left + right) / 2, (y + opposite) / 2, crest + 0.024],
      [right - 0.141, opposite * 0.85 + y * 0.15, crest],
      [right - 0.024, opposite, z + 0.36],
      [right, opposite, z + 0.285]
    ],
    0.051,
    colour,
    "vinyl"
  );
}

export function createBoard() {
  const group = new Group();
  const parts = createParts();
  const points: Record<string, Position> = {};
  const controls: Record<string, Position> = {
    main: [-3.62, 1.5, 1.18],
    lock: [-3.62, 0.83, 1.417],
    rcbo: [-2.34, 1.5, 1.18],
    trip: [-2.57, 2.27, 0.988],
    a: [-socketX + 0.706, -0.918, 0.763],
    b: [socketX + 0.706, -0.918, 0.763]
  };

  function piece(build: (b: Batch) => void) {
    const b = parts.batch();
    build(b);
    const model = b.finish();
    group.add(model);
    return model;
  }

  group.add(plateShading(), cableWindows());
  piece((b) => {
    chassis(b);
    enclosure(b);
    bonding(b);
    points.MET = post(b, 2.251, 1.61, 0.414, green, 0.229);
    points.bond = post(b, 4.05, 1.63, 0.5, green, 0.229);
    poles.forEach((pole, i) => {
      const x = -0.1 + (i - 1) * 0.934;
      b.label(x, 1.978, 0.799, 0.47, 0.4, pole, white);
      points[pole] = post(b, x, 1.535, 0.799, colours[pole], 0.293);
    });

    for (const [x, id] of [
      [-socketX, "A"],
      [socketX, "B"]
    ] as const) {
      outlet(b, x, id);
      b.label(x - 0.397, -1.619, 0.99, 0.273, 0.316, "E", white);
      b.label(x - 0.419, -1.87, 0.99, 0.325, 0.311, "N", white);
      b.label(x + 0.419, -1.87, 0.99, 0.325, 0.311, "L", white);
      points[id + "E"] = post(b, x, -1.581, 0.991, green, 0.235);
      points[id + "N"] = post(b, x - 0.419, -2.217, 0.991, blue, 0.235);
      points[id + "L"] = post(b, x + 0.419, -2.217, 0.991, colours.L, 0.235);
    }

    // Lipped ring enclosure with a separate gasket, hinge and removable front.
    b.box(0, -1.637, 0.221, 3.211, 2.311, 0.433, shell, 0.074, "paint");
    b.box(0, -1.637, 0.435, 3.228, 2.318, 0.053, ink, 0.021, "rubber");
    b.box(0, -1.637, 0.526, 3.254, 2.348, 0.147, white, 0.055, "paint");
    b.box(0, -1.637, 0.564, 3.129, 2.224, 0.159, rubber, 0.077, "rubber");
    for (const x of [-0.976, 0.976]) hingeBar(b, x, -0.523, 0.749, 0.658, steel);
    b.box(0, -1.674, 0.645, 2.913, 0.012, 0.005, "#83949c");
    for (const x of [-1.374, 1.374]) {
      for (const y of [-0.721, -2.559]) screw(b, x, y, 0.648, 0.06);
    }
  });
  const main = piece((b) => lever(b, true));
  const rcbo = piece((b) => lever(b, false));
  const trip = piece((b) => {
    b.disc(-2.57, 2.27, 0.934, 0.191, 0.1, yellow);
    b.shape(new TorusGeometry(0.167, 0.012, 7, 24).translate(-2.57, 2.27, 0.98), "#f9d060");
    b.label(-2.57, 2.27, 0.987, 0.29, 0.326, "T", ink);
  });
  const switches = (["a", "b"] as const).flatMap((id) =>
    [true, false].map((on) => {
      const model = piece((b) => rocker(b, on));
      const [x, y] = controls[id];
      model.position.set(x, y, 0.708);
      return { id, model, on };
    })
  );
  const clamp = piece(lockClamp);
  const hoop = piece(shackle);
  const lock = piece(padlock);
  const tag = piece(warningTag);

  const supply = piece((b) => b.label(-0.1, 2.38, 0.801, 2.47, 0.318, "SUPPLY  •  LIVE", white, "#c31a0e"));
  const output = piece((b) => b.label(-0.1, 2.38, 0.801, 2.47, 0.318, "MAIN SWITCH OUT", ink, shell));
  const lid = piece((b) => {
    b.box(0, -1.637, 0.657, 3.093, 2.188, 0.167, ink, 0.074, "paint");
    for (const x of [-1.378, 1.378]) {
      for (const y of [-0.731, -2.515]) screw(b, x, y, 0.744, 0.051);
      b.box(x, -0.943, 0.743, 0.012, 0.176, 0.009, steel);
    }
    b.box(0, -2.706, 0.756, 0.593, 0.187, 0.128, "#3c4650", 0.029, "rubber");
    for (const y of [-2.745, -2.704, -2.663]) b.box(0, y, 0.824, 0.464, 0.019, 0.021, "#90989d", 0.009, "steel");
    b.box(0, -2.18, 0.74, 2.572, 0.293, 0.012, "#88969b", 0.005, "steel");
    b.label(0, -0.841, 0.748, 2.36, 0.3, "01   RING FINAL", white);
    b.label(0, -2.441, 0.748, 2.373, 0.23, "2.5 mm²   /   1.5 mm² CPC", shell);
    poles.forEach((pole, i) => {
      const x = (i - 1) * 0.98;
      b.label(x, -1.193, 0.748, 0.503, 0.398, pole, white);
      points["R" + pole] = post(b, x, -1.67, 0.75, colours[pole], 0.314);
    });
  });
  const connected = piece((b) => b.label(0, -2.18, 0.748, 2.51, 0.227, "RCBO OUTPUT", white, "#12578b"));
  const disconnected = piece((b) => b.label(0, -2.18, 0.748, 2.51, 0.227, "TEST  •  RCBO DISCONNECTED", ink, yellow));
  lid.add(connected, disconnected);
  const hinge = new Group();
  hinge.position.set(0, -0.54, 0.75);
  lid.position.copy(hinge.position).negate();
  hinge.add(lid);
  group.add(hinge);
  const split = piece((b) => {
    for (const leg of [1, 2]) {
      const y = leg === 1 ? -1.259 : -2.281;
      poles.forEach((pole, i) => {
        const x = (i - 1) * 0.98;
        const id = pole + leg;
        b.label(x, y + 0.454, 0.65, 0.599, 0.37, id, white);
        points[id] = post(b, x, y, 0.653, colours[pole]);
      });
    }
  });
  const links = (["ln", "le"] as const).flatMap((link) =>
    [1, 2].map((leg) => ({ link, leg, model: piece((b) => jumper(b, points, link === "ln" ? "N" : "E", leg)) }))
  );

  // Derive every moving part from the two snapshots. Cancelling the demo
  // or scrubbing backwards cannot leave a contact or mechanism half engaged.
  function update(state: BoardState, previous = state, fraction = 1) {
    const progress = (from: boolean, to: boolean, start = 0, end = 1) =>
      MathUtils.lerp(+from, +to, MathUtils.smoothstep(fraction, start, end));
    const manualTrip = state.tripPressed && previous.rcbo && !state.rcbo;
    const press = MathUtils.smoothstep(fraction, 0.05, 0.35) - MathUtils.smoothstep(fraction, 0.65, 0.9);
    trip.position.z = manualTrip ? -0.057 * press : 0;
    const mainOn = progress(previous.main, state.main, 0.18, 0.76);
    const rcboOn = manualTrip
      ? progress(previous.rcbo, state.rcbo, 0.38, 0.66)
      : progress(previous.rcbo, state.rcbo, 0.18, 0.76);
    main.position.set(-3.62, 1.279 + mainOn * 0.431, 1.058 + mainOn * (1 - mainOn) * 0.19);
    rcbo.position.set(-2.34, 1.279 + rcboOn * 0.431, 1.058 + rcboOn * (1 - rcboOn) * 0.19);
    for (const { id, model, on } of switches) {
      const tilt = progress(previous[id], state[id], 0.18, 0.76);
      model.visible = on === tilt >= 0.5;
      model.rotation.x = 0.58 * tilt - 0.29;
    }

    // The clamp seats before the shackle, then the lock body slides up.
    // On removal the warning tag comes away first.
    const removing = previous.tagged && !state.locked;
    const fit = progress(previous.locked, state.locked, removing ? 0.26 : 0);
    const gap = 1 - MathUtils.smoothstep(fit, 0, 0.43);
    clamp.visible = fit > 0;
    clamp.position.set(-0.42 * gap, -0.24 * gap, 0.7 * gap);
    const lift = 1 - MathUtils.smoothstep(fit, 0.32, 0.77);
    hoop.visible = lock.visible = fit > 0.32;
    hoop.position.set(-0.24 * lift, -0.31 * lift, 0.56 * lift);
    lock.position.copy(hoop.position);
    lock.position.y -= 0.34 * (1 - MathUtils.smoothstep(fit, 0.77, 1));
    const hanging = progress(previous.tagged, state.tagged, 0, removing ? 0.32 : 1);
    tag.visible = hanging > 0;
    tag.position.set(-3.04 + 0.35 * (1 - hanging), 0.729 - 0.42 * (1 - hanging), 1.451 + 0.68 * (1 - hanging));
    tag.rotation.z = 0.262 + 0.32 * Math.sin(hanging * Math.PI * 2) * (1 - hanging);

    const active = fraction < 0.5 ? previous : state;
    supply.visible = active.source;
    output.visible = !active.source;
    connected.visible = !active.bypass;
    disconnected.visible = active.bypass;
    const removingLinks = previous.link !== "none" && !state.split;
    const open = progress(previous.split, state.split, removingLinks ? 0.38 : 0);
    hinge.visible = open < 1;
    hinge.rotation.x = (-Math.PI / 2) * open;
    split.visible = open > 0.21;
    for (const { link, leg, model } of links) {
      const fitted = (s: BoardState) => s.split && s.link === link && (leg === 1 || !s.halfLink);
      const seated = progress(fitted(previous), fitted(state), 0, removingLinks ? 0.38 : 1);
      model.visible = seated > 0;
      model.position.z = 0.36 * (1 - seated);
    }
  }

  return { group, points, controls, update };
}
