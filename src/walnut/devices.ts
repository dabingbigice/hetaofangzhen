// 核桃仿真设备定义：设备参数、滑道几何、默认布局和 Cannon 刚体构建。
import * as CANNON from "cannon-es";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

// 三类设备：振动盘、传送带和人字形滑道。
export type DeviceType = "bowl" | "belt" | "slide";

// 设备实例：id 用于重建，x/z/yaw 定义布局，params 保存尺寸和运行参数。
export interface DeviceState {
  id: number;
  type: DeviceType;
  x: number;
  z: number;
  yaw: number;
  params: Record<string, number>;
}

export interface DeviceMaterials {
  belt: CANNON.Material;
  walnut: CANNON.Material;
  rail: CANNON.Material;
}

// 构建结果：bodies 用于销毁，kinematics 保存需要每步设置速度/姿态的运动学刚体。
export interface BuiltDevice {
  bodies: CANNON.Body[];
  kinematics: { body: CANNON.Body; home: CANNON.Vec3; dir?: number }[];
}

// 设备中文名和全局常量：两种分料模式、带面高度、凸轮安装位置。
export const DEVICE_LABEL: Record<DeviceType, string> = {
  bowl: "振动盘",
  belt: "传送带",
  slide: "人字形重力分料滑道",
};

export const MODE_CAM = 0;
export const MODE_PADDLE = 1;
// 摆动挡板（道岔式）：一端铰接在滑道中心线，另一端横跨滑道左右摆动，交替放行 A/B。
export const MODE_GATE = 2;
// 菱形分流器（流线型静态）：前尖后尖的菱形截面柱，把料流平滑劈开，
// 相比圆柱没有圆柱绕流的尾涡与回弹，理论上紧密出料更少。
export const MODE_WEDGE = 3;
// 双闸门交替：A/B 两条腿槽入口各一块升降闸板，交替抬起/落下，强制交替放行。
export const MODE_TWIN = 4;
// 椭圆分流器：把最优圆柱沿滑道方向拉长成椭圆，迎流更平缓、尾流更短。
export const MODE_ELLIPSE = 5;
export const ELLIPSE_R = 0.07;
export const ELLIPSE_LEN_SCALE = 1.9;
export const ELLIPSE_HEIGHT = 0.08;
// 水滴翼型分流器（仿生：鱼体/水滴/翼型截面）：前缘为半圆、后缘收敛成尖尾，
// 迎流平滑、尾流短，参考低阻流线型与 NACA 对称翼型的厚度分布思路。
export const MODE_AIRFOIL = 6;
export const AIRFOIL_R = 0.07;
export const AIRFOIL_L = 0.15;
export const AIRFOIL_HEIGHT = 0.08;
// 鱼嘴形分流器（仿生：都江堰鱼嘴/鱼头）：前缘劈尖分水、后部圆钝导流，
// 与水滴形相反的前尖后圆组合，用于对比"哪种迎流方式更适合颗粒流"。
export const MODE_FISH = 7;
export const FISH_R = 0.07;
export const FISH_L = 0.15;
export const FISH_HEIGHT = 0.08;
// 双圆柱串联：上游小圆柱（分叉前约 4 倍粒径处）先制造尾流缓冲区，
// 下游大圆柱在分叉口做第二级稀释。依据颗粒流文献"障碍物距出口 4d 阻塞率最低"。
export const MODE_TWINPOST = 8;
export const POST1_UPSTREAM = 0.12; // 第一颗相对 CAM_S 的上游偏移（m）
export const POST1_RATIO = 0.85; // 第一颗直径 / 第二颗直径
// 方形柱：俯视正方形截面，前表面平直、分离点固定，尾流区比圆柱更宽更深，
// 用于验证"尾流缓冲区越大失败率越低"的假设。
export const MODE_SQUARE = 9;
// 横向椭圆：沿滑道横向（z）拉长的椭圆柱，横向覆盖面更宽，用于对比纵向拉长。
export const MODE_WIDEELLIPSE = 10;
export const WIDE_LEN_SCALE = 1.6;
// 多边形柱：正 N 边形截面（六边形/八边形等），介于圆与方之间，兼顾圆钝导流与平直迎流面。
export const MODE_POLY = 11;
// —— 结构型分料器（拓扑不同于"单个障碍物"）——
// 斜置矩形：最优宽体矩形绕滑道法向旋转 tiltAngle，测试朝向影响。
export const MODE_TILT = 12;
// 双矩形：两块窄矩形并排、中间留缝，料流被分成三股再合并进两条腿。
export const MODE_DUAL = 13;
// V 形导流：两块斜板开口朝上游，像漏斗先收拢再分开。
export const MODE_VEE = 14;
// 梳齿：多个细齿横向排列，把料流"梳理"成多股（参考分流棒阵列专利）。
export const MODE_COMB = 15;
export const BELT_TOP = 0.2;
// 固定圆柱（挡销）的默认安装位（滑道局部纵向，m）；实际位置 = CAM_S + 位移。
export const CAM_S = 0.35;

// 固定圆柱：立在滑道上的圆形挡销，直径和沿斜面的安装位可调，高度固定。
export const BAFFLE_DIAMETER_DEFAULT = 0.04;
export const BAFFLE_DIAMETER_MIN = 0.02;
export const BAFFLE_DIAMETER_MAX = 0.26;
export const BAFFLE_HEIGHT = 0.08;
// 圆柱沿斜面的纵向位移（m）：0 为默认安装位，正值向下游（分叉方向）、负值向上游。
export const BAFFLE_SHIFT_DEFAULT = 0;
export const BAFFLE_SHIFT_MIN = -0.2;
export const BAFFLE_SHIFT_MAX = 0.2;

// 圆柱在滑道局部纵向的安装坐标：渲染与碰撞都从这里取。
export function baffleMountS(shift = 0): number {
  return CAM_S + shift;
}

// 摆动挡板（道岔式）参数。挡板一端铰接在滑道中心线，另一端沿横向伸出，
// 绕铰接轴（滑道法向）左右摆动，把来料交替导向 A/B 两条腿槽。
// 相比凸轮：挡板是平面导流而非凸出型线推挤，接触更平滑、不易把两粒一起弹走。
export const GATE_LENGTH_DEFAULT = 0.1;
export const GATE_LENGTH_MIN = 0.05;
export const GATE_LENGTH_MAX = 0.2;
export const GATE_THICK_DEFAULT = 0.012;
export const GATE_THICK_MIN = 0.006;
export const GATE_THICK_MAX = 0.03;
export const GATE_HEIGHT = 0.08;
// 摆动参数：单边幅度（度）与摆动频率（Hz），由 WalnutSim 驱动。
export const GATE_SWING_DEFAULT = 35;
export const GATE_SWING_MIN = 10;
export const GATE_SWING_MAX = 70;
export const GATE_SPEED_DEFAULT = 1.2;
export const GATE_SPEED_MIN = 0.3;
export const GATE_SPEED_MAX = 3.0;

// 挡板铰接点略在凸轮/圆柱安装位上游，让挡板伸出后正好覆盖分叉口。
export function gateMountS(shift = 0): number {
  return CAM_S - 0.035 + shift;
}

// 菱形分流器：截面为菱形（长轴沿滑道、短轴横向），前尖劈开料流、后尖收尾。
// 半短轴、长轴拉伸倍数、高度都是常量；安装位复用固定圆柱的位移。
export const WEDGE_RADIUS = 0.035;
export const WEDGE_LEN_SCALE = 1.9;
export const WEDGE_HEIGHT = 0.08;
// 分流器沿斜面的纵向位移（m）：复用 baffleShift 的语义与范围。
export function wedgeMountS(shift = 0): number {
  return baffleMountS(shift);
}

