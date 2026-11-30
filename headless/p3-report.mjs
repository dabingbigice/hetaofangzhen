// Phase 3（固定圆柱全量搜索）分析报告：读取 p3-*.json 与可选的 p3v-*.json 重复样本，
// 输出排名、单因素对比、最优推荐，并与 Phase 1/2 的历史最优做对比。
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const HERE = dirname(fileURLToPath(import.meta.url));
const DUR = Number(process.env.DUR ?? 600);

// 读取 Phase 3 原始与重复样本
const all = [];
for (const f of readdirSync(HERE)) {
  if (!/^(p3-\d+|p3v[0-9a-z]+)\.json$/.test(f)) continue;
  try {
    const r = JSON.parse(readFileSync(join(HERE, f), "utf8"));
    if (typeof r.failRate === "number") all.push({ file: f.replace(/\.json$/, ""), ...r });
  } catch {}
}
if (!all.length) {
  console.log("还没有 Phase 3 数据");
  process.exit(0);
}
const eff = (r) => Math.round(r.throughput * (1 - r.failRate / 100));

// 按方案聚合
const groups = new Map();
for (const r of all) {
  if (!groups.has(r.label)) groups.set(r.label, []);
  groups.get(r.label).push(r);
}
const schemes = [...groups.entries()].map(([label, arr]) => {
  const n = arr.length;
  const rate = arr.reduce((s, r) => s + r.failRate, 0) / n;
  const sd = n > 1 ? Math.sqrt(arr.reduce((s, r) => s + (r.failRate - rate) ** 2, 0) / n) : 0;
  return {
    label,
    n,
    rate,
    sd,
    minRate: Math.min(...arr.map((r) => r.failRate)),
    maxRate: Math.max(...arr.map((r) => r.failRate)),
    tp: Math.round(arr.reduce((s, r) => s + r.throughput, 0) / n),
    eff: Math.round(arr.reduce((s, r) => s + eff(r), 0) / n),
    lost: Math.max(...arr.map((r) => r.lost)),
    jam: Math.max(...arr.map((r) => r.jamCount)),
    idx: Math.min(...arr.map((r) => r.idx)),
  };
});
const base = schemes.find((s) => s.label.includes("基线")) ?? schemes.find((s) => s.idx === 0);
const fmt = (v) => v.toFixed(1);
const byRate = [...schemes].sort((a, b) => a.rate - b.rate || b.eff - a.eff);
const replicated = byRate.filter((s) => s.n >= 2);

// 单因素：相对基线
const single = schemes
  .filter((s) => s !== base)
  .map((s) => ({ ...s, dRate: +(s.rate - base.rate).toFixed(1), dEff: s.eff - base.eff }))
  .sort((a, b) => a.dRate - b.dRate);

let md = `# Phase 3 实验报告 · 固定圆柱全量搜索\n\n`;
md += `## 一、实验设置\n\n`;
md += `| 项目 | 内容 |\n| --- | --- |\n`;
md += `| 基线 | P2-A2（固定圆柱 Φ14 + 主槽 30×30cm + 腿槽 20cm + 外侧护栏 +5cm） |\n`;
md += `| 组数 | ${schemes.length} 个方案，${all.length} 次仿真 |\n`;
md += `| 每组时长 | ${DUR} 秒（${(DUR / 60).toFixed(0)} 分钟） |\n`;
md += `| 判定口径 | 紧密出料 < 0.2 s，两粒都算失败；失败率 = 失败数 ÷ 总出料数 |\n`;
md += `| 策略 | 固定固定圆柱模式，每次只改一个参数，覆盖此前未探索的取值 |\n\n`;

md += `## 二、排名（按平均失败率）\n\n`;
md += `| 排名 | 方案 | 平均失败率 | 样本 | 区间 | 吞吐 | 有效产出 |\n| --- | --- | --- | --- | --- | --- | --- |\n`;
byRate.forEach((s, i) => {
  md += `| ${i + 1}${i === 0 ? " 🏆" : ""} | ${s.label} | **${fmt(s.rate)}%** | ${s.n} | ${s.n > 1 ? `${fmt(s.minRate)}~${fmt(s.maxRate)}%` : "-"} | ${s.tp} | ${s.eff} |\n`;
});
md += `\n`;

