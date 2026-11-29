// 验证「凸轮厚度可调」功能：厚度是否真的写进 Cannon Trimesh（而非只改了渲染），
// 并对比不同厚度下的分料表现，确认没有引入堵塞/掉落/NaN 等副作用。
import { createRequire } from "module";
const require = createRequire(import.meta.url);
globalThis.location = { search: "" };
const mod = require("./sim-thickness.cjs");
const WalnutSim = mod.WalnutSim ?? mod.default?.WalnutSim;

// slide 设备 id=3，它唯一的 kinematic 刚体就是凸轮；取 Trimesh 局部顶点算 Y 跨距。
// camGeometry 以安装面为中心对称挤出，所以跨距应严格等于设定厚度。
const camSpan = (sim) => {
  const cam = sim.built.get(3).kinematics[0].body;
  const v = cam.shapes[0].vertices;
  let lo = Infinity;
  let hi = -Infinity;
  for (let i = 1; i < v.length; i += 3) {
    if (v[i] < lo) lo = v[i];
    if (v[i] > hi) hi = v[i];
  }
  return { span: hi - lo, lo, hi };
};

console.log("=== 1. 碰撞体几何与 API 校验 ===");
const probe = new WalnutSim();
const show = (tag) => {
  const s = camSpan(probe);
  console.log(
    `${tag.padEnd(24)} 厚度=${probe.camThickness().toFixed(3)} m  ` +
      `Y跨距=${s.span.toFixed(4)} m  [${s.lo.toFixed(4)}, ${s.hi.toFixed(4)}]  ` +
      `camVersion=${probe.camVersion}`,
  );
};
show("默认");
probe.setCamThickness(0.02); show("设为 0.02");
probe.setCamThickness(0.12); show("设为 0.12");
probe.setCamThickness(0.5);  show("越界 0.5 (应 clamp)");
probe.setCamThickness(-1);   show("越界 -1 (应 clamp)");
// 厚度改变不能挪动凸轮安装位置
const before = probe.built.get(3).kinematics[0].body.position.clone();
probe.setCamThickness(0.05);
const after = probe.built.get(3).kinematics[0].body.position;
console.log(
  `安装位置不变: (${before.x.toFixed(4)}, ${before.y.toFixed(4)}, ${before.z.toFixed(4)}) -> ` +
    `(${after.x.toFixed(4)}, ${after.y.toFixed(4)}, ${after.z.toFixed(4)})  距离=${before.distanceTo(after).toFixed(6)}`,
);

console.log("\n=== 2. URL 参数与重置 ===");
globalThis.location.search = "?thick=0.1";
const urlSim = new WalnutSim();
console.log(`?thick=0.1      -> 厚度=${urlSim.camThickness().toFixed(3)} m  碰撞跨距=${camSpan(urlSim).span.toFixed(4)} m`);
urlSim.setCamThickness(0.14);
urlSim.resetLayout();
console.log(`resetLayout()   -> 厚度=${urlSim.camThickness().toFixed(3)} m  碰撞跨距=${camSpan(urlSim).span.toFixed(4)} m`);
globalThis.location.search = "";

console.log("\n=== 3. 不同厚度的分料表现 ===");
const DUR = Number(process.env.DUR ?? 45);
const REP = Number(process.env.REP ?? 2);
const STEP = 1 / 60;
const setups = [
  ["薄 0.02 m", 0.02],
  ["默认 0.05 m", 0.05],
  ["厚 0.12 m", 0.12],
];

console.log(`每组 ${DUR}s × ${REP} 次独立运行\n`);
console.log("配置          各次 A占比        平均     A/B合计  丢失 堵塞 吞吐/min");
console.log("-------------------------------------------------------------------");
for (const [label, t] of setups) {
  const ratios = [];
  let sumAB = 0, lost = 0, jam = 0, thr = 0, bad = 0;
  for (let r = 0; r < REP; r++) {
    const sim = new WalnutSim();
    sim.setCamThickness(t);
    for (let i = 0; i < DUR * 60; i++) sim.step(STEP);
    const s = sim.snapshot();
    const sum = s.collectedA + s.collectedB;
    const ratio = sum ? (s.collectedA / sum) * 100 : 0;
    ratios.push(ratio);
    sumAB += sum;
    lost += s.lost;
    jam += s.jamCount;
    thr += s.throughputPerMin;
    if (!Number.isFinite(ratio) || !Number.isFinite(s.online) || s.jammed) bad++;
  }
  const avg = ratios.reduce((a, b) => a + b, 0) / REP;
  console.log(
    `${label.padEnd(13)} ${ratios.map((x) => x.toFixed(1).padStart(5)).join(" ")}  ` +
      `${avg.toFixed(1).padStart(5)}%  ${String(sumAB).padStart(6)}  ${String(lost).padStart(4)} ${String(jam).padStart(4)} ${(thr / REP).toFixed(0).padStart(6)}` +
      (bad ? `  异常=${bad}` : ""),
  );
}
console.log("\n说明：A 占比受摆动相位锁相影响波动较大，此表主要用于确认厚度改变物理行为且无异常。");