// 双闸门交替机构：两条腿槽入口各一块闸板，上下升降。
// 闸板落下（y=滑道面）时封住该通道，抬起（y=行程高度）时放行。
// 两块闸板相位差 180°，强制料流在 A/B 之间交替。
export const TWIN_TRAVEL = 0.085; // 抬起行程（m），须大于料高
export const TWIN_W = 0.2; // 闸板横向宽度（m）
export const TWIN_H = 0.075; // 闸板高度（m）
export const TWIN_T = 0.012; // 闸板厚度（m）
export const TWIN_Z = 0.12; // 闸板中心距滑道中心线的横向距离（m）
// 闸门安装位：分叉口稍下游，让闸板正对两条腿槽入口。
export function twinMountS(shift = 0): number {
  return CAM_S + 0.005 + shift;
}

// 椭圆分流器安装位：与固定圆柱一致。
export function ellipseMountS(shift = 0): number {
  return baffleMountS(shift);
}

// 水滴翼型 / 鱼嘴形分流器安装位：与固定圆柱一致（中心对齐）。
export function airfoilMountS(shift = 0): number {
  return baffleMountS(shift);
}

export function fishMountS(shift = 0): number {
  return baffleMountS(shift);
}

// 双圆柱串联的两颗安装位：第一颗在分叉前 gap（默认 POST1_UPSTREAM），第二颗在分叉口（CAM_S）。
export function post1MountS(shift = 0, gap = POST1_UPSTREAM): number {
  return CAM_S - gap + shift;
}

export function post2MountS(shift = 0): number {
  return CAM_S + shift;
}

// 出料带护栏的横向偏移（m）：四条护栏分成内外两组对称调整。
// 内侧护栏（两条带之间那一侧，即靠近 z=0 的一侧）：正值向两条带之间移动（远离带面）。
// 外侧护栏（远离另一条带的一侧）：正值向远离带面（向外）移动。
// 两条带对称联动，保证机器左右对称。默认 0，范围 ±0.1 m。
export const RAIL_INSET_DEFAULT = 0;
export const RAIL_INSET_MIN = -0.1;
export const RAIL_INSET_MAX = 0.1;
export const RAIL_OUTSET_DEFAULT = 0;
export const RAIL_OUTSET_MIN = -0.1;
export const RAIL_OUTSET_MAX = 0.1;

// 按设备类型返回默认参数；滑道参数同时决定渲染和碰撞几何。
export function defaultParams(type: DeviceType): Record<string, number> {
  switch (type) {
    case "bowl":
      return { vibAmp: 0.6 };
    case "belt":
      return { speed: 2.2, length: 5.6, width: 0.15, baseY: 0 };
    case "slide":
      return {
        incline: 25,
        trunk: 0.4,
        legLen: 0.86,
        legAngle: 45,
        legWidth: 0.25,
        width: 0.5,
        mode: MODE_CAM,
        camSpeed: 1.6,
        angle: 0,
      };
  }
}

// 滑道腿出口点：x/y/z 是世界坐标，yaw 是出口方向。
export interface LegEnd {
  x: number;
  y: number;
  z: number;
  yaw: number;
}

// 平面路径点：psi 为切线方向，s 为从入口起算的弧长。
export interface PlanPt {
  x: number;
  z: number;
  psi: number;
  s: number;
}

// 腿中心线：直斜段 -> 圆弧转弯 -> 平行出口段（出口与主带同向）；尺寸全部由滑道参数驱动
const LEG_BASE = 0.857;
// 生成一条腿的平面中心线：斜直段 -> 圆弧转弯 -> 与主带同向的出口段。
export function legCenter(p: Record<string, number>, sign: number): PlanPt[] {
  const T = p.trunk;
  const splay = ((p.legAngle ?? 45) * Math.PI) / 180;
  const scale = (p.legLen ?? LEG_BASE) / LEG_BASE;
  const L1 = 0.45 * scale;
  const R = 0.2 * scale;
  const L2 = 0.25 * scale;
  const hw = (p.legWidth ?? 0.25) / 2;
  const psi0 = sign * splay;
  // d 是斜段单位方向，rn 是右侧法向，用于计算圆弧圆心。
  const d: P2 = [Math.cos(splay), sign * Math.sin(splay)];
  const rn: P2 = [Math.sin(splay), -sign * Math.cos(splay)];
  const pts: PlanPt[] = [];
  let x = T + 0.02;
  let z = sign * 0.09 * (hw / 0.125);
  let s = 0;
  pts.push({ x, z, psi: psi0, s });
  for (const u of [L1 / 2, L1]) {
    const ds = u - s;
    x += d[0] * ds;
    z += d[1] * ds;
    s = u;
    pts.push({ x, z, psi: psi0, s });
  }
  // 圆弧用 3 段采样近似，既平滑又避免生成过多碰撞三角面。
  const cx = x + rn[0] * R;
  const cz = z + rn[1] * R;
  const arcLen = R * splay;
  for (let i = 1; i <= 3; i++) {
    const psi = psi0 * (1 - i / 3);
    x = cx - sign * Math.sin(psi) * R;
    z = cz + sign * Math.cos(psi) * R;
    s = L1 + (arcLen * i) / 3;
    pts.push({ x, z, psi, s });
  }
  for (const u of [L2 / 2, L2]) {
    x += u - (s - L1 - arcLen);
    s = L1 + arcLen + u;
    pts.push({ x, z, psi: 0, s });
  }
  return pts;
}

// 把平面腿出口按倾角旋转到三维世界，供两条出料带自动对齐。
export function legEnds(s: DeviceState): LegEnd[] {
  const t = (s.params.incline * Math.PI) / 180;
  const c = Math.cos(t);
  const sn = Math.sin(t);
  return [-1, 1].map((sign) => {
    const pts = legCenter(s.params, sign);
    const e = pts[pts.length - 1];
    // 整板绕 Z 刚性旋转：世界 x = 平面 x·cosθ，落差 = 平面 x·sinθ
    return { x: s.x + e.x * c, y: BELT_TOP - e.x * sn, z: s.z + e.z, yaw: 0 };
  });
}

// 二维点类型，约定为 [x, z] 或轮廓坐标。
export type P2 = [number, number];

// 平面向量小工具：减、加、数乘、归一化。
const vSub = (a: P2, b: P2): P2 => [a[0] - b[0], a[1] - b[1]];
const vAdd = (a: P2, b: P2): P2 => [a[0] + b[0], a[1] + b[1]];
const vScale = (a: P2, k: number): P2 => [a[0] * k, a[1] * k];
const vNorm = (a: P2): P2 => {
  const l = Math.hypot(a[0], a[1]) || 1;
  return [a[0] / l, a[1] / l];
};

// 两条直线交点：直线 1 过 p1 沿方向 d1，直线 2 过 p2 沿方向 d2；平行时退回 p1。
function lineCross(p1: P2, d1: P2, p2: P2, d2: P2): P2 {
  const den = d1[0] * d2[1] - d1[1] * d2[0];
  if (Math.abs(den) < 1e-9) return p1;
  const t = ((p2[0] - p1[0]) * d2[1] - (p2[1] - p1[1]) * d2[0]) / den;
  return [p1[0] + d1[0] * t, p1[1] + d1[1] * t];
}

// 圆角倒角：路径经 A→B→C 在 B 处拐弯，用半径 r 的圆弧替换尖角 B。
// 返回沿路径方向（A→C）的圆弧采样点，首尾是两条直线上的切点，B 本身不在路径上。
export function filletArc(A: P2, B: P2, C: P2, r: number, n = 8): P2[] {
  const u1 = vNorm(vSub(A, B));
  const u2 = vNorm(vSub(C, B));
  const dot = Math.max(-1, Math.min(1, u1[0] * u2[0] + u1[1] * u2[1]));
  const half = Math.acos(dot) / 2;
  // 接近直线时无需倒角。
  if (half < 1e-3) return [];
  // 切点到顶点的距离，以及角平分线上的圆心。
  const t = r / Math.tan(half);
  const P1 = vAdd(B, vScale(u1, t));
  const P2p = vAdd(B, vScale(u2, t));
  const c = vAdd(B, vScale(vNorm(vAdd(u1, u2)), r / Math.sin(half)));
  // 只走劣弧（圆心角 = π − 夹角），它经过背离顶点一侧的圆头。
  const a1 = Math.atan2(P1[1] - c[1], P1[0] - c[0]);
  let da = Math.atan2(P2p[1] - c[1], P2p[0] - c[0]) - a1;
  while (da > Math.PI) da -= 2 * Math.PI;
  while (da < -Math.PI) da += 2 * Math.PI;
  const out: P2[] = [P1];
  for (let i = 1; i < n; i++) {
    const a = a1 + (da * i) / n;
    out.push([c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)]);
  }
  out.push(P2p);
  return out;
}

