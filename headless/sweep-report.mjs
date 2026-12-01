// 汇总 shape-sweep 结果，生成按失败率排序的对比报告。
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const HERE = dirname(fileURLToPath(import.meta.url));
const rows = [];
for (const f of readdirSync(HERE)) {
  const m = f.match(/^sweep(\d?)-(\d+)\.json$/);
  if (!m) continue;
  try {
    const r = JSON.parse(readFileSync(join(HERE, f), "utf8"));
    r.round = m[1] ? Number(m[1]) : 1;
    rows.push(r);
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

md += `## 二、总排名（按失败率；R1 = 第一轮，R2 = 第二轮）\n\n`;
md += `| 排名 | 分流器 | 轮次 | 失败率 | 失败/总数 | A 占比 | 吞吐 | 丢失 | 堵塞 |\n| --- | --- | --- | --- | --- | --- | --- | --- | --- |\n`;
rows.forEach((r, i) => {
  md += `| ${i + 1}${i === 0 ? " 🏆" : ""} | ${r.label} | R${r.round} | **${fmt(r.failRate)}%** | ${r.fail}/${r.total} | ${r.aPct}% | ${r.throughput}/min | ${r.lost} | ${r.jam} |\n`;
});
md += `\n`;

md += `## 三、每类分流器的最优参数\n\n`;
md += `| 分流器类型 | 最优配置 | 失败率 | 吞吐 | 参数量 |\n| --- | --- | --- | --- | --- |\n`;
bestOfKind.forEach(({ kind, best, n }) => {
  md += `| ${kind} | ${best.label} | **${fmt(best.failRate)}%** | ${best.throughput}/min | ${n} 组 |\n`;
});
md += `\n`;

md += `## 四、结论（两轮合并 ${rows.length} 组）\n\n`;
const top = rows[0];
md += `### 4.1 最优方案\n\n`;
md += `| 排名 | 分流器 | 失败率 | A 占比 | 吞吐 | 轮次 |\n| --- | --- | --- | --- | --- | --- |\n`;
rows.slice(0, 6).forEach((r, i) => {
  md += `| ${i + 1} | ${r.label} | **${fmt(r.failRate)}%** | ${r.aPct}% | ${r.throughput}/min | R${r.round} |\n`;
});
md += `\n**全局最优：${top.label} → ${fmt(top.failRate)}%**（${top.fail}/${top.total}），A 占 ${top.aPct}%，吞吐 ${top.throughput}/min。\n\n`;

md += `### 4.2 三个关键规律\n\n`;
md += `**① 前缘形状决定成败：平直前缘好，尖锐前缘差**\n\n`;
md += `| 前缘类型 | 机构 | 失败率 |\n| --- | --- | --- |\n`;
md += `| 平直前缘 | 矩形 20×1.3 | **9.0%** |\n`;
md += `| 平直前缘 | 六边形 Φ24（平边朝前） | **9.2%** |\n`;
md += `| 平直前缘 | 方形柱 18 | 10.2% |\n`;
md += `| 圆弧前缘 | 圆柱 Φ20 | 9.9% |\n`;
md += `| 尖锐前缘 | 八边形 Φ20（顶点朝前） | 24.5% |\n`;
md += `| 尖锐前缘 | 鱼嘴形 | 31.4% |\n\n`;
md += `八边形用 \`CylinderGeometry(R,R,H,8)\` 生成时，顶点恰好落在正前方（270°），形成尖前缘；六边形（6 边）正前方是平边。这解释了为什么"更接近圆"的八边形反而比六边形差一倍多——**关键不是边数，是前缘朝向**。\n\n`;

md += `**② 圆柱的最优是 Φ20，再大反而变差**\n\n`;
md += `| 圆柱 | Φ16 | Φ18 | **Φ20** | Φ22 | Φ24 | Φ26 |\n| --- | --- | --- | --- | --- | --- | --- |\n`;
md += `| 失败率 | 10.7% | 10.9% | **9.9%** | 10.6% | 11.4% | 10.9% |\n\n`;
md += `主槽 30cm 下，Φ20 两侧各留 5cm；再大两侧通道过窄，核桃过不去，失败率回升。位移 ±4/8cm 都不如原位。\n\n`;

md += `**③ 横向宽度有甜点：26cm 最好，32cm 顶到壁**\n\n`;
md += `| 宽体矩形 | 14×1.3 | 14×1.6 | **20×1.3** | 20×1.6 |\n| --- | --- | --- | --- | --- |\n`;
md += `| 横向宽度 | 18cm | 22cm | **26cm** | 32cm |\n`;
md += `| 失败率 | 10.7% | 10.5% | **9.0%** | 12.1% |\n\n`;
md += `横向椭圆同理：14×1.6（22cm）10.0% 优于 14×2.0（28cm）13.1%。\n\n`;

md += `### 4.3 落地建议\n\n`;
md += `- **保持当前工况（振动 4.0 / 0.3s 上料 / 出料 1.5）的最优选择**：**宽体矩形 20×1.3**（纵向 20cm、横向 26cm），失败率 **9.0%**，A/B 51%，吞吐 194/min。\n`;
md += `- **次选**：六边形 Φ24（9.2%，吞吐 184）或圆柱 Φ20（9.9%，吞吐 186）——圆柱加工最容易，是最稳妥的选择。\n`;
md += `- **相比原 Φ14（11.2%）**：矩形 20×1.3 把失败率降了 **2.2pp**（相对降低约 20%）。\n`;
md += `- **不要用**：挡板、双闸门、鱼嘴、八边形（顶点朝前）、菱形、纵向椭圆、水滴——全部 ≥14%。\n\n`;
md += `### 4.4 第三轮：结构型分料器全部失败（18 组）\n\n`;
md += `参考工业分料器与仿生结构，实现了四种**拓扑不同于"单个障碍物"**的结构：\n\n`;
md += `| 结构 | 灵感来源 | 测试组 | 最优失败率 | A 占比 | 失败原因 |\n| --- | --- | --- | --- | --- | --- |\n`;
md += `| 斜置矩形 | 最优矩形绕法向旋转 ±15°/±30° | 5 | 40.1% | **0% / 100%** | 旋转后变成斜面，高密度料流没时间重新分布，全部流向一侧 |\n`;
md += `| 双矩形 | 工业双通道 / 鱼鳃 | 3 | 35.0% | 84~90% | 中间缝把料集中到中间，撞分叉脊后偏向一侧 |\n`;
md += `| V 形导流 | 漏斗 / Murray 分叉 | 5 | 29.4% | 48~50% | 分料均衡，但两臂把料收拢进 V 内堆积，紧密出料严重 |\n`;
md += `| 梳齿 | 分流棒阵列专利 CN108525730A | 4 | 19.4% | 50~51% | 齿间通道太窄，料挤在一起；齿数越多/齿距越小越差 |\n\n`;
md += `**梳齿的齿距规律**（齿宽固定 3cm）：\n\n`;
md += `| 配置 | 齿距 | 失败率 |\n| --- | --- | --- |\n`;
md += `| 3 齿 / 宽 26cm | 8.7cm | **19.4%** |\n`;
md += `| 4 齿 / 宽 20cm | 5.0cm | 24.6% |\n`;
md += `| 5 齿 / 宽 26cm | 5.2cm | 29.3% |\n`;
md += `| 3 齿 / 宽 20cm | 6.7cm（但齿占比大） | 48.1% |\n\n`;
md += `**核心结论：在高密度工况下，"单个大尺寸、平直前缘的静态障碍物"是最优拓扑。** 任何多部件组合（斜置、双柱、V 形、梳齿）都会引入新的偏流面或狭窄通道，在 0.3s 上料间隔下来不及重新分布。这与颗粒流文献里"障碍物靠稀释密度而非导流"的机制一致——结构越简单，稀释越均匀。\n\n`;
md += `### 4.5 口径\n\n`;
md += `失败率 = 同通道相邻两粒出料间隔 < 0.2s 的数量 ÷ 总出料数，全程累计；吞吐由基线决定，${rows.length} 组均在 180~210/min。\n`;

writeFileSync(join(HERE, "SHAPE_SWEEP_REPORT.md"), md);
console.log(`报告已生成：headless/SHAPE_SWEEP_REPORT.md（${rows.length} 组）`);
rows.slice(0, 8).forEach((r, i) => console.log(`${i + 1}. ${fmt(r.failRate).padStart(5)}%  ${r.label}  (吞吐 ${r.throughput})`));
