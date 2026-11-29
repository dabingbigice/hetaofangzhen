// 诊断用：把滑道俯视轮廓（底板/舌板/各墙条）画成 SVG，用于定位尖角位置。
import { createRequire } from "node:module";
import { writeFileSync } from "node:fs";
const require = createRequire(import.meta.url);
const D = require("./devices-dbg.cjs");

const p = D.defaultParams("slide");
const paths = D.slidePaths(p);
const W = 1400, H = 1000;
// 俯视：x（下游）向右，z（B 侧）向上
const X0 = -0.08, X1 = 0.95, Z0 = -0.5, Z1 = 0.5;
const sx = W / (X1 - X0), sz = H / (Z1 - Z0);
const px = (x) => ((x - X0) * sx).toFixed(1);
const pz = (z) => ((Z1 - z) * sz).toFixed(1);
const poly = (pts, fill, stroke, extra = "") =>
  `<polygon points="${pts.map(([x, z]) => `${px(x)},${pz(z)}`).join(" ")}" fill="${fill}" stroke="${stroke}" stroke-width="1.2" ${extra}/>`;

// 与 wallStrip 相同的偏移算法
const strip = (pts, o1, o2) => {
  const n = pts.map((_, i) => {
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(pts.length - 1, i + 1)];
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const l = Math.hypot(dx, dy) || 1;
    return [-dy / l, dx / l];
  });
  const outer = pts.map((q, i) => [q[0] + n[i][0] * o1, q[1] + n[i][1] * o1]);
  const inner = pts.map((q, i) => [q[0] + n[i][0] * o2, q[1] + n[i][1] * o2]).reverse();
  return [...outer, ...inner];
};

let svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" style="background:#fff">`;
svg += poly(paths.floor, "#d9dde2", "#555");
svg += poly(paths.tongue, "#c4cad2", "#777");
const walls = [
  ["left", paths.left, -0.016, 0, "#f3b0a8"],
  ["right", paths.right, 0.016, 0, "#f3d0a8"],
  ["innerL", paths.innerL, 0.008, -0.008, "#a8c8f3"],
  ["innerR", paths.innerR, 0.008, -0.008, "#a8e6a8"],
  ["plowL", paths.plowL, 0.008, -0.008, "#e3a8f3"],
  ["plowR", paths.plowR, 0.008, -0.008, "#f3e6a8"],
  ["plowN", paths.plowN, 0.008, -0.008, "#ffa500"],
];
for (const [, pts, o1, o2, c] of walls) svg += poly(strip(pts, o1, o2), c, "#222");
// 凸轮位置
svg += `<circle cx="${px(p.trunk - 0.06)}" cy="${pz(0.03)}" r="${0.08 * sx}" fill="#333" opacity="0.55"/>`;
// 关键点
for (const [name, q] of [["aL", paths.plowL[0]], ["aR", paths.plowR[0]], ["Linner0", paths.plowL.at(-1)], ["Rinner0", paths.plowR.at(-1)]]) {
  svg += `<circle cx="${px(q[0])}" cy="${pz(q[1])}" r="4" fill="#f00"/>`;
  svg += `<text x="${+px(q[0]) + 8}" y="${+pz(q[1]) - 8}" font-size="22" fill="#f00">${name}</text>`;
}
svg += `<text x="20" y="40" font-size="24">俯视图：右=下游 x，上=B 侧 z。橙=plowN 紫=plowL 黄=plowR 蓝=innerL 绿=innerR</text>`;
svg += `</svg>`;
writeFileSync(new URL("./slide-top.svg", import.meta.url), svg);
console.log("plowL", JSON.stringify(paths.plowL));
console.log("plowR", JSON.stringify(paths.plowR));
console.log("plowN", JSON.stringify(paths.plowN.map((q) => q.map((v) => +v.toFixed(4)))));
console.log("innerL head", JSON.stringify(paths.innerL.slice(0, 4).map((q) => q.map((v) => +v.toFixed(4)))));
console.log("innerR head", JSON.stringify(paths.innerR.slice(0, 4).map((q) => q.map((v) => +v.toFixed(4)))));
console.log("tongue head", JSON.stringify(paths.tongue.slice(0, 3).map((q) => q.map((v) => +v.toFixed(4)))), "last", JSON.stringify(paths.tongue.slice(-3).map((q) => q.map((v) => +v.toFixed(4)))));
