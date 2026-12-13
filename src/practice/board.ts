import {
  BoxGeometry,
  CanvasTexture,
  CylinderGeometry,
  Group,
  LatheGeometry,
  MathUtils,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  SRGBColorSpace,
  Vector2
} from "three";
import { createParts, type Position } from "./parts";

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

type Batch = ReturnType<ReturnType<typeof createParts>["batch"]>;

const white = "#f4f4f0";
const shell = "#d4d9dc";
const ink = "#18232c";
const rubber = "#34414d";
const steel = "#adb9c4";
const red = "#dd2c22";
const yellow = "#ffbc1f";
const blue = "#0d6dc3";
const green = "#129455";
const colours = { L: "#ad5126", N: blue, E: green };
const poles = ["L", "N", "E"] as const;
const socketX = 3.21;

function screw(b: Batch, x: number, y: number, z: number, radius = 0.07) {
  b.disc(x, y, z, radius * 1.18, 0.012, "#69727c");
  b.disc(x, y, z + 0.008, radius, 0.02, "#e0e3e9", true);
  for (const angle of [0.38, 0.38 + Math.PI / 2]) {
    b.shape(new BoxGeometry(radius * 1.55, radius * 0.25, 0.004).rotateZ(angle).translate(x, y, z + 0.019), rubber);
  }
}

// Powder-coated backing sheet with contact shadows baked under the fixtures.
// This keeps the depth cues on small GPUs without needing a shadow map.
function backplate() {
  const c = document.createElement("canvas");
  c.width = 1000;
  c.height = 700;
  const ctx = c.getContext("2d")!;
  const finish = ctx.createLinearGradient(0, 0, 820, 700);
  finish.addColorStop(0, "#627888");
  finish.addColorStop(0.4, "#445565");
  finish.addColorStop(1, "#2d3946");
  ctx.fillStyle = finish;
  ctx.fillRect(0, 0, 1000, 700);
  for (let x = 25; x < 1000; x += 25) {
    for (let y = 25; y < 700; y += 25) {
      ctx.fillStyle = "#dbe9f235";
      ctx.fillRect(x - 1, y, 2, 2);
      ctx.fillStyle = "#10192485";
      ctx.fillRect(x - 1, y - 1, 2, 2);
    }
  }
  ctx.fillStyle = "#202934";
  ctx.shadowColor = "#050e19bb";
  ctx.shadowBlur = 17;
  ctx.shadowOffsetX = 4;
  ctx.shadowOffsetY = 10;
  ctx.fillRect(50, 44, 586, 270);
  ctx.fillRect(341, 405, 318, 218);
  for (const x of [179, 821]) ctx.fillRect(x - 110, 408, 220, 210);
  ctx.fillRect(891, 54, 28, 245);
  ctx.fillRect(665, 156, 119, 71);
  const map = new CanvasTexture(c);
  map.colorSpace = SRGBColorSpace;
  return new Mesh(new PlaneGeometry(10, 7), new MeshStandardMaterial({ map, roughness: 0.85 }));
}

function chassis(b: Batch) {
  b.box(0, 0, -0.115, 10, 7, 0.22, rubber, 0.07);
  for (const s of [-1, 1]) {
    b.box(0, 3.43 * s, 0, 10, 0.14, 0.15, steel, 0.035, true);
    b.box(4.93 * s, 0, 0, 0.14, 6.77, 0.15, steel, 0.035, true);
    for (const y of [-3.15, 3.15]) screw(b, 4.68 * s, y, 0.016, 0.097);
    // Two feeds from DB 01 into the break-out panel, one to each end of the ring.
    b.box(s * 0.94, -0.09, 0.14, 0.42, 1.04, 0.25, steel, 0.03, true);
    b.box(s * 0.94, -0.09, 0.27, 0.45, 1.03, 0.041, shell, 0.02, true);
    for (const y of [-0.44, 0.26]) b.box(s * 0.94, y, 0.17, 0.48, 0.11, 0.31, steel, 0.018, true);
    b.box(1.75 * s, -1.62, 0.13, 0.6, 0.34, 0.26, shell, 0.02, true);
    for (const x of [1.69, 1.98]) b.box(x * s, -1.62, 0.16, 0.08, 0.42, 0.3, steel, 0.01, true);
    b.shape(new CylinderGeometry(0.16, 0.16, 0.143, 12).translate(socketX * s, -2.747, 0.164), steel, true);
  }
  b.tube(
    [
      [-socketX, -2.631, 0.164],
      [-socketX, -2.888, 0.164],
      [-3.13, -3.034, 0.164],
      [-2.947, -3.09, 0.164],
      [-2.454, -3.09, 0.164],
      [2.454, -3.09, 0.164],
      [2.947, -3.09, 0.164],
      [3.13, -3.034, 0.164],
      [socketX, -2.888, 0.164],
      [socketX, -2.631, 0.164]
    ],
    0.119,
    shell,
    true
  );
  for (const x of [-2.151, 0, 2.151]) {
    b.box(x, -3.09, 0.038, 0.169, 0.465, 0.066, steel, 0.024, true);
    b.shape(new CylinderGeometry(0.14, 0.14, 0.14, 20).rotateZ(Math.PI / 2).translate(x, -3.09, 0.164), steel, true);
  }
  b.label(-2.823, -0.09, 0.01, 2.94, 0.231, "SPARKY   /   TRAINING RIG", "#c4d2db");
}

