// 出料带护栏「斜切贴合滑道外壁」验证：
// 1) 护栏上游端面与滑道腿外壁端面共面（斜拼缝，无缝隙、不穿插）；
// 2) 护栏顶边与腿外壁顶边在接缝处交汇（高度连续）；
// 3) 不同倾角下运行仿真，核桃无丢失、无堵塞；
// 4) 顺带补验主槽宽度范围扩大（0.2~1.0 m）后各档宽度运行正常。
// 用法：esbuild 打包 src/walnut/WalnutSim.ts → headless/sim-rail.cjs，再 node 本脚本。
import { createRequire } from "module";
const require = createRequire(import.meta.url);
globalThis.location = { search: "" };
const mod = require("./sim-rail.cjs");
const WalnutSim = mod.WalnutSim ?? mod.default?.WalnutSim;
const legEnds = mod.legEnds ?? mod.default?.legEnds;

const STEP = 1/60;
const pct = (a, b) => (a + b ? ((a / (a + b)) * 100).toFixed(1) : "50.0");

console.log("=== 1. 护栏端面与滑道外壁共面（倾角 10 / 25 / 35°） ===");
for (const inc of [10, 25, 35]) {
  const sim = new WalnutSim();
  sim.setSlideParams({ incline: inc });
  const slide = sim.devices.find((v) => v.type === "slide");
  const t = (inc * Math.PI) / 180;
  const nx = Math.cos(t), ny = -Math.sin(t); // 壁端面法向（指向下游）
  const ends = legEnds(slide);
  for (const beltId of [4, 5]) {
    const belt = sim.devices.find((v) => v.id === beltId);
    const rails = sim.built.get(beltId).bodies.slice(1); // bodies[0] 是带面
    const e = ends[belt.z < 0 ? 0 : 1];
    let minD = Infinity, onPlane = 0, topJointY = -Infinity;
    for (const r of rails) {
      const v = r.shapes[0].vertices;
      for (let i = 0; i < v.length; i += 3) {
        // 世界坐标：刚体姿态（yaw=0 为单位四元数，仍按四元数完整变换）+ 位置
        const w = r.quaternion.vmult(new mod.CANNON.Vec3(v[i], v[i+1], v[i+2]));
        const wx = w.x + r.position.x, wy = w.y + r.position.y;
        const d = (wx - e.x) * nx + (wy - e.y) * ny;
        if (d < minD) minD = d;
        if (Math.abs(d) < 1e-9) { onPlane++; topJointY = Math.max(topJointY, wy); }
      }
    }
    const wallTop = e.y + 0.12 * Math.cos(t);
    console.log(
      `倾角 ${inc}° 带 ${beltId}：护栏全部顶点在壁面下游侧(min d = ${minD.toExponential(2)}，负值=穿插) ` +
      `端面共面顶点 ${onPlane}/8；接缝处护栏顶 y=${topJointY.toFixed(5)}，外壁顶 y=${wallTop.toFixed(5)}，` +
      `差 ${Math.abs(topJointY - wallTop) < 1e-6 ? "0（顶边交汇）" : (topJointY - wallTop).toFixed(5)}`,
    );
  }
}

console.log("\n=== 2. 不同倾角运行 60s（其余默认） ===");
console.log("倾角   A占比     A / B    丢失 堵塞 吞吐/min");
for (const inc of [10, 25, 35]) {
  const sim = new WalnutSim();
  sim.setSlideParams({ incline: inc });
  sim.reset();
  let nan = false;
  for (let i = 1; i <= 60*60; i++) {
    sim.step(STEP);
    if (!Number.isFinite(sim.walnuts[0]?.body.position.x ?? 0)) nan = true;
  }
  const s = sim.snapshot();
  console.log(
    `${String(inc).padStart(4)}   `.padEnd(8) + `${pct(s.collectedA, s.collectedB)}%`.padEnd(10) +
    `${String(s.collectedA).padStart(3)} /${String(s.collectedB).padStart(3)}   ` +
    `${String(s.lost).padStart(3)}  ${String(s.jamCount).padStart(3)}  ${String(s.throughputPerMin).padStart(4)}${nan ? "  NaN!" : ""}`,
  );
}

console.log("\n=== 3. 主槽宽度各档运行 60s（默认倾角，其余默认） ===");
const wf = mod.DIM_FIELDS?.find?.((f) => f.key === "width");
console.log(`主槽宽度范围：${wf ? `${wf.min} ~ ${wf.max} m` : "?（未导出）"}`);
console.log("宽度cm   A占比     A / B    丢失 堵塞 吞吐/min");
for (const w of [0.2, 0.5, 0.8, 1.0]) {
  const sim = new WalnutSim();
  sim.setSlideParams({ width: w });
  sim.reset();
  let nan = false;
  for (let i = 1; i <= 60*60; i++) {
    sim.step(STEP);
    if (!Number.isFinite(sim.walnuts[0]?.body.position.x ?? 0)) nan = true;
  }
  const s = sim.snapshot();
  console.log(
    `${String(w * 100).padStart(5)}   `.padEnd(10) + `${pct(s.collectedA, s.collectedB)}%`.padEnd(10) +
    `${String(s.collectedA).padStart(3)} /${String(s.collectedB).padStart(3)}   ` +
    `${String(s.lost).padStart(3)}  ${String(s.jamCount).padStart(3)}  ${String(s.throughputPerMin).padStart(4)}${nan ? "  NaN!" : ""}`,
  );
}
