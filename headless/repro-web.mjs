// 复现 Web 端界面上的参数组合，验证失败率差异来源。
// 用法：DUR=300 ONLY=A node headless/repro-web.mjs   （ONLY 省略则串行跑全部）
import { createRequire } from "module";
const require = createRequire(import.meta.url);
globalThis.location = { search: "" };
const mod = require("./sim-big.cjs");
const WalnutSim = mod.WalnutSim ?? mod.default?.WalnutSim;

const DUR = Number(process.env.DUR ?? 600);
const ONLY = process.env.ONLY;

function run(label, setup) {
  const sim = new WalnutSim();
  setup(sim);
  for (let i = 1; i <= DUR * 60; i++) sim.step(1 / 60);
  const s = sim.snapshot();
  const total = s.collectedA + s.collectedB;
  console.log(
    `${label.padEnd(22)} 失败率 ${String(s.tightFailRate).padStart(5)}%  ` +
      `失败 ${s.tightFailA + s.tightFailB}/${total}  ` +
      `A/B ${s.collectedA}/${s.collectedB} (A ${total ? ((s.collectedA / total) * 100).toFixed(0) : 0}%)  ` +
      `吞吐 ${s.throughputPerMin}  丢失 ${s.lost}  堵塞 ${s.jamCount}  阈值 ${s.tightThreshold}s`,
  );
}

const CASES = {
  A: [
    "A: Web截图配置",
    (sim) => {
      sim.setMode(1);
      sim.setBaffleDiameter(0.14);
      sim.setVibAmp(4.0);
      sim.setFeedSpeed(0.8);
      sim.setOutSpeed(1.5);
      sim.setRailOutset(0.05);
      sim.setConfig({ mixHalf: 70, mixQuarter: 30, mixFragment: 0 });
    },
  ],
  B: [
    "B: 同上但纯半仁",
    (sim) => {
      sim.setMode(1);
      sim.setBaffleDiameter(0.14);
      sim.setVibAmp(4.0);
      sim.setFeedSpeed(0.8);
      sim.setOutSpeed(1.5);
      sim.setRailOutset(0.05);
    },
  ],
  C: [
    "C: 推荐配置",
    (sim) => {
      sim.setMode(1);
      sim.setBaffleDiameter(0.14);
      sim.setVibAmp(0.6);
      sim.setFeedSpeed(1.2);
      sim.setOutSpeed(0.8);
      sim.setRailOutset(0.05);
    },
  ],
  D: [
    "D: 仅振动4.0",
    (sim) => {
      sim.setMode(1);
      sim.setBaffleDiameter(0.14);
      sim.setVibAmp(4.0);
      sim.setFeedSpeed(1.2);
      sim.setOutSpeed(0.8);
      sim.setRailOutset(0.05);
    },
  ],
  E: [
    "E: 仅出料1.5",
    (sim) => {
      sim.setMode(1);
      sim.setBaffleDiameter(0.14);
      sim.setVibAmp(0.6);
      sim.setFeedSpeed(1.2);
      sim.setOutSpeed(1.5);
      sim.setRailOutset(0.05);
    },
  ],
  F: [
    "F: 仅配比70/30",
    (sim) => {
      sim.setMode(1);
      sim.setBaffleDiameter(0.14);
      sim.setVibAmp(0.6);
      sim.setFeedSpeed(1.2);
      sim.setOutSpeed(0.8);
      sim.setRailOutset(0.05);
      sim.setConfig({ mixHalf: 70, mixQuarter: 30, mixFragment: 0 });
    },
  ],
};

for (const [k, [label, setup]] of Object.entries(CASES)) {
  if (ONLY && k !== ONLY) continue;
  run(label, setup);
}