// 分叉脊尖劈的圆角倒角半径（m）：两条脊墙中心线交点处用这段圆弧替代尖角。
export const NOSE_RADIUS = 0.06;

// 左右外壁在主槽直墙末端转到分叉腿处的外圆角半径（m）。
// 原先是二次贝塞尔曲线过渡，现改为「直线斜边 + 两端外圆角」的三角形过渡，
// 主槽直墙→斜边、斜边→腿外壁两个外凸尖角各用这段圆弧替代。
export const SCOOP_FILLET_RADIUS = 0.05;

// 焊接整板 plan 轮廓：左外缘 / 右外缘 / 内缘；上游尖劈导流脊把中线料拨入两腿
// 生成整板轮廓：左右外缘、内缘、底板、中心舌板和上游劈尖。
export function slidePaths(p: Record<string, number>) {
  const T = p.trunk;
  const W = p.width / 2;
  const hw = (p.legWidth ?? 0.25) / 2;
  // 根据中心线切线计算左右法向，再偏移半个槽宽得到内外边缘。
  const side = (sign: number) => {
    const pts = legCenter(p, sign);
    const n = (psi: number): P2 => [-Math.sin(psi), Math.cos(psi)];
    const outer = pts
      .filter((q) => q.s >= 0.1)
      .map((q) => {
        const nn = n(q.psi);
        return [q.x + nn[0] * hw * sign, q.z + nn[1] * hw * sign] as P2;
      });
    const inner = pts
      .filter((q) => q.s >= 0.2)
      .map((q) => {
        const nn = n(q.psi);
        return [q.x - nn[0] * hw * sign, q.z - nn[1] * hw * sign] as P2;
      });
    return { outer, inner, end: pts[pts.length - 1] };
  };
  const L = side(-1);
  const R = side(1);
  // 外壁过渡：主槽直墙末端 → 直线斜边 → 腿外壁，两个外凸尖角各倒外圆角。
  // 俯视形状是一个「三角形」：主槽直墙（沿 x）→ 斜边（直线）→ 腿外壁（沿分叉方向），
  // 斜边两端的主槽转角与腿外壁转角都用半径 SCOOP_FILLET_RADIUS 的圆弧替代尖角。
  // 返回的路径从主槽直墙上的圆角切点开始，依次是：角1圆弧 → 斜边直线 → 角2圆弧（终点落在腿外壁上）。
  const scoop = (sign: number, o0: P2, o1: P2): P2[] => {
    // A = 主槽直墙末端（TL/TR 尖角），B = 腿外壁起点（第二个尖角）。
    const A: P2 = [T, sign * W];
    const B: P2 = o0;
    // 主槽直墙的进入方向沿 +x，取上游一点作为角1的进入边参考点。
    const pre: P2 = [T - 0.2, sign * W];
    // 角1：主槽直墙 → 斜边（A 处外圆角）。
    const arc1 = filletArc(pre, A, B, SCOOP_FILLET_RADIUS, 8);
    // 角2：斜边 → 腿外壁（B 处外圆角），o1 是腿外壁第二点，决定离开方向。
    const arc2 = filletArc(A, B, o1, SCOOP_FILLET_RADIUS, 8);
    // arc1 末点是斜边上的切点 P2，arc2 首点是斜边上的切点 P3，两者之间的直线段
    // 即「三角形斜边」的可见部分（若 P2、P3 重合，两个圆角恰好相切，路径仍连续）。
    // arc1 首点是主槽直墙上的切点，arc2 末点是腿外壁上的切点，其后接 L.outer.slice(1)。
    if (arc1.length < 2 || arc2.length < 2) {
      // 圆角退化（斜边过短或接近直线）时退回直线连接，保证路径连续。
      return [A, B];
    }
    return [...arc1, ...arc2];
  };
  const left: P2[] = [[0, -W], ...scoop(-1, L.outer[0], L.outer[1]), ...L.outer.slice(1)];
  const right: P2[] = [[0, W], ...scoop(1, R.outer[0], R.outer[1]), ...R.outer.slice(1)];
  // 分叉脊圆头倒角：两条脊墙中心线（aL→L.inner[0]、aR→R.inner[0]）的交点就是尖劈顶点，
  // 顶点处用半径 NOSE_RADIUS 的圆弧替代尖角。apex 向 B 侧微偏（BIAS）保留原有偏置。
  // 整条脊墙（左腿内缘 → 圆头 → 右腿内缘）合成一条连续路径：不再分段，就没有端盖
  // 在交接处形成的尖刺和缺口，渲染与碰撞共用这一条。
  const BIAS = 0.02;
  const aL: P2 = [T + 0.12, -0.025 + BIAS];
  const aR: P2 = [T + 0.12, 0.025 + BIAS];
  const apex = lineCross(aL, vSub(L.inner[0], aL), aR, vSub(R.inner[0], aR));
  const nose = filletArc(L.inner[0], apex, R.inner[0], NOSE_RADIUS, 8);
  const ridge: P2[] = [...[...L.inner].reverse(), ...nose, ...R.inner];
  const inner: P2[] = ridge;
  const floor: P2[] = [...left, ...inner, ...[...right].reverse()];
  // 中心舌板：填满导流脊下游两内缘之间的空腔；边缘嵌入腿槽底板 12mm、
  // 上游边沿圆头外侧再伸 6mm 藏在墙下，顶面抬高 4mm（见 slideSolidGeometry），搭接处无共面缝
  const lap = 0.012;
  const tongueSide = (sign: number): P2[] => {
    const pts = legCenter(p, sign).filter((q) => q.s >= 0.2);
    const edge = pts.map((q) => {
      const nn: P2 = [-Math.sin(q.psi), Math.cos(q.psi)];
      const o = (hw - lap) * sign;
      return [q.x - nn[0] * o, q.z - nn[1] * o] as P2;
    });
    const e = pts[pts.length - 1];
    edge.push([e.x, e.z - (hw - lap) * sign]);
    return edge;
  };
  const tL = tongueSide(-1);
  const tR = tongueSide(1);
  const tongue: P2[] = [
    ...filletArc(L.inner[0], apex, R.inner[0], NOSE_RADIUS + 0.006, 8),
    ...tR,
    ...[...tL].reverse(),
  ];
  return { left, right, inner, floor, tongue, ridge };
}

// 滑道尺寸编辑项：deg=true 显示角度，其余内部按米、界面按厘米显示。
// 界面滑杆与配置保存共用这一份范围，保证存档里的尺寸不会超出可选区间。
export const DIM_FIELDS = [
  { key: "trunk", label: "主槽长度", min: 0.3, max: 0.6, step: 0.01, deg: false },
  { key: "width", label: "主槽宽度", min: 0.2, max: 1, step: 0.01, deg: false },
  { key: "legLen", label: "支腿长度", min: 0.5, max: 1.2, step: 0.01, deg: false },
  { key: "legWidth", label: "腿槽宽度", min: 0.18, max: 0.35, step: 0.01, deg: false },
  { key: "legAngle", label: "分叉角度", min: 15, max: 60, step: 1, deg: true },
];

