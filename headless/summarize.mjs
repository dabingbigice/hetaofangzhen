// 汇总所有样本（原始 exp-*.json + 验证 v*.json），按方案 label 分组，输出平均失败率与离散度。
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const HERE = dirname(fileURLToPath(import.meta.url));
const all = [];
for (const f of readdirSync(HERE)) {
  if (!/^(exp-\d+|v[0-9a-z]+)\.json$/.test(f)) continue;
  try {
    const r = JSON.parse(readFileSync(join(HERE, f), "utf8"));
    if (typeof r.failRate === "number") all.push(r);
  } catch {}
}

// 按 label 分组
const groups = new Map();
for (const r of all) {
  if (!groups.has(r.label)) groups.set(r.label, []);
  groups.get(r.label).push(r);
}

const stat = (arr, k) => {
  const xs = arr.map((r) => r[k]);
  const mean = xs.reduce((a, b) => a + b, 0) / xs.length;
  return { mean, min: Math.min(...xs), max: Math.max(...xs), n: xs.length };
};

const rows = [...groups.entries()].map(([label, arr]) => {
  const fr = stat(arr, "failRate");
  const tp = stat(arr, "throughput");
  const avgEff = Math.round(arr.reduce((s, r) => s + r.throughput * (1 - r.failRate / 100), 0) / arr.length);
  return { label, n: fr.n, rate: fr.mean, min: fr.min, max: fr.max, tp: tp.mean, eff: avgEff, arr };
});

rows.sort((a, b) => a.rate - b.rate);

console.log(`共 ${all.length} 个样本，${rows.length} 个不同方案\n`);
console.log("=== 按平均失败率排序（含多重复的方案） ===");
console.log("排名  平均失败率  样本数  区间          吞吐   有效   方案");
rows.forEach((r, i) => {
  const multi = r.n > 1 ? ` ★${r.n}次` : "";
  console.log(
    `${String(i + 1).padStart(3)}.  ${r.rate.toFixed(1).padStart(6)}%   ${String(r.n).padStart(2)}   [${r.min.toFixed(1)}~${r.max.toFixed(1)}]  ${String(Math.round(r.tp)).padStart(4)}  ${String(r.eff).padStart(4)}   ${r.label}${multi}`,
  );
});

console.log("\n=== 仅统计有多次重复（≥2）的方案，按平均失败率 ===");
rows.filter((r) => r.n >= 2).forEach((r, i) => {
  console.log(
    `${i + 1}. 平均 ${r.rate.toFixed(1)}% (${r.n}次, 区间 ${r.min.toFixed(1)}~${r.max.toFixed(1)}, 标准差±${(Math.sqrt(r.arr.reduce((s, x) => s + (x.failRate - r.rate) ** 2, 0) / r.n)).toFixed(1)}) | 吞吐 ${Math.round(r.tp)} 有效 ${r.eff} | ${r.label}`,
  );
});
