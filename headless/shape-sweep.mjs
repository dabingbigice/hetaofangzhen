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
  // —— A. 固定圆柱：直径 7 档（8~20cm）——
  { label: "圆柱 Φ8", kind: "固定圆柱", setup: (s) => { s.setMode(1); s.setBaffleDiameter(0.08); } },
  { label: "圆柱 Φ10", kind: "固定圆柱", setup: (s) => { s.setMode(1); s.setBaffleDiameter(0.1); } },
  { label: "圆柱 Φ12", kind: "固定圆柱", setup: (s) => { s.setMode(1); s.setBaffleDiameter(0.12); } },
  { label: "圆柱 Φ14", kind: "固定圆柱", setup: (s) => { s.setMode(1); s.setBaffleDiameter(0.14); } },
  { label: "圆柱 Φ16", kind: "固定圆柱", setup: (s) => { s.setMode(1); s.setBaffleDiameter(0.16); } },
  { label: "圆柱 Φ18", kind: "固定圆柱", setup: (s) => { s.setMode(1); s.setBaffleDiameter(0.18); } },
  { label: "圆柱 Φ20", kind: "固定圆柱", setup: (s) => { s.setMode(1); s.setBaffleDiameter(0.2); } },
  // —— B. 圆柱位移（Φ14 上游/下游 8cm）——
  { label: "圆柱 Φ14 上游8cm", kind: "圆柱位移", setup: (s) => { s.setMode(1); s.setBaffleDiameter(0.14); s.setBaffleShift(-0.08); } },
  { label: "圆柱 Φ14 下游8cm", kind: "圆柱位移", setup: (s) => { s.setMode(1); s.setBaffleDiameter(0.14); s.setBaffleShift(0.08); } },
  // —— C. 方形柱：3 档 ——
  { label: "方形柱 10", kind: "方形柱", setup: (s) => { s.setMode(9); s.setBaffleDiameter(0.1); } },
  { label: "方形柱 14", kind: "方形柱", setup: (s) => { s.setMode(9); s.setBaffleDiameter(0.14); } },
  { label: "方形柱 18", kind: "方形柱", setup: (s) => { s.setMode(9); s.setBaffleDiameter(0.18); } },
  // —— D. 菱形：3 档 ——
  { label: "菱形 10", kind: "菱形", setup: (s) => { s.setMode(3); s.setBaffleDiameter(0.1); } },
  { label: "菱形 14", kind: "菱形", setup: (s) => { s.setMode(3); s.setBaffleDiameter(0.14); } },
  { label: "菱形 18", kind: "菱形", setup: (s) => { s.setMode(3); s.setBaffleDiameter(0.18); } },
  // —— E. 横向椭圆：3 档 ——
  { label: "横向椭圆 10", kind: "横向椭圆", setup: (s) => { s.setMode(10); s.setBaffleDiameter(0.1); } },
  { label: "横向椭圆 14", kind: "横向椭圆", setup: (s) => { s.setMode(10); s.setBaffleDiameter(0.14); } },
  { label: "横向椭圆 18", kind: "横向椭圆", setup: (s) => { s.setMode(10); s.setBaffleDiameter(0.18); } },
  // —— F. 纵向椭圆：横向尺寸 3 档 ——
  { label: "椭圆 0.8×", kind: "纵向椭圆", setup: (s) => { s.setMode(5); s.setShapeScale(0.8); } },
  { label: "椭圆 1.0×", kind: "纵向椭圆", setup: (s) => { s.setMode(5); s.setShapeScale(1.0); } },
  { label: "椭圆 1.2×", kind: "纵向椭圆", setup: (s) => { s.setMode(5); s.setShapeScale(1.2); } },
  // —— G. 摆动挡板：摆幅×摆频 4 组 ——
  { label: "挡板 45°@1.2Hz", kind: "摆动挡板", setup: (s) => { s.setMode(2); s.setGateLength(0.2); s.setGateSwing(45); s.setGateSpeed(1.2); } },
  { label: "挡板 60°@1.6Hz", kind: "摆动挡板", setup: (s) => { s.setMode(2); s.setGateLength(0.2); s.setGateSwing(60); s.setGateSpeed(1.6); } },
  { label: "挡板 70°@2.0Hz", kind: "摆动挡板", setup: (s) => { s.setMode(2); s.setGateLength(0.2); s.setGateSwing(70); s.setGateSpeed(2.0); } },
  { label: "挡板 60°@2.4Hz", kind: "摆动挡板", setup: (s) => { s.setMode(2); s.setGateLength(0.2); s.setGateSwing(60); s.setGateSpeed(2.4); } },
  // —— H. 双闸门：摆频 3 档 ——
  { label: "双闸门 0.8Hz", kind: "双闸门", setup: (s) => { s.setMode(4); s.setGateSpeed(0.8); } },
  { label: "双闸门 1.2Hz", kind: "双闸门", setup: (s) => { s.setMode(4); s.setGateSpeed(1.2); } },
  { label: "双闸门 1.6Hz", kind: "双闸门", setup: (s) => { s.setMode(4); s.setGateSpeed(1.6); } },
  // —— I. 双圆柱串联：间距 4 档 ——
  { label: "双圆柱 间距9cm", kind: "双圆柱", setup: (s) => { s.setMode(8); s.setBaffleDiameter(0.14); s.setPostGap(0.09); } },
  { label: "双圆柱 间距12cm", kind: "双圆柱", setup: (s) => { s.setMode(8); s.setBaffleDiameter(0.14); s.setPostGap(0.12); } },
  { label: "双圆柱 间距16cm", kind: "双圆柱", setup: (s) => { s.setMode(8); s.setBaffleDiameter(0.14); s.setPostGap(0.16); } },
  { label: "双圆柱 间距20cm", kind: "双圆柱", setup: (s) => { s.setMode(8); s.setBaffleDiameter(0.14); s.setPostGap(0.2); } },
  // —— J/K/L. 仿生形状：各 3 档横向尺寸 ——
  { label: "水滴 0.8×", kind: "水滴翼型", setup: (s) => { s.setMode(6); s.setShapeScale(0.8); } },
  { label: "水滴 1.0×", kind: "水滴翼型", setup: (s) => { s.setMode(6); s.setShapeScale(1.0); } },
  { label: "水滴 1.2×", kind: "水滴翼型", setup: (s) => { s.setMode(6); s.setShapeScale(1.2); } },
  { label: "鱼嘴 0.8×", kind: "鱼嘴形", setup: (s) => { s.setMode(7); s.setShapeScale(0.8); } },
  { label: "鱼嘴 1.0×", kind: "鱼嘴形", setup: (s) => { s.setMode(7); s.setShapeScale(1.0); } },
  { label: "鱼嘴 1.2×", kind: "鱼嘴形", setup: (s) => { s.setMode(7); s.setShapeScale(1.2); } },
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
writeFileSync(new URL(`./sweep-${IDX}.json`, import.meta.url), JSON.stringify(rec, null, 2));
console.log(
  `[${String(IDX).padStart(2)}] ${g.label.padEnd(16)} 失败率 ${String(s.tightFailRate).padStart(5)}%  ` +
    `(${rec.fail}/${total})  A ${rec.aPct}%  吞吐 ${rec.throughput}  丢失 ${rec.lost}  堵塞 ${rec.jam}  ${rec.elapsedSec}s`,
);
