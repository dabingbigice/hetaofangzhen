// 核桃仿真核心：设备运动、核桃生成、物理步进、队列/堵塞分析和出料收集。
import * as CANNON from "cannon-es";
import { makeWalnutBody, WALNUT_KINDS, type WalnutKind } from "./geometry";
import {
  BAFFLE_DIAMETER_DEFAULT,
  BAFFLE_DIAMETER_MAX,
  BAFFLE_DIAMETER_MIN,
  BAFFLE_SHIFT_DEFAULT,
  BAFFLE_SHIFT_MAX,
  BAFFLE_SHIFT_MIN,
  BELT_TOP,
  buildDevice,
  CAM_THICKNESS_DEFAULT,
  CAM_THICKNESS_MAX,
  CAM_THICKNESS_MIN,
  CAM_SHIFT_DEFAULT,
  CAM_SHIFT_MAX,
  CAM_SHIFT_MIN,
  DEFAULT_CAM_PROFILE,
  defaultLayout,
  DIM_FIELDS,
  GATE_LENGTH_DEFAULT,
  GATE_LENGTH_MAX,
  GATE_LENGTH_MIN,
  GATE_SPEED_DEFAULT,
  GATE_SPEED_MAX,
  GATE_SPEED_MIN,
  GATE_SWING_DEFAULT,
  GATE_SWING_MAX,
  GATE_SWING_MIN,
  GATE_THICK_DEFAULT,
  GATE_THICK_MAX,
  GATE_THICK_MIN,
  TWIN_TRAVEL,
  legEnds,
  MODE_AIRFOIL,
  MODE_CAM,
  MODE_ELLIPSE,
  MODE_FISH,
  MODE_GATE,
  MODE_PADDLE,
  MODE_POLY,
  MODE_TWIN,
  MODE_TWINPOST,
  MODE_SQUARE,
  MODE_WIDEELLIPSE,
  POST1_UPSTREAM,
  MODE_WEDGE,
  WIDE_LEN_SCALE,
  RAIL_INSET_DEFAULT,
  RAIL_INSET_MAX,
  RAIL_INSET_MIN,
  RAIL_OUTSET_DEFAULT,
  RAIL_OUTSET_MAX,
  RAIL_OUTSET_MIN,
  slideQuat,
  toLocal,
  type BuiltDevice,
  type DeviceState,
  type P2,
} from "./devices";
// 转出口供无头脚本与外部复用（滑道出口的世界坐标）。
export { legEnds };

// 同时在物理世界中的核桃上限，以及堵塞判断和振动频率常量。
export const MAX_WALNUTS = 260;
const JAM_QUEUE = 5;
const JAM_WINDOW = 3;
const VIB_FREQ = 10;
// 凸轮往复摆动的默认单边摆幅（度），界面可随时调整（30~180°）。
// 单向连续旋转时，上游接触面的表面速度恒指向 B 侧，会把核桃系统性推向 B；
// 来回摆动让该速度周期性反向，时间平均后侧推相互抵消。
export const CAM_SWING_DEG = 60;
// 振动幅度（盘底竖直速度幅值，m/s）的可选范围；默认 0.6。
export const VIB_AMP_MIN = 0.1;
export const VIB_AMP_MAX = 4.0;
// 紧密出料阈值（s）：同一通道相邻两个物料出料间隔小于此值时，判定为「紧密出料」，
// 两个物料都算失败物料。界面可随时调整。
export const TIGHT_THRESHOLD_DEFAULT = 0.2;
export const TIGHT_THRESHOLD_MIN = 0.05;
export const TIGHT_THRESHOLD_MAX = 0.5;
// 出料间隔随振动幅度线性缩短（系数 1.0 − 0.45×幅度），到此处饱和。
// 不设下限的话幅度超过 2.22 系数会变负，每步都生成核桃，瞬间灌满滑道。
const SPAWN_INTERVAL_FLOOR = 0.3;

// 三种核桃的生成权重，界面允许分别调整。
export interface WalnutConfig {
  mixHalf: number;
  mixQuarter: number;
  mixFragment: number;
}

// 可保存的完整配置：界面上所有可调参数。version 供以后结构变更时兼容旧存档。
export interface WalnutSimConfig {
  version: 1;
  mode: number;
  angle: number;
  camSpeed: number;
  camSwing: number;
  camThickness: number;
  camShift: number;
  camProfile: P2[];
  // 固定圆柱的直径（m）与沿斜面位移（m）。旧存档没有这两项时取默认值。
  baffleDiameter: number;
  baffleShift: number;
  // 摆动挡板：摆幅（度）、摆频（Hz）、长度/厚度/位移（m）。旧存档没有时取默认值。
  gateSwing: number;
  gateSpeed: number;
  gateLength: number;
  gateThick: number;
  gateShift: number;
  // 出料带护栏的内侧/外侧横向偏移（m）。旧存档没有这两项时取默认值。
  railInset: number;
  railOutset: number;
  // 紧密出料阈值（s）。旧存档没有时取默认值。
  tightThreshold: number;
  slide: Record<string, number>; // DIM_FIELDS 各项 + incline
  vibAmp: number;
  feedSpeed: number;
  outSpeed: number;
  mix: WalnutConfig;
}

// 配置存在浏览器本地存储；URL 带这些参数之一时不恢复存档，保证无头测试可复现。
export const CONFIG_STORAGE_KEY = "walnut-sim-config-v1";
const CONFIG_URL_KEYS = ["mode", "angle", "cam", "swing", "thick", "shift", "incline", "bdia", "bshift", "rinset", "routset", "tight"];

