// 固定圆柱（替代原矩形挡片）验证：
// 1) 碰撞体直径/安装位是否随滑杆参数变化；2) 不同直径 × 位移下分料是否正常；
// 3) 配置导出→应用一致性，以及不含圆柱参数的旧存档能否加载。
// 用法：esbuild 打包 src/walnut/WalnutSim.ts → headless/sim-baffle.cjs，再 node 本脚本。
import { createRequire } from "module";
const require = createRequire(import.meta.url);
globalThis.location = { search: "" };
const mod = require("./sim-baffle.cjs");
const WalnutSim = mod.WalnutSim ?? mod.default?.WalnutSim;
const MODE_PADDLE = 1;

const STEP = 1 / 60;
const DUR = Number(process.env.DUR ?? 60);
const pct = (a, b) => (a + b ? ((a / (a + b)) * 100).toFixed(1) : "50.0");

// 滑道设备里第 2 个刚体就是圆柱（第 1 个是滑道整板）。
const baffleOf = (sim) => sim.built.get(3).bodies[1];
const extents = (body) => {
  const v = body.shapes[0].vertices;
  const lo = [Infinity, Infinity, Infinity];
  const hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < v.length; i += 3) {
    for (let k = 0; k < 3; k++) {
      lo[k] = Math.min(lo[k], v[i + k]);
      hi[k] = Math.max(hi[k], v[i + k]);
    }
  }
  return { dx: hi[0] - lo[0], dy: hi[1] - lo[1], dz: hi[2] - lo[2] };
};

console.log("=== 1. 碰撞体随参数变化 ===");
{
  const sim = new WalnutSim();
  sim.setMode(MODE_PADDLE);
  const camModeKin = sim.built.get(3).kinematics.length;
  console.log(`圆柱模式下滑道刚体数=${sim.built.get(3).bodies.length}，运动学刚体数=${camModeKin}（0 表示没有摆动凸轮）`);
  let e = extents(baffleOf(sim));
  console.log(`默认：直径 x/z = ${e.dx.toFixed(4)} / ${e.dz.toFixed(4)} m，高 ${e.dy.toFixed(4)} m（期望 0.04 / 0.04 / 0.08）`);
  sim.setBaffleDiameter(0.12);
  e = extents(baffleOf(sim));
  console.log(`直径调到 12 cm：x/z = ${e.dx.toFixed(4)} / ${e.dz.toFixed(4)} m`);
  const p0 = baffleOf(sim).position;
  console.log(`位移 0：安装位 (${p0.x.toFixed(4)}, ${p0.y.toFixed(4)})`);
  sim.setBaffleShift(0.1);
  const p1 = baffleOf(sim).position;
  const t = (25 * Math.PI) / 180;
  console.log(`位移 +10 cm：安装位 (${p1.x.toFixed(4)}, ${p1.y.toFixed(4)})，沿斜面移动了 ${Math.hypot(p1.x - p0.x, p1.y - p0.y).toFixed(4)} m（期望 0.1），方向 dx>0 为下游：${(p1.x - p0.x) / Math.cos(t) > 0 ? "是" : "否"}`);
  sim.setBaffleShift(5);
  console.log(`位移超界 5 m 被钳位到：${sim.baffleShift()} m`);
  sim.setBaffleDiameter(1);
  console.log(`直径超界 1 m 被钳位到：${sim.baffleDiameter()} m`);
  sim.setMode(0);
  console.log(`切回凸轮模式：运动学刚体数=${sim.built.get(3).kinematics.length}（1 表示摆动凸轮回来了），刚体数=${sim.built.get(3).bodies.length}`);
}

console.log(`\n=== 2. 分料表现（圆柱模式，每档 ${DUR}s，其余默认） ===`);
console.log("直径cm  位移cm   A占比     A / B    丢失 堵塞 吞吐/min");
const grid = [
  [0.04, 0],
  [0.08, -0.1],
  [0.08, 0],
  [0.08, 0.1],
  [0.14, -0.1],
  [0.14, 0],
  [0.14, 0.1],
];
for (const [dia, shift] of grid) {
  const sim = new WalnutSim();
  sim.setMode(MODE_PADDLE);
  sim.setBaffleDiameter(dia);
  sim.setBaffleShift(shift);
  sim.reset();
  let nan = false;
  for (let i = 1; i <= DUR * 60; i++) {
    sim.step(STEP);
    if (!Number.isFinite(sim.walnuts[0]?.body.position.x ?? 0)) nan = true;
  }
  const s = sim.snapshot();
  console.log(
    `${(dia * 100).toFixed(0).padStart(4)}   ${(shift > 0 ? "+" : "") + shift * 100}    `.padEnd(18) +
      `${pct(s.collectedA, s.collectedB)}%`.padEnd(10) +
      `${String(s.collectedA).padStart(3)} /${String(s.collectedB).padStart(3)}   ` +
      `${String(s.lost).padStart(3)}  ${String(s.jamCount).padStart(3)}  ${String(s.throughputPerMin).padStart(4)}${nan ? "  NaN!" : ""}`,
  );
}

console.log("\n=== 3. 配置存档 ===");
{
  const a = new WalnutSim();
  a.setMode(MODE_PADDLE);
  a.setBaffleDiameter(0.09);
  a.setBaffleShift(-0.07);
  const exported = a.exportConfig();
  console.log(`导出含圆柱参数：直径 ${exported.baffleDiameter} m，位移 ${exported.baffleShift} m`);
  const b = new WalnutSim();
  const err = b.applyConfig(exported);
  console.log(`应用：${err === null ? "成功" : err}；还原后 直径 ${b.baffleDiameter()} m，位移 ${b.baffleShift()} m，模式 ${b.mode()}`);
  // 旧存档：删掉圆柱两项，应按默认值加载而不是报错
  const old = { ...exported };
  delete old.baffleDiameter;
  delete old.baffleShift;
  const c = new WalnutSim();
  const err2 = c.applyConfig(old);
  console.log(`旧存档（无圆柱参数）：${err2 === null ? "加载成功" : err2}；圆柱按默认 直径 ${c.baffleDiameter()} m，位移 ${c.baffleShift()} m`);
  // 重置布局后回到默认
  c.setBaffleDiameter(0.2);
  c.resetLayout();
  console.log(`重置布局后：直径 ${c.baffleDiameter()} m，位移 ${c.baffleShift()} m`);
}
