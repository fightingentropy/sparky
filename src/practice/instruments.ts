import {
  BoxGeometry,
  CanvasTexture,
  ExtrudeGeometry,
  Group,
  LatheGeometry,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  RingGeometry,
  Shape,
  ShapeGeometry,
  SRGBColorSpace,
  Vector2
} from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { createParts, type Position } from "./parts";
import { modes } from "./lesson";

export type InstrumentState = {
  indicator: boolean;
  mode: string;
  display: string;
  testing: boolean;
  nulled: boolean;
};

type Parts = ReturnType<typeof createParts>;
type Batch = ReturnType<Parts["batch"]>;

const amber = "#ffb31c";
const graphite = "#293039";
const black = "#0c1117";
const rubber = "#3e4850";
const white = "#eff4f5";
const bands: Record<string, string> = {
  OFF: "#adb8bb",
  Ω: "#62dcbd",
  "500 V": "#ffb226",
  "V~": "#8ad6ff",
  LOOP: "#ff8263",
  RCD: "#c6acff"
};

const dialAngle = (index: number) => ((125 - (250 * index) / (modes.length - 1)) * Math.PI) / 180;
const dialIndex = (mode: string) =>
  Math.max(
    0,
    modes.findIndex((label) => label === mode)
  );
const dialCentre: Position = [1.88, -0.23, 1.32];
const testCentre: Position = [-2.12, -1.22, 1.23];
const nullCentre: Position = [-0.35, -1.22, 1.23];

const lcd = { centre: [-1.37, 0.27, 1.116] as Position, width: 3.35, height: 1.47 };
const leds = { centre: [-2.03, -0.129, 1.174] as Position, width: 1.588, height: 2.503 };

// Keep the demonstration frame just outside the glass so every digit and
// indicator remains readable. The mark is also the speech bubble's anchor.
function readout(face: typeof lcd) {
  const { centre, width, height } = face;
  const rim = capsule(width + 0.28, height + 0.28, 0.19);
  rim.holes.push(capsule(width + 0.16, height + 0.16, 0.13));
  const frame = new Mesh(
    new ShapeGeometry(rim),
    new MeshBasicMaterial({
      color: "#74ffb7",
      depthTest: false,
      depthWrite: false,
      transparent: true
    })
  );
  frame.renderOrder = 2;
  frame.position.set(...centre);
  frame.visible = false;
  return { frame, centre, width, height };
}

// Each digit is drawn as seven bevelled segments. Unlit segments stay just
// visible under the LCD's polariser.
function numberOnGlass(ctx: CanvasRenderingContext2D, digits: string, x: number) {
  const masks = [0x3f, 0x06, 0x5b, 0x4f, 0x66, 0x6d, 0x7d, 0x07, 0x7f, 0x6f];
  const bars = [
    [0, 0],
    [64, 0],
    [64, 64],
    [0, 128],
    [0, 64],
    [0, 0],
    [0, 64]
  ];
  ctx.save();
  ctx.translate(x, 91);
  ctx.transform(1.13, 0, -0.075, 1.15, 0, 0);
  for (const char of digits) {
    if (char === ".") {
      ctx.fillRect(0, 119, 17, 17);
      ctx.translate(38, 0);
      continue;
    }
    const mask = char === "L" ? 0x38 : char === "O" ? 0x3f : masks[Number(char)];
    bars.forEach(([left, top], i) => {
      ctx.save();
      ctx.translate(left, top);
      if (i % 3 !== 0) ctx.rotate(Math.PI / 2);
      ctx.globalAlpha = mask & (1 << i) ? 1 : 0.045;
      ctx.beginPath();
      ctx.moveTo(2, 0);
      ctx.lineTo(11, -9);
      ctx.lineTo(53, -9);
      ctx.lineTo(62, 0);
      ctx.lineTo(53, 9);
      ctx.lineTo(11, 9);
      ctx.fill();
      ctx.restore();
    });
    ctx.translate(99, 0);
  }
  ctx.restore();
}