// 配置校验：数字字段必须有限并钳位到界面可选范围，结构损坏时返回错误文案。
// 钳位而不是拒绝，是为了旧存档或手改过的数值仍能尽量加载。
function sanitizeConfig(raw: unknown): WalnutSimConfig | string {
  if (!raw || typeof raw !== "object") return "配置格式不正确";
  const r = raw as Record<string, unknown>;
  const num = (v: unknown, lo: number, hi: number, name: string): number | string =>
    typeof v === "number" && Number.isFinite(v)
      ? Math.max(lo, Math.min(hi, v))
      : `配置项「${name}」不是有效数字`;
  const fields: Record<string, [number, number]> = {
    angle: [-10, 10],
    camSpeed: [0.2, 1.6],
    camSwing: [30, 180],
    camThickness: [CAM_THICKNESS_MIN, CAM_THICKNESS_MAX],
    camShift: [CAM_SHIFT_MIN, CAM_SHIFT_MAX],
    baffleDiameter: [BAFFLE_DIAMETER_MIN, BAFFLE_DIAMETER_MAX],
    baffleShift: [BAFFLE_SHIFT_MIN, BAFFLE_SHIFT_MAX],
    gateSwing: [GATE_SWING_MIN, GATE_SWING_MAX],
    gateSpeed: [GATE_SPEED_MIN, GATE_SPEED_MAX],
    gateLength: [GATE_LENGTH_MIN, GATE_LENGTH_MAX],
    gateThick: [GATE_THICK_MIN, GATE_THICK_MAX],
    gateShift: [CAM_SHIFT_MIN, CAM_SHIFT_MAX],
    railInset: [RAIL_INSET_MIN, RAIL_INSET_MAX],
    railOutset: [RAIL_OUTSET_MIN, RAIL_OUTSET_MAX],
    tightThreshold: [TIGHT_THRESHOLD_MIN, TIGHT_THRESHOLD_MAX],
    vibAmp: [VIB_AMP_MIN, VIB_AMP_MAX],
    feedSpeed: [0.5, 2.5],
    outSpeed: [0.1, 1.5],
  };
  // 后加的配置项：旧存档里没有，缺失时用默认值补上，而不是判为损坏。
  const fieldDefaults: Record<string, number> = {
    baffleDiameter: BAFFLE_DIAMETER_DEFAULT,
    baffleShift: BAFFLE_SHIFT_DEFAULT,
    gateSwing: GATE_SWING_DEFAULT,
    gateSpeed: GATE_SPEED_DEFAULT,
    gateLength: GATE_LENGTH_DEFAULT,
    gateThick: GATE_THICK_DEFAULT,
    gateShift: 0,
    railInset: RAIL_INSET_DEFAULT,
    railOutset: RAIL_OUTSET_DEFAULT,
    tightThreshold: TIGHT_THRESHOLD_DEFAULT,
  };
  const n: Record<string, number> = {};
  for (const [k, [lo, hi]] of Object.entries(fields)) {
    const v = num(r[k] ?? fieldDefaults[k], lo, hi, k);
    if (typeof v === "string") return v;
    n[k] = v;
  }
  if (!r.slide || typeof r.slide !== "object") return "配置项「滑道尺寸」缺失";
  const slide: Record<string, number> = {};
  const slideFields: Array<{ key: string; min: number; max: number }> = [
    ...DIM_FIELDS,
    { key: "incline", min: 10, max: 35 },
  ];
  for (const f of slideFields) {
    const v = num((r.slide as Record<string, unknown>)[f.key], f.min, f.max, f.key);
    if (typeof v === "string") return v;
    slide[f.key] = v;
  }
  if (!Array.isArray(r.camProfile) || r.camProfile.length < 3) {
    return "配置项「凸轮型线」至少需要 3 个控制点";
  }
  const camProfile: P2[] = [];
  for (const pt of r.camProfile) {
    if (!Array.isArray(pt) || pt.length < 2 || !Number.isFinite(pt[0]) || !Number.isFinite(pt[1])) {
      return "配置项「凸轮型线」含无效坐标";
    }
    if (Math.abs(pt[0]) > 0.2 || Math.abs(pt[1]) > 0.2) return "凸轮型线坐标超出 ±0.2 m";
    camProfile.push([pt[0], pt[1]]);
  }
  const rm = (r.mix ?? {}) as Record<string, unknown>;
  const mix = {} as WalnutConfig;
  for (const k of ["mixHalf", "mixQuarter", "mixFragment"] as const) {
    const v = num(rm[k] ?? (k === "mixHalf" ? 100 : 0), 0, 100, k);
    if (typeof v === "string") return v;
    mix[k] = v;
  }
  return {
    version: 1,
    mode:
      r.mode === MODE_PADDLE
        ? MODE_PADDLE
        : r.mode === MODE_GATE
          ? MODE_GATE
          : r.mode === MODE_WEDGE
            ? MODE_WEDGE
            : r.mode === MODE_TWIN
              ? MODE_TWIN
              : r.mode === MODE_ELLIPSE
                ? MODE_ELLIPSE
                : r.mode === MODE_AIRFOIL
                  ? MODE_AIRFOIL
                  : r.mode === MODE_FISH
                    ? MODE_FISH
                    : r.mode === MODE_TWINPOST
                      ? MODE_TWINPOST
                      : r.mode === MODE_SQUARE
                        ? MODE_SQUARE
                          : r.mode === MODE_WIDEELLIPSE
                            ? MODE_WIDEELLIPSE
                            : r.mode === MODE_POLY
                              ? MODE_POLY
                            : MODE_CAM,
    angle: n.angle,
    camSpeed: n.camSpeed,
    camSwing: n.camSwing,
    camThickness: n.camThickness,
    camShift: n.camShift,
    camProfile,
    baffleDiameter: n.baffleDiameter,
    baffleShift: n.baffleShift,
    gateSwing: n.gateSwing,
    gateSpeed: n.gateSpeed,
    gateLength: n.gateLength,
    gateThick: n.gateThick,
    gateShift: n.gateShift,
    railInset: n.railInset,
    railOutset: n.railOutset,
    tightThreshold: n.tightThreshold,
    slide,
    vibAmp: n.vibAmp,
    feedSpeed: n.feedSpeed,
    outSpeed: n.outSpeed,
    mix,
  };
}

// 曲线历史点：t 为时间，qa/qb 为 A/B 通道队列数量。
export interface WalnutHistoryPoint {
  t: number;
  qa: number;
  qb: number;
}

// 页面每 200ms 读取的核桃仿真统计快照。
export interface WalnutStats {
  running: boolean;
  time: number;
  spawned: number;
  collectedA: number;
  collectedB: number;
  lost: number;
  online: number;
  queueA: number;
  queueB: number;
  queueJ: number;
  beltCount: number;
  headway: number;
  jamCount: number;
  jamTime: number;
  jammed: boolean;
  throughputPerMin: number;
  splitA: number;
  kindsA: Record<WalnutKind, number>;
  kindsB: Record<WalnutKind, number>;
  rateA: number;
  rateB: number;
  // 紧密出料失败物料数（分通道）与判定阈值（s）。
  tightFailA: number;
  tightFailB: number;
  tightThreshold: number;
  // 出料失败率（%）：失败物料数 / 总出料数，保留 1 位小数。
  tightFailRate: number;
  history: WalnutHistoryPoint[];
}

// 在线核桃记录：id 用于集合去重，kind 决定统计分类，body 是 Cannon 刚体。
interface Walnut {
  id: number;
  kind: WalnutKind;
  body: CANNON.Body;
}

// 两条出料通道，A 对应 z<0，B 对应 z>0。
type Lane = "A" | "B";

// WalnutSim 是页面共享的物理世界，包含设备、核桃、计数器和统计数据。
export class WalnutSim {
  world = new CANNON.World({ gravity: new CANNON.Vec3(0, -9.82, 0) });
  devices: DeviceState[] = defaultLayout();
  walnuts: Walnut[] = [];
  running = true;
  time = 0;
  history: WalnutHistoryPoint[] = [];
  config: WalnutConfig = {
    mixHalf: 100,
    mixQuarter: 0,
    mixFragment: 0,
  };