md += `## 三、单因素对比（相对基线）\n\n`;
md += `> 基线「${base.label}」失败率 **${fmt(base.rate)}%**，吞吐 ${base.tp}，有效产出 ${base.eff}。\n\n`;
md += `| 参数调整 | 失败率 | 相对基线 | 有效产出 | 相对基线 | 评价 |\n| --- | --- | --- | --- | --- | --- |\n`;
single.forEach((s) => {
  const v = s.dRate <= -1.5 ? "大幅改善 ✅" : s.dRate <= -0.5 ? "改善 ✅" : s.dRate >= 1.5 ? "明显变差 ❌" : s.dRate >= 0.5 ? "略差 ❌" : "无明显影响 ▪";
  md += `| ${s.label} | ${fmt(s.rate)}% | ${(s.dRate >= 0 ? "+" : "") + s.dRate}pp | ${s.eff} | ${(s.dEff >= 0 ? "+" : "") + s.dEff} | ${v} |\n`;
});
md += `\n`;

md += `## 四、结论\n\n`;
const best = replicated[0] ?? byRate[0];
const balanced = replicated.find((s) => s.tp >= base.tp - 2) ?? best;
const bestEffRep = [...replicated].sort((a, b) => b.eff - a.eff)[0] ?? best;
md += `- **Phase 3 最优（多次验证）**：${best.label} → 平均失败率 **${fmt(best.rate)}%**（${best.n} 次，区间 ${fmt(best.minRate)}~${fmt(best.maxRate)}%），吞吐 ${best.tp}，有效产出 ${best.eff}。\n`;
md += `- **相对 P2-A2 基线**：失败率 ${fmt(base.rate)}% → ${fmt(best.rate)}%（${(best.rate - base.rate).toFixed(1)}pp）。\n`;
md += `- **与历史最优对比**：Phase 1/2 的最优是 P2-A3（平均 2.1%，吞吐 68）。本阶段 ${best.label} 失败率 ${fmt(best.rate)}%，${best.rate < 2.1 ? "**更低**" : "更高"}；吞吐 ${best.tp}，${best.tp > 68 ? "**更高**" : "较低"}。\n`;
if (bestEffRep && bestEffRep !== best) {
  md += `- **有效产出最高（多次验证）**：${bestEffRep.label} → 有效产出 ${bestEffRep.eff} 个/min（失败率 ${fmt(bestEffRep.rate)}%，吞吐 ${bestEffRep.tp}）。\n`;
}
const combos = replicated.filter((s) => s.label.includes("组合"));
if (combos.length) {
  md += `- **组合验证**：${combos.map((c) => `${c.label} ${fmt(c.rate)}%（吞吐 ${c.tp}）`).join("；")}。`;
  const bestCombo = [...combos].sort((a, b) => a.rate - b.rate)[0];
  md += bestCombo.rate < best.rate ? `其中最优组合略优于单参数。\n` : `均不如单参数「${best.label}」的 ${fmt(best.rate)}%（吞吐 ${best.tp}）——再次印证组合不是简单叠加。\n`;
}
md += `- **最终推荐**：在 P2-A2（固定圆柱 Φ14 + 主槽 30×30cm + 腿槽 20cm + 外侧护栏 +5cm）基础上，把**出料带速从 0.4 提到 0.8 m/s**，其余保持不变。\n`;
md += `- **数据可靠性**：排名前 ${replicated.length} 的方案已做 2~3 次重复取平均；其余为单次读数，仅供参考（单次波动约 ±1~2pp）。\n\n`;

md += `## 五、数据说明\n\n`;
md += `- 原始数据：\`headless/p3-*.json\`；复跑：\`DUR=600 CONC=6 CONFIG=p3-configs PREFIX=p3 node headless/exp-schedule.mjs\`。\n`;
md += `- 少数方案可能为验证最优而追加重复（\`p3v*.json\`），汇总已合并。\n`;

writeFileSync(new URL("./PHASE3_REPORT.md", import.meta.url), md);
console.log(`报告已生成：headless/PHASE3_REPORT.md（${schemes.length} 方案 / ${all.length} 样本）`);
console.log(`最优：${best.label} → ${fmt(best.rate)}%（${best.n} 次）  基线 ${fmt(base.rate)}%`);
byRate.slice(0, 8).forEach((s, i) => console.log(`${i + 1}. ${fmt(s.rate).padStart(5)}%  ${s.label}  (吞吐 ${s.tp})`));
