// 分流器形状 × 参数 搜索实验：统一 Web 端基线，每组 600s（10 分钟）。
// 用法：IDX=3 node headless/shape-sweep.mjs
import { createRequire } from "module";
import { writeFileSync } from "node:fs";
const require = createRequire(import.meta.url);
globalThis.location = { search: "" };
const mod = require("./sim-big.cjs");
const WalnutSim = mod.WalnutSim ?? mod.default?.WalnutSim;

const DUR = Number(process.env.DUR ?? 600);
const IDX = Number(process.env.IDX ?? 0);
// 输出文件前缀：第一轮 sweep-*，第二轮 sweep2-*，避免覆盖。
const PREFIX = process.env.PREFIX ?? "sweep";

// 统一基线：完全沿用 Web 端已保存的配置（振动 4.0 → 上料间隔 0.3s，吞吐量保持不变），
// 只允许修改分流器本身的形状与参数。
const BASELINE = (sim) => {
  sim.setVibAmp(4.0);
  sim.setFeedSpeed(0.8);
  sim.setOutSpeed(1.5);
  sim.setRailInset(0);
  sim.setRailOutset(0.05);
  sim.setBaffleShift(0);
  sim.setTightThreshold(0.2);
  sim.setConfig({ mixHalf: 70, mixQuarter: 30, mixFragment: 0 });
};

export const GROUPS = [
  // —— A. 斜置矩形：最优矩形 20×1.3 绕法向旋转 ——
  { label: "斜置矩形 +15°", kind: "斜置矩形", setup: (s) => { s.setMode(12); s.setBaffleDiameter(0.2); s.setRectRatio(1.3); s.setTiltAngle(15); } },
  { label: "斜置矩形 -15°", kind: "斜置矩形", setup: (s) => { s.setMode(12); s.setBaffleDiameter(0.2); s.setRectRatio(1.3); s.setTiltAngle(-15); } },
  { label: "斜置矩形 +30°", kind: "斜置矩形", setup: (s) => { s.setMode(12); s.setBaffleDiameter(0.2); s.setRectRatio(1.3); s.setTiltAngle(30); } },
  { label: "斜置矩形 -30°", kind: "斜置矩形", setup: (s) => { s.setMode(12); s.setBaffleDiameter(0.2); s.setRectRatio(1.3); s.setTiltAngle(-30); } },
  // —— B. 双矩形：两块窄矩形中间留缝 ——
  { label: "双矩形 20×1.3 缝6cm", kind: "双矩形", setup: (s) => { s.setMode(13); s.setBaffleDiameter(0.2); s.setRectRatio(1.3); s.setStructGap(0.06); } },
  { label: "双矩形 20×1.3 缝10cm", kind: "双矩形", setup: (s) => { s.setMode(13); s.setBaffleDiameter(0.2); s.setRectRatio(1.3); s.setStructGap(0.10); } },
  { label: "双矩形 20×1.6 缝10cm", kind: "双矩形", setup: (s) => { s.setMode(13); s.setBaffleDiameter(0.2); s.setRectRatio(1.6); s.setStructGap(0.10); } },
  // —— C. V 形导流：两块斜板开口朝上游 ——
  { label: "V形 20 @20°", kind: "V形导流", setup: (s) => { s.setMode(14); s.setBaffleDiameter(0.2); s.setVeeAngle(20); } },
  { label: "V形 20 @30°", kind: "V形导流", setup: (s) => { s.setMode(14); s.setBaffleDiameter(0.2); s.setVeeAngle(30); } },
  { label: "V形 20 @45°", kind: "V形导流", setup: (s) => { s.setMode(14); s.setBaffleDiameter(0.2); s.setVeeAngle(45); } },
  { label: "V形 20 @60°", kind: "V形导流", setup: (s) => { s.setMode(14); s.setBaffleDiameter(0.2); s.setVeeAngle(60); } },
  { label: "V形 14 @45°", kind: "V形导流", setup: (s) => { s.setMode(14); s.setBaffleDiameter(0.14); s.setVeeAngle(45); } },
  // —— D. 梳齿：多个细齿横向排列 ——
  { label: "梳齿 3齿 宽26", kind: "梳齿", setup: (s) => { s.setMode(15); s.setBaffleDiameter(0.2); s.setRectRatio(1.3); s.setPolySides(3); } },
  { label: "梳齿 5齿 宽26", kind: "梳齿", setup: (s) => { s.setMode(15); s.setBaffleDiameter(0.2); s.setRectRatio(1.3); s.setPolySides(5); } },
  { label: "梳齿 4齿 宽20", kind: "梳齿", setup: (s) => { s.setMode(15); s.setBaffleDiameter(0.2); s.setRectRatio(1.0); s.setPolySides(4); } },
  // —— E. 补充 ——
  { label: "斜置矩形 20×1.6 +15°", kind: "斜置矩形", setup: (s) => { s.setMode(12); s.setBaffleDiameter(0.2); s.setRectRatio(1.6); s.setTiltAngle(15); } },
  { label: "V形 20 @15°", kind: "V形导流", setup: (s) => { s.setMode(14); s.setBaffleDiameter(0.2); s.setVeeAngle(15); } },
  { label: "梳齿 3齿 宽20", kind: "梳齿", setup: (s) => { s.setMode(15); s.setBaffleDiameter(0.2); s.setRectRatio(1.0); s.setPolySides(3); } },
];

const g = GROUPS[IDX];
if (!g) {
  console.error(`无效 IDX=${IDX}，共 ${GROUPS.length} 组`);
  process.exit(1);
}

const sim = new WalnutSim();
BASELINE(sim);
g.setup(sim);
// setMode 会重建滑道，重建后再锁一次出料带速与阈值，保证完全一致的基线与吞吐
sim.setOutSpeed(1.5);
sim.setTightThreshold(0.2);

const t0 = Date.now();
for (let i = 1; i <= DUR * 60; i++) sim.step(1 / 60);
const s = sim.snapshot();
const total = s.collectedA + s.collectedB;
const rec = {
  idx: IDX,
  label: g.label,
  kind: g.kind,
  failRate: s.tightFailRate,
  fail: s.tightFailA + s.tightFailB,
  total,
  a: s.collectedA,
  b: s.collectedB,
  aPct: total ? Math.round((s.collectedA / total) * 100) : 0,
  throughput: s.throughputPerMin,
  lost: s.lost,
  jam: s.jamCount,
  tightThreshold: s.tightThreshold,
  elapsedSec: Math.round((Date.now() - t0) / 1000),
  durSec: DUR,
};
writeFileSync(new URL(`./${PREFIX}-${IDX}.json`, import.meta.url), JSON.stringify(rec, null, 2));
console.log(
  `[${String(IDX).padStart(2)}] ${g.label.padEnd(16)} 失败率 ${String(s.tightFailRate).padStart(5)}%  ` +
    `(${rec.fail}/${total})  A ${rec.aPct}%  吞吐 ${rec.throughput}  丢失 ${rec.lost}  堵塞 ${rec.jam}  ${rec.elapsedSec}s`,
);
