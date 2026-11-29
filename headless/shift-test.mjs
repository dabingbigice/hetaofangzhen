// 验证「凸轮沿斜面纵向位移」：刚体是否贴着斜面移动（水平投影与高度下降符合倾角）、
// 步进后是否稳定锁在安装位，并对比不同位移下的分料表现。
import { createRequire } from "module";
const require = createRequire(import.meta.url);
globalThis.location = { search: "" };
const mod = require("./sim-shift.cjs");
const WalnutSim = mod.WalnutSim ?? mod.default?.WalnutSim;

// slide 设备 id=3，它唯一的 kinematic 刚体就是凸轮。
const camOf = (sim) => sim.built.get(3).kinematics[0];
const STEP = 1 / 60;

console.log("=== 1. 刚体位置随位移变化（默认倾角 25°）===");
const probe = new WalnutSim();
const incline = (probe.incline() * Math.PI) / 180;
const p0 = camOf(probe).body.position.clone();
console.log(`位移 0     参考点 x=${p0.x.toFixed(4)} y=${p0.y.toFixed(4)} z=${p0.z.toFixed(4)}`);
for (const s of [0.1, -0.1, 0.05, 0.5, -0.5]) {
  probe.setCamShift(s);
  const k = camOf(probe);
  const p = k.body.position;
  const moved = p.vsub(p0);
  const along = Math.hypot(moved.x, moved.y);
  const expectDx = probe.camShift() * Math.cos(incline);
  const expectDy = -probe.camShift() * Math.sin(incline);
  // 步进 5s 后再量一次，确认每步都锁回安装位、不漂移
  for (let i = 0; i < 5 * 60; i++) probe.step(STEP);
  const p2 = k.body.position;
  console.log(
    `输入 ${String(s).padEnd(5)} → 生效 ${probe.camShift().toFixed(3)} m  ` +
      `dx=${moved.x.toFixed(4)}(期望 ${expectDx.toFixed(4)})  dy=${moved.y.toFixed(4)}(期望 ${expectDy.toFixed(4)})  ` +
      `沿斜面=${along.toFixed(4)} m  home同步=${k.home.distanceTo(p) < 1e-9 ? "是" : "否"}  ` +
      `步进5s漂移=${p2.distanceTo(p) < 1e-9 ? "0" : p2.distanceTo(p).toExponential(2)}`,
  );
}

console.log("\n=== 2. URL 参数与重置 ===");
const base = new WalnutSim().camShift();
globalThis.location.search = "?shift=0.1";
const url2 = new WalnutSim();
console.log(`默认=${base}  ?shift=0.1 → ${url2.camShift().toFixed(3)} m`);
url2.setCamShift(-0.1);
console.log(`再设 -0.1 → ${url2.camShift().toFixed(3)} m`);
url2.resetLayout();
console.log(`resetLayout() → ${url2.camShift().toFixed(3)} m`);
globalThis.location.search = "";

console.log("\n=== 3. 不同位移的分料表现 ===");
const DUR = Number(process.env.DUR ?? 60);
const REP = Number(process.env.REP ?? 2);
const setups = [
  ["上游 -0.10 m", -0.1],
  ["默认   0 m", 0],
  ["下游 +0.10 m", 0.1],
  ["下游 +0.20 m", 0.2],
];
const ONLY = process.env.ONLY ? process.env.ONLY.split("|") : null;
const runsToUse = setups.filter(([, s]) => !ONLY || ONLY.includes(String(s)));
console.log(`每组 ${DUR}s × ${REP} 次独立运行\n`);
console.log("配置           各次 A占比        平均     A/B合计  丢失 堵塞 吞吐/min");
console.log("-------------------------------------------------------------------");
for (const [label, s] of runsToUse) {
  const ratios = [];
  let sumAB = 0, lost = 0, jam = 0, thr = 0, jamTime = 0, bad = 0;
  for (let r = 0; r < REP; r++) {
    const sim = new WalnutSim();
    sim.setCamShift(s);
    for (let i = 0; i < DUR * 60; i++) sim.step(STEP);
    const st = sim.snapshot();
    const sum = st.collectedA + st.collectedB;
    ratios.push(sum ? (st.collectedA / sum) * 100 : 0);
    sumAB += sum;
    lost += st.lost;
    jam += st.jamCount;
    jamTime += st.jamTime;
    thr += st.throughputPerMin;
    if (!Number.isFinite(ratios[r]) || !Number.isFinite(st.online)) bad++;
  }
  const avg = ratios.reduce((a, b) => a + b, 0) / REP;
  console.log(
    `${label.padEnd(13)} ${ratios.map((x) => x.toFixed(1).padStart(5)).join(" ")}  ` +
      `${avg.toFixed(1).padStart(5)}%  ${String(sumAB).padStart(6)}  ${String(lost).padStart(4)} ${String(jam).padStart(4)} ${(thr / REP).toFixed(0).padStart(6)}` +
      (jam ? `  累计堵塞 ${(jamTime / REP).toFixed(1)}s` : "") + (bad ? `  异常=${bad}` : ""),
  );
}
