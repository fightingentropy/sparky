import {
  BoxGeometry, BufferGeometry, CanvasTexture, CatmullRomCurve3, Color, CylinderGeometry,
  Float32BufferAttribute, Group, Mesh, MeshStandardMaterial, PlaneGeometry, SRGBColorSpace,
  TubeGeometry, Vector3,
} from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

export type Position = [number, number, number];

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
  map.anisotropy = 4;
  const material = new MeshStandardMaterial({ map, alphaTest: 0.25, roughness: 0.68 });
  let left = 0;
  let top = 0;
  let rowHeight = 0;

  function print(x: number, y: number, z: number, w: number, h: number,
    text: string, colour: string, background?: string) {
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
      uv.setXY(i, (left + uv.getX(i) * width) / canvas.width,
        1 - (top + (1 - uv.getY(i)) * height) / canvas.height);
    }
    left += width + 12;
    rowHeight = Math.max(rowHeight, height + 12);
    map.needsUpdate = true;
    return face;
  }
  return { material, print };
}

// Combine all fixed details, including screws and printing, into at most three
// draw calls. Make a new batch only for pieces that move independently.
export function createParts() {
  const enamel = new MeshStandardMaterial({ vertexColors: true, roughness: 0.53 });
  const metalwork = new MeshStandardMaterial({ vertexColors: true, roughness: 0.31, metalness: 0.53 });
  let sheet: ReturnType<typeof makeSheet> | undefined;
  function batch() {
    const plastic: BufferGeometry[] = [];
    const metal: BufferGeometry[] = [];
    const markings: BufferGeometry[] = [];

    function shape(geometry: BufferGeometry, colour: string, metallic = false) {
      const g = geometry.index ? geometry.toNonIndexed() : geometry;
      const tint = new Color(colour);
      const colours = new Float32Array(3 * g.attributes.position.count);
      for (let i = 0; i < colours.length; i += 3) tint.toArray(colours, i);
      g.setAttribute("color", new Float32BufferAttribute(colours, 3));
      g.deleteAttribute("uv");
      (metallic ? metal : plastic).push(g);
    }

    function box(x: number, y: number, z: number, w: number, h: number, d: number,
      colour: string, bevel = 0, metallic = false) {
      const g = bevel ? new RoundedBoxGeometry(w, h, d, 2, bevel) : new BoxGeometry(w, h, d);
      shape(g.translate(x, y, z), colour, metallic);
    }

    function disc(x: number, y: number, z: number, r: number, d: number,
      colour: string, metallic = false, sides = 28) {
      shape(new CylinderGeometry(r, r, d, sides).rotateX(Math.PI / 2).translate(x, y, z), colour, metallic);
    }

    function tube(path: Position[], radius: number, colour: string, metallic = false) {
      const curve = new CatmullRomCurve3(path.map(p => new Vector3(...p)));
      shape(new TubeGeometry(curve, path.length * 5, radius, 12), colour, metallic);
    }

    function label(x: number, y: number, z: number, w: number, h: number,
      text: string, colour: string, background?: string) {
      sheet ??= makeSheet();
      markings.push(sheet.print(x, y, z, w, h, text, colour, background));
    }

    function finish() {
      const group = new Group();
      for (const [geometries, material] of [
        [plastic, enamel], [metal, metalwork], [markings, sheet?.material]
      ] as const) {
        if (!geometries.length || !material) continue;
        const mesh = new Mesh(mergeGeometries(geometries), material);
        mesh.castShadow = geometries !== markings;
        mesh.receiveShadow = true;
        group.add(mesh);
        geometries.length = 0;
      }
      return group;
    }

    return { shape, box, disc, tube, label, finish };
  }

  return { batch };
}
