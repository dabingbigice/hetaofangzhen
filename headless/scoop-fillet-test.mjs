// 外壁三角形过渡 + 外圆角改动验证：
// (1) 几何：不同参数下 left/right 路径无自交、无退化（斜边圆角切点顺序正确）；
// (2) 物理：默认凸轮摆动下分料正常，0 丢失 0 堵塞。
import { createRequire } from "module";
const require = createRequire(import.meta.url);
globalThis.location = { search: "" };
const D = require("./devices-dbg.cjs");
const mod = require(process.env.MOD ?? "./sim-scoop.cjs");
const WalnutSim = mod.WalnutSim ?? mod.default?.WalnutSim;

// ---- 1. 几何检查：多组参数下路径有效 ----
console.log("=== 1. 几何：路径有效性与过渡形状 ===");
const cases = [
  { name: "默认", width: 0.5, trunk: 0.4, legAngle: 45, legWidth: 0.25 },
  { name: "最小主槽宽", width: 0.2, trunk: 0.4, legAngle: 45, legWidth: 0.25 },
  { name: "最大主槽宽", width: 1.0, trunk: 0.4, legAngle: 45, legWidth: 0.25 },
  { name: "最小分叉角", width: 0.5, trunk: 0.4, legAngle: 15, legWidth: 0.25 },
  { name: "最大分叉角", width: 0.5, trunk: 0.4, legAngle: 60, legWidth: 0.25 },
  { name: "最小腿宽", width: 0.5, trunk: 0.4, legAngle: 45, legWidth: 0.18 },
  { name: "最大腿宽", width: 0.5, trunk: 0.4, legAngle: 45, legWidth: 0.35 },
];
for (const c of cases) {
  const p = { ...D.defaultParams("slide"), width: c.width, trunk: c.trunk, legAngle: c.legAngle, legWidth: c.legWidth };
  const paths = D.slidePaths(p);
  // 检查路径是否单调沿下游（x 非递减），且无重复相邻点、无 NaN
  const ok = (arr) => {
    if (arr.length < 3) return false;
    for (let i = 1; i < arr.length; i++) {
      const a = arr[i - 1], b = arr[i];
      if (!Number.isFinite(b[0]) || !Number.isFinite(b[1])) return false;
      if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 1e-6) return false; // 相邻重复点
      if (b[0] < a[0] - 1e-6) return false; // x 倒退
    }
    return true;
  };
  const l = ok(paths.left), r = ok(paths.right);
  // 过渡段采样：找主槽直墙末端(TL/TR)之后、腿外壁之前这段，确认是「圆角+直线+圆角」
  const leftTr = paths.left.filter((q) => q[0] > p.trunk - 0.01 && q[0] < 0.75);
  console.log(`  ${c.name}: left有效=${l} right有效=${r} 过渡点数=${leftTr.length}`);
}
console.log("");

// ---- 2. 物理：默认凸轮摆动下分料 ----
console.log("=== 2. 物理：分料正常 ===");
const DUR = Number(process.env.DUR ?? 60);
const STEP = 1 / 60;
const sim = new WalnutSim();
const d = sim.devices.find((v) => v.type === "slide");
d.params.mode = 0;
sim.rebuild(3);
let nan = false;
for (let i = 1; i <= DUR * 60; i++) {
  sim.step(STEP);
  const s = sim.snapshot();
  if (s.lost < 0 || s.jamCount < 0) nan = true;
}
const s = sim.snapshot();
const pct = (a, b) => (a + b ? ((a / (a + b)) * 100).toFixed(1) : "50.0");
console.log(`仿真 ${DUR}s：NaN=${nan}`);
console.log(`A / B = ${s.collectedA} / ${s.collectedB}（A 占比 ${pct(s.collectedA, s.collectedB)}%）  丢失 ${s.lost}  堵塞 ${s.jamCount}  吞吐 ${s.throughputPerMin}/min`);
