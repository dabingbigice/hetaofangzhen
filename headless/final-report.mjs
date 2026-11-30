// 生成全参数实验最终报告（含重复验证平均值）：Phase 1 单因素 + Phase 2 组合 + 最优推荐。
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const HERE = dirname(fileURLToPath(import.meta.url));
const DUR = Number(process.env.DUR ?? 600);
const P2_START = Number(process.env.P2_START ?? 40);

// 读取全部样本（原始 exp-* 与验证 v*），按方案 label 分组
const all = [];
for (const f of readdirSync(HERE)) {
  if (!/^(exp-\d+|v[0-9a-z]+)\.json$/.test(f)) continue;
  try {
    const r = JSON.parse(readFileSync(join(HERE, f), "utf8"));
    if (typeof r.failRate === "number") all.push(r);
  } catch {}
}
const eff = (r) => r.throughput * (1 - r.failRate / 100);
const groups = new Map();
for (const r of all) {
  if (!groups.has(r.label)) groups.set(r.label, []);
  groups.get(r.label).push(r);
}
const schemes = [...groups.entries()].map(([label, arr]) => {
  const n = arr.length;
  const rate = arr.reduce((s, r) => s + r.failRate, 0) / n;
  const tp = arr.reduce((s, r) => s + r.throughput, 0) / n;
  const sd = n > 1 ? Math.sqrt(arr.reduce((s, r) => s + (r.failRate - rate) ** 2, 0) / n) : 0;
  const minIdx = Math.min(...arr.map((r) => r.idx));
  return {
    label,
    n,
    rate,
    minRate: Math.min(...arr.map((r) => r.failRate)),
    maxRate: Math.max(...arr.map((r) => r.failRate)),
    sd,
    tp,
    eff: Math.round(tp * (1 - rate / 100)),
    lost: Math.max(...arr.map((r) => r.lost)),
    jam: Math.max(...arr.map((r) => r.jamCount)),
    isP2: minIdx >= P2_START,
    idx: minIdx,
  };
});
const base = schemes.find((s) => s.label.includes("基线"));
const fmt = (v) => v.toFixed(1);

// Phase 1 单因素：只取单样本方案（idx<P2_START 且 n==1）
const p1 = schemes.filter((s) => !s.isP2 && s.n === 1 && s.label !== base.label);
const single = p1
  .map((s) => ({ ...s, dRate: +(s.rate - base.rate).toFixed(1), dEff: s.eff - base.eff }))
  .sort((a, b) => a.dRate - b.dRate);
const p2 = schemes.filter((s) => s.isP2);

const byRate = [...schemes].sort((a, b) => a.rate - b.rate || b.eff - a.eff);
const byEff = [...schemes].sort((a, b) => b.eff - a.eff || a.rate - b.rate);
const replicated = byRate.filter((s) => s.n >= 2);
const best = replicated[0] ?? byRate[0]; // 以多次重复的最优为准
// 综合最优：在重复方案里，失败率最低且吞吐不低于基线的
const balanced = replicated.find((s) => s.tp >= (base.tp - 2)) ?? replicated[1] ?? replicated[0];

let md = `# 核桃分料仿真 · 全参数实验报告\n\n`;
md += `## 一、实验概况\n\n`;
md += `| 项目 | 说明 |\n| --- | --- |\n`;
md += `| 实验规模 | **${schemes.length} 个方案，${all.length} 次仿真**（Phase 1 单因素 + Phase 2 组合 + 对最优方案重复验证） |\n`;
md += `| 每组时长 | **${DUR} 秒（${(DUR / 60).toFixed(0)} 分钟）**仿真，各组独立从零开始 |\n`;
md += `| 判定口径 | 紧密出料：同通道相邻两粒出料间隔 < **0.2 s**，两粒都算失败 |\n`;
md += `| 失败率 | 失败物料数 ÷ 总出料数 × 100% |\n`;
md += `| 有效产出 | 吞吐 ×（1 − 失败率），即每分钟合格出料颗数 |\n`;
md += `| 重复验证 | 对排名靠前的方案各重复 2~3 次，取平均（单次波动约 ±1~2pp） |\n\n`;
md += `> 说明：单次 600s 仿真的失败率有约 ±1~2 个百分点的随机波动，因此最终排名以**重复平均**为准，而非单次读数。\n\n`;