function createLCD(parent: Group) {
  const canvas = document.createElement("canvas");
  canvas.width = 960;
  canvas.height = 420;
  const ctx = canvas.getContext("2d")!;
  ctx.transform(1.5, 0, 0, 1.5, 0, 0);
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 4;
  const glass = new Mesh(new PlaneGeometry(lcd.width, lcd.height), new MeshBasicMaterial({ map, toneMapped: false }));
  glass.position.set(...lcd.centre);
  parent.add(glass);
  const lens = ctx.createLinearGradient(60, 0, 530, 280);
  lens.addColorStop(0, "#ffffff10");
  lens.addColorStop(0.33, "#ffffff20");
  lens.addColorStop(0.34, "#ffffff02");
  lens.addColorStop(1, "#2136340b");

  let previous = "";
  return ({ mode, display, testing, nulled }: InstrumentState) => {
    const key = [mode, display, testing, nulled].join("|");
    if (previous === key) return;
    previous = key;

    const on = mode !== "OFF";
    const background = ctx.createLinearGradient(0, 0, 32, 280);
    background.addColorStop(0, on ? "#acbfa5" : "#576867");
    background.addColorStop(0.12, on ? "#efffdb" : "#859692");
    background.addColorStop(0.93, on ? "#c7e9bd" : "#758682");
    background.addColorStop(1, on ? "#a9c09d" : "#536463");
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, 640, 280);
    ctx.fillStyle = lens;
    ctx.fillRect(0, 0, 640, 280);
    ctx.lineWidth = 8;
    ctx.strokeStyle = "#0a16152f";
    ctx.strokeRect(4, 4, 632, 272);
    map.needsUpdate = true;
    if (!on) return;

    ctx.fillStyle = "#162527";
    ctx.fillRect(0, 0, 640, 59);
    ctx.fillStyle = bands[mode];
    ctx.fillRect(0, 0, 14, 59);
    ctx.font = "bold 34px Arial";
    ctx.textAlign = "left";
    const range = mode === "RCD" ? "RCD  30 mA  ×1" : mode === "500 V" ? "IR  500 V DC" : mode;
    ctx.fillText(range, 30, 42);
    ctx.fillStyle = "#e5f3e6";
    if (nulled && mode === "Ω") ctx.fillText("NULL", 99, 42);
    if (testing) {
      ctx.fillStyle = amber;
      ctx.fillText("TEST", 390, 42);
      ctx.fillStyle = "#e5f3e6";
    }
    ctx.strokeStyle = ctx.fillStyle;
    ctx.lineWidth = 4;
    ctx.strokeRect(548, 18, 52, 22);
    ctx.fillRect(604, 24, 5, 10);
    for (let i = 0; i < 3; i++) ctx.fillRect(553 + i * 15, 23, 12, 12);

    const reading = /^(>?)(\d{1,4}(?:\.\d+)?)\s*(.*)$/.exec(display);
    ctx.fillStyle = "#0b211c";
    ctx.textAlign = "right";
    if (reading && reading[2].length <= 5) {
      const [, prefix, digits, unit] = reading;
      const start = Math.max(31, 469 - digits.replace(".", "").length * 112 - (digits.includes(".") ? 43 : 0));
      numberOnGlass(ctx, digits, start);
      ctx.font = "bold 68px Arial";
      ctx.fillText(prefix, start - 20, 179);
      ctx.fillText(unit, 612, 239, 149);
    } else if (display === "OL") {
      numberOnGlass(ctx, display, 221);
    } else {
      ctx.font = "bold 128px Menlo, monospace";
      ctx.fillText(display || "–––", 523, 209, 480);
    }
  };
}

// Front-view tool profiles have independent edge and corner radii, so a
// thin keycap can still have a generous corner radius.
function mould(shape: Shape, back: number, front: number, roll: number) {
  return new ExtrudeGeometry(shape, {
    depth: front - back - 2 * roll,
    bevelThickness: roll,
    bevelSize: roll,
    bevelSegments: roll > 0.04 ? 2 : 1,
    curveSegments: 4
  }).translate(0, 0, back + roll);
}

