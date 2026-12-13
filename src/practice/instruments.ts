import {
  BoxGeometry, CanvasTexture, Group, MathUtils, Mesh, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace
} from "three";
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

const amber = "#f4ac18";
const graphite = "#242e36";
const black = "#10171b";
const rubber = "#37434e";
const white = "#eff4f5";

const dialAngle = (index: number) => (125 - 250 * index / (modes.length - 1)) * Math.PI / 180;
const dialIndex = (mode: string) => Math.max(0, modes.findIndex(label => label === mode));
const dialCentre: Position = [1.88, -0.23, 1.32];
const testCentre: Position = [-2.12, -1.22, 1.23];
const nullCentre: Position = [-0.35, -1.22, 1.23];

// Each lens is drawn as seven bevelled segments. Unlit segments stay just
// visible under the LCD's polariser.
function numberOnGlass(ctx: CanvasRenderingContext2D, digits: string, x: number) {
  const masks = [0x3f, 0x06, 0x5b, 0x4f, 0x66, 0x6d, 0x7d, 0x07, 0x7f, 0x6f];
  const bars = [[0, 0], [64, 0], [64, 64], [0, 128], [0, 64], [0, 0], [0, 64]];
  ctx.save();
  ctx.translate(x, 93);
  ctx.transform(1, 0, -0.07, 1, 0, 0);
  for (const char of digits) {
    if (char === ".") {
      ctx.fillRect(0, 119, 17, 17);
      ctx.translate(38, 0);
      continue;
    }
    const mask = masks[Number(char)];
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
  canvas.width = 640;
  canvas.height = 280;
  const ctx = canvas.getContext("2d")!;
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  const glass = new Mesh(new PlaneGeometry(3.35, 1.47), new MeshBasicMaterial({ map, toneMapped: false }));
  glass.position.set(-1.37, 0.27, 1.116);
  parent.add(glass);

  let previous = "";
  return ({ mode, display, testing, nulled }: InstrumentState) => {
    const key = [mode, display, testing, nulled].join("|");
    if (previous === key) return;
    previous = key;

    const on = mode !== "OFF";
    const background = ctx.createLinearGradient(0, 0, 32, 280);
    background.addColorStop(0, on ? "#9daf8d" : "#74847e");
    background.addColorStop(0.12, on ? "#dbf4bc" : "#9ba9a3");
    background.addColorStop(1, on ? "#c7e7b3" : "#8b9995");
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, 640, 280);
    map.needsUpdate = true;
    if (!on) return;

    ctx.fillStyle = "#152c24";
    ctx.font = "bold 30px Arial";
    ctx.textAlign = "left";
    const range = mode === "RCD" ? "RCD  30 mA  ×1" : mode === "500 V" ? "500 V DC" : mode;
    ctx.fillText(range, 28, 46);
    if (nulled && mode === "Ω") ctx.fillText("NULL", 154, 46);
    if (testing) ctx.fillText("TEST", 398, 46);
    ctx.strokeStyle = ctx.fillStyle;
    ctx.lineWidth = 4;
    ctx.strokeRect(548, 23, 52, 22);
    ctx.fillRect(604, 29, 5, 10);
    for (let i = 0; i < 3; i++) ctx.fillRect(553 + i * 15, 28, 12, 12);

    const reading = /^(>?)(\d{1,4}(?:\.\d+)?)\s*(.*)$/.exec(display);
    ctx.textAlign = "right";
    if (reading && reading[2].length <= 5) {
      const [, prefix, digits, unit] = reading;
      const start = 469 - digits.replace(".", "").length * 99 - (digits.includes(".") ? 38 : 0);
      numberOnGlass(ctx, digits, start);
      ctx.font = "bold 68px Arial";
      ctx.fillText(prefix, start - 20, 179);
      ctx.fillText(unit, 612, 220, 149);
    } else {
      ctx.font = "bold 128px Menlo, monospace";
      ctx.fillText(display || "–––", 559, 208, 490);
    }
  };
}

