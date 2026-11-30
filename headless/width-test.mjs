// 主槽宽度可调范围扩大后的验证：在范围的最低、最高和中间几档跑无头仿真，
// 确认核桃仁不会从主槽侧面掉落、不会堵塞，分料功能正常。
// 用法：esbuild 打包 src/walnut/WalnutSim.ts → headless/sim-width.cjs，再 node 本脚本。
import { createRequire } from "module";
const require = createRequire(import.meta.url);
globalThis.location = { search: "" };
const mod = require("./sim-width.cjs");
const WalnutSim = mod.WalnutSim ?? mod.default?.WalnutSim;

const STEP = 1 / 60;
const DUR = Number(process.env.DUR ?? 60);
const pct = (a, b) => (a + b ? ((a / (a + b)) * 100).toFixed(1) : "50.0");
const field = mod.DIM_FIELDS?.find((f) => f.key === "width");

console.log("=== 1. 范围与钳位 ===");
{
  const sim = new WalnutSim();
  console.log(
    `DIM_FIELDS 主槽宽度：${field ? `${field.min} ~ ${field.max} m，步长 ${field.step}` : "（打包产物未导出 DIM_FIELDS，跳过）"}`,
  );
  sim.setSlideParams({ width: 99 });
  console.log(`超界 99 m → ${sim.slide().params.width} m（期望 ${field?.max ?? "?"}）`);
  sim.setSlideParams({ width: 0.001 });
  console.log(`超界 0.001 m → ${sim.slide().params.width} m（期望 ${field?.min ?? "?"}）`);
  // 存档：范围内的新值应能原样导出并还原
  sim.setSlideParams({ width: 0.9 });
  const cfg = sim.exportConfig();
  const b = new WalnutSim();
  const err = b.applyConfig(cfg);
  console.log(`存档 0.9 m：导出 slide.width=${cfg.slide.width}，应用${err === null ? "成功" : "失败：" + err}，还原后 ${b.slide().params.width} m`);
}

console.log(`\n=== 2. 各档宽度运行 ${DUR}s（凸轮模式，其余默认） ===`);
console.log("宽度cm   A占比     A / B    丢失 堵塞 吞吐/min");
for (const w of [0.2, 0.3, 0.5, 0.7, 0.85, 1.0]) {
  const sim = new WalnutSim();
  sim.setSlideParams({ width: w });
  sim.reset();
  let nan = false;
  for (let i = 1; i <= DUR * 60; i++) {
    sim.step(STEP);
    if (!Number.isFinite(sim.walnuts[0]?.body.position.x ?? 0)) nan = true;
  }
  const s = sim.snapshot();
  console.log(
    `${String(w * 100).padStart(5)}   `.padEnd(10) +
      `${pct(s.collectedA, s.collectedB)}%`.padEnd(10) +
      `${String(s.collectedA).padStart(3)} /${String(s.collectedB).padStart(3)}   ` +
      `${String(s.lost).padStart(3)}  ${String(s.jamCount).padStart(3)}  ${String(s.throughputPerMin).padStart(4)}${nan ? "  NaN!" : ""}`,
  );
}