function capsule(width: number, height: number, radius: number) {
  const s = new Shape();
  const x = width / 2,
    y = height / 2;
  s.moveTo(x - radius, -y);
  s.quadraticCurveTo(x, -y, x, -y + radius);
  s.lineTo(x, y - radius);
  s.quadraticCurveTo(x, y, x - radius, y);
  s.lineTo(-x + radius, y);
  s.quadraticCurveTo(-x, y, -x, y - radius);
  s.lineTo(-x, -y + radius);
  s.quadraticCurveTo(-x, -y, -x + radius, -y);
  s.closePath();
  return s;
}

// Radial profiles are (radius, height) pairs, including the inner walls
// of the shrouds. Revolve around the contact axis facing the learner.
function turned(profile: [number, number][], sides = 28) {
  return new LatheGeometry(
    profile.map(([r, h]) => new Vector2(r, h)),
    sides
  ).rotateX(Math.PI / 2);
}

function screw(b: Batch, x: number, y: number, z: number) {
  b.disc(x, y, z, 0.113, 0.022, black, false, 16);
  b.disc(x, y, z + 0.011, 0.078, 0.015, "#bec9ce", "steel", 16);
  b.disc(x, y, z + 0.021, 0.038, 0.008, graphite, false, 6);
}

function jack(b: Batch, [x, y, z]: Position, colour: string) {
  // Retaining collar, sealing washer and the stepped flex relief. The final
  // flat lands exactly on the end of the moving cable.
  b.disc(x, y, z - 0.208, 0.26, 0.068, black, "rubber");
  b.shape(
    turned(
      [
        [0.22, -0.182],
        [0.225, -0.154],
        [0.212, -0.134],
        [0.163, -0.128],
        [0.15, -0.107],
        [0.136, -0.099],
        [0.073, -0.099]
      ],
      24
    ).translate(x, y, z),
    colour
  );
  b.shape(
    turned(
      [
        [0.12, -0.105],
        [0.124, -0.079],
        [0.097, -0.073],
        [0.096, -0.061],
        [0.11, -0.055],
        [0.104, -0.044],
        [0.085, -0.038],
        [0.085, -0.029],
        [0.094, -0.025],
        [0.088, -0.014],
        [0.067, -0.01]
      ],
      16
    ).translate(x, y, z),
    colour,
    "rubber"
  );
  b.disc(x, y, z - 0.008, 0.07, 0.016, colour, "rubber", 16);
}

function selector(parts: Parts, b: Batch) {
  const [x, y] = dialCentre;
  b.disc(x, y, 1.008, 0.951, 0.029, black, "rubber", 64);
  b.shape(
    turned(
      [
        [0.8, 1.016],
        [0.797, 1.044],
        [0.772, 1.07],
        [0.746, 1.07],
        [0.728, 1.016]
      ],
      64
    ).translate(x, y, 0),
    "#56636a"
  );
  modes.forEach((mode, i) => {
    const angle = dialAngle(i);
    const colour = bands[mode];
    const r = mode === "OFF" || mode === "RCD" ? 1.22 : 1.16;
    const width = mode === "Ω" ? 0.32 : mode === "LOOP" ? 0.44 : mode === "500 V" ? 0.676 : 0.533;
    b.label(x - r * Math.sin(angle), y + r * Math.cos(angle), 1.014, width, 0.287, mode, white);
    b.shape(new RingGeometry(0.827, 0.891, 12, 1, angle + Math.PI / 2 - 0.393, 0.786).translate(x, y, 1.026), colour);
    b.shape(new BoxGeometry(0.038, 0.081, 0.008).translate(0, 0.913, 0).rotateZ(angle).translate(x, y, 1.027), colour);
  });
  const knob = parts.batch();
  // Twenty-four scallops cut into the skirt of the knob, with a continuous
  // rounded crown and positive end stops at the bottom of the scale.
  const skirt = turned(
    [
      [0.678, -0.283],
      [0.728, -0.235],
      [0.729, -0.099],
      [0.686, -0.04],
      [0.62, -0.025],
      [0.56, -0.025]
    ],
    96
  );
  const positions = skirt.attributes.position;
  for (let i = 0; i < positions.count; i++) {
    const px = positions.getX(i),
      py = positions.getY(i);
    if (Math.hypot(px, py) < 0.67) continue;
    const depth = 0.973 + 0.027 * Math.cos(24 * Math.atan2(py, px));
    positions.setXY(i, depth * px, depth * py);
  }
  skirt.computeVertexNormals();
  knob.shape(skirt, rubber, "rubber");
  knob.disc(0, 0, -0.063, 0.579, 0.088, graphite, false, 48);
  knob.shape(mould(capsule(0.33, 1.131, 0.121), -0.055, 0.081, 0.049), black);
  knob.shape(mould(capsule(0.105, 0.401, 0.042), 0.067, 0.098, 0.01).translate(0, 0.364, 0), amber);
  for (let i = 0; i < 5; i++) knob.box(0, 0.03 - i * 0.109, 0.082, 0.284, 0.03, 0.019, rubber);
  const dial = knob.finish();
  dial.position.set(...dialCentre);
  return dial;
}

