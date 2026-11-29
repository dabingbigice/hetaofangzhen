// 验证最终交付代码：摆幅滑杆 / 曲线编辑 API 是否真的改变了物理分料结果。
// 若改曲线后 A 占比随之改变，说明碰撞体确实按新控制点重建（渲染与碰撞共用同一份数据）。
import { createRequire } from "module";
const require = createRequire(import.meta.url);
globalThis.location = { search: "" };
const mod = require("./sim-editable.cjs");
const WalnutSim = mod.WalnutSim ?? mod.default?.WalnutSim;

// --- API 边界校验 ---
const probe = new WalnutSim();
console.log("当前摆幅 =", probe.camSwing(), "°  型线点数 =", probe.camProfile.length, " 版本 =", probe.camVersion);
console.log("校验 2 点     ->", probe.setCamProfile([[0, 0.05], [0.05, 0]]));
console.log("校验 超范围   ->", probe.setCamProfile([[0, 0.05], [0.05, 0], [0, 0.5]]));
const ok = probe.setCamProfile([[0, 0.05], [0.05, 0], [0, -0.05], [-0.05, 0]]);
console.log("校验 合法 4 点 ->", ok === null ? "成功" : ok, " 版本 =", probe.camVersion, " 点数 =", probe.camProfile.length);
probe.setCamSwing(120);
console.log("设置摆幅 120   ->", probe.camSwing(), "°\n");

// --- 分料效果对照 ---
const circle = (r = 0.065, n = 24) =>
  Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    return [r * Math.cos(a), r * Math.sin(a)];
  });
const mirror = (pts) => pts.map(([x, z]) => [x, -z]);

const DUR = Number(process.env.DUR ?? 45);
const REP = Number(process.env.REP ?? 2);
const STEP = 1 / 60;

const runs = [
  ["默认 ±60° CAD原型 1.6Hz", () => {}],
  ["摆幅 ±120° CAD原型 1.2Hz", (sim) => { sim.setCamSwing(120); sim.setCamSpeed(1.2); }],
  ["±60° 圆形型线 1.6Hz", (sim) => sim.setCamProfile(circle())],
  ["±60° 镜像型线 1.6Hz", (sim) => sim.setCamProfile(mirror(sim.camProfile))],
];

console.log(`每组 ${DUR}s × ${REP} 次独立运行\n`);
console.log("配置                              各次 A占比        平均     A/B合计  丢失 堵塞");
console.log("--------------------------------------------------------------------------");

for (const [label, setup] of runs) {
  const vals = [];
  let aSum = 0, bSum = 0, lost = 0, jam = 0;
  for (let r = 0; r < REP; r++) {
    const sim = new WalnutSim();
    setup(sim);
    for (let i = 0; i < DUR * 60; i++) sim.step(STEP);
    const s = sim.snapshot();
    const p = s.collectedA + s.collectedB ? (s.collectedA / (s.collectedA + s.collectedB)) * 100 : 50;
    vals.push(p);
    aSum += s.collectedA; bSum += s.collectedB;
    lost += s.lost; jam += s.jamCount;
  }
  const avg = vals.reduce((x, y) => x + y, 0) / vals.length;
  console.log(
    `${label.padEnd(32)} ${vals.map((v) => `${v.toFixed(1)}%`).join(" ").padEnd(17)} ` +
      `${avg.toFixed(1)}%   ${String(aSum).padStart(3)}/${String(bSum).padStart(3)}    ` +
      `${String(lost).padStart(2)}   ${String(jam).padStart(2)}`,
  );
}