  // 三种物理材质和已建设备缓存；设备参数变化时按 id 局部重建。
  private mats = {
    belt: new CANNON.Material("belt"),
    walnut: new CANNON.Material("walnut"),
    rail: new CANNON.Material("rail"),
  };
  private built = new Map<number, BuiltDevice>();
  private nextWalnutId = 1;
  private bowlTimer = 0.3;
  private spawned = 0;
  // 出料计数和时间窗口：用于吞吐量、分通道速率和 A 占比。
  private collected: Record<Lane, number> = { A: 0, B: 0 };
  private lost = 0;
  private collectedAt: number[] = [];
  private laneAt: Record<Lane, number[]> = { A: [], B: [] };
  private laneKinds: Record<Lane, Record<WalnutKind, number>> = {
    A: { half: 0, quarter: 0, fragment: 0 },
    B: { half: 0, quarter: 0, fragment: 0 },
  };
  private lastCollect: Record<Lane, number> = { A: 0, B: 0 };
  // 紧密出料失败统计：同一通道相邻两粒出料间隔 < 阈值时，两粒都记为失败物料。
  // tightFail 累计失败数；laneLastTime 记录该通道上一粒的出料时间（-1 表示还没有）；
  // lanePrevFailed 记录上一粒是否已因紧跟其后的一粒而被记为失败，避免重复计数。
  private tightFail: Record<Lane, number> = { A: 0, B: 0 };
  private laneLastTime: Record<Lane, number> = { A: -1, B: -1 };
  private lanePrevFailed: Record<Lane, boolean> = { A: false, B: false };
  // 队列与进入时间记录：entries 用于计算粒间距，entered 防止重复记录同一粒。
  private queue: Record<Lane, number> = { A: 0, B: 0 };
  private entries: Record<Lane, number[]> = { A: [], B: [] };
  private entered = new Set<number>();
  private queueJ = 0;
  private jamCount = 0;
  private jamTime = 0;
  private jammed = false;
  private histTimer = 0;
  camPhase = 0;
  // 摆幅（单边，度）、当前凸轮型线与厚度（m）；camVersion 递增时渲染层重建凸轮网格。
  // 型线和厚度都会改变挤出几何，必须同时重建 Cannon Trimesh 与 Three.js 网格。
  camSwingDeg = CAM_SWING_DEG;
  camProfile: P2[] = DEFAULT_CAM_PROFILE.map((p) => [...p] as P2);
  camThicknessM = CAM_THICKNESS_DEFAULT;
  // 凸轮沿斜面的纵向位移（m）：改变安装点，需重建滑道以更新运动学刚体的 home。
  camShiftM = CAM_SHIFT_DEFAULT;
  camVersion = 0;
  // 固定圆柱的直径（m）与沿斜面位移（m）：都会改变碰撞体位置或大小，修改后重建滑道；
  // baffleVersion 递增供渲染层参考。
  baffleDiameterM = BAFFLE_DIAMETER_DEFAULT;
  baffleShiftM = BAFFLE_SHIFT_DEFAULT;
  baffleVersion = 0;
  // 摆动挡板（道岔式）：当前摆角相位、单边摆幅（度）、摆频（Hz）、
  // 挡板长度/厚度（m）与沿斜面位移（m）。长度和厚度改变几何，需重建滑道。
  gatePhase = 0;
  gateSwingDeg = GATE_SWING_DEFAULT;
  gateSpeedHz = GATE_SPEED_DEFAULT;
  gateLengthM = GATE_LENGTH_DEFAULT;
  gateThickM = GATE_THICK_DEFAULT;
  gateShiftM = 0;
  gateVersion = 0;
  // 双圆柱串联的两颗间距（m）：第一颗在分叉前 gap 处，第二颗在分叉口。
  postGapM = POST1_UPSTREAM;
  // 椭圆/水滴/鱼嘴三种流线形状的横向尺寸缩放（1 = 基准 14cm）。
  shapeScaleM = 1;
  // 方形柱的横向/纵向比（1 = 正方形，>1 = 宽体矩形）。
  rectRatioM = 1;
  // 多边形柱的边数（默认六边形）。
  polySidesM = 6;
  // 横向椭圆的拉长比（横向直径 = 纵向直径 × 该值）。
  wideScaleM = WIDE_LEN_SCALE;
  // 出料带护栏的内侧/外侧横向偏移（m）：改变护栏碰撞体位置，需重建两条出料带。
  railInsetM = RAIL_INSET_DEFAULT;
  railOutsetM = RAIL_OUTSET_DEFAULT;
  // 紧密出料阈值（s）：同一通道相邻两粒出料间隔小于此值时判为失败物料。
  tightThresholdM = TIGHT_THRESHOLD_DEFAULT;

  constructor() {
    // 关闭休眠，保证振动盘和凸轮能持续推动接触核桃。
    this.world.allowSleep = false;
    // SAP 宽相 + 低迭代求解器：粒数多时避免 O(N²) 配对造成的卡顿
    this.world.broadphase = new CANNON.SAPBroadphase(this.world);
    (this.world.solver as CANNON.GSSolver).iterations = 6;
    this.world.defaultContactMaterial.friction = 0.1;
    this.world.defaultContactMaterial.restitution = 0;
    // 带面摩擦较大以带动核桃，导轨摩擦为零以保持滑道顺畅。
    this.world.addContactMaterial(
      new CANNON.ContactMaterial(this.mats.belt, this.mats.walnut, {
        friction: 0.5,
        restitution: 0,
      }),
    );
    this.world.addContactMaterial(
      new CANNON.ContactMaterial(this.mats.walnut, this.mats.walnut, {
        friction: 0.1,
        restitution: 0,
      }),
    );
    this.world.addContactMaterial(
      new CANNON.ContactMaterial(this.mats.rail, this.mats.walnut, {
        friction: 0,
        restitution: 0,
      }),
    );
    // URL 参数允许无头测试直接指定挡板角度、机构模式、摆动频率和倾角。
    const q = new URLSearchParams(location.search);
    const slide = this.slide();
    const urlAngle = Number(q.get("angle"));
    if (slide && Number.isFinite(urlAngle) && urlAngle !== 0) {
      slide.params.angle = Math.max(-10, Math.min(10, urlAngle));
    }
    if (slide && q.get("mode") === "paddle") slide.params.mode = MODE_PADDLE;
    if (slide && q.get("mode") === "gate") slide.params.mode = MODE_GATE;
    const urlCam = Number(q.get("cam"));
    if (slide && Number.isFinite(urlCam) && urlCam > 0) {
      slide.params.mode = MODE_CAM;
      slide.params.camSpeed = Math.max(0.2, Math.min(1.6, urlCam));
    }
    // URL 参数允许无头测试直接指定摆幅（度）。
    const urlSwing = Number(q.get("swing"));
    if (Number.isFinite(urlSwing) && urlSwing > 0) this.setCamSwing(urlSwing);
    // URL 参数指定凸轮厚度（m）。此时设备尚未构建，只写状态，等下方统一 rebuild。
    const urlThick = Number(q.get("thick"));
    if (Number.isFinite(urlThick) && urlThick > 0) {
      this.camThicknessM = Math.max(CAM_THICKNESS_MIN, Math.min(CAM_THICKNESS_MAX, urlThick));
      this.camVersion++;
    }
    // URL 参数指定凸轮沿斜面的纵向位移（m，正=下游）。设备尚未构建，只写状态。
    const urlShift = Number(q.get("shift"));
    if (Number.isFinite(urlShift) && urlShift !== 0) {
      this.camShiftM = Math.max(CAM_SHIFT_MIN, Math.min(CAM_SHIFT_MAX, urlShift));
    }
    // URL 参数指定固定圆柱的直径 bdia（m）与沿斜面位移 bshift（m）。设备尚未构建，只写状态。
    const urlBDia = Number(q.get("bdia"));
    if (Number.isFinite(urlBDia) && urlBDia > 0) {
      this.baffleDiameterM = Math.max(BAFFLE_DIAMETER_MIN, Math.min(BAFFLE_DIAMETER_MAX, urlBDia));
    }
    const urlBShift = Number(q.get("bshift"));
    if (Number.isFinite(urlBShift) && urlBShift !== 0) {
      this.baffleShiftM = Math.max(BAFFLE_SHIFT_MIN, Math.min(BAFFLE_SHIFT_MAX, urlBShift));
    }
    // URL 参数指定出料带护栏的内侧 rinset / 外侧 routset 横向偏移（m）。设备尚未构建，只写状态。
    const urlRailInset = Number(q.get("rinset"));
    if (Number.isFinite(urlRailInset) && urlRailInset !== 0) {
      this.railInsetM = Math.max(RAIL_INSET_MIN, Math.min(RAIL_INSET_MAX, urlRailInset));
    }
    const urlRailOutset = Number(q.get("routset"));
    if (Number.isFinite(urlRailOutset) && urlRailOutset !== 0) {
      this.railOutsetM = Math.max(RAIL_OUTSET_MIN, Math.min(RAIL_OUTSET_MAX, urlRailOutset));
    }
    // URL 参数指定紧密出料阈值 tight（s）。
    const urlTight = Number(q.get("tight"));
    if (Number.isFinite(urlTight) && urlTight > 0) {
      this.tightThresholdM = Math.max(TIGHT_THRESHOLD_MIN, Math.min(TIGHT_THRESHOLD_MAX, urlTight));
    }
    const urlIncline = Number(q.get("incline"));
    if (slide && Number.isFinite(urlIncline) && urlIncline !== 0) {
      slide.params.incline = Math.max(10, Math.min(35, urlIncline));
      this.reflow();
    }
    // URL 没有指定任何参数时，恢复上次保存的配置；URL 参数优先，保证无头测试可复现。
    const saved = CONFIG_URL_KEYS.some((k) => q.has(k)) ? null : this.readSavedConfig();
    if (saved) this.applyConfig(saved, true);
    // 统一按当前滑道参数重排出料带位置与护栏倾角（幂等），再构建全部设备刚体。
    this.reflow();
    for (const d of this.devices) this.rebuild(d.id);
  }

