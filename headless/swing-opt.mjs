// 补充实验：摆动改造后残余偏 B 的来源排查（全部在临时副本上，不改项目源码）。
// 变量：劈尖补偿 BIAS(0.02 / 0)、摆幅(±60° / ±120°)、摆动频率(1.2 / 1.6 Hz)。
import { createRequire } from "module";
const require = createRequire(import.meta.url);
globalThis.location = { search: "" };

const load = (p) => {
  const m = require(p);
  return m.WalnutSim ?? m.default?.WalnutSim;
};
const S = {
  base: load("./sim-swing.cjs"), // ±60°, BIAS 0.02
  bias0: load("./sim-bias0.cjs"), // ±60°, BIAS 0
  wide: load("./sim-swing120.cjs"), // ±120°, BIAS 0.02
  both: load("./sim-both.cjs"), // ±120°, BIAS 0
};

const DUR = Number(process.env.DUR ?? 75);
const STEP = 1 / 60;
const MARKS = [30, 60, 75].filter((m) => m <= DUR);

const runs = [
  ["±60°  BIAS0.02  1.2Hz (现状对照)", S.base, 1.2],
  ["±60°  BIAS0     1.2Hz", S.bias0, 1.2],
  ["±60°  BIAS0     1.6Hz", S.bias0, 1.6],
  ["±120° BIAS0.02  1.2Hz", S.wide, 1.2],
  ["±120° BIAS0     1.2Hz", S.both, 1.2],
  ["±120° BIAS0     1.6Hz", S.both, 1.6],
];

const pct = (a, b) => (a + b ? ((a / (a + b)) * 100).toFixed(1) : "50.0");

console.log(`每组 ${DUR}s 仿真，其余参数全默认\n`);
console.log("配置                              A占比 30/60/75s       A / B    丢失 堵塞 吞吐/min");
console.log("--------------------------------------------------------------------------------");

for (const [label, Ctor, f] of runs) {
  const sim = new Ctor();
  const d = sim.devices.find((v) => v.type === "slide");
  d.params.mode = 0;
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
    `${label.padEnd(32)} ${trend.join(" / ").padEnd(18)} ` +
      `${String(s.collectedA).padStart(3)} /${String(s.collectedB).padStart(3)}  ` +
      `${String(s.lost).padStart(3)}  ${String(s.jamCount).padStart(3)}  ${String(s.throughputPerMin).padStart(4)}`,
  );
}