function sideGrips(body: Batch) {
  for (const side of [-1, 1]) {
    // A continuous rubber bumper wraps both end corners and narrows into
    // a hand grip. The overmould ribs carry around onto the outside faces.
    const contour = new Shape();
    contour.moveTo(side * 3.43, 1.85);
    contour.quadraticCurveTo(side * 3.815, 1.85, side * 3.815, 1.45);
    contour.lineTo(side * 3.815, 1.24);
    contour.quadraticCurveTo(side * 3.54, 0, side * 3.815, -1.24);
    contour.lineTo(side * 3.815, -1.45);
    contour.quadraticCurveTo(side * 3.815, -1.85, side * 3.43, -1.85);
    contour.lineTo(side * 3.32, -1.61);
    contour.lineTo(side * 3.32, 1.61);
    contour.closePath();
    body.shape(mould(contour, 0, 1.1, 0.09), "#181e23", "rubber");
    for (let i = -4; i <= 4; i++) {
      const width = 0.422 + 0.0088 * i * i;
      const rib = new RoundedBoxGeometry(width, 0.15, 1.056, 1, 0.067);
      rib.rotateZ(-side * i * 0.034).translate(side * (3.343 + width / 2), i * 0.256, 0.609);
      body.shape(rib, rubber, "rubber");
    }
    for (const y of [-1.5, 1.5]) {
      screw(body, side * 3.56, y, 1.101);
      body.box(side * 3.531, y * 0.814, 1.101, 0.295, 0.038, 0.015, amber);
    }
  }
}

