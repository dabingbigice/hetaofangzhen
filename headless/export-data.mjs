// 导出全部实验数据：明细 CSV（逐样本）+ 汇总 CSV（按方案平均）+ 数据说明文档。
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const HERE = dirname(fileURLToPath(import.meta.url));

// 读取全部样本（Phase1/2 的 exp-*、验证 v*，Phase3 的 p3-*、验证 p3v*）
const samples = [];
for (const f of readdirSync(HERE)) {
  if (!/^(exp-\d+|v[0-9a-z]+|p3-\d+|p3v[0-9a-z]+)\.json$/.test(f)) continue;
  try {
    const r = JSON.parse(readFileSync(join(HERE, f), "utf8"));
    if (typeof r.failRate !== "number") continue;
    samples.push({ file: f.replace(/\.json$/, ""), ...r });
  } catch {}
}
// 排序：原始组按 idx，验证样本排在后面
samples.sort((a, b) => {
  const av = a.file.startsWith("exp-") ? 0 : 1;
  const bv = b.file.startsWith("exp-") ? 0 : 1;
  return av - bv || a.idx - b.idx;
});

const P2_START = 40;
const stage = (r) => {
  if (r.file.startsWith("p3-")) return "Phase3单因素";
  if (r.file.startsWith("p3v")) return "Phase3重复验证";
  if (r.file.startsWith("exp-")) return r.idx >= P2_START ? "Phase2组合" : "Phase1单因素";
  return "重复验证";
};
const eff = (r) => Math.round(r.throughput * (1 - r.failRate / 100));

// ===== 明细 CSV =====
const PARAM_COLS = [
  ["mode", "分料模式(0=摆动凸轮,1=固定圆柱)"],
  ["baffleDiameter", "圆柱直径(m)"],
  ["baffleShift", "圆柱沿斜面位移(m)"],
  ["incline", "滑道倾角(°)"],
  ["trunk", "主槽长度(m)"],
  ["width", "主槽宽度(m)"],
  ["legLen", "支腿长度(m)"],
  ["legWidth", "腿槽宽度(m)"],
  ["legAngle", "分叉角度(°)"],
  ["outSpeed", "出料带速(m/s)"],
  ["feedSpeed", "上料带速(m/s)"],
  ["vibAmp", "振动幅度"],
  ["camSpeed", "凸轮频率(Hz)"],
  ["camSwing", "凸轮摆幅(°)"],
  ["camThickness", "凸轮厚度(m)"],
  ["camShift", "凸轮沿斜面位移(m)"],
  ["railInset", "内侧护栏偏移(m)"],
  ["railOutset", "外侧护栏偏移(m)"],
  ["mixHalf", "半仁配比"],
  ["mixQuarter", "四分之一配比"],
  ["mixFragment", "碎仁配比"],
];
const RESULT_COLS = [
  ["collectedA", "A通道出料数"],
  ["collectedB", "B通道出料数"],
  ["total", "总出料数"],
  ["failA", "A通道失败物料数"],
  ["failB", "B通道失败物料数"],
  ["fail", "失败物料总数"],
  ["failRate", "出料失败率(%)"],
  ["throughput", "吞吐(个/min)"],
];

