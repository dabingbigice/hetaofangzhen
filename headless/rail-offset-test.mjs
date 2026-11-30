// 出料带护栏横向偏移验证：
// (1) 内侧/外侧护栏碰撞体 z 位置随 railInset/railOutset 正确变化（方向与幅度）；
// (2) 超界钳位；(3) 配置存档往返包含新字段；(4) 分料仍正常。
import { createRequire } from "module";
const require = createRequire(import.meta.url);
globalThis.location = { search: "" };
const mod = require("./sim-rail.cjs");
const WalnutSim = mod.WalnutSim ?? mod.default?.WalnutSim;

const r2 = (v) => Math.round(v * 1000) / 1000;

function railZ(sim, beltId, s) {
  // 出料带 bodies[0]=带面，bodies[1]=s=1 护栏，bodies[2]=s=-1 护栏
  const bodies = sim.built.get(beltId).bodies;
  const idx = s === 1 ? 1 : 2;
  return bodies[idx].position.z;
}

function beltW(sim, beltId) {
  // 带面 = bodies[0]，Cannon.Box 的 halfExtents.z 是半宽
  const box = sim.built.get(beltId).bodies[0].shapes[0];
  return box.halfExtents.z * 2;
}

function beltCenterZ(sim, beltId) {
  return sim.built.get(beltId).bodies[0].position.z;
}

console.log("=== 1. 护栏碰撞体位置随偏移变化 ===");
{
  const sim = new WalnutSim();
  const a = 4, b = 5; // A 带(id=4, z<0), B 带(id=5, z>0)
  const az = sim.devices.find((v) => v.id === a).z;
  const bz = sim.devices.find((v) => v.id === b).z;
  console.log(`A 带中心 z=${r2(az)}, B 带中心 z=${r2(bz)}`);
  // 默认：内侧偏移 0，外侧偏移 0
  console.log(`默认      A带 s=+1(内侧) z=${r2(railZ(sim, a, 1))}  s=-1(外侧) z=${r2(railZ(sim, a, -1))}  带面宽=${r2(beltW(sim, a))} 带面中心z=${r2(beltCenterZ(sim, a))}`);
  console.log(`默认      B带 s=-1(内侧) z=${r2(railZ(sim, b, -1))}  s=+1(外侧) z=${r2(railZ(sim, b, 1))}  带面宽=${r2(beltW(sim, b))} 带面中心z=${r2(beltCenterZ(sim, b))}`);

  // 内侧 +2cm
  sim.setRailInset(0.02);
  console.log(`内侧+2cm  A带 s=+1(内侧) z=${r2(railZ(sim, a, 1))}  s=-1(外侧) z=${r2(railZ(sim, a, -1))}  带面宽=${r2(beltW(sim, a))} 带面中心z=${r2(beltCenterZ(sim, a))}`);
  console.log(`内侧+2cm  B带 s=-1(内侧) z=${r2(railZ(sim, b, -1))}  s=+1(外侧) z=${r2(railZ(sim, b, 1))}  带面宽=${r2(beltW(sim, b))} 带面中心z=${r2(beltCenterZ(sim, b))}`);

  // 外侧 -1cm
  sim.setRailOutset(-0.01);
  console.log(`外侧-1cm  A带 s=+1(内侧) z=${r2(railZ(sim, a, 1))}  s=-1(外侧) z=${r2(railZ(sim, a, -1))}  带面宽=${r2(beltW(sim, a))} 带面中心z=${r2(beltCenterZ(sim, a))}`);
  console.log(`外侧-1cm  B带 s=-1(内侧) z=${r2(railZ(sim, b, -1))}  s=+1(外侧) z=${r2(railZ(sim, b, 1))}  带面宽=${r2(beltW(sim, b))} 带面中心z=${r2(beltCenterZ(sim, b))}`);
}

console.log("\n=== 2. 超界钳位 ===");
{
  const sim = new WalnutSim();
  sim.setRailInset(0.5); // 超上限
  sim.setRailOutset(-0.5); // 超下限
  console.log(`setRailInset(0.5) -> ${r2(sim.railInset())}（应=0.1）`);
  console.log(`setRailOutset(-0.5) -> ${r2(sim.railOutset())}（应=-0.1）`);
}

console.log("\n=== 3. 配置存档往返 ===");
{
  const sim = new WalnutSim();
  sim.setRailInset(0.03);
  sim.setRailOutset(-0.02);
  const cfg = sim.exportConfig();
  console.log(`导出 railInset=${r2(cfg.railInset)} railOutset=${r2(cfg.railOutset)}`);
  const sim2 = new WalnutSim();
  const err = sim2.applyConfig(cfg);
  console.log(`导入后 railInset=${r2(sim2.railInset())} railOutset=${r2(sim2.railOutset())} 错误=${err}`);
  // 旧存档兼容：没有 railInset/railOutset 字段
  const old = JSON.parse(JSON.stringify(cfg));
  delete old.railInset;
  delete old.railOutset;
  const err2 = sim2.applyConfig(old);
  console.log(`旧存档(无新字段)导入 railInset=${r2(sim2.railInset())} railOutset=${r2(sim2.railOutset())} 错误=${err2}`);
}

console.log("\n=== 4. 分料正常（默认凸轮摆动 60s）===");
{
  const DUR = Number(process.env.DUR ?? 60);
  const STEP = 1 / 60;
  const sim = new WalnutSim();
  const d = sim.devices.find((v) => v.type === "slide");
  d.params.mode = 0;
  sim.rebuild(3);
  for (let i = 1; i <= DUR * 60; i++) sim.step(STEP);
  const s = sim.snapshot();
  const pct = (x, y) => (x + y ? ((x / (x + y)) * 100).toFixed(1) : "50.0");
  console.log(`A / B = ${s.collectedA} / ${s.collectedB}（A 占比 ${pct(s.collectedA, s.collectedB)}%）  丢失 ${s.lost}  堵塞 ${s.jamCount}  吞吐 ${s.throughputPerMin}/min`);
}