function multifunctionTester(parts: Parts) {
  const body = parts.batch();
  body.shape(mould(capsule(7.12, 3.63, 0.36), 0, 0.662, 0.148), black, "rubber");
  body.shape(mould(capsule(7.041, 3.787, 0.419), 0.389, 0.952, 0.091), amber);
  body.shape(mould(capsule(7.11, 3.912, 0.332), 0.495, 0.562, 0.027), "#87531a");
  body.shape(mould(capsule(6.87, 3.522, 0.394), 0.819, 0.981, 0.059), black, "rubber");
  body.shape(mould(capsule(6.76, 3.428, 0.328), 0.923, 1.005, 0.039), graphite);
  sideGrips(body);
  body.label(-0.55, 1.43, 1.014, 1.72, 0.365, "SPARKY", white);
  body.label(0.81, 1.43, 1.014, 0.85, 0.29, "MFT", black, amber);
  body.label(-2.18, 1.43, 1.014, 0.53, 0.213, "COM", white);
  body.label(2.29, 1.43, 1.014, 0.35, 0.243, "L", white);
  const anchors: Record<"red" | "black", Position> = { black: [-2.8, 1.43, 1.21], red: [2.8, 1.43, 1.21] };
  jack(body, anchors.black, "#22272d");
  jack(body, anchors.red, "#df2636");

  // The lens is set back within a chamfered hood. The narrow dark outer
  // seal and the thin inner lip remain visible at a shallow viewing angle.
  const frame = capsule(3.544, 1.664, 0.102);
  frame.holes.push(capsule(3.409, 1.525, 0.036));
  body.shape(mould(frame, 0.979, 1.178, 0.026).translate(-1.37, 0.27, 0), black, "rubber");
  body.box(-1.37, 0.27, 1.037, 3.459, 1.583, 0.139, "#6f8184");
  const dial = selector(parts, body);
  body.label(1.88, -1.452, 1.014, 1.99, 0.2, "2-WIRE INSTALLATION TESTER", "#c5cdd1");

  function button(position: Position, width: number, text: string, colour: string) {
    const [x, y] = position;
    body.shape(mould(capsule(width + 0.092, 0.741, 0.32), 0.981, 1.083, 0.039).translate(x, y, 0), black, "rubber");
    const key = parts.batch();
    key.shape(mould(capsule(width - 0.145, 0.51, 0.238), -0.232, -0.002, 0.07), colour, "rubber");
    key.label(0, 0, 0.003, width - 0.328, 0.414, text, black);
    const group = key.finish();
    group.position.set(...position);
    return group;
  }
  const test = button(testCentre, 1.94, "TEST", amber);
  const zero = button(nullCentre, 1.24, "NULL", "#ccd6d9");
  const tester = body.finish();
  const screen = createLCD(tester);
  tester.add(dial, test, zero);
  return {
    group: tester,
    anchors,
    update(state: InstrumentState, previous: InstrumentState, fraction: number) {
      // Travel along the printed scale, including intermediate detents. The
      // dial has mechanical stops at OFF and RCD, so it cannot wrap round.
      const turn = MathUtils.smoothstep(fraction, 0.08, 0.92);
      const index = MathUtils.lerp(dialIndex(previous.mode), dialIndex(state.mode), turn);
      dial.rotation.z = dialAngle(index);
      const press = MathUtils.smoothstep(fraction, 0, 0.6);
      test.position.z = testCentre[2] - 0.107 * MathUtils.lerp(+previous.testing, +state.testing, press);
      const nulling = state.mode === "Ω" && state.nulled && !previous.nulled;
      const stroke = MathUtils.smoothstep(fraction, 0.04, 0.32) - MathUtils.smoothstep(fraction, 0.66, 0.96);
      zero.position.z = nullCentre[2] - (nulling ? 0.107 * stroke : 0);
      if (previous.mode !== state.mode && turn > 0 && turn < 1) {
        screen({ ...state, mode: modes[Math.round(index)], display: "" });
      } else {
        const hold = nulling ? fraction < 0.36 : previous.mode !== state.mode && turn === 0;
        screen(hold ? previous : state);
      }
    }
  };
}

function lamp(b: Batch, lights: Batch, x: number, y: number, z: number, canLight: boolean) {
  b.shape(
    turned(
      [
        [0.143, 0],
        [0.141, 0.029],
        [0.123, 0.039],
        [0.1, 0.03]
      ],
      16
    ).translate(x, y, z),
    "#5b6771"
  );
  b.disc(x, y, z + 0.017, 0.111, 0.028, black, false, 16);
  b.shape(
    turned(
      [
        [0.096, 0.02],
        [0.095, 0.048],
        [0.079, 0.065],
        [0.002, 0.07]
      ],
      16
    ).translate(x, y, z),
    "#561b21"
  );
  if (canLight) {
    lights.disc(x, y, z + 0.063, 0.104, 0.021, "#ff391a", false, 16);
    lights.disc(x, y, z + 0.075, 0.07, 0.012, "#ffbe62", false, 16);
    lights.disc(x, y, z + 0.082, 0.047, 0.006, "#fffae1", false, 12);
  }
}