function screw(b: Batch, x: number, y: number, z: number) {
  b.disc(x, y, z, 0.112, 0.018, black);
  b.disc(x, y, z + 0.012, 0.076, 0.016, "#acb8be", true, 16);
  b.disc(x, y, z + 0.022, 0.042, 0.007, graphite, false, 6);
}

function jack(b: Batch, [x, y, z]: Position, colour: string) {
  b.disc(x, y, z - 0.172, 0.248, 0.088, black);
  b.disc(x, y, z - 0.093, 0.214, 0.092, colour);
  b.disc(x, y, z - 0.047, 0.156, 0.062, graphite);
  b.disc(x, y, z - 0.021, 0.123, 0.042, colour);
}

function selector(parts: Parts, b: Batch) {
  const [x, y] = dialCentre;
  b.disc(x, y, 1.02, 0.82, 0.06, black, false, 64);
  b.disc(x, y, 1.049, 0.77, 0.02, "#687784", true, 64);
  modes.forEach((mode, i) => {
    const angle = dialAngle(i);
    const dx = -Math.sin(angle);
    const dy = Math.cos(angle);
    b.label(x + 1.14 * dx, y + 1.14 * dy, 1.014, 0.72, 0.275, mode, i === 0 ? amber : white);
    b.shape(new BoxGeometry(0.044, 0.115, 0.012)
      .translate(0, 0.904, 0).rotateZ(angle).translate(x, y, 1.01), amber);
  });
  const knob = parts.batch();
  knob.disc(0, 0, -0.182, 0.71, 0.244, black, false, 48);
  for (let i = 0; i < 36; i++) {
    knob.shape(new BoxGeometry(0.058, 0.07, 0.198)
      .translate(0, 0.705, -0.17).rotateZ(i * Math.PI / 18), rubber);
  }
  knob.disc(0, 0, -0.066, 0.682, 0.058, rubber, false, 48);
  knob.disc(0, 0, -0.044, 0.636, 0.049, graphite, false, 48);
  knob.box(0, 0, -0.004, 0.35, 1.17, 0.123, black, 0.056);
  knob.box(0, 0.377, 0.047, 0.12, 0.406, 0.043, amber, 0.02);
  for (let i = 0; i < 5; i++) knob.box(0, 0.03 - i * 0.114, 0.057, 0.25, 0.036, 0.035, rubber);
  const dial = knob.finish();
  dial.position.set(...dialCentre);
  return dial;
}

function multifunctionTester(parts: Parts) {
  const body = parts.batch();
  body.box(0, 0, 0.34, 7.75, 3.95, 0.68, black, 0.30);
  body.box(0, 0, 0.59, 7.61, 3.97, 0.69, amber, 0.29);
  body.box(0, 0, 0.88, 6.75, 3.58, 0.25, graphite, 0.12);
  for (const side of [-1, 1]) {
    const x = side * 3.59;
    body.box(x, 0, 0.544, 0.59, 3.88, 1.045, black, 0.24);
    for (let i = -4; i <= 4; i++) {
      body.box(x, i * 0.286, 0.772, 0.63, 0.169, 0.655, rubber, 0.08);
    }
    screw(body, x, 1.53, 1.067);
    screw(body, x, -1.53, 1.067);
  }
  body.label(-0.55, 1.43, 1.014, 1.72, 0.374, "SPARKY", white);
  body.label(0.81, 1.43, 1.014, 0.85, 0.285, "MFT", black, amber);
  body.label(-2.18, 1.43, 1.014, 0.53, 0.213, "COM", white);
  body.label(2.3, 1.43, 1.014, 0.35, 0.22, "L", white);
  const anchors: Record<"red" | "black", Position> = { black: [-2.8, 1.43, 1.21], red: [2.8, 1.43, 1.21] };
  jack(body, anchors.black, "#080e13");
  jack(body, anchors.red, "#d92839");
  body.box(-1.37, 0.27, 1.043, 3.61, 1.739, 0.13, black, 0.064);
  body.box(-1.37, 0.27, 1.105, 3.44, 1.56, 0.017, "#687571");
  const dial = selector(parts, body);
  body.label(1.88, -1.47, 1.014, 1.74, 0.20, "INSTALLATION TESTER", "#aab6bb");

  function button(position: Position, width: number, text: string, colour: string) {
    const [x, y] = position;
    body.box(x, y, 1.013, width + 0.147, 0.786, 0.106, black, 0.05);
    const key = parts.batch();
    key.box(0, 0, -0.116, width, 0.651, 0.228, colour, 0.108);
    key.label(0, 0, 0.003, width - 0.25, 0.402, text, black);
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
    },
  };
}