// 凸轮型线控制点：局部 (x, z)，x 沿滑道下游、z 横向（A 为负、B 为正）。
// 默认按 CAD 黄色轮廓（非圆轮，含凹 flank）取样；渲染与碰撞共用同一份数据。
export const DEFAULT_CAM_PROFILE: P2[] = [
  [0.025, 0.056],
  [0.052, 0.043],
  [0.07, 0.011],
  [0.065, -0.028],
  [0.038, -0.065],
  [0.001, -0.08],
  [-0.038, -0.068],
  [-0.061, -0.036],
  [-0.054, -0.009],
  [-0.041, 0.008],
  [-0.033, 0.021],
  [-0.016, 0.04],
];

// 凸轮厚度：沿滑道法向的挤出高度（m）。默认 50 mm，界面滑杆可随时调整。
// 几何以安装面为中心向两侧对称挤出，改厚度只改变高度，不会挪动凸轮位置。
export const CAM_THICKNESS_DEFAULT = 0.05;
export const CAM_THICKNESS_MIN = 0.01;
export const CAM_THICKNESS_MAX = 0.15;

// 凸轮沿斜面的纵向位移（m）：0 为默认安装位，正值向下游（分叉方向）、负值向上游。
export const CAM_SHIFT_DEFAULT = 0;
export const CAM_SHIFT_MIN = -0.2;
export const CAM_SHIFT_MAX = 0.2;

// 凸轮在滑道局部纵向的安装坐标 s：渲染与碰撞都从这里取，避免两处各写一份公式。
export function camMountS(trunk: number, shift = 0): number {
  return trunk - 0.06 + shift;
}

// 把闭合控制点采样成曲线再挤出成薄板，供 Three.js 渲染和 Cannon Trimesh 共用。
export function camGeometry(thickness: number, profile: P2[] = DEFAULT_CAM_PROFILE) {
  const curve = new THREE.CatmullRomCurve3(
    profile.map(([x, y]) => new THREE.Vector3(x, y, 0)),
    true,
    "catmullrom",
    0.5,
  );
  const pts = curve
    .getPoints(64)
    .map((v) => new THREE.Vector2(v.x, v.y));
  const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts), {
    depth: thickness,
    bevelEnabled: false,
  });
  g.rotateX(Math.PI / 2);
  g.translate(0, thickness / 2, 0);
  return g;
}

// 生成轴对称圆形型线，作为「凸轮设计是否偏侧」的对照预设。
export function circularCamProfile(radius = 0.065, n = 24): P2[] {
  return Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    return [radius * Math.cos(a), radius * Math.sin(a)] as P2;
  });
}

// 沿 z 轴镜像型线（左右翻转），可用来验证偏差方向是否随型线手性翻转。
export function mirrorCamProfile(profile: P2[]): P2[] {
  return profile.map(([x, z]) => [x, -z] as P2);
}

// 把任意型线对称化成关于 z=0 平面对称的闭合轮廓：按极角重采样，
// 每个角度与其镜像角度的半径取平均，消除左右不对称。
export function symmetricCamProfile(profile: P2[], n = 24): P2[] {
  const radiusAt = (angle: number) => {
    let best = Infinity;
    let r = 0.065;
    for (const [x, z] of profile) {
      const a = Math.atan2(z, x);
      let d = Math.abs(a - angle);
      d = Math.min(d, 2 * Math.PI - d);
      if (d < best) {
        best = d;
        r = Math.hypot(x, z);
      }
    }
    return r;
  };
  return Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    const r = (radiusAt(a) + radiusAt(-a)) / 2;
    return [r * Math.cos(a), r * Math.sin(a)] as P2;
  });
}

// 解析界面文本框里的控制点：每行一个点，分隔符为逗号/空白，允许 # 注释。
// 返回点数组，或出错时返回错误说明字符串。
export function parseCamProfile(text: string): P2[] | string {
  const points: P2[] = [];
  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].split("#")[0].trim();
    if (!line) continue;
    const parts = line.split(/[\s,;]+/).filter(Boolean);
    if (parts.length !== 2) return `第 ${i + 1} 行需要两个坐标（x, z）`;
    const x = Number(parts[0]);
    const z = Number(parts[1]);
    if (!Number.isFinite(x) || !Number.isFinite(z)) {
      return `第 ${i + 1} 行坐标不是有效数字`;
    }
    if (Math.abs(x) > 0.2 || Math.abs(z) > 0.2) {
      return `第 ${i + 1} 行坐标超出 ±0.2 m 限制`;
    }
    points.push([x, z]);
  }
  if (points.length < 3) return "至少需要 3 个控制点";
  return points;
}

// 将二维轮廓挤出成薄板，并旋转到 XZ 平面。
export function extrudeFlat(pts: P2[], depth: number) {
  const shape = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false });
  g.rotateX(Math.PI / 2);
  return g;
}

// 出料带外板（护栏）几何：上游端按滑道倾角斜切，与滑道腿外壁的端面共面对接。
// 滑道整体绕 Z 倾斜 inclineDeg，腿外壁端面因此是斜的；护栏上游端切出同角度的
// 斜面（斜切量 = 顶高·tanθ），两侧端面共面，接缝处既无空隙也不穿插。
// 顶边高度取 0.12·cosθ（腿外壁局部高 0.12 在端面处的世界高度），
// 护栏顶边与腿外壁顶边恰好在接缝线上交汇。厚度 0.08，z 方向居中。
export function outRailGeometry(inclineDeg: number, beltLength: number) {
  const t = (inclineDeg * Math.PI) / 180;
  const top = 0.12 * Math.cos(t);
  const miter = top * Math.tan(t);
  const L = beltLength / 2;
  const shape = new THREE.Shape([
    new THREE.Vector2(-L, 0),
    new THREE.Vector2(-L + miter, top),
    new THREE.Vector2(L, top),
    new THREE.Vector2(L, 0),
  ]);
  const g = new THREE.ExtrudeGeometry(shape, { depth: 0.08, bevelEnabled: false });
  g.translate(0, 0, -0.04);
  return g;
}

// 沿路径法向生成一条有厚度的挡墙，o1/o2 分别是外侧和内侧偏移。
export function wallStrip(pts: P2[], h: number, o1: number, o2: number) {
  const n: P2[] = pts.map((_, i) => {
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(pts.length - 1, i + 1)];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const l = Math.hypot(dx, dy) || 1;
    return [-dy / l, dx / l];
  });
  const outer = pts.map(
    (pt, i) => new THREE.Vector2(pt[0] + n[i][0] * o1, pt[1] + n[i][1] * o1),
  );
  const inner = pts
    .map((pt, i) => new THREE.Vector2(pt[0] + n[i][0] * o2, pt[1] + n[i][1] * o2))
    .reverse();
  const g = new THREE.ExtrudeGeometry(new THREE.Shape([...outer, ...inner]), {
    depth: h,
    bevelEnabled: false,
  });
  g.rotateX(Math.PI / 2);
  g.translate(0, h, 0);
  return g;
}

// 渲染与碰撞共用同一整板几何：焊接一体，无接缝
// 合并底板、舌板和所有挡墙为单一焊接几何，渲染和碰撞完全一致。
export function slideSolidGeometry(p: Record<string, number>) {
  const paths = slidePaths(p);
  // 舌板顶面抬高 4mm、底面埋入底板厚度内：搭接区无共面，杜绝中缝漏料
  const tongueGeo = extrudeFlat(paths.tongue, 0.03);
  tongueGeo.translate(0, 0.004, 0);
  const parts = [
    extrudeFlat(paths.floor, 0.03),
    tongueGeo,
    wallStrip(paths.left, 0.12, -0.016, 0),
    wallStrip(paths.right, 0.12, 0.016, 0),
    // 整条分叉脊墙一条连续墙条：左腿内缘 → 圆头倒角 → 右腿内缘，中间没有端盖。
    wallStrip(paths.ridge, 0.12, 0.008, -0.008),
  ];
  return mergeGeometries(parts, false)!;
}