function provingUnit(b: Batch, lights: Batch) {
  const x = 1.75;
  b.shape(mould(capsule(3.572, 3.198, 0.32), 0, 0.636, 0.129).translate(x, 0, 0), black, "rubber");
  b.shape(mould(capsule(3.571, 3.142, 0.23), 0.414, 0.947, 0.107).translate(x, 0, 0), amber);
  b.shape(mould(capsule(3.304, 2.801, 0.19), 0.847, 0.965, 0.052).translate(x, 0, 0), black, "rubber");
  b.shape(mould(capsule(3.204, 2.675, 0.155), 0.911, 0.989, 0.028).translate(x, 0, 0), graphite);
  for (const side of [-1, 1]) {
    for (const y of [-1.142, 1.142]) screw(b, x + side * 1.387, y, 0.996);
    for (let i = -3; i <= 3; i++) {
      b.shape(
        new RoundedBoxGeometry(0.154, 0.116, 0.803, 1, 0.05).translate(x + side * 1.838, i * 0.197, 0.477),
        rubber,
        "rubber"
      );
    }
  }
  b.label(x, 1.034, 0.996, 2.267, 0.365, "PROVING UNIT", white);
  b.shape(new RingGeometry(0.17, 0.207, 3, 1, Math.PI / 2).translate(x, 0.126, 0.997), amber);
  b.label(x, 0.119, 1.001, 0.072, 0.194, "!", amber);
  b.label(x, -0.877, 0.996, 1.448, 0.513, "230 V~", amber);
  b.box(x, -0.506, 0.994, 2.409, 0.022, 0.006, "#576876");
  b.label(x - 1.0, -0.884, 0.996, 0.426, 0.172, "AC", white);
  lamp(b, lights, x + 1.019, -0.866, 0.99, true);

  function contact(cx: number): Position {
    const cy = 0.14;
    // The tip seats on a small brass cup down inside the insulating lip.
    b.disc(cx, cy, 1.01, 0.571, 0.084, black, "rubber", 36);
    b.shape(
      turned(
        [
          [0.528, 1.032],
          [0.53, 1.093],
          [0.502, 1.119],
          [0.454, 1.119],
          [0.438, 1.153],
          [0.37, 1.173],
          [0.294, 1.166]
        ],
        36
      ).translate(cx, cy, 0),
      "#c8d1cd"
    );
    b.shape(
      turned(
        [
          [0.372, 1.14],
          [0.366, 1.25],
          [0.341, 1.328],
          [0.313, 1.353],
          [0.264, 1.351],
          [0.223, 1.323],
          [0.196, 1.248],
          [0.196, 1.155]
        ],
        32
      ).translate(cx, cy, 0),
      "#d93226"
    );
    b.disc(cx, cy, 1.147, 0.227, 0.065, black, false, 28);
    b.shape(
      turned(
        [
          [0.133, 1.17],
          [0.128, 1.211],
          [0.097, 1.225],
          [0.057, 1.201],
          [0.047, 1.186]
        ],
        24
      ).translate(cx, cy, 0),
      "#eebe76",
      "brass"
    );
    b.disc(cx, cy, 1.19, 0.057, 0.02, "#342317", false, 16);
    return [cx, cy, 1.2];
  }
  return { P1: contact(x - 0.844), P2: contact(x + 0.844) };
}