  setConfig(patch: Partial<WalnutConfig>) {
    Object.assign(this.config, patch);
  }

  // 返回当前滑道设备，所有滑道参数修改都通过它定位。
  private slide(): DeviceState | undefined {
    return this.devices.find((v) => v.type === "slide");
  }

  // 挡板角度限制在 -10°~10°，修改后重建挡板碰撞体。
  setAngle(deg: number) {
    const d = this.slide();
    if (!d) return;
    d.params.angle = Math.max(-10, Math.min(10, deg));
    this.rebuild(d.id);
  }

  angle(): number {
    return this.slide()?.params.angle ?? 0;
  }

  // 切换凸轮/圆柱模式后重建滑道，因为两种机构碰撞体不同。
  setMode(mode: number) {
    const d = this.slide();
    if (!d) return;
    d.params.mode =
      mode === MODE_PADDLE
        ? MODE_PADDLE
        : mode === MODE_GATE
          ? MODE_GATE
          : mode === MODE_WEDGE
            ? MODE_WEDGE
            : mode === MODE_TWIN
              ? MODE_TWIN
              : mode === MODE_ELLIPSE
                ? MODE_ELLIPSE
                : mode === MODE_AIRFOIL
                  ? MODE_AIRFOIL
                  : mode === MODE_FISH
                    ? MODE_FISH
                    : mode === MODE_TWINPOST
                      ? MODE_TWINPOST
                      : mode === MODE_SQUARE
                        ? MODE_SQUARE
                        : mode === MODE_WIDEELLIPSE
                          ? MODE_WIDEELLIPSE
                          : mode === MODE_POLY
                            ? MODE_POLY
                          : MODE_CAM;
    this.rebuild(d.id);
  }

  mode(): number {
    return this.slide()?.params.mode ?? MODE_CAM;
  }

  // 摆动频率（Hz，每秒完整往复次数），上限与默认值 1.6 保持一致。
  setCamSpeed(v: number) {
    const d = this.slide();
    if (!d) return;
    d.params.camSpeed = Math.max(0.2, Math.min(1.6, v));
  }

  camSpeed(): number {
    return this.slide()?.params.camSpeed ?? 1.6;
  }

  // 摆动单边幅度（度），30~180°；只改运动学相位，不需要重建碰撞体。
  setCamSwing(v: number) {
    this.camSwingDeg = Math.max(30, Math.min(180, v));
  }

  camSwing(): number {
    return this.camSwingDeg;
  }

  // 凸轮厚度（沿滑道法向挤出，m）：限制在 0.01~0.15 m。
  // 厚度改变了挤出几何，因此与型线一样需要重建碰撞体并递增版本号；
  // 几何以安装面为中心对称挤出，改厚度不会挪动凸轮位置。
  setCamThickness(v: number) {
    this.camThicknessM = Math.max(CAM_THICKNESS_MIN, Math.min(CAM_THICKNESS_MAX, v));
    this.camVersion++;
    this.rebuild(3);
  }

  camThickness(): number {
    return this.camThicknessM;
  }

  // 凸轮沿斜面的纵向位移（m），限制在 -0.2~0.2 m：正值向下游（分叉方向），负值向上游。
  // 安装点由 slidePoint 按倾角换算，所以凸轮始终贴着斜面移动，高度随斜面自然下降。
  // 位移改变的是运动学刚体的安装位（home），因此需要重建滑道碰撞体。
  setCamShift(v: number) {
    this.camShiftM = Math.max(CAM_SHIFT_MIN, Math.min(CAM_SHIFT_MAX, v));
    this.rebuild(3);
  }

  camShift(): number {
    return this.camShiftM;
  }

  // 固定圆柱直径（m），限制在界面可选范围；改变大小需重建滑道碰撞体。
  setBaffleDiameter(v: number) {
    this.baffleDiameterM = Math.max(BAFFLE_DIAMETER_MIN, Math.min(BAFFLE_DIAMETER_MAX, v));
    this.baffleVersion++;
    this.rebuild(3);
  }

  baffleDiameter(): number {
    return this.baffleDiameterM;
  }

  // 固定圆柱沿斜面的纵向位移（m，正=下游）；改变安装点需重建滑道碰撞体。
  setBaffleShift(v: number) {
    this.baffleShiftM = Math.max(BAFFLE_SHIFT_MIN, Math.min(BAFFLE_SHIFT_MAX, v));
    this.baffleVersion++;
    this.rebuild(3);
  }

  baffleShift(): number {
    return this.baffleShiftM;
  }

  // 摆动挡板：摆幅只改运动学相位，不重建；长度/厚度改变几何，需重建滑道。
  setGateSwing(v: number) {
    this.gateSwingDeg = Math.max(GATE_SWING_MIN, Math.min(GATE_SWING_MAX, v));
  }

  gateSwing(): number {
    return this.gateSwingDeg;
  }

  setGateSpeed(v: number) {
    this.gateSpeedHz = Math.max(GATE_SPEED_MIN, Math.min(GATE_SPEED_MAX, v));
  }

  gateSpeed(): number {
    return this.gateSpeedHz;
  }

  setGateLength(v: number) {
    this.gateLengthM = Math.max(GATE_LENGTH_MIN, Math.min(GATE_LENGTH_MAX, v));
    this.gateVersion++;
    this.rebuild(3);
  }

  gateLength(): number {
    return this.gateLengthM;
  }

  setGateThick(v: number) {
    this.gateThickM = Math.max(GATE_THICK_MIN, Math.min(GATE_THICK_MAX, v));
    this.gateVersion++;
    this.rebuild(3);
  }

  gateThick(): number {
    return this.gateThickM;
  }

  setGateShift(v: number) {
    this.gateShiftM = Math.max(CAM_SHIFT_MIN, Math.min(CAM_SHIFT_MAX, v));
    this.gateVersion++;
    this.rebuild(3);
  }

  gateShift(): number {
    return this.gateShiftM;
  }

  // 双圆柱串联间距（m）：改变第一颗位置，需重建滑道。
  setPostGap(v: number) {
    this.postGapM = Math.max(0.04, Math.min(0.2, v));
    this.rebuild(3);
  }

  postGap(): number {
    return this.postGapM;
  }

  // 椭圆/水滴/鱼嘴的横向尺寸缩放（1 = 基准），改变几何需重建滑道。
  setShapeScale(v: number) {
    this.shapeScaleM = Math.max(0.6, Math.min(1.4, v));
    this.rebuild(3);
  }

  shapeScale(): number {
    return this.shapeScaleM;
  }

  // 方形柱横向/纵向比（宽体矩形）。
  setRectRatio(v: number) {
    this.rectRatioM = Math.max(0.6, Math.min(2.5, v));
    this.rebuild(3);
  }

  rectRatio(): number {
    return this.rectRatioM;
  }

