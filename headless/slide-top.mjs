// 诊断用：画当前滑道俯视轮廓（底板/舌板/左右外墙/分叉脊墙），标出过渡区角点。
import { createRequire } from "module";
import { writeFileSync } from "node:fs";
const require = createRequire(import.meta.url);
const D = require("./devices-dbg.cjs");

const p = D.defaultParams("slide");
const paths = D.slidePaths(p);
const W = 1500, H = 1100;
// 俯视：x（下游）向右，z（B 侧）向上
const X0 = -0.08, X1 = 1.0, Z0 = -0.45, Z1 = 0.45;
const sx = W / (X1 - X0), sz = H / (Z1 - Z0);
const px = (x) => ((x - X0) * sx).toFixed(1);
const pz = (z) => ((Z1 - z) * sz).toFixed(1);
const poly = (pts, fill, stroke, extra = "") =>
  `<polygon points="${pts.map(([x, z]) => `${px(x)},${pz(z)}`).join(" ")}" fill="${fill}" stroke="${stroke}" stroke-width="1.4" ${extra}/>`;

// 与 wallStrip 相同的偏移算法（法向 = [-dy, dx]/len）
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
svg += poly(paths.tongue, "#efe8d8", "#777");
svg += poly(strip(paths.left, -0.016, 0), "#f3b0a8", "#222");
svg += poly(strip(paths.right, 0.016, 0), "#f3d0a8", "#222");
svg += poly(strip(paths.ridge, 0.008, -0.008), "#a8c8f3", "#222");
// 出料带位置示意（左右两条）
const ends = D.legEnds({ x: 0, z: 0, yaw: 0, params: p });
// 凸轮位置
svg += `<circle cx="${px(p.trunk - 0.06)}" cy="${pz(0.03)}" r="${0.08 * sx}" fill="#333" opacity="0.5"/>`;
// 标出关键点：主槽侧墙末端 [T, ±W]、腿外壁起点 L.outer[0]/R.outer[0]
const marks = [
  ["TL", [p.trunk, -p.width / 2]],
  ["TR", [p.trunk, p.width / 2]],
];
const L0 = paths.left[0], ScoopStart = [p.trunk, -p.width / 2];
const legOutL = paths.left.find((q, i) => i > 0 && Math.abs(q[1] + 0.125) < 0.001 && q[0] > p.trunk);
const legOutR = paths.right.find((q, i) => i > 0 && Math.abs(q[1] - 0.125) < 0.001 && q[0] > p.trunk);
for (const [name, q] of marks) {
  svg += `<circle cx="${px(q[0])}" cy="${pz(q[1])}" r="7" fill="red"/>`;
  svg += `<text x="${+px(q[0]) + 10}" y="${+pz(q[1]) - 10}" font-size="26" fill="red">${name}</text>`;
}
if (legOutL) {
  svg += `<circle cx="${px(legOutL[0])}" cy="${pz(legOutL[1])}" r="7" fill="blue"/>`;
  svg += `<text x="${+px(legOutL[0]) + 10}" y="${+pz(legOutL[1]) - 10}" font-size="26" fill="blue">腿外壁L</text>`;
}
if (legOutR) {
  svg += `<circle cx="${px(legOutR[0])}" cy="${pz(legOutR[1])}" r="7" fill="blue"/>`;
  svg += `<text x="${+px(legOutR[0]) + 10}" y="${+pz(legOutR[1]) - 10}" font-size="26" fill="blue">腿外壁R</text>`;
}
svg += `<text x="20" y="44" font-size="28">俯视：右=下游x，上=B侧z。红=左右外墙，蓝=分叉脊，米色=舌板</text>`;
svg += `</svg>`;
writeFileSync(new URL("./slide-top.svg", import.meta.url), svg);

// 同时导出多边形 JSON，供 PowerShell 画 PNG
writeFileSync(new URL("./slide-polys.json", import.meta.url), JSON.stringify({
  floor: paths.floor,
  tongue: paths.tongue,
  left: strip(paths.left, -0.016, 0),
  right: strip(paths.right, 0.016, 0),
  ridge: strip(paths.ridge, 0.008, -0.008),
  cam: [p.trunk - 0.06, 0.03],
  marks: { TL: [p.trunk, -p.width / 2], TR: [p.trunk, p.width / 2] },
}));
console.log("left path 首段", JSON.stringify(paths.left.slice(0, 6)));
console.log("right path 首段", JSON.stringify(paths.right.slice(0, 6)));
console.log("legOutL", JSON.stringify(legOutL), "legOutR", JSON.stringify(legOutR));
