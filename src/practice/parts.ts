import {
  BoxGeometry,
  BufferGeometry,
  CanvasTexture,
  CatmullRomCurve3,
  Color,
  CylinderGeometry,
  DataTexture,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshStandardMaterial,
  LinearFilter,
  LinearMipmapLinearFilter,
  PlaneGeometry,
  RepeatWrapping,
  SRGBColorSpace,
  TubeGeometry,
  Vector3
} from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

export type Position = [number, number, number];

// The lighting rig supplies real reflections. Treat the different mouldings,
// plated parts and cable sleeving separately under that same light.
const finishes = {
  plastic: { roughness: 0.41, metalness: 0, grain: 0.065 },
  vinyl: { roughness: 0.33, metalness: 0, grain: 0 },
  rubber: { roughness: 0.75, metalness: 0, grain: 0.27 },
  paint: { roughness: 0.54, metalness: 0.09, grain: 0.18 },
  copper: { roughness: 0.31, metalness: 0.83, grain: 0 },
  brass: { roughness: 0.26, metalness: 0.77, grain: 0 },
  steel: { roughness: 0.3, metalness: 0.7, grain: 0 }
};
type Surface = keyof typeof finishes;
export type Finish = Surface | boolean;

// Fixed-seed microtexture. Mipmaps average the grain back to a flat normal
// when the camera pulls out, avoiding sparkle on a moving probe or lever.
function stipple() {
  const size = 128;
  const bytes = new Uint8Array(size * size * 4);
  let seed = 37;
  const random = () => ((seed = Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  for (let i = 0; i < bytes.length; i += 4) {
    const x = random() - 0.5,
      y = random() - 0.5;
    bytes[i] = (1 + x) * 127.5;
    bytes[i + 1] = (1 + y) * 127.5;
    bytes[i + 2] = (1 + Math.sqrt(1 - x * x - y * y)) * 127.5;
    bytes[i + 3] = 255;
  }
  const map = new DataTexture(bytes, size, size);
  map.wrapS = map.wrapT = RepeatWrapping;
  map.generateMipmaps = true;
  map.magFilter = LinearFilter;
  map.minFilter = LinearMipmapLinearFilter;
  map.needsUpdate = true;
  return map;
}

// A single sheet of screen-printed markings per model. Keep a gutter around each
// label so the next one doesn't bleed through at lower mip levels.
function makeSheet() {
  const canvas = document.createElement("canvas");
  canvas.width = 2048;
  canvas.height = 1024;
  const ctx = canvas.getContext("2d")!;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 8;
  const material = new MeshStandardMaterial({ map, alphaTest: 0.25, roughness: 0.68 });
  let left = 0;
  let top = 0;
  let rowHeight = 0;

  function print(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    text: string,
    colour: string,
    background?: string
  ) {
    const width = Math.ceil(w * 200);
    const height = Math.ceil(h * 200);
    if (left + width > canvas.width) {
      top += rowHeight;
      left = rowHeight = 0;
    }
    if (top + height > canvas.height) throw new Error("Too many markings on one sheet");
    if (background) {
      ctx.fillStyle = background;
      ctx.fillRect(left, top, width, height);
    }
    ctx.fillStyle = colour;
    ctx.font = `bold ${height * 0.78}px Arial, sans-serif`;
    ctx.fillText(text, left + width / 2, top + height * 0.53, width * 0.94);
    const face = new PlaneGeometry(w, h).translate(x, y, z);
    const uv = face.attributes.uv;
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, (left + uv.getX(i) * width) / canvas.width, 1 - (top + (1 - uv.getY(i)) * height) / canvas.height);
    }
    left += width + 12;
    rowHeight = Math.max(rowHeight, height + 12);
    map.needsUpdate = true;
    return face;
  }
  return { material, print };
}