  // 多边形柱边数。
  setPolySides(v: number) {
    this.polySidesM = Math.max(3, Math.min(12, Math.round(v)));
    this.rebuild(3);
  }

  polySides(): number {
    return this.polySidesM;
  }

  // 横向椭圆拉长比。
  setWideScale(v: number) {
    this.wideScaleM = Math.max(1.1, Math.min(3, v));
    this.rebuild(3);
  }

  wideScale(): number {
    return this.wideScaleM;
  }

  // 出料带护栏内侧横向偏移（m，正值向两条带之间移动）；改变护栏碰撞体位置，需重建两条出料带。
  setRailInset(v: number) {
    this.railInsetM = Math.max(RAIL_INSET_MIN, Math.min(RAIL_INSET_MAX, v));
    for (const d of this.devices) {
      if (d.type === "belt" && d.params.obs) this.rebuild(d.id);
    }
  }

  railInset(): number {
    return this.railInsetM;
  }

  // 出料带护栏外侧横向偏移（m，正值向远离带面方向移动）；同内侧，重建两条出料带。
  setRailOutset(v: number) {
    this.railOutsetM = Math.max(RAIL_OUTSET_MIN, Math.min(RAIL_OUTSET_MAX, v));
    for (const d of this.devices) {
      if (d.type === "belt" && d.params.obs) this.rebuild(d.id);
    }
  }

  railOutset(): number {
    return this.railOutsetM;
  }

  // 出料带的实际带面半宽：随内外护栏偏移同步调整（带面边缘始终贴着两侧护栏内表面）。
  // 上料带（feed=1）没有护栏偏移，返回原宽。
  private beltHalfWidth(d: DeviceState): number {
    if (!d.params.obs) return d.params.width / 2;
    return (d.params.width + this.railInsetM + this.railOutsetM) / 2;
  }

  // 紧密出料阈值（s）：小于此间隔的相邻两粒判为失败物料，只改状态不重建设备。
  setTightThreshold(v: number) {
    this.tightThresholdM = Math.max(TIGHT_THRESHOLD_MIN, Math.min(TIGHT_THRESHOLD_MAX, v));
  }

  tightThreshold(): number {
    return this.tightThresholdM;
  }

  // 替换凸轮型线：校验后重建滑道碰撞体，并递增版本号让渲染层同步刷新。
  // 渲染和 Cannon Trimesh 都从 camProfile 取点，二者永远一致。
  setCamProfile(points: P2[]): string | null {
    if (points.length < 3) return "至少需要 3 个控制点";
    for (const [x, z] of points) {
      if (!Number.isFinite(x) || !Number.isFinite(z)) return "控制点坐标必须是数字";
      if (Math.abs(x) > 0.2 || Math.abs(z) > 0.2) return "坐标请限制在 ±0.2 m 内";
    }
    this.camProfile = points.map(([x, z]) => [x, z] as P2);
    this.camVersion++;
    this.rebuild(3);
    return null; // null 表示成功
  }

  // 供界面文本框显示当前型线。
  camProfileText(): string {
    return this.camProfile.map(([x, z]) => `${x.toFixed(4)}, ${z.toFixed(4)}`).join("\n");
  }

  resetCamProfile(): string | null {
    return this.setCamProfile(DEFAULT_CAM_PROFILE);
  }

  // 倾角修改会同时改变滑道和两条出料带的高度/位置。
  setIncline(deg: number) {
    const d = this.slide();
    if (!d) return;
    d.params.incline = Math.max(10, Math.min(35, deg));
    this.reflow();
    this.rebuild(d.id);
    for (const id of [4, 5]) this.rebuild(id);
  }

  // 滑道手动编辑：改尺寸后整板重建，并重新对齐两条通道带入口
  setSlideParams(patch: Record<string, number>) {
    const d = this.slide();
    if (!d) return;
    Object.assign(d.params, patch);
    this.reflow();
    this.rebuild(d.id);
    for (const id of [4, 5]) this.rebuild(id);
  }

  slideParams(): Record<string, number> {
    return this.slide()?.params ?? {};
  }

  incline(): number {
    return this.slide()?.params.incline ?? 25;
  }

  // 滑道倾角变化后重新对齐两条通道带，保持腿末端与带入口共面无缝
  // 根据腿出口重新摆放 obs=1 的两条通道带，避免倾角变化后接口错位。
  private reflow() {
    const s = this.slide();
    if (!s) return;
    const ends = legEnds(s);
    for (const d of this.devices) {
      if (d.type !== "belt" || !d.params.obs) continue;
      const e = ends[d.z < 0 ? 0 : 1];
      d.x = e.x + 0.7 * Math.cos(e.yaw);
      d.z = e.z - 0.7 * Math.sin(e.yaw);
      d.yaw = e.yaw;
      d.params.baseY = e.y - BELT_TOP;
      // 护边上游端按滑道倾角斜切：出料带构建护栏时从这里取倾角，贴合腿外壁端面。
      d.params.railIncline = s.params.incline;
    }
  }

  // 只修改 feed=1 的上料带速度。
  setFeedSpeed(v: number) {
    for (const d of this.devices) {
      if (d.type === "belt" && d.params.feed) d.params.speed = v;
    }
  }

  feedSpeed(): number {
    return this.devices.find((d) => d.type === "belt" && d.params.feed)?.params.speed ?? 1.2;
  }

  // 只修改 obs=1 的两条出料带速度，两条带共用同一速度值。
  setOutSpeed(v: number) {
    for (const d of this.devices) {
      if (d.type === "belt" && d.params.obs) d.params.speed = v;
    }
  }

  outSpeed(): number {
    return this.devices.find((d) => d.type === "belt" && d.params.obs)?.params.speed ?? 0.4;
  }

  // 振动幅度限制在 VIB_AMP_MIN~VIB_AMP_MAX m/s，写入振动盘参数。
  setVibAmp(v: number) {
    const d = this.devices.find((v) => v.type === "bowl");
    if (d) d.params.vibAmp = Math.max(VIB_AMP_MIN, Math.min(VIB_AMP_MAX, v));
  }

  vibAmp(): number {
    return this.devices.find((v) => v.type === "bowl")?.params.vibAmp ?? 0.6;
  }

  // 重置布局会销毁并恢复全部设备，然后清空核桃和统计数据。
  resetLayout() {
    for (const d of this.devices) this.teardown(d.id);
    this.camSwingDeg = CAM_SWING_DEG;
    this.camProfile = DEFAULT_CAM_PROFILE.map((p) => [...p] as P2);
    this.camThicknessM = CAM_THICKNESS_DEFAULT;
    this.camShiftM = CAM_SHIFT_DEFAULT;
    this.camVersion++;
    this.baffleDiameterM = BAFFLE_DIAMETER_DEFAULT;
    this.baffleShiftM = BAFFLE_SHIFT_DEFAULT;
    this.baffleVersion++;
    this.railInsetM = RAIL_INSET_DEFAULT;
    this.railOutsetM = RAIL_OUTSET_DEFAULT;
    this.devices = defaultLayout();
    for (const d of this.devices) this.rebuild(d.id);
    this.reset();
  }