function voltageIndicator(parts: Parts) {
  const body = parts.batch();
  const x = -2.03;
  const anchors: Record<"red" | "black", Position> = { black: [x - 0.9, 1.46, 1.21], red: [x + 0.9, 1.46, 1.21] };
  body.box(x, 0, 0.45, 2.63, 4.12, 0.90, black, 0.3);
  body.box(x, 0, 0.636, 2.47, 3.93, 0.633, amber, 0.28);
  body.box(x, 0, 0.85, 2.32, 3.67, 0.31, graphite, 0.147);
  jack(body, anchors.black, "#080e13");
  jack(body, anchors.red, "#d92839");
  body.label(x, 1.455, 1.017, 1.1, 0.30, "SPARKY", white);
  body.box(x, -0.13, 1.008, 1.67, 2.57, 0.073, black, 0.035);
  const lamps = parts.batch();
  [12, 24, 50, 120, 230, 400, 690].forEach((volts, i) => {
    const y = -1.15 + 0.34 * i;
    body.label(x - 0.30, y, 1.052, 0.7, 0.31, String(volts), white);
    body.disc(x + 0.32, y, 1.054, 0.133, 0.023, rubber);
    body.disc(x + 0.32, y, 1.068, 0.101, 0.025, "#55282b");
    if (volts <= 230) {
      lamps.disc(x + 0.32, y, 1.081, 0.108, 0.02, "#ff3a18");
      lamps.disc(x + 0.32, y, 1.094, 0.061, 0.013, "#ffc061");
    }
  });
  body.label(x, -1.6, 1.014, 1.12, 0.283, "V   AC", amber);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 6; i++) body.box(x + side * 1.255, 0.52 - i * 0.26, 0.51, 0.18, 0.143, 0.61, rubber, 0.067);
    screw(body, x + side * 0.92, -1.59, 1.007);
  }

  const prover = 1.75;
  body.box(prover, 0, 0.41, 3.83, 3.46, 0.82, rubber, 0.30);
  body.box(prover, 0, 0.691, 3.72, 3.29, 0.478, amber, 0.23);
  body.box(prover, 0, 0.925, 3.28, 2.76, 0.131, graphite, 0.059);
  body.label(prover, 1.03, 0.999, 2.58, 0.334, "PROVING UNIT", white);
  body.label(prover, -0.907, 0.999, 2.35, 0.52, "230 V~", amber);
  for (const side of [-1, 1]) {
    screw(body, prover + side * 1.448, 1.166, 0.996);
    screw(body, prover + side * 1.448, -1.166, 0.996);
  }

  function contact(cx: number): Position {
    const cy = 0.14;
    body.disc(cx, cy, 1, 0.574, 0.089, black);
    body.disc(cx, cy, 1.066, 0.508, 0.126, "#9da9ad");
    body.disc(cx, cy, 1.133, 0.433, 0.042, white);
    body.disc(cx, cy, 1.158, 0.324, 0.025, rubber);
    body.disc(cx, cy, 1.173, 0.258, 0.019, black);
    body.disc(cx, cy, 1.183, 0.144, 0.018, "#e5bc63", true);
    body.disc(cx, cy, 1.193, 0.088, 0.014, black);
    return [cx, cy, 1.2];
  }
  const points = { P1: contact(prover - 0.844), P2: contact(prover + 0.844) };
  const group = body.finish();
  const active = lamps.finish();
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
  tester.group.visible = false;
  group.add(indicator.group, tester.group);
  return {
    group,
    controls,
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
    },
  };
}