function enclosure(b: Batch) {
  b.box(-1.56, 1.72, 0.31, 5.96, 2.82, 0.59, shell, 0.075);
  b.box(-1.56, 1.72, 0.57, 5.99, 2.86, 0.08, "#76818b", 0.035);
  b.box(-1.56, 1.72, 0.628, 5.97, 2.84, 0.09, white, 0.041);
  b.box(-1.56, 3.07, 0.7, 5.94, 0.105, 0.17, shell, 0.035);
  for (const x of [-4.32, 1.2]) {
    screw(b, x, 2.83, 0.676);
    screw(b, x, 0.54, 0.676);
  }
  b.label(-3.63, 2.838, 0.679, 1.04, 0.279, "DB 01", white, ink);
  b.label(-2.32, 2.838, 0.679, 1.25, 0.222, "230 V~   50 Hz", ink);
  b.label(-0.15, 2.838, 0.679, 2.32, 0.216, "TEST TERMINALS", ink);
  b.box(-3.105, 1.669, 0.694, 2.56, 1.96, 0.071, ink, 0.03);
  b.box(-3.62, 1.67, 0.76, 1.438, 1.89, 0.216, "#eeefeb", 0.018);
  b.box(-2.34, 1.67, 0.76, 0.945, 1.89, 0.216, "#eeefeb", 0.018);
  b.box(-2.856, 1.67, 0.764, 0.074, 1.89, 0.2, "#a6adb4", 0.014);
  b.label(-3.601, 0.522, 0.679, 1.169, 0.265, "MAIN", white, "#bd211b");
  b.label(-2.34, 0.522, 0.679, 1.015, 0.265, "RING", white, ink);
  b.label(-3.62, 2.33, 0.87, 1.22, 0.305, "100 A", ink);
  b.label(-3.62, 2.074, 0.87, 1.28, 0.177, "DOUBLE POLE", ink);
  b.label(-2.117, 2.304, 0.87, 0.471, 0.292, "B32", ink);
  b.label(-2.117, 2.074, 0.87, 0.454, 0.141, "6 kA", white, ink);
  b.label(-2.34, 0.885, 0.87, 0.888, 0.193, "30 mA  Type A", ink);
  b.label(-3.62, 0.885, 0.87, 1.32, 0.18, "ISOLATOR", ink);
  for (const [x, width] of [
    [-2.34, 0.67],
    [-3.62, 1.12]
  ]) {
    b.box(x, 1.5, 0.874, width, 0.889, 0.039, "#9eaaaf", 0.012);
    b.box(x, 1.5, 0.899, width - 0.088, 0.811, 0.034, ink, 0.014);
    b.label(x, 1.278, 0.921, width - 0.12, 0.23, "I ON", white, "#af3024");
    b.label(x, 1.71, 0.921, width - 0.12, 0.23, "O OFF", white, "#13774f");
  }
  b.disc(-2.57, 2.27, 0.881, 0.221, 0.08, rubber);
  b.box(-0.1, 1.67, 0.706, 2.75, 1.96, 0.077, "#99a6af", 0.035);
  b.box(-0.1, 1.67, 0.753, 2.704, 1.914, 0.08, ink, 0.031);
  b.label(-0.1, 0.982, 0.8, 2.426, 0.19, "4 mm   •   SHROUDED", shell);
}

function lever(b: Batch, main: boolean) {
  const w = main ? 1.154 : 0.734;
  const colour = main ? red : rubber;
  b.box(0, 0, -0.073, w - 0.201, 0.285, 0.27, colour, 0.045);
  b.box(0, 0, 0.04, w, 0.341, 0.168, colour, 0.046);
  for (const y of [-0.08, 0, 0.08]) {
    b.box(0, y, 0.132, w - 0.111, 0.033, 0.022, main ? "#fa6450" : "#647079", 0.009);
  }
}

