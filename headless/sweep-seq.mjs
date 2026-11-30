// 出料失败率参数扫描（单进程顺序跑，稳定可靠）：
// 出料带速 × 振动幅度 4×4 网格 + 凸轮频率/摆幅单因素，共 20 组。
// 结果按失败率排序写入 headless/sweep-result.md / .json，并在控制台打印。
import { createRequire } from "module";
import { writeFileSync } from "node:fs";
const require = createRequire(import.meta.url);
globalThis.location = { search: "" };
const { WalnutSim } = require("./sim-sweep.cjs");

const DUR = Number(process.env.DUR ?? 45);
const STEP = 1 / 60;

// ---- 任务 ----
const tasks = [];
const OUT = [0.2, 0.4, 0.8, 1.3]; // 出料带速 m/s
const VIB = [0.3, 0.6, 1.5, 3.0]; // 振动幅度 m/s
// 4×4 网格（凸轮频率 1.6、摆幅 60°、厚度 5cm 为默认）
for (const o of OUT) {
  for (const v of VIB) {
    tasks.push({ tag: `出料带速 ${o} · 振动 ${v}`, outSpeed: o, vibAmp: v, camSpeed: 1.6, camSwing: 60, camThickness: 0.05 });
  }
}
// 凸轮频率单因素（其余默认 out=0.4 vib=0.6）
for (const c of [0.7, 1.1]) {
  tasks.push({ tag: `凸轮频率 ${c}Hz`, outSpeed: 0.4, vibAmp: 0.6, camSpeed: c, camSwing: 60, camThickness: 0.05 });
}
// 凸轮摆幅单因素
for (const sw of [120, 170]) {
  tasks.push({ tag: `凸轮摆幅 ${sw}°`, outSpeed: 0.4, vibAmp: 0.6, camSpeed: 1.6, camSwing: sw, camThickness: 0.05 });
}

console.log(`共 ${tasks.length} 组，每组 ${DUR}s 仿真，单进程顺序跑`);

const LIMIT = Number(process.env.LIMIT ?? 0);
const runList = LIMIT > 0 ? tasks.slice(0, LIMIT) : tasks;

const results = [];
const tAll = Date.now();
runList.forEach((t, i) => {
  const t0 = Date.now();
  const sim = new WalnutSim();
  sim.setOutSpeed(t.outSpeed);
  sim.setVibAmp(t.vibAmp);
  sim.setCamSpeed(t.camSpeed);
  sim.setCamSwing(t.camSwing);
  if (Math.abs(t.camThickness - 0.05) > 1e-9) sim.setCamThickness(t.camThickness);
  const steps = Math.round(DUR * 60);
  for (let k = 1; k <= steps; k++) sim.step(STEP);
  const s = sim.snapshot();
  const r = {
    ...t,
    fail: s.tightFailA + s.tightFailB,
    total: s.collectedA + s.collectedB,
    failRate: s.tightFailRate,
    throughput: s.throughputPerMin,
    lost: s.lost,
    jam: s.jamCount,
    ms: Date.now() - t0,
  };
  results.push(r);
  console.log(
    `[${i + 1}/${runList.length}] ${t.tag} → 失败率 ${r.failRate}% (${r.fail}/${r.total}) 吞吐 ${r.throughput}/min 耗时 ${(r.ms / 1000).toFixed(0)}s`,
  );
});

// ---- 排序 ----
const sorted = [...results].sort((a, b) => a.failRate - b.failRate || b.throughput - a.throughput);
const lines = [];
lines.push(`# 出料失败率参数扫描结果（每组 ${DUR}s 仿真）`);
lines.push("");
lines.push("按失败率从低到高排序（失败率越低越优；同失败率时吞吐量高的更优）：");
lines.push("");
lines.push("| 排名 | 失败率 | 失败数/总出料 | 吞吐量 | 参数组合 |");
lines.push("| --- | --- | --- | --- | --- |");
sorted.forEach((r, i) => {
  lines.push(`| ${i + 1} | ${r.failRate}% | ${r.fail}/${r.total} | ${r.throughput}/min | ${r.tag} |`);
});
lines.push("");
lines.push(`总耗时 ${((Date.now() - tAll) / 1000).toFixed(0)}s。`);
const text = lines.join("\n");
writeFileSync(new URL("./sweep-result.md", import.meta.url), text + "\n");
writeFileSync(new URL("./sweep-result.json", import.meta.url), JSON.stringify(sorted, null, 2));
console.log("\n" + text);
