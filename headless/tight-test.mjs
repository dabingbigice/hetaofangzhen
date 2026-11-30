// 紧密出料失败物料统计验证：
// (1) 默认仿真中失败物料统计合理（分通道累计）；(2) 阈值钳位；(3) 配置存档往返；
// (4) 直接访问内部字段，验证「间隔<阈值 → 两粒都失败」的判定逻辑与连续紧密不重复计数。
import { createRequire } from "module";
const require = createRequire(import.meta.url);
globalThis.location = { search: "" };
const mod = require("./sim-tight.cjs");
const WalnutSim = mod.WalnutSim ?? mod.default?.WalnutSim;

console.log("=== 1. 阈值钳位 ===");
{
  const sim = new WalnutSim();
  sim.setTightThreshold(0); // 超下限
  console.log(`setTightThreshold(0) -> ${sim.tightThreshold()}（应=0.05）`);
  sim.setTightThreshold(1); // 超上限
  console.log(`setTightThreshold(1) -> ${sim.tightThreshold()}（应=0.5）`);
  sim.setTightThreshold(0.2);
  console.log(`setTightThreshold(0.2) -> ${sim.tightThreshold()}`);
}

console.log("\n=== 2. 判定逻辑（直接访问内部字段模拟出料序列）===");
{
  // 复刻 collectEnd 里的判定逻辑，验证「两粒都失败 + 连续紧密不重复计数」。
  // 内部字段：tightFail / laneLastTime / lanePrevFailed（运行时为普通属性）。
  const sim = new WalnutSim();
  const lane = "A";
  const rec = (t) => {
    const lastT = sim.laneLastTime[lane];
    if (lastT >= 0 && t - lastT < sim.tightThresholdM) {
      sim.tightFail[lane]++;
      if (!sim.lanePrevFailed[lane]) {
        sim.tightFail[lane]++;
        sim.lanePrevFailed[lane] = true;
      }
    } else {
      sim.lanePrevFailed[lane] = false;
    }
    sim.laneLastTime[lane] = t;
  };
  // 阈值默认 0.2s
  sim.tightThresholdM = 0.2;
  rec(1.0); // 第 1 粒，无上一个，正常
  rec(1.5); // 间隔 0.5 > 0.2，正常
  rec(1.6); // 间隔 0.1 < 0.2，紧密 → 1.5 和 1.6 都失败
  console.log(`序列 1.0,1.5,1.6 → 失败=${sim.tightFail.A}（应=2：1.5 和 1.6）`);
  sim.tightFail.A = 0; sim.laneLastTime.A = -1; sim.lanePrevFailed.A = false;
  // 连续紧密：1.0, 1.1, 1.2（相邻都 <0.2）
  rec(1.0);
  rec(1.1); // 紧密 → 1.0,1.1 失败
  rec(1.2); // 紧密 → 1.2 失败，1.1 已失败不重复
  console.log(`连续紧密 1.0,1.1,1.2 → 失败=${sim.tightFail.A}（应=3：三粒都失败，1.1 不重复计）`);
  sim.tightFail.A = 0; sim.laneLastTime.A = -1; sim.lanePrevFailed.A = false;
  // 正常间隔
  rec(1.0);
  rec(1.3); // 0.3 > 0.2 正常
  rec(1.6); // 0.3 > 0.2 正常
  console.log(`正常间隔 1.0,1.3,1.6 → 失败=${sim.tightFail.A}（应=0）`);
}

console.log("\n=== 3. 配置存档往返 ===");
{
  const sim = new WalnutSim();
  sim.setTightThreshold(0.3);
  const cfg = sim.exportConfig();
  console.log(`导出 tightThreshold=${cfg.tightThreshold}`);
  const sim2 = new WalnutSim();
  const err = sim2.applyConfig(cfg);
  console.log(`导入后 tightThreshold=${sim2.tightThreshold()} 错误=${err}`);
  const old = JSON.parse(JSON.stringify(cfg));
  delete old.tightThreshold;
  const err2 = sim2.applyConfig(old);
  console.log(`旧存档(无字段)导入 tightThreshold=${sim2.tightThreshold()} 错误=${err2}（应=默认 0.2）`);
}

console.log("\n=== 4. 默认仿真 60s 统计 ===");
{
  const DUR = Number(process.env.DUR ?? 60);
  const STEP = 1 / 60;
  const sim = new WalnutSim();
  const d = sim.devices.find((v) => v.type === "slide");
  d.params.mode = 0;
  sim.rebuild(3);
  for (let i = 1; i <= DUR * 60; i++) sim.step(STEP);
  const s = sim.snapshot();
  const total = s.collectedA + s.collectedB;
  const fail = s.tightFailA + s.tightFailB;
  console.log(`收集 A/B = ${s.collectedA}/${s.collectedB}（合计 ${total}）  丢失 ${s.lost}  堵塞 ${s.jamCount}`);
  console.log(`紧密出料失败 A/B = ${s.tightFailA}/${s.tightFailB}（合计 ${fail}）  阈值 ${s.tightThreshold}s`);
  console.log(`失败率（snapshot.tightFailRate）= ${s.tightFailRate}%（应≈${total ? ((fail / total) * 100).toFixed(1) : "0.0"}）`);
}