function lockClamp(b: Batch) {
  b.box(-3.62, 1.569, 1.065, 0.451, 0.49, 0.292, "#f14527", 0.049);
  b.box(-3.62, 1.415, 1.199, 0.186, 0.326, 0.105, rubber, 0.035);
  screw(b, -3.62, 1.7, 1.217);
}

function shackle(b: Batch) {
  b.shape(new CylinderGeometry(0.049, 0.049, 0.36, 12).translate(-3.819, 0.821, 1.301), "#f6f9fa", true);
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
    true
  );
}

function padlock(b: Batch) {
  b.box(-3.62, 0.796, 1.285, 0.675, 0.713, 0.26, red, 0.062);
  b.label(-3.62, 0.86, 1.419, 0.578, 0.159, "LOCKED", ink, white);
  b.box(-3.62, 0.659, 1.42, 0.469, 0.059, 0.012, white);
}

function warningTag(b: Batch) {
  b.tube(
    [
      [-0.21, 0.42, -0.117],
      [-0.142, 0.55, -0.008],
      [0, 0.371, 0.011]
    ],
    0.023,
    ink
  );
  b.box(0, 0, 0, 0.86, 1.16, 0.031, white, 0.015);
  b.disc(0, 0.437, 0.014, 0.078, 0.022, steel, true);
  b.disc(0, 0.437, 0.026, 0.048, 0.008, ink);
  b.label(0, 0.22, 0.019, 0.794, 0.24, "DANGER", white, "#d51d14");
  b.label(0, -0.038, 0.019, 0.793, 0.207, "DO NOT", red);
  b.label(0, -0.235, 0.019, 0.788, 0.194, "SWITCH ON", ink);
  b.box(0, -0.451, 0.019, 0.79, 0.118, 0.007, red);
}

function outlet(b: Batch, x: number, id: string) {
  b.box(x, -1.62, 0.203, 2.225, 2.166, 0.389, "#c5cacf", 0.084);
  b.box(x, -1.62, 0.394, 2.24, 2.18, 0.062, "#6a7886", 0.028);
  b.box(x, -1.62, 0.484, 2.301, 2.238, 0.181, white, 0.086);
  for (const s of [-1, 1]) screw(b, x + s * 0.982, -1.62, 0.575);
  b.label(x - 0.733, -0.913, 0.581, 0.497, 0.459, id, white, "#164f86");
  b.label(x - 0.037, -0.877, 0.581, 0.764, 0.249, "13 A", ink);
  b.box(x + 0.706, -0.918, 0.589, 0.532, 0.662, 0.092, "#85909a", 0.038);
  b.box(x + 0.706, -0.918, 0.619, 0.471, 0.612, 0.091, ink, 0.024);
  // Plug body and grip of a three-jack BS 1363 socket test adaptor.
  b.box(x, -1.903, 0.686, 1.387, 1.19, 0.224, ink, 0.09);
  b.box(x, -1.903, 0.812, 1.644, 1.384, 0.147, yellow, 0.071);
  b.box(x, -1.903, 0.89, 1.58, 1.336, 0.188, rubber, 0.084);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      b.box(x + s * 0.614, -1.44 - i * 0.077, 0.99, 0.149, 0.036, 0.02, ink, 0.009);
    }
  }
}

function rocker(b: Batch, on: boolean) {
  b.box(0, 0, 0, 0.419, 0.551, 0.156, white, 0.049);
  b.box(0, on ? 0.146 : -0.146, 0.076, 0.286, 0.054, 0.014, on ? red : ink, 0.006);
  b.label(0, on ? -0.082 : 0.082, 0.083, 0.348, 0.162, on ? "ON" : "OFF", ink);
}

