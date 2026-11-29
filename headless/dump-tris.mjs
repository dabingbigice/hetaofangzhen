// 诊断：把滑道整板几何的顶面三角形导出为 JSON，供 PowerShell 画俯视图。
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const dev = require("./devices-bundle.cjs");
const geo = dev.slideSolidGeometry(dev.defaultParams("slide"));
const pos = geo.attributes.position;
const tris = [];
for (let i = 0; i < pos.count; i += 3) {
  const t = [];
  for (let k = 0; k < 3; k++) t.push([pos.getX(i + k), pos.getY(i + k), pos.getZ(i + k)]);
  tris.push(t);
}
const { writeFileSync } = await import("node:fs");
writeFileSync(new URL("./tris.json", import.meta.url), JSON.stringify(tris));
console.log("tris", tris.length, "T=", dev.defaultParams("slide").trunk);
const paths = dev.slidePaths(dev.defaultParams("slide"));
console.log("NOSE_RADIUS", dev.NOSE_RADIUS);
console.log("ridge head", JSON.stringify(paths.ridge.slice(-12 - 10, -12 + 2)));
console.log("nose pts", JSON.stringify(paths.ridge.filter((q) => q[0] > 0.5 && q[0] < 0.53)));
console.log("tongue head", JSON.stringify(paths.tongue.slice(0, 10)));
console.log("tongue tail", JSON.stringify(paths.tongue.slice(-2)));