// One draw per finish for a whole assembly. Only moving parts need a
// separate batch, and they share materials and a label sheet with the body.
export function createParts() {
  const materials = new Map<Surface, MeshStandardMaterial>();
  let grainMap: DataTexture | undefined;
  let sheet: ReturnType<typeof makeSheet> | undefined;
  function surface(key: Surface) {
    let material = materials.get(key);
    if (!material) {
      const { roughness, metalness, grain } = finishes[key];
      material = new MeshStandardMaterial({ vertexColors: true, roughness, metalness });
      material.name = key;
      if (grain) {
        material.normalMap = grainMap ??= stipple();
        material.normalScale.setScalar(grain);
      }
      materials.set(key, material);
    }
    return material;
  }

  function batch() {
    const layers = new Map<MeshStandardMaterial, BufferGeometry[]>();
    function add(material: MeshStandardMaterial, geometry: BufferGeometry) {
      const layer = layers.get(material);
      if (layer) layer.push(geometry);
      else layers.set(material, [geometry]);
    }

    function shape(geometry: BufferGeometry, colour: string, finish: Finish = false) {
      const g = geometry.index ? geometry.toNonIndexed() : geometry;
      const material = surface(typeof finish === "boolean" ? (finish ? "steel" : "plastic") : finish);
      const tint = new Color(colour);
      const { position, normal } = g.attributes;
      const colours = new Float32Array(3 * position.count);
      for (let i = 0; i < colours.length; i += 3) tint.toArray(colours, i);
      g.setAttribute("color", new Float32BufferAttribute(colours, 3));
      if (material.normalMap) {
        // Project per triangle in model units, so speckle size is the same
        // on a large flat panel and its much smaller raised details.
        const uv = new Float32BufferAttribute(new Float32Array(position.count * 2), 2);
        for (let i = 0; i < position.count; i += 3) {
          const x = Math.abs(normal.getX(i)),
            y = Math.abs(normal.getY(i)),
            z = Math.abs(normal.getZ(i));
          for (let j = i; j < i + 3; j++) {
            const u = x > z && x >= y ? position.getZ(j) : position.getX(j);
            const v = y > z && y > x ? position.getZ(j) : position.getY(j);
            uv.setXY(j, u * 0.68, v * 0.68);
          }
        }
        g.setAttribute("uv", uv);
      } else g.deleteAttribute("uv");
      add(material, g);
    }

    function box(
      x: number,
      y: number,
      z: number,
      w: number,
      h: number,
      d: number,
      colour: string,
      bevel = 0,
      metallic: Finish = false
    ) {
      const g = bevel ? new RoundedBoxGeometry(w, h, d, bevel <= 0.045 ? 1 : 2, bevel) : new BoxGeometry(w, h, d);
      shape(g.translate(x, y, z), colour, metallic);
    }

    function disc(
      x: number,
      y: number,
      z: number,
      r: number,
      d: number,
      colour: string,
      metallic: Finish = false,
      sides = 28
    ) {
      shape(new CylinderGeometry(r, r, d, sides).rotateX(Math.PI / 2).translate(x, y, z), colour, metallic);
    }

    function tube(path: Position[], radius: number, colour: string, metallic: Finish = false) {
      const curve = new CatmullRomCurve3(path.map((p) => new Vector3(...p)));
      shape(new TubeGeometry(curve, path.length * 5, radius, 12), colour, metallic);
    }

    function label(
      x: number,
      y: number,
      z: number,
      w: number,
      h: number,
      text: string,
      colour: string,
      background?: string
    ) {
      sheet ??= makeSheet();
      add(sheet.material, sheet.print(x, y, z, w, h, text, colour, background));
    }

    function finish() {
      const group = new Group();
      for (const [material, geometries] of layers) {
        const mesh = new Mesh(mergeGeometries(geometries), material);
        mesh.castShadow = material !== sheet?.material;
        mesh.receiveShadow = true;
        group.add(mesh);
      }
      layers.clear();
      return group;
    }

    return { shape, box, disc, tube, label, finish };
  }

  return { batch };
}
