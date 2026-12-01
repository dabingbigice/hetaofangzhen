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
  // —— A. 大直径圆柱：突破原上限（Φ22/24/26）——
  { label: "圆柱 Φ22", kind: "大直径圆柱", setup: (s) => { s.setMode(1); s.setBaffleDiameter(0.22); } },
  { label: "圆柱 Φ24", kind: "大直径圆柱", setup: (s) => { s.setMode(1); s.setBaffleDiameter(0.24); } },
  { label: "圆柱 Φ26", kind: "大直径圆柱", setup: (s) => { s.setMode(1); s.setBaffleDiameter(0.26); } },
  // —— B. Φ20 位置扫描 ——
  { label: "圆柱 Φ20 上游4cm", kind: "圆柱Φ20位移", setup: (s) => { s.setMode(1); s.setBaffleDiameter(0.2); s.setBaffleShift(-0.04); } },
  { label: "圆柱 Φ20 上游8cm", kind: "圆柱Φ20位移", setup: (s) => { s.setMode(1); s.setBaffleDiameter(0.2); s.setBaffleShift(-0.08); } },
  { label: "圆柱 Φ20 下游4cm", kind: "圆柱Φ20位移", setup: (s) => { s.setMode(1); s.setBaffleDiameter(0.2); s.setBaffleShift(0.04); } },
  // —— C. 宽体矩形（方形柱横向加宽）——
  { label: "矩形 14×1.3", kind: "宽体矩形", setup: (s) => { s.setMode(9); s.setBaffleDiameter(0.14); s.setRectRatio(1.3); } },
  { label: "矩形 14×1.6", kind: "宽体矩形", setup: (s) => { s.setMode(9); s.setBaffleDiameter(0.14); s.setRectRatio(1.6); } },
  { label: "矩形 14×2.0", kind: "宽体矩形", setup: (s) => { s.setMode(9); s.setBaffleDiameter(0.14); s.setRectRatio(2.0); } },
  { label: "矩形 20×1.3", kind: "宽体矩形", setup: (s) => { s.setMode(9); s.setBaffleDiameter(0.2); s.setRectRatio(1.3); } },
  { label: "矩形 20×1.6", kind: "宽体矩形", setup: (s) => { s.setMode(9); s.setBaffleDiameter(0.2); s.setRectRatio(1.6); } },
  // —— D. 多边形柱 ——
  { label: "六边形 Φ20", kind: "多边形", setup: (s) => { s.setMode(11); s.setBaffleDiameter(0.2); s.setPolySides(6); } },
  { label: "八边形 Φ20", kind: "多边形", setup: (s) => { s.setMode(11); s.setBaffleDiameter(0.2); s.setPolySides(8); } },
  { label: "六边形 Φ14", kind: "多边形", setup: (s) => { s.setMode(11); s.setBaffleDiameter(0.14); s.setPolySides(6); } },
  { label: "八边形 Φ14", kind: "多边形", setup: (s) => { s.setMode(11); s.setBaffleDiameter(0.14); s.setPolySides(8); } },
  // —— E. 横向椭圆拉长比 ——
  { label: "横向椭圆 14×1.3", kind: "横向椭圆比例", setup: (s) => { s.setMode(10); s.setBaffleDiameter(0.14); s.setWideScale(1.3); } },
  { label: "横向椭圆 14×2.0", kind: "横向椭圆比例", setup: (s) => { s.setMode(10); s.setBaffleDiameter(0.14); s.setWideScale(2.0); } },
  { label: "横向椭圆 20×1.6", kind: "横向椭圆比例", setup: (s) => { s.setMode(10); s.setBaffleDiameter(0.2); s.setWideScale(1.6); } },
  // —— F. 方形柱 20 ——
  { label: "方形柱 20", kind: "方形柱", setup: (s) => { s.setMode(9); s.setBaffleDiameter(0.2); s.setRectRatio(1); } },
  // —— G. 组合 ——
  { label: "圆柱 Φ24 上游4cm", kind: "组合", setup: (s) => { s.setMode(1); s.setBaffleDiameter(0.24); s.setBaffleShift(-0.04); } },
  { label: "矩形 20×1.6 上游4cm", kind: "组合", setup: (s) => { s.setMode(9); s.setBaffleDiameter(0.2); s.setRectRatio(1.6); s.setBaffleShift(-0.04); } },
  { label: "六边形 Φ24", kind: "组合", setup: (s) => { s.setMode(11); s.setBaffleDiameter(0.24); s.setPolySides(6); } },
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