// 默认布局：振动盘 -> 上料带 -> 人字滑道 -> 两条独立出料带。
export function defaultLayout(): DeviceState[] {
  const slide: DeviceState = {
    id: 3,
    type: "slide",
    x: -1.6,
    z: 0,
    yaw: 0,
    params: defaultParams("slide"),
  };
  const ends = legEnds(slide);
  // 出料带中心放在腿出口前方 0.7m，保证滑道口与带入口衔接。
  const channel = (i: number): DeviceState => {
    const e = ends[i];
    return {
      id: i === 0 ? 4 : 5,
      type: "belt",
      x: e.x + 0.7 * Math.cos(e.yaw),
      z: e.z - 0.7 * Math.sin(e.yaw),
      yaw: e.yaw,
      params: { speed: 0.4, length: 1.4, width: 0.25, baseY: e.y - BELT_TOP, obs: 1 },
    };
  };
  return [
    { id: 1, type: "bowl", x: -4.5, z: 0, yaw: 0, params: defaultParams("bowl") },
    {
      id: 2,
      type: "belt",
      x: -2.9,
      z: 0,
      yaw: 0,
      params: { speed: 1.2, length: 2.6, width: 0.5, baseY: 0, feed: 1 },
    },
    slide,
    channel(0),
    channel(1),
  ];
}

// 把世界坐标转换到设备本地坐标，并考虑设备 yaw 旋转。
export function toLocal(d: DeviceState, wx: number, wz: number): [number, number] {
  const c = Math.cos(d.yaw);
  const s = Math.sin(d.yaw);
  const dx = wx - d.x;
  const dz = wz - d.z;
  return [dx * c - dz * s, dx * s + dz * c];
}

// 将滑道局部坐标 (s, ly, lz) 按倾角转换到 Cannon 世界坐标。
export function slidePoint(
  d: DeviceState,
  s: number,
  ly: number,
  lz: number,
): CANNON.Vec3 {
  const t = (d.params.incline * Math.PI) / 180;
  const c = Math.cos(t);
  const sn = Math.sin(t);
  return new CANNON.Vec3(d.x + s * c + ly * sn, BELT_TOP - s * sn + ly * c, d.z + lz);
}

// 滑道整体绕 Z 轴倾斜，凸轮还会在此基础上绕局部 Y 轴旋转。
export function slideQuat(d: DeviceState): CANNON.Quaternion {
  const q = new CANNON.Quaternion();
  q.setFromAxisAngle(new CANNON.Vec3(0, 0, 1), (-d.params.incline * Math.PI) / 180);
  return q;
}

// 将设备本地位置和额外局部角度转换成 Cannon 世界姿态。
function place(
  d: DeviceState,
  lx: number,
  lz: number,
  y: number,
  localAngle = 0,
): { pos: CANNON.Vec3; quat: CANNON.Quaternion } {
  const c = Math.cos(d.yaw);
  const s = Math.sin(d.yaw);
  const pos = new CANNON.Vec3(d.x + lx * c + lz * s, y, d.z - lx * s + lz * c);
  const quat = new CANNON.Quaternion();
  quat.setFromAxisAngle(new CANNON.Vec3(0, 1, 0), d.yaw + localAngle);
  return { pos, quat };
}

