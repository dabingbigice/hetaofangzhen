// 无头实验：定位 A/B 分料不均的原因。不修改 src/，仅驱动打包后的仿真核心。
globalThis.location = { search: "" };

const DUR = Number(process.env.DUR ?? 120); // 仿真时长（秒）

const runs = [
  ["凸轮1.6r/s·当前代码", "./sim-current.cjs", (sim) => {}],
  ["凸轮1.6r/s·当前代码(重复)", "./sim-current.cjs", (sim) => {}],
  ["凸轮0.5r/s·当前代码", "./sim-current.cjs", (sim) => sim.setCamSpeed(0.5)],
  ["凸轮1.0r/s·当前代码", "./sim-current.cjs", (sim) => sim.setCamSpeed(1.0)],
  ["挡板0°·当前代码(无凸轮推力)", "./sim-current.cjs", (sim) => { sim.setMode(1); sim.setAngle(0); }],
  ["凸轮1.6r/s·矮导流脊0.06副本", "./sim-wall006.cjs", (sim) => {}],
];

for (const [label, path, setup] of runs) {
  const mod = await import(path);
  const WalnutSim = mod.WalnutSim ?? mod.default.WalnutSim;
  const sim = new WalnutSim();
  setup(sim);
  const STEP = 1 / 60;
  const marks = [30, 60, 90, 120].filter((m) => m <= DUR);
  let mi = 0;
  const t0 = Date.now();
  for (let i = 1; i <= DUR * 60; i++) {
    sim.step(STEP);
    if (mi < marks.length && i === marks[mi] * 60) {
      const s = sim.snapshot();
      console.log(
        `  t=${marks[mi]}s A=${s.collectedA} B=${s.collectedB} 占比A=${s.splitA}% 丢失=${s.lost} 在线=${s.online} 堵塞=${s.jamCount} 吞吐=${s.throughputPerMin}/min`,
      );
      mi++;
    }
  }
  const wall = ((Date.now() - t0) / 1000).toFixed(1);
  console.log(`${label}  [实际耗时 ${wall}s]\n`);
}