  // 导出当前全部可调参数，作为可保存的配置。
  exportConfig(): WalnutSimConfig {
    const p = this.slide()?.params ?? {};
    const slide: Record<string, number> = {};
    for (const f of DIM_FIELDS) slide[f.key] = Number(p[f.key]);
    slide.incline = this.incline();
    return {
      version: 1,
      mode: this.mode(),
      angle: this.angle(),
      camSpeed: this.camSpeed(),
      camSwing: this.camSwingDeg,
      camThickness: this.camThicknessM,
      camShift: this.camShiftM,
      camProfile: this.camProfile.map((pt) => [pt[0], pt[1]] as P2),
      baffleDiameter: this.baffleDiameterM,
      baffleShift: this.baffleShiftM,
      gateSwing: this.gateSwingDeg,
      gateSpeed: this.gateSpeedHz,
      gateLength: this.gateLengthM,
      gateThick: this.gateThickM,
      gateShift: this.gateShiftM,
      railInset: this.railInsetM,
      railOutset: this.railOutsetM,
      tightThreshold: this.tightThresholdM,
      slide,
      vibAmp: this.vibAmp(),
      feedSpeed: this.feedSpeed(),
      outSpeed: this.outSpeed(),
      mix: { ...this.config },
    };
  }

  // 把配置写回仿真：先恢复出厂设备布局再写入参数，避免旧的出料带位置残留。
  // deferRebuild=true 时只写状态不建刚体，供构造函数在统一 rebuild 之前调用。
  applyConfig(raw: unknown, deferRebuild = false): string | null {
    const c = sanitizeConfig(raw);
    if (typeof c === "string") return c;
    for (const d of this.devices) this.teardown(d.id);
    this.devices = defaultLayout();
    this.camSwingDeg = c.camSwing;
    this.camProfile = c.camProfile.map((p) => [p[0], p[1]] as P2);
    this.camThicknessM = c.camThickness;
    this.camShiftM = c.camShift;
    this.camVersion++;
    this.baffleDiameterM = c.baffleDiameter;
    this.baffleShiftM = c.baffleShift;
    this.baffleVersion++;
    this.gateSwingDeg = c.gateSwing;
    this.gateSpeedHz = c.gateSpeed;
    this.gateLengthM = c.gateLength;
    this.gateThickM = c.gateThick;
    this.gateShiftM = c.gateShift;
    this.gateVersion++;
    this.railInsetM = c.railInset;
    this.railOutsetM = c.railOutset;
    this.tightThresholdM = c.tightThreshold;
    this.config = { ...c.mix };
    const slide = this.slide();
    if (slide) {
      Object.assign(slide.params, c.slide, { mode: c.mode, angle: c.angle, camSpeed: c.camSpeed });
    }
    for (const d of this.devices) {
      if (d.type === "bowl") d.params.vibAmp = c.vibAmp;
      if (d.type === "belt" && d.params.feed) d.params.speed = c.feedSpeed;
      if (d.type === "belt" && d.params.obs) d.params.speed = c.outSpeed;
    }
    this.reflow();
    if (!deferRebuild) {
      for (const d of this.devices) this.rebuild(d.id);
      this.reset();
    }
    return null; // null 表示成功
  }

  // 浏览器本地存储；无头环境或隐私模式禁止存储时返回 null。
  private storage(): Storage | null {
    try {
      return typeof localStorage !== "undefined" ? localStorage : null;
    } catch {
      return null;
    }
  }

  // 保存到本地存储，下次打开页面自动还原；返回 null 表示成功。
  saveConfig(): string | null {
    const st = this.storage();
    if (!st) return "当前环境不支持本地存储，无法保存";
    try {
      st.setItem(CONFIG_STORAGE_KEY, JSON.stringify(this.exportConfig()));
      return null;
    } catch {
      return "保存失败：浏览器本地存储不可写";
    }
  }

  hasSavedConfig(): boolean {
    const st = this.storage();
    if (!st) return false;
    try {
      return st.getItem(CONFIG_STORAGE_KEY) !== null;
    } catch {
      return false;
    }
  }

  // 清除存档后，下次打开恢复默认配置。
  clearSavedConfig() {
    try {
      this.storage()?.removeItem(CONFIG_STORAGE_KEY);
    } catch {
      // 清除失败不影响当前运行
    }
  }

  // 读取存档；内容损坏或不是合法 JSON 时返回 null，按默认配置启动。
  private readSavedConfig(): unknown | null {
    const st = this.storage();
    if (!st) return null;
    try {
      const text = st.getItem(CONFIG_STORAGE_KEY);
      return text ? JSON.parse(text) : null;
    } catch {
      return null;
    }
  }

  // 重置只清理核桃、计数、历史和各种计时器，不改变设备布局。
  reset() {
    for (const w of this.walnuts) this.world.removeBody(w.body);
    this.walnuts = [];
    this.time = 0;
    this.spawned = 0;
    this.collected = { A: 0, B: 0 };
    this.lost = 0;
    this.collectedAt = [];
    this.laneAt = { A: [], B: [] };
    this.laneKinds = {
      A: { half: 0, quarter: 0, fragment: 0 },
      B: { half: 0, quarter: 0, fragment: 0 },
    };
    this.lastCollect = { A: 0, B: 0 };
    this.tightFail = { A: 0, B: 0 };
    this.laneLastTime = { A: -1, B: -1 };
    this.lanePrevFailed = { A: false, B: false };
    this.queue = { A: 0, B: 0 };
    this.entries = { A: [], B: [] };
    this.entered.clear();
    this.queueJ = 0;
    this.jamCount = 0;
    this.jamTime = 0;
    this.jammed = false;
    this.histTimer = 0;
    this.camPhase = 0;
    this.history = [];
    this.bowlTimer = 0.3;
  }

