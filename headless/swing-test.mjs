// 对比实验：凸轮「单向连续旋转」(改前基线) vs 「±60° 正弦往复摆动」(改后)。
// 摆动版本扫描不同摆动频率，观察 A/B 占比是否回到 50%、以及堵塞/丢失是否恶化。
// 全部在打包产物上跑，不改项目源码。
import { createRequire } from "module";
const require = createRequire(import.meta.url);
globalThis.location = { search: "" };

const load = (p) => {
  const m = require(p);
  return m.WalnutSim ?? m.default?.WalnutSim;
};
const Baseline = load("./sim-baseline.cjs"); // 改前：单向连续旋转
const Swing = load("./sim-swing.cjs"); // 改后：±60° 往复摆动

const DUR = Number(process.env.DUR ?? 120);
const STEP = 1 / 60;
const MARKS = [30, 60, 90, 120].filter((m) => m <= DUR);

// [标签, 构造函数, camSpeed(Hz/r/s)]；Swing 里 camSpeed 即摆动频率。
const runs = [
  ["单向旋转 1.6 r/s（改前基线）", Baseline, 1.6],
  ["摆动 ±60° · 0.4 Hz", Swing, 0.4],
  ["摆动 ±60° · 0.8 Hz", Swing, 0.8],
  ["摆动 ±60° · 1.2 Hz", Swing, 1.2],
  ["摆动 ±60° · 1.6 Hz（默认）", Swing, 1.6],
  ["摆动 ±60° · 2.0 Hz", Swing, 2.0],
  ["摆动 ±60° · 1.6 Hz（重复）", Swing, 1.6],
];

const pct = (a, b) => (a + b ? ((a / (a + b)) * 100).toFixed(1) : "50.0");

console.log(`每组 ${DUR}s 仿真，其余参数全默认\n`);
console.log("配置                              A占比 30/60/90/120s      A / B    丢失 堵塞 吞吐/min");
console.log("------------------------------------------------------------------------------------");

for (const [label, Ctor, f] of runs) {
  const sim = new Ctor();
  const d = sim.devices.find((v) => v.type === "slide");
  d.params.mode = 0; // MODE_CAM
  d.params.camSpeed = f;
  sim.rebuild(3);

  const trend = [];
  let mi = 0;
  for (let i = 1; i <= DUR * 60; i++) {
    sim.step(STEP);
    if (mi < MARKS.length && i === MARKS[mi] * 60) {
      const s = sim.snapshot();
      trend.push(`${pct(s.collectedA, s.collectedB)}%`);
      mi++;
    }
  }
  const s = sim.snapshot();
  console.log(
    `${label.padEnd(32)} ${trend.join(" / ").padEnd(24)} ` +
      `${String(s.collectedA).padStart(3)} /${String(s.collectedB).padStart(3)}  ` +
      `${String(s.lost).padStart(3)}  ${String(s.jamCount).padStart(3)}  ${String(s.throughputPerMin).padStart(4)}`,
  );
}
