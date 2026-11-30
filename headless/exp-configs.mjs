// 全参数实验组定义：Phase 1 单因素扫描（每个可调参数单独扫描，其余取默认基线）。
// 每组是一个完整参数对象；label 便于报告阅读。
// 说明：紧密出料阈值 tightThreshold 固定 0.2s（判定口径不参与优化）；
//      上料带速 2.0 会造成大量掉料，故只扫到 1.6。

export const BASE = {
  outSpeed: 0.4,
  feedSpeed: 1.2,
  vibAmp: 0.6,
  camSpeed: 1.6,
  camSwing: 60,
  camThickness: 0.05,
  camShift: 0,
  incline: 25,
  trunk: 0.4,
  width: 0.5,
  legLen: 0.86,
  legWidth: 0.25,
  legAngle: 45,
  railInset: 0,
  railOutset: 0,
  mixHalf: 100,
  mixQuarter: 0,
  mixFragment: 0,
  mode: 0,
  baffleDiameter: 0.04,
  baffleShift: 0,
};

export const GROUPS = [];
const add = (label, patch = {}) => GROUPS.push({ label, ...BASE, ...patch });

add("①基线（全默认）");

// 传动/上料
add("出料带速→0.2", { outSpeed: 0.2 });
add("出料带速→0.8", { outSpeed: 0.8 });
add("上料带速→0.8", { feedSpeed: 0.8 });
add("上料带速→1.6", { feedSpeed: 1.6 });
add("振动幅度→0.3", { vibAmp: 0.3 });
add("振动幅度→0.9", { vibAmp: 0.9 });

// 凸轮（摆动分料核心）
add("凸轮频率→0.6", { camSpeed: 0.6 });
add("凸轮频率→1.0", { camSpeed: 1.0 });
add("凸轮摆幅→40°", { camSwing: 40 });
add("凸轮摆幅→90°", { camSwing: 90 });
add("凸轮摆幅→120°", { camSwing: 120 });
add("凸轮厚度→2cm", { camThickness: 0.02 });
add("凸轮厚度→9cm", { camThickness: 0.09 });
add("凸轮厚度→13cm", { camThickness: 0.13 });
add("凸轮位移→-0.1", { camShift: -0.1 });
add("凸轮位移→-0.05", { camShift: -0.05 });
add("凸轮位移→+0.05", { camShift: 0.05 });
add("凸轮位移→+0.1", { camShift: 0.1 });

// 滑道几何
add("滑道倾角→15°", { incline: 15 });
add("滑道倾角→20°", { incline: 20 });
add("滑道倾角→30°", { incline: 30 });
add("主槽长度→0.30", { trunk: 0.3 });
add("主槽长度→0.50", { trunk: 0.5 });
add("主槽宽度→0.30", { width: 0.3 });
add("主槽宽度→0.70", { width: 0.7 });
add("支腿长度→0.65", { legLen: 0.65 });
add("支腿长度→1.10", { legLen: 1.1 });
add("腿槽宽度→0.20", { legWidth: 0.2 });
add("腿槽宽度→0.30", { legWidth: 0.3 });
add("分叉角度→30°", { legAngle: 30 });
add("分叉角度→60°", { legAngle: 60 });

// 出料带护栏
add("内侧护栏→-5cm", { railInset: -0.05 });
add("内侧护栏→+5cm", { railInset: 0.05 });
add("外侧护栏→-5cm", { railOutset: -0.05 });
add("外侧护栏→+5cm", { railOutset: 0.05 });

// 物料配比
add("配比→混合(50/25/25)", { mixHalf: 50, mixQuarter: 25, mixFragment: 25 });
add("配比→全碎仁", { mixHalf: 0, mixQuarter: 0, mixFragment: 100 });

// 分料机构切换
add("固定圆柱Φ8cm", { mode: 1, baffleDiameter: 0.08 });
add("固定圆柱Φ14cm", { mode: 1, baffleDiameter: 0.14 });

// ===== Phase 2：基于 Phase 1 最优单参数做组合验证 =====
// A 路线：固定圆柱（凸轮参数在固定圆柱模式下不起作用，只优化几何/振动/护栏）
add("P2-A1 圆柱Φ14+主槽长0.3", { mode: 1, baffleDiameter: 0.14, trunk: 0.3 });
add("P2-A2 Φ14+长0.3+宽0.3+腿0.2+外+5", {
  mode: 1, baffleDiameter: 0.14, trunk: 0.3, width: 0.3, legWidth: 0.2, railOutset: 0.05,
});
add("P2-A3 A2+振动0.3", {
  mode: 1, baffleDiameter: 0.14, trunk: 0.3, width: 0.3, legWidth: 0.2, railOutset: 0.05, vibAmp: 0.3,
});
add("P2-A4 圆柱Φ10+长0.3+宽0.3+外+5", {
  mode: 1, baffleDiameter: 0.1, trunk: 0.3, width: 0.3, railOutset: 0.05,
});

// B 路线：凸轮（摆幅120 + 位移-0.1 + 几何优化）
add("P2-B1 摆幅120+位移-0.1+长0.3", { camSwing: 120, camShift: -0.1, trunk: 0.3 });
add("P2-B2 B1+宽0.3+腿0.2+外+5", {
  camSwing: 120, camShift: -0.1, trunk: 0.3, width: 0.3, legWidth: 0.2, railOutset: 0.05,
});
add("P2-B3 B2+出料带速0.8", {
  camSwing: 120, camShift: -0.1, trunk: 0.3, width: 0.3, legWidth: 0.2, railOutset: 0.05, outSpeed: 0.8,
});

// C 路线：保产量（有效产出优先，适度放弃失败率）
add("P2-C1 摆幅120+腿0.2+长0.3", { camSwing: 120, legWidth: 0.2, trunk: 0.3 });
add("P2-C2 圆柱Φ14+腿0.2+长0.3+宽0.7", {
  mode: 1, baffleDiameter: 0.14, legWidth: 0.2, trunk: 0.3, width: 0.7,
});

// D 路线：凸轮极致降失败（叠加振动0.3）
add("P2-D1 摆幅120+位移-0.1+长0.3+振动0.3", {
  camSwing: 120, camShift: -0.1, trunk: 0.3, vibAmp: 0.3,
});