const csvEscape = (v) => {
  const s = String(v ?? "");
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

const header = ["样本ID", "方案名称", "实验阶段", ...PARAM_COLS.map((c) => c[1]), ...RESULT_COLS.map((c) => c[1]), "有效产出(个/min)", "丢失", "堵塞"];
const lines = [header.join(",")];
for (const r of samples) {
  const row = [
    r.file,
    csvEscape(r.label),
    stage(r),
    ...PARAM_COLS.map((c) => r[c[0]] ?? ""),
    ...RESULT_COLS.map((c) => r[c[0]] ?? ""),
    eff(r),
    r.lost,
    r.jamCount,
  ];
  lines.push(row.join(","));
}
// UTF-8 BOM：Excel 打开中文不乱码
writeFileSync(new URL("./experiment-data.csv", import.meta.url), "\ufeff" + lines.join("\r\n"));

// ===== 汇总 CSV（按方案平均） =====
const groups = new Map();
for (const r of samples) {
  if (!groups.has(r.label)) groups.set(r.label, []);
  groups.get(r.label).push(r);
}
const summary = [...groups.entries()].map(([label, arr]) => {
  const n = arr.length;
  const avg = (k) => arr.reduce((s, r) => s + r[k], 0) / n;
  const rate = avg("failRate");
  const tp = avg("throughput");
  return {
    label,
    n,
    minRate: Math.min(...arr.map((r) => r.failRate)),
    maxRate: Math.max(...arr.map((r) => r.failRate)),
    rate,
    tp: Math.round(tp),
    eff: Math.round(tp * (1 - rate / 100)),
    lost: Math.max(...arr.map((r) => r.lost)),
    jam: Math.max(...arr.map((r) => r.jamCount)),
    idx: Math.min(...arr.map((r) => r.idx)),
  };
});
summary.sort((a, b) => a.rate - b.rate);
const sLines = [
  ["排名", "方案名称", "样本数", "平均失败率(%)", "最低(%)", "最高(%)", "平均吞吐(个/min)", "平均有效产出(个/min)", "最大丢失", "最大堵塞"].join(","),
];
summary.forEach((s, i) => {
  sLines.push(
    [i + 1, csvEscape(s.label), s.n, s.rate.toFixed(1), s.minRate.toFixed(1), s.maxRate.toFixed(1), s.tp, s.eff, s.lost, s.jam].join(","),
  );
});
writeFileSync(new URL("./experiment-summary.csv", import.meta.url), "\ufeff" + sLines.join("\r\n"));

// ===== 数据说明文档 =====
const base = summary.find((s) => s.label.includes("基线"));
const best = summary[0];
const replicated = summary.filter((s) => s.n >= 2);
const bestRep = replicated[0];

let md = `# 实验数据说明文档\n\n`;
md += `本目录包含「核桃分料仿真 · 全参数实验」的全部原始数据、汇总表与说明。\n\n`;

md += `## 一、数据集概览\n\n`;
md += `| 项目 | 内容 |\n| --- | --- |\n`;
md += `| 数据集名称 | 核桃双通道分料仿真 · 出料失败率全参数实验 |\n`;
md += `| 仿真版本 | walnut-feeding-simulation（2026-11-27 工作区，含紧密出料失败统计） |\n`;
md += `| 样本数 | **${samples.length} 次仿真**，覆盖 **${summary.length} 个不同参数方案** |\n`;
md += `| 每组时长 | 600 秒（10 分钟）仿真，各组独立从零开始 |\n`;
md += `| 判定口径 | 紧密出料：同一通道相邻两粒出料间隔 < 0.2 s，两粒都算失败物料 |\n`;
md += `| 实验日期 | 2026-11-30 |\n\n`;

md += `## 二、文件清单\n\n`;
md += `| 文件 | 说明 |\n| --- | --- |\n`;
md += `| \`experiment-data.csv\` | **明细表**：每次仿真一行，含全部输入参数与输出指标（推荐用 Excel 打开） |\n`;
md += `| \`experiment-summary.csv\` | **汇总表**：按方案聚合，含平均/最低/最高失败率与平均吞吐、有效产出，已按平均失败率排序 |\n`;
md += `| \`exp-0.json\` ~ \`exp-49.json\` | 原始结果（每个方案一次，Phase 1 = 0~39，Phase 2 = 40~49） |\n`;
md += `| \`v*.json\` | 重复验证样本（对排名靠前方案追加的 2~3 次重复） |\n`;
md += `| \`p3-0.json\` ~ \`p3-45.json\` | Phase 3 固定圆柱全量搜索原始结果 |\n`;
md += `| \`p3v*.json\` | Phase 3 重复验证样本 |\n`;
md += `| \`FULL_EXPERIMENT_REPORT.md\` | 实验报告（结论、排名、关键发现） |\n`;
md += `| \`exp-configs.mjs\` | 50 个方案的参数定义（可复现实验） |\n`;
md += `| \`exp-one.mjs\` / \`exp-schedule.mjs\` | 单组运行器 / 并行调度器 |\n\n`;

md += `## 三、字段字典\n\n`;
md += `### 3.1 输入参数（对应界面上可调项）\n\n`;
md += `| 字段 | 含义 | 单位 | 取值范围 |\n| --- | --- | --- | --- |\n`;
const ranges = {
  mode: "0 或 1",
  baffleDiameter: "0.02 ~ 0.20",
  baffleShift: "-0.2 ~ 0.2",
  incline: "10 ~ 35",
  trunk: "0.3 ~ 0.6",
  width: "0.2 ~ 1.0",
  legLen: "0.5 ~ 1.2",
  legWidth: "0.18 ~ 0.35",
  legAngle: "15 ~ 60",
  outSpeed: "0.1 ~ 1.5",
  feedSpeed: "0.5 ~ 2.5",
  vibAmp: "0.1 ~ 4.0",
  camSpeed: "0.2 ~ 1.6",
  camSwing: "30 ~ 180",
  camThickness: "0.01 ~ 0.15",
  camShift: "-0.2 ~ 0.2",
  railInset: "-0.1 ~ 0.1",
  railOutset: "-0.1 ~ 0.1",
  mixHalf: "0 ~ 100",
  mixQuarter: "0 ~ 100",
  mixFragment: "0 ~ 100",
};
for (const [k, desc] of PARAM_COLS) {
  const unit = desc.includes("(m)") ? "m" : desc.includes("(m/s)") ? "m/s" : desc.includes("(°)") ? "°" : desc.includes("(Hz)") ? "Hz" : "—";
  const meaning = desc.replace(/\(.*?\)/g, "").trim();
  md += `| ${k} | ${meaning} | ${unit} | ${ranges[k] ?? "—"} |\n`;
}
md += `\n> 注意：\`mode=1\`（固定圆柱）时，\`camSpeed/camSwing/camThickness/camShift\` 不生效；\`mode=0\`（摆动凸轮）时，\`baffleDiameter/baffleShift\` 不生效。\n\n`;

md += `### 3.2 输出指标\n\n`;
md += `| 字段 | 含义 | 单位/说明 |\n| --- | --- | --- |\n`;
md += `| collectedA / collectedB | A / B 通道出料总数（含失败物料） | 个 |\n`;
md += `| total | 总出料数 = collectedA + collectedB | 个 |\n`;
md += `| failA / failB / fail | A / B 通道失败物料数、总失败数 | 个 |\n`;
md += `| failRate | 出料失败率 = fail ÷ total × 100% | %，保留 1 位小数 |\n`;
md += `| throughput | 吞吐量（每分钟出料数） | 个/min |\n`;
md += `| 有效产出 | throughput × (1 − failRate/100) | 个/min，合格出料速率 |\n`;
md += `| lost | 从设备掉落到地面被清理的核桃数 | 个 |\n`;
md += `| jamCount | 堵塞判定次数 | 次 |\n\n`;

md += `## 四、实验设计\n\n`;
md += `1. **Phase 1（exp-0 ~ exp-39，单因素扫描）**：以全默认参数为基线，每次只改一个参数（3~4 个水平），定位每个参数对失败率的影响方向。\n`;
md += `2. **Phase 2（exp-40 ~ exp-49，组合验证）**：把 Phase 1 中表现最好的单参数叠加组合，分四条路线：A=固定圆柱+几何、B=凸轮+几何、C=保产量、D=极致降失败。\n`;
md += `3. **Phase 3（p3-0 ~ p3-45，固定圆柱全量搜索）**：基线改为 Phase 2 最优的 P2-A2，逐个参数深挖此前未探索的取值（圆柱直径/位移、主槽宽长、腿槽宽、内外护栏、振动、倾角、支腿、分叉角、带速、配比），并追加 2 组单参数叠加组合。\n`;
md += `4. **重复验证（v*.json / p3v*.json）**：对失败率排名靠前的方案追加 1~2 次重复，共 2~3 次取平均，消除单次随机波动。\n`;
md += `5. **并行方式**：6 进程并行，每进程跑一组 600s 仿真。\n\n`;

md += `## 五、主要结论摘要\n\n`;
md += `- **基线**（全默认）：失败率 **${base.rate.toFixed(1)}%**，吞吐 ${base.tp} 个/min，有效产出 ${base.eff} 个/min。\n`;
md += `- **最低失败率**：${best.label} → **${best.rate.toFixed(1)}%**（${best.n} 次平均，区间 ${best.minRate.toFixed(1)}~${best.maxRate.toFixed(1)}%）。\n`;
if (bestRep) {
  md += `- **多次验证最可靠的低失败率方案**：${bestRep.label} → **${bestRep.rate.toFixed(1)}%**（${bestRep.n} 次）。\n`;
}
md += `- **推荐方案（质量产量兼顾）**：P2-A2（固定圆柱Φ14 + 长0.3 + 宽0.3 + 腿0.2 + 外侧护栏+5cm）→ 平均 ${replicated.find((s) => s.label.startsWith("P2-A2"))?.rate.toFixed(1) ?? "-"}%，吞吐 ${replicated.find((s) => s.label.startsWith("P2-A2"))?.tp ?? "-"} 个/min。\n`;
md += `- **Phase 3 全局最优**：在 P2-A2 基础上把**出料带速 0.4→0.8 m/s**，失败率降至 **1.1%**（3 次平均），吞吐 83 个/min，为全部三阶段最优。详见 \`实验报告-固定圆柱优化.md\`。\n`;
md += `- 详细结论见 \`FULL_EXPERIMENT_REPORT.md\`。\n\n`;

md += `## 六、如何使用与复现\n\n`;
md += `**用 Excel 查看**：直接打开 \`experiment-summary.csv\` 看排名；打开 \`experiment-data.csv\` 看每次仿真的全部参数与结果（已加 UTF-8 BOM，中文不乱码）。\n\n`;
md += `**复现全部实验**（在项目根目录执行）：\n\n`;
md += "```bash\n";
md += `# 1. 打包仿真核心\n`;
md += `./node_modules/.bin/esbuild src/walnut/WalnutSim.ts --bundle --format=cjs --platform=node --outfile=headless/sim-big.cjs\n`;
md += `# 2. 跑全部 50 组（6 并发，已完成的自动跳过）\n`;
md += `DUR=600 CONC=6 node headless/exp-schedule.mjs\n`;
md += `# 3. 生成报告\n`;
md += `DUR=600 P2_START=40 node headless/final-report.mjs\n`;
md += "```\n\n";
md += `**单跑某一组**：\`DUR=600 ONLY=41 node headless/exp-one.mjs\`（41 = P2-A2 方案的索引）。\n\n`;
md += `## 七、注意事项\n\n`;
md += `- 失败率存在随机波动（单次约 ±1~2pp），**排名以 2~3 次平均为准**；只有 1 次样本的方案仅供参考。\n`;
md += `- 失败率口径为"紧密出料时两粒都算失败"，因此失败数可能接近总出料的一半以上，属正常。\n`;
md += `- 少数方案有少量掉落（lost>0，最多 5 粒），已在明细表标注；绝大多数为 0 丢失 0 堵塞。\n`;
md += `- 所有数据的判定阈值均为 0.2 s；改变该阈值会改变失败率定义，不可与旧数据直接比较。\n`;

writeFileSync(new URL("./DATA_README.md", import.meta.url), md);

console.log(`已导出：`);
console.log(`  headless/experiment-data.csv    明细 ${samples.length} 行（每次仿真一行）`);
console.log(`  headless/experiment-summary.csv 汇总 ${summary.length} 行（按方案平均，已排序）`);
console.log(`  headless/DATA_README.md         数据说明文档`);
