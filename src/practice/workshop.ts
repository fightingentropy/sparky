import {
  DataTexture,
  DataUtils,
  DirectionalLight,
  EquirectangularReflectionMapping,
  Group,
  HalfFloatType,
  HemisphereLight,
  LinearFilter,
  Mesh,
  PlaneGeometry,
  RGBAFormat,
  Scene,
  ShadowMaterial
} from "three";
import { createParts } from "./parts";

// Build a compact, linear HDR reflection map locally, including on offline
// iPhones. Three prefilters the light panels once for all the surface finishes.
function workshopLight() {
  const width = 512,
    height = width / 2;
  const pixels = new Uint16Array(width * height * 4);
  const half = DataUtils.toHalfFloat;
  let offset = 0;
  for (let row = 0; row < height; row++) {
    const latitude = Math.PI * ((row + 0.5) / height - 0.5);
    const y = Math.sin(latitude),
      radius = Math.cos(latitude);
    for (let column = 0; column < width; column++) {
      const longitude = 2 * Math.PI * ((column + 0.5) / width - 0.5);
      const x = radius * Math.cos(longitude),
        z = radius * Math.sin(longitude);
      // A pair of ceiling strips, a high window to the right and a
      // warm work light. Leave a dark gap straight ahead to cut glare.
      const strip = y > 0.74 && Math.abs(x) < 0.54 && Math.abs(Math.abs(z) - 0.31) < 0.056;
      const window = x > 0.6 && y > -0.32 && y < 0.57 && Math.abs(z - 0.24) < 0.33 && Math.abs(z - 0.24) > 0.019;
      const task = z > 0.38 && x < -0.3 && x > -0.78 && y > 0.21 && y < 0.63;
      const sky = 0.105 + 0.072 * y + (strip ? 3.4 : 0);
      const cool = window ? 1.63 : 0,
        warm = task ? 2.26 : 0;
      pixels[offset++] = half(sky + cool * 0.82 + warm);
      pixels[offset++] = half(sky + cool * 0.94 + warm * 0.94);
      pixels[offset++] = half(sky * 1.04 + cool + warm * 0.84);
      pixels[offset++] = half(1);
    }
  }
  const texture = new DataTexture(pixels, width, height, RGBAFormat, HalfFloatType);
  texture.mapping = EquirectangularReflectionMapping;
  texture.magFilter = texture.minFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

// The case moves with the instrument when the bench changes orientation.
// Its padded saddles support the parked handles above the cable channels.
function instrumentCase() {
  const b = createParts().batch();
  const rubber = "#222c36",
    shell = "#43505e",
    pad = "#58636d";
  b.box(0, 0, -0.147, 10, 4.78, 0.23, rubber, 0.114, "rubber");
  b.box(0, 0, -0.044, 9.92, 4.69, 0.082, "#303b45", 0.04, "rubber");
  b.box(0, 0, 0.001, 7.89, 4.14, 0.008, "#18222b", 0.004, "rubber");
  for (const side of [-1, 1]) {
    b.box(0, side * 2.297, 0.019, 9.69, 0.148, 0.19, shell, 0.06, "paint");
    b.box(0, side * 2.3, 0.115, 9.39, 0.038, 0.009, rubber, 0, "rubber");
    b.box(side * 4.92, 0, 0.019, 0.14, 4.48, 0.19, shell, 0.058, "paint");
    b.box(side * 4.92, 0, 0.115, 0.032, 4.09, 0.008, rubber, 0, "rubber");
    for (const end of [-1, 1]) {
      b.box(side * 4.815, end * 2.209, 0.052, 0.356, 0.354, 0.234, rubber, 0.086, "rubber");
      b.disc(side * 4.799, end * 2.195, 0.171, 0.09, 0.015, "#99a1a9", "steel", 16);
      b.disc(side * 4.799, end * 2.195, 0.181, 0.054, 0.01, rubber, "steel", 6);
    }
    const x = side * 4.42;
    b.box(x, 0, 0.069, 0.84, 3.97, 0.144, pad, 0.07, "rubber");
    b.box(x, 0, 0.143, 0.55, 3.71, 0.016, "#434e5a", 0.007, "rubber");
    for (const end of [-1, 1]) {
      for (let i = 0; i < 5; i++) {
        b.box(x, end * (1.35 + i * 0.104), 0.162, 0.549, 0.044, 0.038, pad, 0.018, "rubber");
      }
    }
    // Parked tips lean outwards slightly. Match the cradle to the axis at
    // each end of the shaft so the jaws cradle the insulation and grip.
    for (const y of [0.53, -0.48]) {
      const cx = side * (4.39 + (1 - y) * 0.045);
      const r = y > 0 ? 0.079 : 0.168;
      const top = 0.82 + (1 - y) * 0.05 - r;
      b.box(cx, y, (top + 0.14) / 2, 0.59, 0.25, top - 0.14, rubber, 0.056, "rubber");
      for (const edge of [-1, 1]) {
        b.box(cx + edge * (r + 0.062), y, top + 0.027, 0.123, 0.247, 0.284, "#78828b", 0.048, "rubber");
      }
    }
  }
  return b.finish();
}

export function installWorkshop(scene: Scene, kit: Group) {
  kit.add(instrumentCase());
  scene.environment = workshopLight();
  scene.environmentIntensity = 0.65;
  const key = new DirectionalLight(0xfff4e8, 1.87);
  key.position.set(-7, 9, 17);
  key.castShadow = true;
  key.shadow.mapSize.set(1536, 1536);
  key.shadow.normalBias = 0.009;
  key.shadow.bias = -0.00016;
  key.shadow.radius = 3;
  const rim = new DirectionalLight(0xd4e8ff, 0.62);
  rim.position.set(7, 1, 3);
  // Retain the app's light/dark surface through the gaps around the case.
  const floor = new Mesh(new PlaneGeometry(50, 50), new ShadowMaterial({ opacity: 0.38 }));
  floor.position.z = -0.24;
  floor.receiveShadow = true;
  scene.add(key, rim, new HemisphereLight(0xf5f9ff, 0xc7d0df, 0.72), floor);
  return {
    fit(wide: boolean) {
      const x = wide ? 11 : 7,
        y = wide ? 6.5 : 8;
      Object.assign(key.shadow.camera, { left: -x, right: x, top: y, bottom: -y, near: 1, far: 42 });
      key.shadow.camera.updateProjectionMatrix();
    },
    dispose() {
      key.shadow.dispose();
      scene.environment?.dispose();
    }
  };
}