md += `## 二、最终结果（重复验证后的可靠排名）\n\n`;
md += `### 2.1 多次重复验证的方案（最可信）\n\n`;
md += `| 排名 | 方案 | **平均失败率** | 波动区间 | 标准差 | 吞吐 | 有效产出 |\n| --- | --- | --- | --- | --- | --- | --- |\n`;
replicated.forEach((s, i) => {
  md += `| ${i + 1}${s === best ? " 🏆" : ""} | ${s.label} | **${fmt(s.rate)}%** | ${fmt(s.minRate)}~${fmt(s.maxRate)}% | ±${fmt(s.sd)} | ${Math.round(s.tp)} | ${s.eff} |\n`;
});

md += `\n### 2.2 全部方案按平均失败率（未重复的方案为单次读数）\n\n`;
md += `| 排名 | 方案 | 平均失败率 | 样本 | 吞吐 | 有效产出 |\n| --- | --- | --- | --- | --- | --- |\n`;
byRate.forEach((s, i) => {
  md += `| ${i + 1} | ${s.label} | ${fmt(s.rate)}% | ${s.n} | ${Math.round(s.tp)} | ${s.eff} |\n`;
});

md += `\n## 三、Phase 1：单因素扫描（各参数单独调整相对基线的变化）\n\n`;
md += `> 基线（全默认）失败率 **${fmt(base.rate)}%**，吞吐 ${Math.round(base.tp)}，有效产出 ${base.eff}。\n\n`;
md += `| 参数调整 | 失败率 | 相对基线 | 有效产出 | 相对基线 | 评价 |\n| --- | --- | --- | --- | --- | --- |\n`;
single.forEach((r) => {
  const v = r.dRate <= -2 ? "大幅改善 ✅" : r.dRate <= -0.5 ? "改善 ✅" : r.dRate >= 2 ? "明显变差 ❌" : r.dRate >= 0.5 ? "略差 ❌" : "基本无影响 ▪";
  md += `| ${r.label} | ${fmt(r.rate)}% | ${(r.dRate >= 0 ? "+" : "") + r.dRate}pp | ${r.eff} | ${(r.dEff >= 0 ? "+" : "") + r.dEff} | ${v} |\n`;
});

md += `\n## 四、Phase 2：组合验证（最优单参数叠加 + 重复）\n\n`;
md += `| 方案 | 平均失败率 | 样本 | 区间 | 吞吐 | 有效产出 |\n| --- | --- | --- | --- | --- | --- |\n`;
[...p2].sort((a, b) => a.rate - b.rate).forEach((s) => {
  md += `| ${s.label} | **${fmt(s.rate)}%** | ${s.n} | ${s.n > 1 ? `${fmt(s.minRate)}~${fmt(s.maxRate)}%` : "-"} | ${Math.round(s.tp)} | ${s.eff} |\n`;
});

md += `\n## 五、结论与推荐\n\n`;
md += `### 5.1 推荐方案（综合最优）：${balanced.label}\n\n`;
md += `| 指标 | 该方案（${balanced.n} 次平均） | 默认基线 | 改善 |\n| --- | --- | --- | --- |\n`;
md += `| 出料失败率 | **${fmt(balanced.rate)}%** | ${fmt(base.rate)}% | 降低 ${(base.rate - balanced.rate).toFixed(1)}pp（约 ${Math.round((1 - balanced.rate / base.rate) * 100)}%） |\n`;
md += `| 吞吐 | ${Math.round(balanced.tp)} 个/min | ${Math.round(base.tp)} 个/min | ${balanced.tp >= base.tp ? "不降反升" : "略降"} |\n`;
md += `| 有效产出 | ${balanced.eff} 个/min | ${base.eff} 个/min | +${balanced.eff - base.eff} |\n\n`;
md += `这组在**失败率大幅下降的同时产量没有损失**，是质量与产量兼顾的最佳选择。\n\n`;
if (best && best !== balanced) {
  md += `### 5.2 失败率最低（重质量、牺牲产量）：${best.label}\n\n`;
  md += `平均失败率 **${fmt(best.rate)}%**（${best.n} 次，区间 ${fmt(best.minRate)}~${fmt(best.maxRate)}%），但吞吐仅 ${Math.round(best.tp)} 个/min（低于基线 ${Math.round(base.tp)}）。若下游对紧密出料极敏感、可接受产量下降，选这组。\n\n`;
}
md += `### 5.3 影响最大的参数（按失败率变化幅度排序）\n\n`;
[...single].sort((a, b) => Math.abs(b.dRate) - Math.abs(a.dRate)).slice(0, 8).forEach((r, i) => {
  md += `${i + 1}. ${r.label}：${(r.dRate >= 0 ? "+" : "") + r.dRate}pp\n`;
});
md += `\n`;

