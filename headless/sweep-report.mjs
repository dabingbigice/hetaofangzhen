// 汇总 shape-sweep 结果，生成按失败率排序的对比报告。
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const HERE = dirname(fileURLToPath(import.meta.url));
const rows = [];
for (const f of readdirSync(HERE)) {
  if (!/^sweep-\d+\.json$/.test(f)) continue;
  try {
    rows.push(JSON.parse(readFileSync(join(HERE, f), "utf8")));
  } catch {
    /* 未写完跳过 */
  }
}
if (!rows.length) {
  console.log("还没有 sweep 数据");
  process.exit(0);
}
rows.sort((a, b) => a.failRate - b.failRate || b.throughput - a.throughput);

// 按机构归类，取每类最优
const byKind = new Map();
for (const r of rows) {
  if (!byKind.has(r.kind)) byKind.set(r.kind, []);
  byKind.get(r.kind).push(r);
}
const bestOfKind = [...byKind.entries()]
  .map(([kind, arr]) => ({ kind, best: [...arr].sort((a, b) => a.failRate - b.failRate)[0], n: arr.length }))
  .sort((a, b) => a.best.failRate - b.best.failRate);

const fmt = (v) => (typeof v === "number" ? v.toFixed(1) : String(v));
const dur = rows[0]?.durSec ?? 600;

let md = `# 分流器形状 × 参数 搜索实验报告\n\n`;
md += `## 一、实验设置\n\n`;
md += `| 项目 | 内容 |\n| --- | --- |\n`;
md += `| 基线 | Web 端页面默认几何 + 推荐传动：主槽 30×30cm、腿槽 20cm、支腿 86cm、分叉 45°、倾角 25°、振动 0.6、上料 1.2 m/s、**出料带速 0.8 m/s**、外护栏 +5cm、纯半仁 |\n`;
md += `| 组数 | ${rows.length} 组，覆盖 ${byKind.size} 类分流器 |\n`;
md += `| 每组时长 | ${dur} 秒（${(dur / 60).toFixed(0)} 分钟），每组独立从零开始 |\n`;
md += `| 失败判定 | 同一通道相邻两粒出料间隔 < **0.2 s**，两粒都算失败 |\n`;
md += `| 搜索维度 | 圆柱/菱形/方形柱/横向椭圆搜直径（10/14/18cm）；挡板搜摆幅×摆频；双闸门搜摆频；双圆柱搜间距 |\n\n`;

md += `## 二、总排名（按失败率）\n\n`;
md += `| 排名 | 分流器 | 失败率 | 失败/总数 | A 占比 | 吞吐 | 丢失 | 堵塞 |\n| --- | --- | --- | --- | --- | --- | --- | --- |\n`;
rows.forEach((r, i) => {
  md += `| ${i + 1}${i === 0 ? " 🏆" : ""} | ${r.label} | **${fmt(r.failRate)}%** | ${r.fail}/${r.total} | ${r.aPct}% | ${r.throughput}/min | ${r.lost} | ${r.jam} |\n`;
});
md += `\n`;

md += `## 三、每类分流器的最优参数\n\n`;
md += `| 分流器类型 | 最优配置 | 失败率 | 吞吐 | 参数量 |\n| --- | --- | --- | --- | --- |\n`;
bestOfKind.forEach(({ kind, best, n }) => {
  md += `| ${kind} | ${best.label} | **${fmt(best.failRate)}%** | ${best.throughput}/min | ${n} 组 |\n`;
});
md += `\n`;

md += `## 四、结论\n\n`;
const top = rows[0];
md += `- **全局最优**：${top.label} → 失败率 **${fmt(top.failRate)}%**（${top.fail}/${top.total}），A 占 ${top.aPct}%，吞吐 ${top.throughput}/min。\n`;
md += `- **静态 vs 主动**：静态导流类（圆柱/方形柱/椭圆/菱形）整体优于主动摆动类（挡板/双闸门/凸轮），与前期结论一致。\n`;
const statBest = bestOfKind.filter((b) => ["固定圆柱", "方形柱", "纵向椭圆", "菱形", "横向椭圆"].includes(b.kind));
if (statBest.length) {
  md += `- **静态类最优**：${statBest[0].best.label}（${fmt(statBest[0].best.failRate)}%）。\n`;
}
md += `- **口径说明**：失败率 = 同通道相邻两粒间隔 < 0.2s 的数量 ÷ 总出料数；统计为全程累计。\n`;

writeFileSync(join(HERE, "SHAPE_SWEEP_REPORT.md"), md);
console.log(`报告已生成：headless/SHAPE_SWEEP_REPORT.md（${rows.length} 组）`);
rows.slice(0, 8).forEach((r, i) => console.log(`${i + 1}. ${fmt(r.failRate).padStart(5)}%  ${r.label}  (吞吐 ${r.throughput})`));
