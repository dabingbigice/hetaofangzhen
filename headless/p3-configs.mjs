// Phase 3：固定圆柱模式全量搜索。基线固定为 P2-A2（当前最优：Φ14 + 长0.3 + 宽0.3 + 腿0.2 + 外+5），
// 每次只改一个参数，覆盖此前从未在固定圆柱模式下探索过的取值区间。
// 已测过的组合（P2-A1/A2/A3/A4/C2 与 Φ8/Φ14 默认几何）不在此重复。

const A2 = {
  mode: 1,
  baffleDiameter: 0.14,
  baffleShift: 0,
  incline: 25,
  trunk: 0.3,
  width: 0.3,
  legLen: 0.86,
  legWidth: 0.2,
  legAngle: 45,
  outSpeed: 0.4,
  feedSpeed: 1.2,
  vibAmp: 0.6,
  camSpeed: 1.6,
  camSwing: 60,
  camThickness: 0.05,
  camShift: 0,
  railInset: 0,
  railOutset: 0.05,
  mixHalf: 100,
  mixQuarter: 0,
  mixFragment: 0,
};

export const GROUPS = [];
const add = (label, patch = {}) => GROUPS.push({ label, ...A2, ...patch });

add("P3-基线 A2（固定圆柱Φ14）");

// 圆柱本体：直径与安装位（此前只测过 Φ8/Φ10/Φ14，位移从未测）
add("圆柱Φ6cm", { baffleDiameter: 0.06 });
add("圆柱Φ10cm", { baffleDiameter: 0.1 });
add("圆柱Φ12cm", { baffleDiameter: 0.12 });
add("圆柱Φ16cm", { baffleDiameter: 0.16 });
add("圆柱Φ18cm", { baffleDiameter: 0.18 });
add("圆柱Φ20cm", { baffleDiameter: 0.2 });
add("圆柱位移-15cm", { baffleShift: -0.15 });
add("圆柱位移-8cm", { baffleShift: -0.08 });
add("圆柱位移+8cm", { baffleShift: 0.08 });
add("圆柱位移+15cm", { baffleShift: 0.15 });

// 主槽尺寸：宽度只测过 0.3/0.5/0.7，长度只测过 0.3/0.4/0.5
add("主槽宽20cm", { width: 0.2 });
add("主槽宽40cm", { width: 0.4 });
add("主槽宽50cm", { width: 0.5 });
add("主槽宽60cm", { width: 0.6 });
add("主槽宽80cm", { width: 0.8 });
add("主槽宽90cm", { width: 0.9 });
add("主槽长35cm", { trunk: 0.35 });
add("主槽长45cm", { trunk: 0.45 });
add("主槽长55cm", { trunk: 0.55 });

// 腿槽宽度：只测过 0.2/0.25/0.3
add("腿槽宽24cm", { legWidth: 0.24 });
add("腿槽宽28cm", { legWidth: 0.28 });
add("腿槽宽32cm", { legWidth: 0.32 });

// 出料带护栏：只测过外+5，内侧从未在固定圆柱下测
add("内侧护栏-5cm", { railInset: -0.05 });
add("内侧护栏+5cm", { railInset: 0.05 });
add("外侧护栏+2cm", { railOutset: 0.02 });
add("外侧护栏+8cm", { railOutset: 0.08 });

// 上料强度
add("振动0.4", { vibAmp: 0.4 });
add("振动0.8", { vibAmp: 0.8 });
add("振动1.0", { vibAmp: 1.0 });

// 滑道姿态与腿型
add("倾角18°", { incline: 18 });
add("倾角22°", { incline: 22 });
add("倾角28°", { incline: 28 });
add("倾角32°", { incline: 32 });
add("支腿长0.70", { legLen: 0.7 });
add("支腿长1.00", { legLen: 1.0 });
add("分叉角35°", { legAngle: 35 });
add("分叉角55°", { legAngle: 55 });

// 带速
add("出料带速0.2", { outSpeed: 0.2 });
add("出料带速0.6", { outSpeed: 0.6 });
add("出料带速0.8", { outSpeed: 0.8 });
add("上料带速0.9", { feedSpeed: 0.9 });
add("上料带速1.5", { feedSpeed: 1.5 });

// 物料配比（固定圆柱下从未测过混合料）
add("配比混合(50/25/25)", { mixHalf: 50, mixQuarter: 25, mixFragment: 25 });

// 追加：把本阶段最优单参数叠加（出料带速 0.8 + 腿槽宽 32cm），验证组合是否更优。
add("P3-组合 出料带速0.8+腿槽32", { outSpeed: 0.8, legWidth: 0.32 });
add("P3-组合 出料带速0.8+腿槽32+圆柱Φ16", { outSpeed: 0.8, legWidth: 0.32, baffleDiameter: 0.16 });
