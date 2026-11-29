// 重复实验：评估摆动方案在多次独立运行下的稳健性（抵消出料相位锁相的随机波动）。
import { createRequire } from "module";
const require = createRequire(import.meta.url);
globalThis.location = { search: "" };

const load = (p) => {
  const m = require(p);
  return m.WalnutSim ?? m.default?.WalnutSim;
};
const S = {
  cur: load("./sim-swing.cjs"), // 当前交付：±60°, BIAS 0.02
  bias0: load("./sim-bias0.cjs"), // ±60°, BIAS 0
  both: load("./sim-both.cjs"), // ±120°, BIAS 0
};

const DUR = Number(process.env.DUR ?? 60);
const REP = Number(process.env.REP ?? 3);
const STEP = 1 / 60;

const runs = [
  ["单向旋转 1.6 r/s（改前基线）", "./sim-baseline.cjs", 1.6],
  ["±60° 1.6Hz（当前交付）", "./sim-swing.cjs", 1.6],
  ["±60° BIAS0 1.6Hz", "./sim-bias0.cjs", 1.6],
  ["±120° BIAS0 1.2Hz", "./sim-both.cjs", 1.2],
];

console.log(`每组 ${DUR}s × ${REP} 次独立运行\n`);
console.log("配置                              各次 A占比              平均     A/B合计  丢失 堵塞");
console.log("------------------------------------------------------------------------------");

for (const [label, path, f] of runs) {
  const Ctor = load(path);
  const vals = [];
  let aSum = 0;
  let bSum = 0;
  let lost = 0;
  let jam = 0;
  for (let r = 0; r < REP; r++) {
    const sim = new Ctor();
    const d = sim.devices.find((v) => v.type === "slide");
    d.params.mode = 0;
    d.params.camSpeed = f;
    sim.rebuild(3);
    for (let i = 0; i < DUR * 60; i++) sim.step(STEP);
    const s = sim.snapshot();
    const p = s.collectedA + s.collectedB ? (s.collectedA / (s.collectedA + s.collectedB)) * 100 : 50;
    vals.push(p);
    aSum += s.collectedA;
    bSum += s.collectedB;
    lost += s.lost;
    jam += s.jamCount;
  }
  const avg = vals.reduce((x, y) => x + y, 0) / vals.length;
  console.log(
    `${label.padEnd(32)} ${vals.map((v) => `${v.toFixed(1)}%`).join(" ").padEnd(23)} ` +
      `${avg.toFixed(1)}%   ${String(aSum).padStart(3)}/${String(bSum).padStart(3)}    ` +
      `${String(lost).padStart(2)}   ${String(jam).padStart(2)}`,
  );
}
