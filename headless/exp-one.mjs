// 运行单组全参数实验：读取 exp-configs.mjs 的第 ONLY 组，应用全部参数，跑 DUR 秒，写 exp-<idx>.json。
// 环境变量：ONLY（组索引）、DUR（仿真秒数，默认 600）、OUT（输出文件名）
import { createRequire } from "module";
import { writeFileSync } from "node:fs";
const require = createRequire(import.meta.url);
globalThis.location = { search: "" };
const mod = require("./sim-big.cjs");
const WalnutSim = mod.WalnutSim ?? mod.default?.WalnutSim;

const CONFIG = process.env.CONFIG ?? "exp-configs";
const { GROUPS } = await import(`./${CONFIG}.mjs`);
const ONLY = Number(process.env.ONLY ?? -1);
const DUR = Number(process.env.DUR ?? 600);
const OUT = process.env.OUT ?? `exp-${ONLY}.json`;
const STEP = 1 / 60;

// 按依赖顺序应用全部参数：滑道几何 → 模式 → 凸轮/圆柱 → 护栏 → 速度/振动 → 配比。
function applyConfig(sim, c) {
  sim.setSlideParams({
    incline: c.incline,
    trunk: c.trunk,
    width: c.width,
    legLen: c.legLen,
    legWidth: c.legWidth,
    legAngle: c.legAngle,
  });
  sim.setMode(c.mode);
  sim.setCamSpeed(c.camSpeed);
  sim.setCamSwing(c.camSwing);
  sim.setCamThickness(c.camThickness);
  sim.setCamShift(c.camShift);
  sim.setBaffleDiameter(c.baffleDiameter);
  sim.setBaffleShift(c.baffleShift);
  sim.setRailInset(c.railInset);
  sim.setRailOutset(c.railOutset);
  sim.setOutSpeed(c.outSpeed);
  sim.setFeedSpeed(c.feedSpeed);
  sim.setVibAmp(c.vibAmp);
  sim.setConfig({ mixHalf: c.mixHalf, mixQuarter: c.mixQuarter, mixFragment: c.mixFragment });
  sim.setTightThreshold(0.2);
}

if (ONLY < 0 || ONLY >= GROUPS.length) {
  console.error(`ONLY 越界：${ONLY}（共 ${GROUPS.length} 组）`);
  process.exit(1);
}
const cfg = GROUPS[ONLY];
const sim = new WalnutSim();
applyConfig(sim, cfg);
const t0 = Date.now();
for (let i = 1; i <= DUR * 60; i++) sim.step(STEP);
const s = sim.snapshot();
const total = s.collectedA + s.collectedB;
const fail = s.tightFailA + s.tightFailB;
const rec = {
  idx: ONLY,
  label: cfg.label,
  ...cfg,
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
  wall: ((Date.now() - t0) / 1000).toFixed(1),
};
writeFileSync(new URL(`./${OUT}`, import.meta.url), JSON.stringify(rec));
console.log(
  `#${String(ONLY).padStart(2)} ${cfg.label} | 失败率 ${rec.failRate}%  ${rec.fail}/${total}  丢失 ${rec.lost} 堵塞 ${rec.jamCount} 吞吐 ${rec.throughput}/min [${rec.wall}s]`,
);
