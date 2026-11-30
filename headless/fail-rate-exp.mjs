// 出料失败率实验：遍历参数组合，每组跑固定时长（默认 600s），统计紧密出料失败率。
// 环境变量：DUR（每组仿真秒数，默认 600）、ONLY（只跑第 N 组，从 0 开始）、REPS（重复次数，默认 1）
import { createRequire } from "module";
import { writeFileSync } from "node:fs";
const require = createRequire(import.meta.url);
globalThis.location = { search: "" };
const mod = require("./sim-exp.cjs");
const WalnutSim = mod.WalnutSim ?? mod.default?.WalnutSim;

const DUR = Number(process.env.DUR ?? 600);
const REPS = Number(process.env.REPS ?? 1);
const STEP = 1 / 60;
const TIGHT = 0.2; // 固定判定阈值，保证各组口径一致

// 参数网格：出料带速 × 振动幅度 × 凸轮摆动频率。上料带速固定 1.2 m/s
// （实测 2.0 会造成每 10 分钟 120+ 粒从滑道掉落，数据失真，故不纳入）。
const OUT_SPEEDS = [0.2, 0.4, 0.8];
const VIB_AMPS = [0.6, 1.2];
const CAM_SPEEDS = [0.8, 1.6];
const FEED_SPEEDS = [1.2];

const combos = [];
for (const outSpeed of OUT_SPEEDS)
  for (const vibAmp of VIB_AMPS)
    for (const camSpeed of CAM_SPEEDS)
      for (const feedSpeed of FEED_SPEEDS)
        combos.push({ outSpeed, vibAmp, camSpeed, feedSpeed });

function runOnce(params) {
  const sim = new WalnutSim();
  sim.setTightThreshold(TIGHT);
  sim.setOutSpeed(params.outSpeed);
  sim.setVibAmp(params.vibAmp);
  sim.setCamSpeed(params.camSpeed);
  sim.setFeedSpeed(params.feedSpeed);
  for (let i = 1; i <= DUR * 60; i++) sim.step(STEP);
  const s = sim.snapshot();
  const total = s.collectedA + s.collectedB;
  const fail = s.tightFailA + s.tightFailB;
  return {
    outSpeed: params.outSpeed,
    vibAmp: params.vibAmp,
    camSpeed: params.camSpeed,
    feedSpeed: params.feedSpeed,
    collectedA: s.collectedA,
    collectedB: s.collectedB,
    total,
    failA: s.tightFailA,
    failB: s.tightFailB,
    fail,
    failRate: s.tightFailRate,
    lost: s.lost,
    jamCount: s.jamCount,
    throughput: s.throughputPerMin,
  };
}

const only = process.env.ONLY != null ? Number(process.env.ONLY) : -1;
const outFile = process.env.OUT ?? "fail-rate-results.json";
const results = [];
for (let idx = 0; idx < combos.length; idx++) {
  if (only >= 0 && idx !== only) continue;
  const params = combos[idx];
  const t0 = Date.now();
  // 多次重复取平均（失败率、失败数、总出料）
  const reps = [];
  for (let r = 0; r < REPS; r++) reps.push(runOnce(params));
  const avg = (k) => reps.reduce((a, b) => a + b[k], 0) / reps.length;
  const rec = {
    idx,
    ...params,
    total: Math.round(avg("total")),
    fail: Math.round(avg("fail")),
    failA: Math.round(avg("failA")),
    failB: Math.round(avg("failB")),
    failRate: Math.round(avg("failRate") * 10) / 10,
    lost: Math.round(avg("lost")),
    jamCount: Math.round(avg("jamCount")),
    throughput: Math.round(avg("throughput")),
    wall: ((Date.now() - t0) / 1000).toFixed(1),
  };
  results.push(rec);
  console.log(
    `#${String(idx).padStart(2)} out=${params.outSpeed} vib=${params.vibAmp} cam=${params.camSpeed} feed=${params.feedSpeed} | ` +
      `失败率 ${rec.failRate}%  失败 ${rec.fail}/${rec.total}  (A${rec.failA}/B${rec.failB})  丢失 ${rec.lost} 堵塞 ${rec.jamCount}  [${rec.wall}s]`,
  );
}

// ONLY 模式（并行调度时每个子进程跑一组）也把结果写成单行 JSON 到 OUT，
// 非 ONLY 模式写完整 JSON 数组。调度器按 OUT 文件收集。
if (only >= 0) {
  writeFileSync(new URL(`./${outFile}`, import.meta.url), JSON.stringify(results[0]));
} else {
  writeFileSync(new URL(`./${outFile}`, import.meta.url), JSON.stringify(results, null, 2));
  console.log(`\n已写出 ${results.length} 组结果到 headless/${outFile}`);
}
