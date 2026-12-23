import type { Plugin } from "vite";

/**
 * Lets the 3D board leave out the parts of three.js it never uses.
 *
 * three's published build is two large files, and @react-three/fiber imports
 * everything in them, so the board had to download all of it too. This resolves
 * `three` to its module sources instead, and gives the board an entry of its
 * own. Both entries re-export the same modules: nothing is loaded twice.
 */
export function splitThree(): Plugin {
  return {
    name: "sparky-split-three",
    apply: "build",
    enforce: "pre",
    async resolveId(id, importer) {
      if (id !== "three") return;
      const entry = await this.resolve("three/src/Three.js", importer, { skipSelf: true });
      if (!entry) throw new Error("Could not find the module sources of three.js");
      const isForBoard = /[\\/]src[\\/]practice[\\/]|[\\/]three[\\/]examples[\\/]/.test(importer ?? "");
      return isForBoard ? entry.id : `${entry.id}?all`;
    }
  };
}