  // 固定步长主循环：设置设备运动 -> 子步物理 -> 锁回运动学位置 -> 分析收集。
  step(dt: number) {
    if (!this.running) return;
    this.time += dt;

    for (const d of this.devices) {
      const built = this.built.get(d.id);
      if (!built) continue;
      if (d.type === "belt") {
        // 带面速度按设备 yaw 旋转到世界方向。
        const v = d.params.speed;
        for (const k of built.kinematics) {
          k.body.velocity.set(Math.cos(d.yaw) * v, 0, -Math.sin(d.yaw) * v);
        }
      }
      if (d.type === "slide" && d.params.mode === MODE_CAM) {
        // 凸轮做 ±camSwingDeg 的正弦往复摆动，替代原来的单向连续旋转。
        // 相位 phase = A·sin(ωt)，角速度取解析导数 A·ω·cos(ωt)；
        // 姿态在子步后按同一相位锁回，保证运动学刚体的姿态与角速度严格一致，
        // 换向处自然减速到零再反向，没有速度突变，也不会额外增加控制逻辑。
        const t = (d.params.incline * Math.PI) / 180;
        const A = (this.camSwingDeg * Math.PI) / 180;
        const omega = 2 * Math.PI * d.params.camSpeed;
        this.camPhase = A * Math.sin(omega * this.time);
        const wd = A * omega * Math.cos(omega * this.time);
        for (const k of built.kinematics) {
          const w = wd * (k.dir ?? 1);
          k.body.angularVelocity.set(Math.sin(t) * w, Math.cos(t) * w, 0);
        }
      }
      if (d.type === "slide" && d.params.mode === MODE_GATE) {
        // 摆动挡板：用 tanh 整形的方波，让挡板在 A/B 两侧各停留约半周期、
        // 换向时快速扫过，而不是正弦那样持续扫动（后者会把途径的料整片推走）。
        // 相位 = A·tanh(k·sin(ωt))，角速度取解析导数。
        const t = (d.params.incline * Math.PI) / 180;
        const A = (this.gateSwingDeg * Math.PI) / 180;
        const omega = 2 * Math.PI * this.gateSpeedHz;
        const k = 4;
        const sh = Math.tanh(k * Math.sin(omega * this.time));
        this.gatePhase = A * sh;
        const wd = A * k * omega * Math.cos(omega * this.time) * (1 - sh * sh);
        for (const kk of built.kinematics) {
          kk.body.angularVelocity.set(Math.sin(t) * wd, Math.cos(t) * wd, 0);
        }
      }
      if (d.type === "slide" && d.params.mode === MODE_TWIN) {
        // 双闸门交替：两块闸板相位差 180°。tanh 方波让开/关各停留半周期，
        // 抬起时放行、落下时封堵，强制料流在 A/B 之间交替。
        // 闸板沿滑道法向升降，位移由 home 与行程算出，速度取位移的解析导数。
        const wdt = (d.params.incline * Math.PI) / 180;
        const omega = 2 * Math.PI * this.gateSpeedHz;
        const k = 4;
        const sh = Math.tanh(k * Math.sin(omega * this.time));
        const dsh = k * omega * Math.cos(omega * this.time) * (1 - sh * sh);
        for (const kk of built.kinematics) {
          const sgn = kk.dir ?? 1;
          const up = (1 + sgn * sh) / 2; // 1=抬起放行，0=落到底封堵
          const dy = -TWIN_TRAVEL * (1 - up);
          // 沿滑道法向偏移：局部 y 对应世界 (sin(t), cos(t))
          kk.body.position.set(
            kk.home.x + dy * Math.sin(wdt),
            kk.home.y + dy * Math.cos(wdt),
            kk.home.z,
          );
          const vdy = (TWIN_TRAVEL * sgn * dsh) / 2;
          kk.body.velocity.set(vdy * Math.sin(wdt), vdy * Math.cos(wdt), 0);
        }
      }
      if (d.type === "bowl") {
        // 盘底按 10Hz 正弦上下振动，同时按随机间隔生成核桃。
        const vy = d.params.vibAmp * Math.sin(2 * Math.PI * VIB_FREQ * this.time);
        for (const k of built.kinematics) k.body.velocity.set(0, vy, 0);
        this.bowlTimer -= dt;
        if (this.bowlTimer <= 0 && this.walnuts.length < MAX_WALNUTS) {
          this.spawn(d);
          // 出料间隔加抖动，避免与凸轮周期锁相导致分料偏侧；
          // 大幅度时间隔系数在 SPAWN_INTERVAL_FLOOR 饱和，上料速度不再无限增大。
          this.bowlTimer =
            Math.max(SPAWN_INTERVAL_FLOOR, 1.0 - 0.45 * d.params.vibAmp) *
            (0.4 + 1.2 * Math.random());
        }
      }
    }

    // 子步防隧穿：单步位移须小于滑道壁厚(1.6cm)
    // 每个渲染步再拆成 4 个物理子步，降低高速核桃穿过薄壁的风险。
    for (let i = 0; i < 4; i++) this.world.step(dt / 4);
    for (const d of this.devices) {
      const built = this.built.get(d.id);
      if (!built) continue;
      // 运动学刚体只负责输出速度/角速度，位置和凸轮姿态每步显式锁回。
      // 双闸门的 y 位置由驱动按相位设置，不能锁回 home，只锁回朝向。
      if (d.type === "slide" && d.params.mode === MODE_TWIN) {
        for (const k of built.kinematics) k.body.quaternion.copy(slideQuat(d));
      } else {
        for (const k of built.kinematics) k.body.position.copy(k.home);
      }
      if (d.type === "slide" && d.params.mode === MODE_CAM) {
        for (const k of built.kinematics) {
          const ya = new CANNON.Quaternion();
          ya.setFromAxisAngle(
            new CANNON.Vec3(0, 1, 0),
            this.camPhase * (k.dir ?? 1),
          );
          k.body.quaternion.copy(slideQuat(d).mult(ya));
        }
      }
      if (d.type === "slide" && d.params.mode === MODE_GATE) {
        for (const k of built.kinematics) {
          const ya = new CANNON.Quaternion();
          ya.setFromAxisAngle(new CANNON.Vec3(0, 1, 0), this.gatePhase);
          k.body.quaternion.copy(slideQuat(d).mult(ya));
        }
      }
    }

    // 带面拖曳：把落在带面上的核桃质心水平速度收敛到带速。
    // 球体碰撞体建立纯滚动后，摩擦只锁定接触点速度（质心速度+自转=带速），
    // 质心会长期保持落带时的速度，快慢核桃在带上互相追尾；此约束模拟真实
    // 带面上物料被拖到与带同速的输送行为，飞行、滑道和凸轮碰撞不受影响。
    const drag = 1 - Math.exp(-8 * dt);
    for (const d of this.devices) {
      if (d.type !== "belt") continue;
      const bvx = Math.cos(d.yaw) * d.params.speed;
      const bvz = -Math.sin(d.yaw) * d.params.speed;
      const top = (d.params.baseY ?? 0) + BELT_TOP;
      for (const w of this.walnuts) {
        if (w.body.position.y < top - 0.1 || w.body.position.y > top + 0.15) continue;
        const [lx, lz] = toLocal(d, w.body.position.x, w.body.position.z);
        if (Math.abs(lx) > d.params.length / 2 || Math.abs(lz) > this.beltHalfWidth(d) + 0.03) {
          continue;
        }
        w.body.velocity.x += (bvx - w.body.velocity.x) * drag;
        w.body.velocity.z += (bvz - w.body.velocity.z) * drag;
      }
    }

    // 先统计队列和堵塞，再收集到达带末端的核桃并清理掉落物。
    this.analyze(dt);
    this.collectEnd();
    this.removeFallen();

    // 每 0.5s 采样一次 A/B 队列，最多保留 240 个点。
    this.histTimer -= dt;
    if (this.histTimer <= 0) {
      this.history.push({ t: this.time, qa: this.queue.A, qb: this.queue.B });
      if (this.history.length > 240) this.history.shift();
      this.histTimer = 0.5;
    }
    // 所有速率都基于最近 30 秒窗口，窗口数量乘 2 换算为每分钟。
    const cutoff = this.time - 30;
    while (this.collectedAt.length && this.collectedAt[0] < cutoff) {
      this.collectedAt.shift();
    }
    for (const lane of ["A", "B"] as Lane[]) {
      while (this.laneAt[lane].length && this.laneAt[lane][0] < cutoff) {
        this.laneAt[lane].shift();
      }
    }
  }

  // 生成页面统计：计算平均粒间距、带上核桃数和最近 30 秒吞吐量。
  snapshot(): WalnutStats {
    const total = this.collected.A + this.collected.B;
    const hws: number[] = [];
    for (const lane of ["A", "B"] as Lane[]) {
      const e = this.entries[lane];
      if (e.length < 2) continue;
      let sum = 0;
      for (let i = 1; i < e.length; i++) sum += e[i] - e[i - 1];
      hws.push(sum / (e.length - 1));
    }
    const headway = hws.length ? hws.reduce((a, b) => a + b, 0) / hws.length : 0;
    let beltCount = 0;
    for (const d of this.devices) {
      if (d.type !== "belt" || !d.params.obs) continue;
      const top = (d.params.baseY ?? 0) + BELT_TOP;
      for (const w of this.walnuts) {
        if (w.body.position.y < top - 0.1) continue;
        const [lx, lz] = toLocal(d, w.body.position.x, w.body.position.z);
        if (Math.abs(lx) <= d.params.length / 2 && Math.abs(lz) <= this.beltHalfWidth(d) + 0.03) {
          beltCount++;
        }
      }
    }
    return {
      running: this.running,
      time: this.time,
      spawned: this.spawned,
      collectedA: this.collected.A,
      collectedB: this.collected.B,
      lost: this.lost,
      online: this.walnuts.length,
      queueA: this.queue.A,
      queueB: this.queue.B,
      queueJ: this.queueJ,
      beltCount,
      headway: Math.round(headway * 100) / 100,
      jamCount: this.jamCount,
      jamTime: this.jamTime,
      jammed: this.jammed,
      throughputPerMin: this.collectedAt.length * 2,
      splitA: total ? Math.round((this.collected.A / total) * 100) : 50,
      kindsA: { ...this.laneKinds.A },
      kindsB: { ...this.laneKinds.B },
      rateA: this.laneAt.A.length * 2,
      rateB: this.laneAt.B.length * 2,
      tightFailA: this.tightFail.A,
      tightFailB: this.tightFail.B,
      tightThreshold: this.tightThresholdM,
      tightFailRate: total
        ? Math.round(((this.tightFail.A + this.tightFail.B) / total) * 1000) / 10
        : 0,
      history: this.history,
    };
  }