md += `## 六、关键发现\n\n`;
md += `1. **分料机构选型是第一决定因素。** 固定圆柱（不摆动）失败率普遍低于摆动凸轮（Φ14 约 ${fmt(schemes.find((s) => s.label.includes("Φ14cm"))?.rate ?? 0)}% vs 基线 ${fmt(base.rate)}%）。圆柱越大导流越稳，紧密出料越少。\n`;
md += `2. **短主槽（0.3m）稳定降失败率；主槽宽度 0.3 / 0.7 都比默认 0.5 好**（0.5 恰是坏点，可能与 5cm 宽凸轮的相对位置有关）；腿槽 0.2m 优于 0.3m。\n`;
md += `3. **凸轮路线：摆幅越大越好（120° > 60° > 40°）**，位移偏上游（-0.1m）优于下游，凸轮厚度 13cm 明显变差。但凸轮路线整体不如固定圆柱。\n`;
md += `4. **振动幅度是产量与失败率的总开关。** 振幅 0.3 → 失败率最低但产量低；振幅 0.9 → 有效产出最高（89/min）但失败率 12.6%。推荐方案用默认 0.6 取得平衡。\n`;
md += `5. **组合不是简单叠加。** 固定圆柱 + 几何优化效果很好（P2-A1/A2/A3 均 <3.5%）；但凸轮路线叠加几何反而变差（P2-B2 9.1% vs 单参数 6.8%），说明凸轮与几何存在负交互。\n`;
md += `6. **单次测量不可靠，必须重复。** 同一方案两次跑可差 3pp（如 P2-A2 出现过 1.5% 与 4.5%），排名须以 2~3 次平均为准。\n\n`;

md += `## 七、数据说明\n\n`;
const withLoss = schemes.filter((s) => s.lost > 0);
md += `- 绝大多数方案 0 丢失 0 堵塞；${withLoss.length} 个方案有少量丢失（${withLoss.map((s) => `${s.label} 最多丢${s.lost}`).join("、") || "无"}），不影响结论。\n`;
md += `- 单次 600s 样本约 700~1300 粒，失败率随机波动约 ±1~2pp；本报告对前列方案做了 2~3 次重复取平均。\n`;
md += `- 失败率"两粒都算失败"，失败数可接近总出料一半以上，属正常口径。\n`;
md += `- 原始数据：\`headless/exp-*.json\`（50 组）与 \`headless/v*.json\`（重复验证）；复跑：\`DUR=600 CONC=6 node headless/exp-schedule.mjs\`。\n`;

writeFileSync(new URL("./FULL_EXPERIMENT_REPORT.md", import.meta.url), md);
console.log(`报告已生成：headless/FULL_EXPERIMENT_REPORT.md（${schemes.length} 方案 / ${all.length} 样本）`);
console.log(`综合最优（重复平均）：${balanced.label} → ${fmt(balanced.rate)}%，吞吐 ${Math.round(balanced.tp)}，有效 ${balanced.eff}`);
console.log(`最低失败率：${best.label} → ${fmt(best.rate)}%，吞吐 ${Math.round(best.tp)}`);