// 根据设备类型创建刚体，并返回可运动和可销毁的集合。
export function buildDevice(
  d: DeviceState,
  world: CANNON.World,
  mats: DeviceMaterials,
  camProfile: P2[] = DEFAULT_CAM_PROFILE,
  camThickness: number = CAM_THICKNESS_DEFAULT,
  camShift: number = CAM_SHIFT_DEFAULT,
  baffleDiameter: number = BAFFLE_DIAMETER_DEFAULT,
  baffleShift: number = BAFFLE_SHIFT_DEFAULT,
  railInset: number = RAIL_INSET_DEFAULT,
  railOutset: number = RAIL_OUTSET_DEFAULT,
  gateLength: number = GATE_LENGTH_DEFAULT,
  gateThick: number = GATE_THICK_DEFAULT,
  gateShift: number = 0,
  postGap: number = POST1_UPSTREAM,
  shapeScale: number = 1,
  rectRatio: number = 1,
  polySides: number = 6,
  wideScale: number = WIDE_LEN_SCALE,
  tiltAngle: number = 0,
  structGap: number = 0.06,
  veeAngle: number = 30,
): BuiltDevice {
  const bodies: CANNON.Body[] = [];
  const kinematics: BuiltDevice["kinematics"] = [];
  const p = d.params;

  // 静态挡板/导轨统一按设备本地坐标摆放并加入物理世界。
  const addStatic = (
    half: [number, number, number],
    lx: number,
    lz: number,
    y: number,
    localAngle = 0,
  ) => {
    const body = new CANNON.Body({ mass: 0, material: mats.rail });
    body.addShape(new CANNON.Box(new CANNON.Vec3(...half)));
    const { pos, quat } = place(d, lx, lz, y, localAngle);
    body.position.copy(pos);
    body.quaternion.copy(quat);
    world.addBody(body);
    bodies.push(body);
    return body;
  };

  // 运动学带面：质量为零，速度由 WalnutSim 每步设置，home 用于锁回原位。
  // lz 是带面中心的横向偏移，出料带护栏偏移时带面宽度与中心同步调整。
  const addKinematicBase = (halfL: number, halfW: number, y: number, lz = 0) => {
    const body = new CANNON.Body({ mass: 0, type: CANNON.Body.KINEMATIC, material: mats.belt });
    body.addShape(new CANNON.Box(new CANNON.Vec3(halfL, 0.1, halfW)));
    const { pos } = place(d, 0, lz, y);
    body.position.copy(pos);
    body.quaternion.setFromAxisAngle(new CANNON.Vec3(0, 1, 0), d.yaw);
    world.addBody(body);
    bodies.push(body);
    kinematics.push({ body, home: pos.clone() });
    return body;
  };

  switch (d.type) {
    case "belt": {
      // 传送带：运动学带面 + 两侧护边；feed=1 时增加居中直槽。
      const baseY = p.baseY ?? 0;
      // 出料带（obs=1）的带面宽度随内外护栏偏移同步调整：带面边缘始终贴着两侧护栏内表面。
      // 宽度 = 原宽 + 内侧偏移 + 外侧偏移；中心横向偏移 = (内侧偏移 − 外侧偏移)/2（两条带对称）。
      const beltWidth = p.obs ? p.width + railInset + railOutset : p.width;
      const beltDz = p.obs ? ((d.z < 0 ? railInset : railOutset) - (d.z < 0 ? railOutset : railInset)) / 2 : 0;
      addKinematicBase(p.length / 2, beltWidth / 2, baseY + 0.1, beltDz);
      if (p.obs && p.railIncline != null) {
        // 出料带护边：上游端按滑道倾角斜切，端面与腿外壁端面共面，贴合滑道外壁。
        // 渲染（WalnutScene 的 OutRail）与碰撞共用同一几何与参数。
        const g = outRailGeometry(p.railIncline, p.length);
        const rpa = g.attributes.position as THREE.BufferAttribute;
        const rverts = Array.from(rpa.array as Float32Array);
        const ridx: number[] = [];
        if (g.index) {
          for (let i = 0; i < g.index.count; i++) ridx.push(g.index.getX(i));
        } else {
          for (let i = 0; i < rpa.count; i++) ridx.push(i);
        }
        for (const s of [1, -1]) {
          // 内外侧护栏：内侧 = 靠近 z=0 的一侧（s 与 d.z 异号），用 railInset；外侧用 railOutset。
          const off = s * d.z < 0 ? railInset : railOutset;
          const rail = new CANNON.Body({ mass: 0, material: mats.rail });
          rail.addShape(new CANNON.Trimesh(rverts, ridx));
          const { pos, quat } = place(d, 0, s * (p.width / 2 + 0.04 + off), baseY + 0.2);
          rail.position.copy(pos);
          rail.quaternion.copy(quat);
          world.addBody(rail);
          bodies.push(rail);
        }
        g.dispose();
      } else {
        addStatic([p.length / 2, 0.06, 0.04], 0, p.width / 2 + 0.04, baseY + 0.26);
        addStatic([p.length / 2, 0.06, 0.04], 0, -p.width / 2 - 0.04, baseY + 0.26);
      }
      if (p.feed) {
        // 居中直槽：入口喇叭导正后单列居中笔直送入分料机构
        addStatic([p.length / 2, 0.05, 0.015], 0, 0.09, baseY + 0.25);
        addStatic([p.length / 2, 0.05, 0.015], 0, -0.09, baseY + 0.25);
        addStatic([0.25, 0.05, 0.015], -p.length / 2 + 0.25, 0.16, baseY + 0.25, 0.18);
        addStatic([0.25, 0.05, 0.015], -p.length / 2 + 0.25, -0.16, baseY + 0.25, -0.18);
      }
      break;
    }
    case "bowl": {
      // 振动盘：倾斜运动学盘底 + 七段环形挡墙，实际振幅由仿真每步设置。
      const floor = new CANNON.Body({ mass: 0, type: CANNON.Body.KINEMATIC, material: mats.rail });
      floor.addShape(new CANNON.Box(new CANNON.Vec3(0.25, 0.02, 0.25)));
      floor.position.set(d.x, 0.45, d.z);
      floor.quaternion.setFromAxisAngle(new CANNON.Vec3(0, 0, 1), -0.3);
      world.addBody(floor);
      bodies.push(floor);
      kinematics.push({ body: floor, home: floor.position.clone() });
      for (let i = 1; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        const wall = new CANNON.Body({ mass: 0, material: mats.rail });
        wall.addShape(new CANNON.Box(new CANNON.Vec3(0.105, 0.08, 0.012)));
        wall.position.set(d.x + 0.27 * Math.cos(a), 0.53, d.z - 0.27 * Math.sin(a));
        wall.quaternion.setFromAxisAngle(new CANNON.Vec3(0, 1, 0), a + Math.PI / 2);
        world.addBody(wall);
        bodies.push(wall);
      }
      break;
    }
    case "slide": {
      // 滑道：先建整板碰撞体，再按模式添加固定圆柱或摆动凸轮。
      const q = slideQuat(d);
      const T = p.trunk;
      // 整板 Trimesh：与渲染同一几何，焊接一体无接缝；核桃仁为球复合体，球-网格碰撞可靠
      const geo = slideSolidGeometry(p);
      geo.rotateZ((-p.incline * Math.PI) / 180);
      geo.translate(d.x, BELT_TOP, d.z);
      // Three.js 几何转成 Cannon Trimesh 需要展开顶点和索引数组。
      const pa = geo.attributes.position as THREE.BufferAttribute;
      const verts = Array.from(pa.array as Float32Array);
      const idx: number[] = [];
      if (geo.index) {
        for (let i = 0; i < geo.index.count; i++) idx.push(geo.index.getX(i));
      } else {
        for (let i = 0; i < pa.count; i++) idx.push(i);
      }
      const solid = new CANNON.Body({ mass: 0, material: mats.rail });
      solid.addShape(new CANNON.Trimesh(verts, idx));
      world.addBody(solid);
      bodies.push(solid);
      geo.dispose();
      if (p.mode === MODE_PADDLE) {
        // 用 Trimesh（与凸轮同一做法）保证球体-网格碰撞和滑道其余部分一致、可靠。
        const r = baffleDiameter / 2;
        const g = new THREE.CylinderGeometry(r, r, BAFFLE_HEIGHT, 32);
        const cpa = g.attributes.position as THREE.BufferAttribute;
        const cverts = Array.from(cpa.array as Float32Array);
        const cidx: number[] = [];
        if (g.index) {
          for (let i = 0; i < g.index.count; i++) cidx.push(g.index.getX(i));
        } else {
          for (let i = 0; i < cpa.count; i++) cidx.push(i);
        }
        const baffle = new CANNON.Body({ mass: 0, material: mats.rail });
        baffle.addShape(new CANNON.Trimesh(cverts, cidx));
        // 底面埋入滑道板 6 mm，核桃不会从圆柱脚下钻过去。
        baffle.position.copy(slidePoint(d, baffleMountS(baffleShift), BAFFLE_HEIGHT / 2 - 0.006, 0));
        baffle.quaternion.copy(q);
        world.addBody(baffle);
        bodies.push(baffle);
        g.dispose();
      } else if (p.mode === MODE_GATE) {
        // 摆动挡板（道岔式）：一端铰接在滑道中心线，沿下游（+x）伸出，
        // 绕铰接轴（滑道法向）左右摆动 ±gateSwing，末端扫过 A/B 两侧交替放行。
        // 几何原点即铰接端，向 +x 延伸；底面埋入滑道 6 mm，防止核桃从脚下钻过。
        const g = new THREE.BoxGeometry(gateLength, GATE_HEIGHT, gateThick);
        g.translate(gateLength / 2, GATE_HEIGHT / 2 - 0.006, 0);
        const gpa = g.attributes.position as THREE.BufferAttribute;
        const gverts = Array.from(gpa.array as Float32Array);
        const gidx: number[] = [];
        if (g.index) {
          for (let i = 0; i < g.index.count; i++) gidx.push(g.index.getX(i));
        } else {
          for (let i = 0; i < gpa.count; i++) gidx.push(i);
        }
        const gate = new CANNON.Body({
          mass: 0,
          type: CANNON.Body.KINEMATIC,
          material: mats.rail,
        });
        gate.addShape(new CANNON.Trimesh(gverts, gidx));
        gate.position.copy(slidePoint(d, gateMountS(gateShift), 0, 0));
        gate.quaternion.copy(q);
        world.addBody(gate);
        bodies.push(gate);
        kinematics.push({ body: gate, home: gate.position.clone() });
        g.dispose();
      } else if (p.mode === MODE_WEDGE) {
        // 菱形分流器：4 边柱转 45° 得菱形截面，再沿滑道方向拉长成前尖后尖的水滴状，
        // 把料流平滑劈向两侧，减少圆柱绕流的回弹与尾涡。
        const g = new THREE.CylinderGeometry(WEDGE_RADIUS, WEDGE_RADIUS, WEDGE_HEIGHT, 4);
        g.rotateY(Math.PI / 4);
        g.scale(WEDGE_LEN_SCALE, 1, 1);
        const wpa = g.attributes.position as THREE.BufferAttribute;
        const wverts = Array.from(wpa.array as Float32Array);
        const widx: number[] = [];
        if (g.index) {
          for (let i = 0; i < g.index.count; i++) widx.push(g.index.getX(i));
        } else {
          for (let i = 0; i < wpa.count; i++) widx.push(i);
        }
        const wedge = new CANNON.Body({ mass: 0, material: mats.rail });
        wedge.addShape(new CANNON.Trimesh(wverts, widx));
        wedge.position.copy(
          slidePoint(d, wedgeMountS(baffleShift), WEDGE_HEIGHT / 2 - 0.006, 0),
        );
        wedge.quaternion.copy(q);
        world.addBody(wedge);
        bodies.push(wedge);
        g.dispose();
      } else if (p.mode === MODE_TWIN) {
        // 双闸门：两块升降闸板分别位于 A/B 腿槽入口（z = ±TWIN_Z）。
        // home 取抬起位置，驱动层按相位把 y 拉低实现"落下封堵"。
        for (const side of [1, -1]) {
          const g = new THREE.BoxGeometry(TWIN_W, TWIN_H, TWIN_T);
          g.translate(0, TWIN_H / 2, 0);
          const tpa = g.attributes.position as THREE.BufferAttribute;
          const tverts = Array.from(tpa.array as Float32Array);
          const tidx: number[] = [];
          if (g.index) {
            for (let i = 0; i < g.index.count; i++) tidx.push(g.index.getX(i));
          } else {
            for (let i = 0; i < tpa.count; i++) tidx.push(i);
          }
          const body = new CANNON.Body({
            mass: 0,
            type: CANNON.Body.KINEMATIC,
            material: mats.rail,
          });
          body.addShape(new CANNON.Trimesh(tverts, tidx));
          body.position.copy(slidePoint(d, twinMountS(0), TWIN_TRAVEL, side * TWIN_Z));
          body.quaternion.copy(q);
          world.addBody(body);
          bodies.push(body);
          kinematics.push({ body, home: body.position.clone(), dir: side });
          g.dispose();
        }
      } else if (p.mode === MODE_ELLIPSE) {
        // 椭圆分流器：与最优圆柱同横向尺寸（基准 14cm，可按 shapeScale 缩放），
        // 沿滑道方向拉长 1.9 倍成椭圆，迎流前缘更平缓、尾流更短。
        const R = ELLIPSE_R * shapeScale;
        const g = new THREE.CylinderGeometry(R, R, ELLIPSE_HEIGHT, 28);
        g.scale(ELLIPSE_LEN_SCALE, 1, 1);
        const epa = g.attributes.position as THREE.BufferAttribute;
        const everts = Array.from(epa.array as Float32Array);
        const eidx: number[] = [];
        if (g.index) {
          for (let i = 0; i < g.index.count; i++) eidx.push(g.index.getX(i));
        } else {
          for (let i = 0; i < epa.count; i++) eidx.push(i);
        }
        const ell = new CANNON.Body({ mass: 0, material: mats.rail });
        ell.addShape(new CANNON.Trimesh(everts, eidx));
        ell.position.copy(
          slidePoint(d, ellipseMountS(baffleShift), ELLIPSE_HEIGHT / 2 - 0.006, 0),
        );
        ell.quaternion.copy(q);
        world.addBody(ell);
        bodies.push(ell);
        g.dispose();
      } else if (p.mode === MODE_AIRFOIL || p.mode === MODE_FISH) {
        // 仿生流线型分流器：Shape 描出截面后沿法向挤出。
        // 水滴翼型：前缘半圆（凸向上游）+ 后缘收敛成尖尾；
        // 鱼嘴形：前缘劈尖 + 后部圆钝，作为"前圆后尖"的对照。
        const R = (p.mode === MODE_AIRFOIL ? AIRFOIL_R : FISH_R) * shapeScale;
        const L = p.mode === MODE_AIRFOIL ? AIRFOIL_L : FISH_L;
        const H = p.mode === MODE_AIRFOIL ? AIRFOIL_HEIGHT : FISH_HEIGHT;
        const shape = new THREE.Shape();
        if (p.mode === MODE_AIRFOIL) {
          const x0 = -L / 2;
          shape.moveTo(x0, R);
          shape.absarc(x0, 0, R, Math.PI / 2, -Math.PI / 2, false);
          shape.quadraticCurveTo(L * 0.1, -R * 0.55, L / 2, 0);
          shape.quadraticCurveTo(L * 0.1, R * 0.55, x0, R);
        } else {
          const x1 = L / 2 - R;
          shape.moveTo(-L / 2, 0);
          shape.quadraticCurveTo(0, -R * 0.95, x1, -R);
          shape.absarc(x1, 0, R, -Math.PI / 2, Math.PI / 2, false);
          shape.quadraticCurveTo(0, R * 0.95, -L / 2, 0);
        }
        const g = new THREE.ExtrudeGeometry(shape, {
          depth: H,
          bevelEnabled: false,
          curveSegments: 20,
        });
        // 挤出沿 +z，转到"截面在滑道平面、高度沿法向"：rotateX(-90°) 把 z→y、y→-z。
        g.rotateX(-Math.PI / 2);
        const fpa = g.attributes.position as THREE.BufferAttribute;
        const fverts = Array.from(fpa.array as Float32Array);
        const fidx: number[] = [];
        if (g.index) {
          for (let i = 0; i < g.index.count; i++) fidx.push(g.index.getX(i));
        } else {
          for (let i = 0; i < fpa.count; i++) fidx.push(i);
        }
        const fin = new CANNON.Body({ mass: 0, material: mats.rail });
        fin.addShape(new CANNON.Trimesh(fverts, fidx));
        const mount =
          p.mode === MODE_AIRFOIL ? airfoilMountS(baffleShift) : fishMountS(baffleShift);
        fin.position.copy(slidePoint(d, mount, -0.006, 0));
        fin.quaternion.copy(q);
        world.addBody(fin);
        bodies.push(fin);
        g.dispose();
      } else if (p.mode === MODE_TWINPOST) {
        // 双圆柱串联：上游小圆柱制造尾流缓冲区，下游大圆柱在分叉口做第二级稀释。
        // 两颗同轴（滑道中心线），尺寸按 POST1_RATIO 关联，调 baffleDiameter 时同步。
        const posts = [
          { r: (baffleDiameter * POST1_RATIO) / 2, s: post1MountS(baffleShift, postGap) },
          { r: baffleDiameter / 2, s: post2MountS(baffleShift) },
        ];
        for (const it of posts) {
          const g = new THREE.CylinderGeometry(it.r, it.r, BAFFLE_HEIGHT, 32);
          const ppa = g.attributes.position as THREE.BufferAttribute;
          const pverts = Array.from(ppa.array as Float32Array);
          const pidx: number[] = [];
          if (g.index) {
            for (let i = 0; i < g.index.count; i++) pidx.push(g.index.getX(i));
          } else {
            for (let i = 0; i < ppa.count; i++) pidx.push(i);
          }
          const body = new CANNON.Body({ mass: 0, material: mats.rail });
          body.addShape(new CANNON.Trimesh(pverts, pidx));
          body.position.copy(slidePoint(d, it.s, BAFFLE_HEIGHT / 2 - 0.006, 0));
          body.quaternion.copy(q);
          world.addBody(body);
          bodies.push(body);
          g.dispose();
        }
      } else if (p.mode === MODE_TILT) {
        // 斜置矩形：最优宽体矩形绕滑道法向旋转 tiltAngle，测试朝向影响。
        const g = new THREE.BoxGeometry(
          baffleDiameter,
          BAFFLE_HEIGHT,
          baffleDiameter * rectRatio,
        );
        g.rotateY((tiltAngle * Math.PI) / 180);
        const tpa = g.attributes.position as THREE.BufferAttribute;
        const tverts = Array.from(tpa.array as Float32Array);
        const tidx: number[] = [];
        if (g.index) {
          for (let i = 0; i < g.index.count; i++) tidx.push(g.index.getX(i));
        } else {
          for (let i = 0; i < tpa.count; i++) tidx.push(i);
        }
        const body = new CANNON.Body({ mass: 0, material: mats.rail });
        body.addShape(new CANNON.Trimesh(tverts, tidx));
        body.position.copy(
          slidePoint(d, baffleMountS(baffleShift), BAFFLE_HEIGHT / 2 - 0.006, 0),
        );
        body.quaternion.copy(q);
        world.addBody(body);
        bodies.push(body);
        g.dispose();
      } else if (p.mode === MODE_DUAL) {
        // 双矩形：两块窄矩形并排、中间留缝 structGap，料流被分成三股再合并进两条腿。
        const totalW = baffleDiameter * rectRatio;
        const w = Math.max(0.03, (totalW - structGap) / 2);
        for (const side of [1, -1]) {
          const g = new THREE.BoxGeometry(baffleDiameter, BAFFLE_HEIGHT, w);
          const dpa = g.attributes.position as THREE.BufferAttribute;
          const dverts = Array.from(dpa.array as Float32Array);
          const didx: number[] = [];
          if (g.index) {
            for (let i = 0; i < g.index.count; i++) didx.push(g.index.getX(i));
          } else {
            for (let i = 0; i < dpa.count; i++) didx.push(i);
          }
          const body = new CANNON.Body({ mass: 0, material: mats.rail });
          body.addShape(new CANNON.Trimesh(dverts, didx));
          body.position.copy(
            slidePoint(
              d,
              baffleMountS(baffleShift),
              BAFFLE_HEIGHT / 2 - 0.006,
              side * (structGap / 2 + w / 2),
            ),
          );
          body.quaternion.copy(q);
          world.addBody(body);
          bodies.push(body);
          g.dispose();
        }
      } else if (p.mode === MODE_VEE) {
        // V 形导流：两块斜板开口朝上游，先收拢再分开。顶点在安装位，两臂向下游张开。
        const th = (veeAngle * Math.PI) / 180;
        const L = baffleDiameter;
        for (const side of [1, -1]) {
          const g = new THREE.BoxGeometry(L, BAFFLE_HEIGHT, 0.06);
          g.rotateY(-side * th);
          g.translate(
            (L / 2) * Math.cos(th),
            BAFFLE_HEIGHT / 2 - 0.006,
            side * (L / 2) * Math.sin(th),
          );
          const vpa = g.attributes.position as THREE.BufferAttribute;
          const vverts = Array.from(vpa.array as Float32Array);
          const vidx: number[] = [];
          if (g.index) {
            for (let i = 0; i < g.index.count; i++) vidx.push(g.index.getX(i));
          } else {
            for (let i = 0; i < vpa.count; i++) vidx.push(i);
          }
          const body = new CANNON.Body({ mass: 0, material: mats.rail });
          body.addShape(new CANNON.Trimesh(vverts, vidx));
          body.position.copy(slidePoint(d, baffleMountS(baffleShift), 0, 0));
          body.quaternion.copy(q);
          world.addBody(body);
          bodies.push(body);
          g.dispose();
        }
      } else if (p.mode === MODE_COMB) {
        // 梳齿：polySides 个细齿（齿宽 3cm）横向排列在 rectRatio × baffleDiameter 宽度内，
        // 把料流"梳理"成多股再合并进两条腿（参考分流棒阵列专利）。
        const N = Math.max(2, Math.round(polySides));
        const span = baffleDiameter * rectRatio;
        const spacing = span / N;
        for (let i = 0; i < N; i++) {
          const z = (i - (N - 1) / 2) * spacing;
          const g = new THREE.BoxGeometry(baffleDiameter, BAFFLE_HEIGHT, 0.03);
          const cpa = g.attributes.position as THREE.BufferAttribute;
          const cverts = Array.from(cpa.array as Float32Array);
          const cidx: number[] = [];
          if (g.index) {
            for (let k = 0; k < g.index.count; k++) cidx.push(g.index.getX(k));
          } else {
            for (let k = 0; k < cpa.count; k++) cidx.push(k);
          }
          const body = new CANNON.Body({ mass: 0, material: mats.rail });
          body.addShape(new CANNON.Trimesh(cverts, cidx));
          body.position.copy(
            slidePoint(d, baffleMountS(baffleShift), BAFFLE_HEIGHT / 2 - 0.006, z),
          );
          body.quaternion.copy(q);
          world.addBody(body);
          bodies.push(body);
          g.dispose();
        }
      } else if (p.mode === MODE_POLY) {
        // 多边形柱：正 N 边形截面（六边形/八边形），外接圆直径 = baffleDiameter。
        const g = new THREE.CylinderGeometry(
          baffleDiameter / 2,
          baffleDiameter / 2,
          BAFFLE_HEIGHT,
          Math.max(3, Math.round(polySides)),
        );
        const ypa = g.attributes.position as THREE.BufferAttribute;
        const yverts = Array.from(ypa.array as Float32Array);
        const yidx: number[] = [];
        if (g.index) {
          for (let i = 0; i < g.index.count; i++) yidx.push(g.index.getX(i));
        } else {
          for (let i = 0; i < ypa.count; i++) yidx.push(i);
        }
        const body = new CANNON.Body({ mass: 0, material: mats.rail });
        body.addShape(new CANNON.Trimesh(yverts, yidx));
        body.position.copy(
          slidePoint(d, baffleMountS(baffleShift), BAFFLE_HEIGHT / 2 - 0.006, 0),
        );
        body.quaternion.copy(q);
        world.addBody(body);
        bodies.push(body);
        g.dispose();
      } else if (p.mode === MODE_SQUARE) {
        // 方形柱 / 宽体矩形：俯视矩形截面，纵向 = baffleDiameter，横向 = baffleDiameter × rectRatio。
        // rectRatio=1 为正方形；>1 为横向加宽的宽体矩形，高密度料流下横向铺开更有效。
        const g = new THREE.BoxGeometry(baffleDiameter, BAFFLE_HEIGHT, baffleDiameter * rectRatio);
        const spa = g.attributes.position as THREE.BufferAttribute;
        const sverts = Array.from(spa.array as Float32Array);
        const sidx: number[] = [];
        if (g.index) {
          for (let i = 0; i < g.index.count; i++) sidx.push(g.index.getX(i));
        } else {
          for (let i = 0; i < spa.count; i++) sidx.push(i);
        }
        const body = new CANNON.Body({ mass: 0, material: mats.rail });
        body.addShape(new CANNON.Trimesh(sverts, sidx));
        body.position.copy(
          slidePoint(d, baffleMountS(baffleShift), BAFFLE_HEIGHT / 2 - 0.006, 0),
        );
        body.quaternion.copy(q);
        world.addBody(body);
        bodies.push(body);
        g.dispose();
      } else if (p.mode === MODE_WIDEELLIPSE) {
        // 横向椭圆：圆柱沿滑道横向（z）拉长，横向覆盖面更宽。
        const g = new THREE.CylinderGeometry(
          baffleDiameter / 2,
          baffleDiameter / 2,
          BAFFLE_HEIGHT,
          28,
        );
        g.scale(1, 1, wideScale);
        const wpa2 = g.attributes.position as THREE.BufferAttribute;
        const wverts2 = Array.from(wpa2.array as Float32Array);
        const widx2: number[] = [];
        if (g.index) {
          for (let i = 0; i < g.index.count; i++) widx2.push(g.index.getX(i));
        } else {
          for (let i = 0; i < wpa2.count; i++) widx2.push(i);
        }
        const body = new CANNON.Body({ mass: 0, material: mats.rail });
        body.addShape(new CANNON.Trimesh(wverts2, widx2));
        body.position.copy(
          slidePoint(d, baffleMountS(baffleShift), BAFFLE_HEIGHT / 2 - 0.006, 0),
        );
        body.quaternion.copy(q);
        world.addBody(body);
        bodies.push(body);
        g.dispose();
      } else {
        // 凸轮模式：当前型线与厚度作为运动学 Trimesh，由 WalnutSim 设置摆动相位/角速度。
        // 曲线与厚度都可由界面编辑，渲染与碰撞共用同一份参数。
        const g = camGeometry(camThickness, camProfile);
        const pa = g.attributes.position as THREE.BufferAttribute;
        const verts = Array.from(pa.array as Float32Array);
        const idx: number[] = [];
        if (g.index) {
          for (let i = 0; i < g.index.count; i++) idx.push(g.index.getX(i));
        } else {
          for (let i = 0; i < pa.count; i++) idx.push(i);
        }
        const cam = new CANNON.Body({
          mass: 0,
          type: CANNON.Body.KINEMATIC,
          material: mats.rail,
        });
        cam.addShape(new CANNON.Trimesh(verts, idx));
        cam.position.copy(slidePoint(d, camMountS(T, camShift), 0.03, 0));
        cam.quaternion.copy(q);
        world.addBody(cam);
        bodies.push(cam);
        kinematics.push({ body: cam, home: cam.position.clone() });
        g.dispose();
      }
      break;
    }
  }
  return { bodies, kinematics };
}