// 凸轮型线 / 摆幅对照实验（全部在临时副本打包产物上，不改项目源码）。
// BATCH=shape：型线是否对称对 A/B 均衡的影响（原型线 / 轴对称圆 / 左右镜像）。
// BATCH=swing：单独加大摆幅到 ±120°（BIAS 保持 0.02）的真实占比区间。
import { createRequire } from "module";
const require = createRequire(import.meta.url);
globalThis.location = { search: "" };

const load = (p) => {
  const m = require(p);
  return m.WalnutSim ?? m.default?.WalnutSim;
};

const BATCH = process.env.BATCH ?? "shape";
const DUR = Number(process.env.DUR ?? 45);
const REP = Number(process.env.REP ?? 3);
const STEP = 1 / 60;

const runs =
  BATCH === "shape"
    ? [
        ["原型线（当前交付） ±60°", "./sim-swing.cjs", 1.6],
        ["轴对称圆型线      ±60°", "./sim-cam-round.cjs", 1.6],
        ["左右镜像型线      ±60°", "./sim-cam-mirror.cjs", 1.6],
      ]
    : [
        ["原型线 ±60°  1.6Hz（对照）", "./sim-swing.cjs", 1.6],
        ["原型线 ±120° 1.2Hz", "./sim-swing120.cjs", 1.2],
        ["原型线 ±120° 1.6Hz", "./sim-swing120.cjs", 1.6],
      ];

console.log(`批次=${BATCH}  每组 ${DUR}s × ${REP} 次独立运行，其余参数全默认\n`);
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
