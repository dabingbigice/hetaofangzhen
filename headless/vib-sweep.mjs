// 振动幅度扩大范围后的行为扫描：不同幅度下丢失、堵塞、在线数、吞吐是否失控。
import { createRequire } from "module";
const require = createRequire(import.meta.url);
globalThis.location = { search: "" };
const mod = require("./sim-cfgvib.cjs");
const WalnutSim = mod.WalnutSim ?? mod.default?.WalnutSim;

const DUR = Number(process.env.DUR ?? 60);
const STEP = 1 / 60;

// 钳位与上料间隔系数
const probe = new WalnutSim();
const clamp = [];
for (const v of [0, 0.05, 1.5, 3, 10]) {
  probe.setVibAmp(v);
  clamp.push(`${v}→${probe.vibAmp().toFixed(2)}`);
}
console.log("钳位:", clamp.join("  "));
const factor = (a) => Math.max(0.3, 1 - 0.45 * a);
console.log(
  "上料间隔均值(s):",
  [0.6, 1.5, 2, 3, 4].map((a) => `${a}:${(factor(a) * 1.0).toFixed(3)}`).join("  "),
);

console.log(`\n每组 ${DUR}s × 1 次运行`);
console.log("幅度   生成  A+B  丢失  在线  堵塞 堵塞s  A占比  吞吐/min  耗时s");
console.log("---------------------------------------------------------------------");
for (const a of [0.6, 1.5, 2.0, 3.0, 4.0]) {
  const sim = new WalnutSim();
  sim.setVibAmp(a);
  const t0 = Date.now();
  let bad = "";
  for (let i = 0; i < DUR * 60; i++) {
    sim.step(STEP);
    if (i % 300 === 0) {
      for (const w of sim.walnuts) {
        if (!Number.isFinite(w.body.position.y)) bad = "NaN";
      }
    }
  }
  const s = sim.snapshot();
  const sum = s.collectedA + s.collectedB;
  console.log(
    `${a.toFixed(1).padEnd(6)} ${String(s.spawned).padStart(4)} ${String(sum).padStart(4)} ` +
      `${String(s.lost).padStart(5)} ${String(s.online).padStart(5)} ${String(s.jamCount).padStart(5)} ` +
      `${s.jamTime.toFixed(0).padStart(5)} ${(sum ? ((s.collectedA / sum) * 100) : 0).toFixed(0).padStart(5)}% ` +
      `${String(s.throughputPerMin).padStart(8)}  ${((Date.now() - t0) / 1000).toFixed(0)}${bad ? "  " + bad : ""}`,
  );
}