function bonding(b: Batch) {
  const copper = "#dc8652";
  const pipe = (y: number, r: number, h: number, colour: string) =>
    b.shape(new CylinderGeometry(r, r, h, 32).translate(4.05, y, 0.274), colour, true);
  pipe(1.676, 0.181, 2.764, copper);
  for (const y of [0.514, 2.834]) {
    b.box(4.05, y, 0.068, 1.074, 0.296, 0.121, steel, 0.03, true);
    pipe(y, 0.221, 0.248, steel);
    pipe(y - 0.096, 0.234, 0.022, white);
    pipe(y + 0.096, 0.234, 0.022, white);
    for (const x of [3.641, 4.459]) screw(b, x, y, 0.131);
  }
  pipe(1.632, 0.215, 0.444, "#a9b8c7");
  b.box(3.883, 1.63, 0.438, 0.929, 0.49, 0.13, "#ced3da", 0.042, true);
  screw(b, 3.608, 1.631, 0.507, 0.092);
  b.box(2.251, 1.61, 0.15, 1.325, 0.939, 0.291, ink, 0.039);
  b.box(2.251, 1.61, 0.33, 1.227, 0.503, 0.178, "#ecbe5a", 0.026, true);
  for (const x of [1.813, 2.689]) {
    b.disc(x, 1.61, 0.45, 0.148, 0.098, "#bd8f40", true, 6);
    screw(b, x, 1.61, 0.501, 0.097);
  }

  // Longitudinal green/yellow sleeving follows the route round the gland.
  const run: Position[] = [
    [1.34, 1.014, 0.236],
    [1.638, 0.925, 0.213],
    [1.803, 1.078, 0.213],
    [1.813, 1.374, 0.267]
  ];
  const earth: Position[] = [
    [2.689, 1.383, 0.286],
    [2.712, 1.032, 0.273],
    [2.94, 0.837, 0.227],
    [3.192, 0.916, 0.264],
    [3.311, 1.516, 0.357],
    [3.592, 1.601, 0.444]
  ];
  for (const route of [run, earth]) {
    b.tube(route, 0.088, green);
    b.tube(
      route.map(([x, y, z]) => [x, y, z + 0.054]),
      0.046,
      "#ffdf22"
    );
  }
  b.label(2.251, 2.379, 0.013, 1.153, 0.352, "MET", ink, "#e0e9ec");
  b.label(2.689, 2.897, 0.013, 1.882, 0.199, "MAIN EARTHING", shell);
  b.box(4.05, 2.211, 0.512, 1.354, 0.444, 0.05, "#ecefe9", 0.014, true);
  b.label(4.05, 2.299, 0.542, 1.269, 0.188, "SAFETY ELECTRICAL", ink);
  b.label(4.05, 2.122, 0.542, 1.269, 0.174, "CONNECTION • DO NOT REMOVE", ink);
  b.label(4.05, 0.997, 0.468, 1.139, 0.252, "WATER", white, "#134881");
}

// Every pick coordinate comes from the same construction as its visible contact.
function post(b: Batch, x: number, y: number, z: number, colour: string, r = 0.26): Position {
  b.disc(x, y, z, r * 1.09, 0.034, "#111820", false, 8);
  // Revolve a hollow, rolled shroud. The probe tip sinks into the brass
  // contact at the bottom of the well.
  const rim = new LatheGeometry(
    [
      new Vector2(r, 0.01),
      new Vector2(r, 0.076),
      new Vector2(r * 0.958, 0.102),
      new Vector2(r * 0.884, 0.114),
      new Vector2(r * 0.736, 0.114),
      new Vector2(r * 0.626, 0.086),
      new Vector2(r * 0.626, 0.01)
    ],
    28
  );
  b.shape(rim.rotateX(Math.PI / 2).translate(x, y, z), colour);
  b.disc(x, y, z + 0.021, r * 0.399, 0.01, "#dfb252", true);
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
    b.disc(x, cy, z + 0.09, 0.139, 0.27, colour);
    b.disc(x, cy, z + 0.23, 0.109, 0.041, ink);
  }
  const crest = leg === 1 ? 1.18 : 1.366;
  b.tube(
    [
      [left, y, z + 0.208],
      [left + 0.141, y * 0.85 + opposite * 0.15, crest],
      [(left + right) / 2, (y + opposite) / 2, crest + 0.024],
      [right - 0.141, opposite * 0.85 + y * 0.15, crest],
      [right, opposite, z + 0.208]
    ],
    0.051,
    colour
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

  group.add(backplate());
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

    b.box(0, -1.637, 0.305, 3.254, 2.348, 0.589, shell, 0.103);
    b.box(0, -1.637, 0.564, 3.129, 2.224, 0.159, rubber, 0.077);
    for (const x of [-1.374, 1.374]) {
      for (const y of [-0.721, -2.559]) screw(b, x, y, 0.648, 0.06);
    }
  });
  const main = piece((b) => lever(b, true));
  const rcbo = piece((b) => lever(b, false));
  const trip = piece((b) => {
    b.disc(-2.57, 2.27, 0.934, 0.191, 0.1, yellow);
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
    b.box(0, -1.637, 0.657, 3.093, 2.188, 0.167, ink, 0.074);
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
      model.visible = on === (tilt >= 0.5);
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
    hinge.rotation.x = -Math.PI / 2 * open;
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
