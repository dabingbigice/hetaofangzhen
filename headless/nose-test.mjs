// 无头验证：圆角倒角后的分叉脊，碰撞体正常构建、核桃不卡尖、不漏料，A/B 占比无异常。
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const mod = require("./sim-nose.cjs");
const { WalnutSim } = mod.WalnutSim ? mod : mod.default;
globalThis.location = { search: "" };

const DUR = Number(process.env.DUR ?? 60);
const REP = Number(process.env.REP ?? 2);
const STEP = 1 / 60;

function run(label, setup) {
  const sim = new WalnutSim();
  setup?.(sim);
  const rows = [];
  for (let r = 0; r < REP; r++) {
    const s = setup ? new WalnutSim() : sim;
    if (setup && r > 0) setup(s);
    if (r > 0 && !setup) s.reset();
    let nan = 0;
    for (let i = 0; i < DUR * 60; i++) {
      s.step(STEP);
      if (i % 300 === 0) {
        for (const w of s.walnuts) {
          if (!Number.isFinite(w.body.position.x + w.body.position.y + w.body.position.z)) nan++;
        }
      }
    }
    const snap = s.snapshot();
    const pct = snap.collectedA + snap.collectedB > 0 ? (100 * snap.collectedA) / (snap.collectedA + snap.collectedB) : 0;
    rows.push({ pct, a: snap.collectedA, b: snap.collectedB, lost: snap.lost ?? snap.dropped, jam: snap.jamCount, online: snap.online, nan });
  }
  const avg = rows.reduce((x, y) => x + y.pct, 0) / rows.length;
  console.log(
    `${label.padEnd(22)} A占比 ${rows.map((r) => r.pct.toFixed(1)).join(" / ").padEnd(16)} 均值 ${avg.toFixed(1)}%  ` +
      `A/B ${rows.map((r) => r.a + "/" + r.b).join(" ")}  丢失 ${rows.map((r) => r.lost).join("/")}  堵塞 ${rows.map((r) => r.jam).join("/")}  ` +
      `在线 ${rows.map((r) => r.online).join("/")}  NaN ${rows.map((r) => r.nan).join("/")}`,
  );
}

// 碰撞体：Trimesh 顶点数与圆头处的几何范围。
{
  const sim = new WalnutSim();
  const built = sim.built?.get?.(3) ?? [...(sim.built?.values?.() ?? [])][0];
  console.log("已构建设备数:", sim.built?.size ?? "n/a");
}
console.log(`每组 ${DUR}s × ${REP} 次\n`);
run("默认（圆角倒角）", null);
