// 配置保存/还原验证：导出→应用的一致性、越界钳位、损坏数据、URL 优先、清除存档。
import { createRequire } from "module";
const require = createRequire(import.meta.url);
globalThis.location = { search: "" };
const mod = require("./sim-cfgvib.cjs");
const WalnutSim = mod.WalnutSim ?? mod.default?.WalnutSim;
const KEY = "walnut-sim-config-v1";

const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const brief = (sim) => {
  const c = sim.exportConfig();
  const { camProfile, ...rest } = c;
  return { ...rest, profilePts: camProfile.length };
};

console.log("=== 1. 导出 → 应用 一致性 ===");
const a = new WalnutSim();
a.setMode(0); a.setCamSpeed(1.1); a.setCamSwing(120); a.setCamThickness(0.09); a.setCamShift(-0.12);
a.setCamProfile([[0.05, 0.05], [0.06, -0.02], [-0.04, 0.03], [-0.05, -0.04]]);
a.setSlideParams({ trunk: 0.5, legAngle: 50 }); a.setIncline(30);
a.setVibAmp(2.4); a.setFeedSpeed(1.7); a.setOutSpeed(0.9);
a.config = { mixHalf: 50, mixQuarter: 30, mixFragment: 20 };
const exported = a.exportConfig();
const b = new WalnutSim();
const err = b.applyConfig(exported);
console.log("applyConfig 返回:", err === null ? "成功" : err);
console.log("配置逐项一致:", eq(exported, b.exportConfig()) ? "是" : "否");
if (!eq(exported, b.exportConfig())) console.log(JSON.stringify(brief(a)), "\n", JSON.stringify(brief(b)));
// 设备位置（含 reflow 后的两条出料带）也应一致
const posA = a.devices.map((d) => [d.x, d.y, d.z, d.yaw, d.params.baseY].map((x) => (x ?? 0).toFixed(5)).join(","));
const posB = b.devices.map((d) => [d.x, d.y, d.z, d.yaw, d.params.baseY].map((x) => (x ?? 0).toFixed(5)).join(","));
console.log("设备位置一致（含倾角重排的出料带）:", eq(posA, posB) ? "是" : "否");
// 碰撞体确实重建：凸轮刚体的安装位与厚度随配置变化
const camOf = (sim) => sim.built.get(3).kinematics[0].body;
const span = (sim) => { const v = camOf(sim).shapes[0].vertices; let lo = 1 / 0, hi = -1 / 0; for (let i = 1; i < v.length; i += 3) { lo = Math.min(lo, v[i]); hi = Math.max(hi, v[i]); } return (hi - lo).toFixed(3); };
console.log(`凸轮碰撞体: 厚度跨距 a=${span(a)} b=${span(b)}  安装位 a=(${camOf(a).position.x.toFixed(4)},${camOf(a).position.y.toFixed(4)}) b=(${camOf(b).position.x.toFixed(4)},${camOf(b).position.y.toFixed(4)})`);
b.config.mixHalf === 50 && b.config.mixQuarter === 30 && b.config.mixFragment === 20 ? console.log("配比已还原: 是") : console.log("配比已还原: 否", b.config);
// 应用后仿真可继续运行
for (let i = 0; i < 10 * 60; i++) b.step(1 / 60);
const s = b.snapshot();
console.log(`应用后运行 10s: 在线=${s.online} 生成=${s.spawned} 堵塞=${s.jamCount} 丢失=${s.lost}`);

console.log("\n=== 2. 校验与钳位 ===");
const c = new WalnutSim();
const before = JSON.stringify(brief(c));
console.log("非对象:", c.applyConfig("abc"));
console.log("缺滑道:", c.applyConfig({ ...exported, slide: undefined }));
console.log("非法数字:", c.applyConfig({ ...exported, camSpeed: "x" }));
console.log("型线点不足:", c.applyConfig({ ...exported, camProfile: [[0, 0], [0.1, 0]] }));
console.log("型线越界:", c.applyConfig({ ...exported, camProfile: [[0, 0], [0.1, 0], [5, 0]] }));
console.log("被拒绝后状态未变:", JSON.stringify(brief(c)) === before ? "是" : "否");
const clamped = { ...exported, mode: 7, angle: 999, camSpeed: -5, camSwing: 0, camThickness: 9, camShift: -9, vibAmp: 100, feedSpeed: 0, outSpeed: -3, slide: { ...exported.slide, trunk: 99, incline: 0 }, mix: { mixHalf: 500, mixQuarter: -1, mixFragment: 20 } };
console.log("越界配置应用:", c.applyConfig(clamped) === null ? "成功（已钳位）" : "失败");
const cb = brief(c);
console.log(`  mode=${cb.mode} angle=${cb.angle} camSpeed=${cb.camSpeed} camSwing=${cb.camSwing} 厚度=${cb.camThickness} 位移=${cb.camShift}`);
console.log(`  vibAmp=${cb.vibAmp} feed=${cb.feedSpeed} out=${cb.outSpeed} trunk=${cb.slide.trunk} incline=${cb.slide.incline} mix=${JSON.stringify(c.config)}`);

console.log("\n=== 3. 本地存储：保存 → 下次打开还原 ===");
const store = new Map();
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
};
const d = new WalnutSim();
d.setMode(1); d.setAngle(-6); d.setVibAmp(3.2); d.setCamShift(0.15);
d.config = { mixHalf: 0, mixQuarter: 100, mixFragment: 0 };
console.log("无存档时 hasSavedConfig:", new WalnutSim().hasSavedConfig());
const se = d.saveConfig();
console.log("saveConfig:", se === null ? "成功" : se, " 存档字节数:", store.get(KEY)?.length);
globalThis.location.search = "";
const e = new WalnutSim();
console.log("重新打开 → 配置一致:", eq(d.exportConfig(), e.exportConfig()) ? "是" : "否");
console.log(`  模式=${e.mode()} 挡板=${e.angle()} 振动=${e.vibAmp()} 位移=${e.camShift()} 配比=${JSON.stringify(e.config)}`);
globalThis.location.search = "?cam=1.0";
const f = new WalnutSim();
console.log("URL 带 ?cam=1.0 → 不还原存档:", f.mode() === 0 && f.angle() === 0 && f.vibAmp() === 0.6 && f.camSpeed() === 1.0 ? "是" : "否", ` camSpeed=${f.camSpeed()}`);
globalThis.location.search = "";
store.set(KEY, "{这不是JSON");
console.log("损坏 JSON → 按默认启动:", new WalnutSim().vibAmp() === 0.6 ? "是" : "否");
store.set(KEY, JSON.stringify({ hello: 1 }));
const g = new WalnutSim();
console.log("结构不对 → 按默认启动:", g.mode() === 0 && g.vibAmp() === 0.6 ? "是" : "否");
d.saveConfig();
d.clearSavedConfig();
console.log("clearSavedConfig → 下次打开恢复默认:", new WalnutSim().vibAmp() === 0.6 && new WalnutSim().camShift() === 0 ? "是" : "否");

console.log("\n=== 4. 存储不可用 ===");
globalThis.localStorage = { getItem() { throw new Error("denied"); }, setItem() { throw new Error("denied"); }, removeItem() { throw new Error("denied"); } };
const h = new WalnutSim();
console.log("写入被拒:", h.saveConfig());
console.log("hasSavedConfig:", h.hasSavedConfig(), " 构造不报错: 是");
delete globalThis.localStorage;
const i2 = new WalnutSim();
console.log("无 localStorage（无头）:", i2.saveConfig(), " hasSavedConfig:", i2.hasSavedConfig());
