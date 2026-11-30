// 分析实验数据：输出全部排序、单因素水平对比，供设计组合验证。
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const HERE = dirname(fileURLToPath(import.meta.url));
const rows = [];
for (const f of readdirSync(HERE)) {
  const m = /^exp-(\d+)\.json$/.exec(f);
  if (!m) continue;
  try {
    rows.push(JSON.parse(readFileSync(join(HERE, f), "utf8")));
  } catch {}
}
rows.sort((a, b) => a.idx - b.idx);
const eff = (r) => Math.round(r.throughput * (1 - r.failRate / 100));

console.log(`共 ${rows.length} 组\n`);
const sorted = [...rows].sort((a, b) => a.failRate - b.failRate);
console.log("=== 按失败率排序（全部） ===");
sorted.forEach((r, i) => {
  console.log(
    `${String(i + 1).padStart(2)}. ${r.failRate.toFixed(1).padStart(5)}% | ${r.label.padEnd(20)} | 吞吐 ${String(r.throughput).padStart(3)} | 有效 ${String(eff(r)).padStart(3)} | 丢失 ${r.lost} 堵塞 ${r.jamCount}`,
  );
});

console.log("\n=== 按有效产出排序（前 12） ===");
[...rows].sort((a, b) => eff(b) - eff(a)).slice(0, 12).forEach((r, i) => {
  console.log(`${String(i + 1).padStart(2)}. 有效 ${String(eff(r)).padStart(3)} | 失败率 ${r.failRate.toFixed(1).padStart(5)}% | ${r.label}`);
});

// 单因素：每个参数水平 vs 基线
const BASE = rows.find((r) => r.idx === 0);
console.log(`\n=== 单因素对比（基线：失败率 ${BASE.failRate}%，吞吐 ${BASE.throughput}，有效 ${eff(BASE)}） ===`);
const results = rows.filter((r) => r.idx !== 0).map((r) => ({
  label: r.label,
  dRate: +(r.failRate - BASE.failRate).toFixed(1), // 相对基线的失败率变化（负=更好）
  eff: eff(r),
  dEff: eff(r) - eff(BASE),
  lost: r.lost,
  jam: r.jamCount,
}));
results.sort((a, b) => a.dRate - b.dRate);
results.forEach((r) => {
  const good = r.dRate < -0.5 ? "✅" : r.dRate > 0.5 ? "❌" : "▪";
  console.log(`${good} ${r.label.padEnd(20)} 失败率变化 ${(r.dRate >= 0 ? "+" : "") + r.dRate}pp  有效产出 ${r.eff}(${r.dEff >= 0 ? "+" : ""}${r.dEff})  丢失 ${r.lost} 堵塞 ${r.jam}`);
});
