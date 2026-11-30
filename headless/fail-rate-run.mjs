// 并行调度：把 fail-rate-exp.mjs 的 N 组参数分发给多个子进程，每组一个进程跑满 DUR 秒。
// 进度与结果按组号写入 exp-<idx>.json，已存在则跳过（支持断点续跑）。
// 环境变量：DUR（每组仿真秒数，默认 600）、CONC（并发数，默认 6）、TOTAL（总组数，默认 36）
import { spawn } from "node:child_process";
import { existsSync, readFileSync, readdirSync, unlinkSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const HERE = dirname(fileURLToPath(import.meta.url));
const DUR = Number(process.env.DUR ?? 600);
const CONC = Number(process.env.CONC ?? 6);
const TOTAL = Number(process.env.TOTAL ?? 36);

const done = new Set();
for (const f of readdirSync(HERE)) {
  const m = /^exp-(\d+)\.json$/.exec(f);
  if (m && existsSync(join(HERE, f))) {
    try {
      JSON.parse(readFileSync(join(HERE, f), "utf8"));
      done.add(Number(m[1]));
    } catch {
      /* 未写完的文件忽略 */
    }
  }
}
console.log(`[调度] 共 ${TOTAL} 组，已完成 ${done.size} 组，并发 ${CONC}，每组 ${DUR}s 仿真`);

const queue = [];
for (let i = 0; i < TOTAL; i++) if (!done.has(i)) queue.push(i);

let running = 0;
let finished = done.size;
const t0 = Date.now();

function launch(idx) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [join(HERE, "fail-rate-exp.mjs")], {
      cwd: HERE,
      env: { ...process.env, DUR: String(DUR), ONLY: String(idx), OUT: `exp-${idx}.json` },
      stdio: ["ignore", "pipe", "pipe"],
    });
    let out = "";
    child.stdout.on("data", (d) => (out += d.toString()));
    child.stderr.on("data", () => {});
    child.on("close", (code) => {
      finished++;
      const line = out.split("\n").find((l) => l.startsWith("#"));
      const elapsed = ((Date.now() - t0) / 1000 / 60).toFixed(1);
      console.log(`[${finished}/${TOTAL}] 组 #${idx} 完成(code=${code}) ${line ? line.trim() : ""} | 已用 ${elapsed} 分钟`);
      resolve();
    });
  });
}

async function main() {
  while (queue.length || running) {
    while (running < CONC && queue.length) {
      const idx = queue.shift();
      running++;
      launch(idx).finally(() => {
        running--;
      });
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
  console.log(`[调度] 全部完成，总耗时 ${((Date.now() - t0) / 1000 / 60).toFixed(1)} 分钟`);
}

main();