  // 局部重建：先销毁该设备旧刚体，再按最新参数创建新刚体。
  private rebuild(id: number) {
    this.teardown(id);
    const d = this.devices.find((v) => v.id === id);
    if (!d) return;
    this.built.set(
      id,
      buildDevice(
        d,
        this.world,
        this.mats,
        this.camProfile,
        this.camThicknessM,
        this.camShiftM,
        this.baffleDiameterM,
        this.baffleShiftM,
        this.railInsetM,
        this.railOutsetM,
        this.gateLengthM,
        this.gateThickM,
        this.gateShiftM,
        this.postGapM,
        this.shapeScaleM,
        this.rectRatioM,
        this.polySidesM,
        this.wideScaleM,
      ),
    );
  }

  // 从缓存取出设备刚体并从 Cannon 世界移除，防止参数重建时残留碰撞体。
  private teardown(id: number) {
    const built = this.built.get(id);
    if (!built) return;
    for (const b of built.bodies) this.world.removeBody(b);
    this.built.delete(id);
  }

  // 按配比做加权随机；总权重为 0 时回退到半仁。
  private pickKind(): WalnutKind {
    const { mixHalf, mixQuarter, mixFragment } = this.config;
    const total = mixHalf + mixQuarter + mixFragment;
    if (total <= 0) return "half";
    let r = Math.random() * total;
    for (const kind of WALNUT_KINDS) {
      const w =
        kind === "half" ? mixHalf : kind === "quarter" ? mixQuarter : mixFragment;
      r -= w;
      if (r <= 0) return kind;
    }
    return "fragment";
  }

  // 在振动盘出口上方生成核桃，给少量随机姿态和向带面方向的初速度。
  private spawn(d: DeviceState) {
    const kind = this.pickKind();
    const body = makeWalnutBody(kind, this.mats.walnut);
    body.position.set(d.x + 0.32, 0.42, d.z + (Math.random() - 0.5) * 0.02);
    body.quaternion.setFromEuler(
      (Math.random() - 0.5) * 0.2,
      (Math.random() - 0.5) * 0.3,
      (Math.random() - 0.5) * 0.2,
    );
    body.velocity.set(0.4, 0, 0);
    this.world.addBody(body);
    this.walnuts.push({ id: this.nextWalnutId++, kind, body });
    this.spawned++;
  }

  // 分析滑道/通道队列、记录首次进入时间，并用“停止出料且队列堆积”判断堵塞。
  private analyze(dt: number) {
    const queue: Record<Lane, number> = { A: 0, B: 0 };
    let queueJ = 0;
    for (const d of this.devices) {
      if (d.type === "slide") {
        // 世界坐标反变换到滑道局部，统计位于主槽内的核桃数量。
        const t = (d.params.incline * Math.PI) / 180;
        const c = Math.cos(t);
        const sn = Math.sin(t);
        for (const w of this.walnuts) {
          const dx = w.body.position.x - d.x;
          const dy = w.body.position.y - BELT_TOP;
          const s = dx * c - dy * sn;
          const ly = dx * sn + dy * c;
          if (s > -0.3 && s < d.params.trunk && ly > -0.02 && ly < 0.12) queueJ++;
        }
      }
      if (d.type !== "belt") continue;
      const p = d.params;
      if (!p.obs) continue;
      // 只分析两条出料带；入口附近核桃计入队列，首次进入时记录时间。
      const top = (p.baseY ?? 0) + BELT_TOP;
      const lane: Lane = d.z < 0 ? "A" : "B";
      for (const w of this.walnuts) {
        if (w.body.position.y < top - 0.1) continue;
        const [lx, lz] = toLocal(d, w.body.position.x, w.body.position.z);
        if (Math.abs(lz) > this.beltHalfWidth(d) + 0.03) continue;
        if (lx < -p.length / 2 + 0.3) queue[lane]++;
        if (!this.entered.has(w.id) && lx > -p.length / 2 + 0.1 && lx < p.length / 2) {
          this.entered.add(w.id);
          this.entries[lane].push(this.time);
          if (this.entries[lane].length > 12) this.entries[lane].shift();
        }
      }
    }
    this.queue = queue;
    this.queueJ = queueJ;
    // 至少运行 5s 后，超过 3s 无出料且队列堆积才判定堵塞，避免启动阶段误报。
    let jammedNow = false;
    const lastAny = Math.max(this.lastCollect.A, this.lastCollect.B);
    const starved = this.time - lastAny > JAM_WINDOW && this.time > 5;
    if (starved && (queue.A + queue.B >= JAM_QUEUE || queueJ >= 10)) {
      jammedNow = true;
    }
    if (jammedNow && !this.jammed) this.jamCount++;
    if (jammedNow) this.jamTime += dt;
    this.jammed = jammedNow;
  }

  // 到达出料带末端的核桃从物理世界移除，并计入对应通道和种类。
  private collectEnd() {
    for (const d of this.devices) {
      if (d.type !== "belt" || !d.params.obs) continue;
      const top = (d.params.baseY ?? 0) + BELT_TOP;
      const taken = this.walnuts.filter((w) => {
        if (w.body.position.y < top - 0.1) return false;
        const [lx, lz] = toLocal(d, w.body.position.x, w.body.position.z);
        return (
          lx > d.params.length / 2 - 0.05 &&
          Math.abs(lz) <= this.beltHalfWidth(d) + 0.03
        );
      });
      for (const w of taken) {
        const lane: Lane = d.z < 0 ? "A" : "B";
        this.world.removeBody(w.body);
        this.collected[lane]++;
        this.collectedAt.push(this.time);
        this.laneAt[lane].push(this.time);
        this.laneKinds[lane][w.kind]++;
        this.lastCollect[lane] = this.time;
        // 紧密出料判定：同一通道相邻两粒出料间隔 < 阈值时，两粒都算失败物料。
        // 当前粒紧跟上一粒 → 当前粒失败；上一粒若尚未被记为失败，也追溯记为失败。
        const lastT = this.laneLastTime[lane];
        if (lastT >= 0 && this.time - lastT < this.tightThresholdM) {
          this.tightFail[lane]++;
          if (!this.lanePrevFailed[lane]) {
            this.tightFail[lane]++;
            this.lanePrevFailed[lane] = true;
          }
        } else {
          this.lanePrevFailed[lane] = false;
        }
        this.laneLastTime[lane] = this.time;
      }
      if (taken.length) {
        const ids = new Set(taken.map((w) => w.id));
        this.walnuts = this.walnuts.filter((w) => !ids.has(w.id));
      }
    }
  }

  // 掉出设备的核桃视为丢失，按 id 批量清理并累计 lost。
  private removeFallen() {
    const fallen = this.walnuts.filter((w) => w.body.position.y < -0.7);
    if (!fallen.length) return;
    for (const w of fallen) this.world.removeBody(w.body);
    const ids = new Set(fallen.map((w) => w.id));
    this.walnuts = this.walnuts.filter((w) => !ids.has(w.id));
    this.lost += fallen.length;
  }
}