function voltageIndicator(parts: Parts) {
  const body = parts.batch();
  const lights = parts.batch();
  const x = leds.centre[0];
  const anchors: Record<"red" | "black", Position> = { black: [x - 0.9, 1.46, 1.21], red: [x + 0.9, 1.46, 1.21] };
  // Broad shoulders protect the two cable exits. The grip narrows below
  // the shoulders, leaving a continuous insulated surround for the lens.
  const s = new Shape();
  s.moveTo(-0.922, 1.855);
  s.lineTo(0.922, 1.855);
  s.quadraticCurveTo(1.201, 1.855, 1.201, 1.56);
  s.lineTo(1.201, 1.27);
  s.bezierCurveTo(1.201, 1.069, 1.017, 1.004, 1.017, 0.736);
  s.lineTo(0.953, -1.529);
  s.quadraticCurveTo(0.939, -1.855, 0.609, -1.855);
  s.lineTo(-0.609, -1.855);
  s.quadraticCurveTo(-0.939, -1.855, -0.953, -1.529);
  s.lineTo(-1.017, 0.736);
  s.bezierCurveTo(-1.017, 1.004, -1.201, 1.069, -1.201, 1.27);
  s.lineTo(-1.201, 1.56);
  s.quadraticCurveTo(-1.201, 1.855, -0.922, 1.855);
  body.shape(mould(s, 0, 0.711, 0.128).scale(1, 1.038, 1).translate(x, 0, 0), black, "rubber");
  body.shape(mould(s, 0.346, 0.96, 0.087).scale(0.996, 1.01, 1).translate(x, 0, 0), amber);
  body.shape(mould(s, 0.85, 1.005, 0.04).scale(0.974, 0.952, 1).translate(x, 0, 0), graphite);
  jack(body, anchors.black, "#22272d");
  jack(body, anchors.red, "#df2636");
  body.label(x, 1.455, 1.016, 1.172, 0.29, "SPARKY", white);
  body.shape(
    mould(capsule(leds.width, leds.height, 0.172), 0.978, 1.074, 0.042).translate(x, leds.centre[1], 0),
    "#536069"
  );
  body.shape(mould(capsule(1.512, 2.458, 0.141), 1.021, 1.091, 0.029).translate(x, leds.centre[1], 0), "#10161e");
  [12, 24, 50, 120, 230, 400, 690].forEach((volts, i) => {
    const y = -1.149 + 0.34 * i;
    body.label(x - 0.285, y, 1.097, 0.628, 0.322, String(volts), white);
    lamp(body, lights, x + 0.323, y, 1.092, volts <= 230);
  });
  body.label(x, -1.582, 1.014, 1.155, 0.264, "2-POLE   V~", amber);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 7; i++) {
      const grip = new RoundedBoxGeometry(0.169, 0.133, 0.728, 1, 0.063);
      grip.rotateZ(side * -0.19).translate(x + side * (1.089 - i * 0.008), 0.627 - i * 0.266, 0.507);
      body.shape(grip, rubber, "rubber");
    }
    screw(body, x + side * 0.718, -1.539, 1.008);
  }

  const points = provingUnit(body, lights);
  const group = body.finish();
  const active = lights.finish();
  // Keep the lit LED cores visible even when a probe shadows the case.
  for (const mesh of active.children) {
    if (mesh instanceof Mesh) {
      mesh.material = new MeshBasicMaterial({ vertexColors: true, toneMapped: false });
      mesh.castShadow = mesh.receiveShadow = false;
    }
  }
  active.visible = false;
  group.add(active);
  return { group, anchors, points, active };
}

export function createInstruments() {
  const parts = createParts();
  const group = new Group();
  const indicator = voltageIndicator(parts);
  const tester = multifunctionTester(parts);
  const anchors = { ...indicator.anchors };
  const controls: Record<string, Position> = { dial: dialCentre, test: testCentre, null: nullCentre };
  const points: Record<string, Position> = indicator.points;
  const lamps = readout(leds),
    screen = readout(lcd);
  indicator.group.add(lamps.frame);
  tester.group.add(screen.frame);
  tester.group.visible = false;
  group.add(indicator.group, tester.group);
  return {
    group,
    controls,
    get readout() {
      return indicator.group.visible ? lamps : screen;
    },
    highlightReading(show: boolean) {
      lamps.frame.visible = screen.frame.visible = show;
    },
    points,
    anchors,
    update(state: InstrumentState, previous = state, fraction = 1) {
      const active = fraction < 0.5 ? previous : state;
      indicator.group.visible = active.indicator;
      tester.group.visible = !active.indicator;
      Object.assign(anchors, active.indicator ? indicator.anchors : tester.anchors);
      if (active.indicator) indicator.active.visible = active.display === "230 V";
      else if (previous.indicator !== state.indicator) tester.update(active, active, 1);
      else tester.update(state, previous, fraction);
    }
  };
}
