// 回退验证：凸轮恢复为「无限重」运动学刚体后，确认 (1) 凸轮刚体类型与质量，
// (2) 凸轮运动不受核桃影响（撞击前后角速度与解析值一致），(3) 分料仍正常。
// 打包目标由环境变量 MOD 指定（默认 ./sim-revert.cjs，即当前源码），可用来对比不同版本的包。
import { createRequire } from "module";
const require = createRequire(import.meta.url);
globalThis.location = { search: "" };
const mod = require(process.env.MOD ?? "./sim-revert.cjs");
const WalnutSim = mod.WalnutSim ?? mod.default?.WalnutSim;
console.log(`被测包: ${process.env.MOD ?? "./sim-revert.cjs"}`);

const DUR = Number(process.env.DUR ?? 45);
const STEP = 1 / 60;
const sim = new WalnutSim();
const d = sim.devices.find((v) => v.type === "slide");
d.params.mode = 0;
sim.rebuild(3);

const camBody = sim.built.get(3).kinematics[0].body;
console.log(`凸轮刚体: mass=${camBody.mass}  type=${camBody.type} (cannon-es: 1=动态 2=静态 4=运动学)  material=${camBody.material.name}`);

// 凸轮角速度理论值：A·ω·cos(ωt)，A=60°，ω=2π·camSpeed
const A = (60 * Math.PI) / 180;
const omega = 2 * Math.PI * d.params.camSpeed;
let maxDev = 0; // 实际角速度与理论值的最大偏差 (rad/s)
let nan = false;
const wOf = (b) => {
  const t = (d.params.incline * Math.PI) / 180;
  return b.angularVelocity.x * Math.sin(t) + b.angularVelocity.y * Math.cos(t);
};
for (let i = 1; i <= DUR * 60; i++) {
  sim.step(STEP);
  const dev = Math.abs(wOf(camBody) - A * omega * Math.cos(omega * sim.time));
  if (Number.isFinite(dev)) maxDev = Math.max(maxDev, dev);
  else nan = true;
}
const s = sim.snapshot();
const pct = (a, b) => (a + b ? ((a / (a + b)) * 100).toFixed(1) : "50.0");
console.log(`仿真 ${DUR}s：出现 NaN=${nan}`);
console.log(`凸轮角速度偏离理论值（全时间最大）：${maxDev.toExponential(2)} rad/s（0 表示完全不受核桃影响）`);
console.log(`A / B = ${s.collectedA} / ${s.collectedB}（A 占比 ${pct(s.collectedA, s.collectedB)}%）  丢失 ${s.lost}  堵塞 ${s.jamCount}  吞吐 ${s.throughputPerMin}/min`);
