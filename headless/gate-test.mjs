// 摆动挡板机构快速验证：mode=2，跑指定时长，输出分料结果。
// 环境变量：DUR（秒，默认 120）、SWING、SPEED、LEN、SHIFT 可覆盖默认参数。
import { createRequire } from "module";
const require = createRequire(import.meta.url);
globalThis.location = { search: "" };
const mod = require("./sim-big.cjs");
const WalnutSim = mod.WalnutSim ?? mod.default?.WalnutSim;

const DUR = Number(process.env.DUR ?? 120);
const MODE = Number(process.env.MODE ?? 2);
const sim = new WalnutSim();
sim.setMode(MODE);
if (process.env.SWING) sim.setGateSwing(Number(process.env.SWING));
if (process.env.SPEED) sim.setGateSpeed(Number(process.env.SPEED));
if (process.env.LEN) sim.setGateLength(Number(process.env.LEN));
if (process.env.SHIFT) sim.setGateShift(Number(process.env.SHIFT));
if (process.env.OUT) sim.setOutSpeed(Number(process.env.OUT));
if (process.env.VIB) sim.setVibAmp(Number(process.env.VIB));
if (process.env.WIDTH) sim.setSlideParams({ width: Number(process.env.WIDTH) });
if (process.env.LEGW) sim.setSlideParams({ legWidth: Number(process.env.LEGW) });
if (process.env.BDIA) sim.setBaffleDiameter(Number(process.env.BDIA));
if (process.env.BSHIFT) sim.setBaffleShift(Number(process.env.BSHIFT));
if (process.env.POSTGAP) sim.setPostGap(Number(process.env.POSTGAP));

for (let i = 1; i <= DUR * 60; i++) sim.step(1 / 60);
const s = sim.snapshot();
const total = s.collectedA + s.collectedB;
console.log(
  `挡板 ${DUR}s  swing=${sim.gateSwing()}° speed=${sim.gateSpeed()}Hz len=${(sim.gateLength() * 100).toFixed(0)}cm shift=${(sim.gateShift() * 100).toFixed(0)}cm` +
    ` | 失败率 ${s.tightFailRate}%  ${s.tightFailA + s.tightFailB}/${total}` +
    `  A/B ${s.collectedA}/${s.collectedB} (A ${total ? ((s.collectedA / total) * 100).toFixed(0) : 0}%)` +
    `  丢失 ${s.lost} 堵塞 ${s.jamCount} 吞吐 ${s.throughputPerMin}/min`,
);
