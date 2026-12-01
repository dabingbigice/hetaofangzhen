// 核桃上料页面：组合三维场景、设备参数、配比和双通道统计。
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import {
  TIGHT_THRESHOLD_MAX,
  TIGHT_THRESHOLD_MIN,
  VIB_AMP_MAX,
  VIB_AMP_MIN,
  WalnutSim,
  type WalnutStats,
} from "./WalnutSim";
import { WalnutScene } from "./WalnutScene";
import { KIND_LABEL, WALNUT_KINDS } from "./geometry";
import {
  BAFFLE_DIAMETER_MAX,
  BAFFLE_DIAMETER_MIN,
  BAFFLE_SHIFT_MAX,
  BAFFLE_SHIFT_MIN,
  CAM_THICKNESS_MAX,
  CAM_THICKNESS_MIN,
  CAM_SHIFT_MAX,
  CAM_SHIFT_MIN,
  circularCamProfile,
  DEFAULT_CAM_PROFILE,
  DIM_FIELDS,
  GATE_LENGTH_MAX,
  GATE_LENGTH_MIN,
  GATE_SPEED_MAX,
  GATE_SPEED_MIN,
  GATE_SWING_MAX,
  GATE_SWING_MIN,
  GATE_THICK_MAX,
  GATE_THICK_MIN,
  mirrorCamProfile,
  MODE_AIRFOIL,
  MODE_CAM,
  MODE_ELLIPSE,
  MODE_FISH,
  MODE_GATE,
  MODE_TWINPOST,
  MODE_SQUARE,
  MODE_WIDEELLIPSE,
  MODE_COMB,
  MODE_DUAL,
  MODE_POLY,
  MODE_PADDLE,
  MODE_TILT,
  MODE_VEE,
  MODE_WEDGE,
  parseCamProfile,
  RAIL_INSET_MAX,
  RAIL_INSET_MIN,
  RAIL_OUTSET_MAX,
  RAIL_OUTSET_MIN,
  symmetricCamProfile,
  type P2,
} from "./devices";

// 双通道出料统计：分别显示 A/B 数量、仁种类、速率和总占比。
function DischargeStats({ stats }: { stats: WalnutStats }) {
  const lanes = [
    { lane: "A", color: "#4da3ff", total: stats.collectedA, kinds: stats.kindsA, rate: stats.rateA, fail: stats.tightFailA },
    { lane: "B", color: "#ffb454", total: stats.collectedB, kinds: stats.kindsB, rate: stats.rateB, fail: stats.tightFailB },
  ];
  // 无出料时按 50% 显示，避免除零和空条误导。
  const sum = stats.collectedA + stats.collectedB;
  return (
    <div className="discharge">
      <div className="discharge-head">双通道出料统计</div>
      <div className="discharge-cols">
        {lanes.map((l) => (
          <div className="discharge-card" key={l.lane}>
            <div className="discharge-lane">
              <i style={{ background: l.color }} />
              {l.lane} 通道
            </div>
            <div className="discharge-value">
              {l.total}
              <span> 个</span>
            </div>
            {WALNUT_KINDS.map((k) => (
              <div className="discharge-kind" key={k}>
                <span>{KIND_LABEL[k]}</span>
                <b>{l.kinds[k]}</b>
              </div>
            ))}
            <div className="discharge-kind">
              <span>出料速率</span>
              <b>{l.rate} /min</b>
            </div>
            <div className="discharge-kind">
              <span>紧密出料失败</span>
              <b style={{ color: l.fail ? "#e5484d" : undefined }}>
                {l.fail}
                {l.total ? `（${((l.fail / l.total) * 100).toFixed(1)}%）` : ""}
              </b>
            </div>
          </div>
        ))}
      </div>
      <div className="discharge-bar">
        <div
          style={{
            width: `${sum ? (stats.collectedA / sum) * 100 : 50}%`,
            background: "#4da3ff",
          }}
        />
        <div style={{ flex: 1, background: "#ffb454" }} />
      </div>
      <div className="discharge-total">合计 {sum} 个 · A 占 {stats.splitA}%</div>
    </div>
  );
}

// A/B 通道队列曲线，横轴为时间、纵轴为队列中核桃数量。
function QueueChart({ stats }: { stats: WalnutStats }) {
  const history = stats.history;
  const W = 248;
  const H = 70;
  if (history.length < 2) return <div className="chart-empty">采集数据中…</div>;
  const t0 = history[0].t;
  const span = Math.max(history[history.length - 1].t - t0, 1);
  const maxV = Math.max(8, ...history.map((h) => Math.max(h.qa, h.qb)));
  const line = (key: "qa" | "qb") =>
    history
      .map((h) => {
        const x = ((h.t - t0) / span) * W;
        const y = H - (h[key] / maxV) * (H - 6);
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(" ");
  return (
    <div className="chart">
      <svg width={W} height={H}>
        <polyline points={line("qa")} fill="none" stroke="#4da3ff" strokeWidth={1.5} />
        <polyline points={line("qb")} fill="none" stroke="#ffb454" strokeWidth={1.5} />
      </svg>
      <div className="chart-legend">
        <span><i style={{ background: "#4da3ff" }} />A 通道队列</span>
        <span><i style={{ background: "#ffb454" }} />B 通道队列</span>
        <span className="chart-max">峰值 {maxV}</span>
      </div>
    </div>
  );
}

// 可拖动浮层：按住标题条移动面板，位置限制在视口内，窗口缩放时自动钳回。
function useDrag(initial: { x: number; y: number }, width: number) {
  const [pos, setPos] = useState(initial);
  const drag = useRef<{ dx: number; dy: number } | null>(null);

  useEffect(() => {
    const clamp = () =>
      setPos((p) => ({
        x: Math.min(Math.max(4, p.x), Math.max(4, window.innerWidth - width - 8)),
        y: Math.min(Math.max(4, p.y), Math.max(4, window.innerHeight - 48)),
      }));
    window.addEventListener("resize", clamp);
    return () => window.removeEventListener("resize", clamp);
  }, [width]);

  const handlers = {
    onPointerDown: (e: ReactPointerEvent) => {
      drag.current = { dx: e.clientX - pos.x, dy: e.clientY - pos.y };
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    },
    onPointerMove: (e: ReactPointerEvent) => {
      if (!drag.current) return;
      setPos({
        x: Math.max(4, Math.min(window.innerWidth - width - 8, e.clientX - drag.current.dx)),
        y: Math.max(4, Math.min(window.innerHeight - 48, e.clientY - drag.current.dy)),
      });
    },
    onPointerUp: () => {
      drag.current = null;
    },
  };
  return { pos, handlers };
}

export function WalnutApp() {
  // 页面只创建一个仿真对象，三维场景和所有控件共享同一物理世界。
  const [sim] = useState(() => new WalnutSim());
  // 暴露给无头测试脚本，后台标签页 rAF 被节流时可同步驱动物理步。
  (window as unknown as { __walnut?: typeof sim }).__walnut = sim;
  const [stats, setStats] = useState<WalnutStats>(() => sim.snapshot());
  const [vib, setVib] = useState(sim.vibAmp());
  const [mode, setMode] = useState(sim.mode());
  const [camSpeed, setCamSpeed] = useState(sim.camSpeed());
  const [incline, setIncline] = useState(sim.incline());
  const [speed, setSpeed] = useState(sim.feedSpeed());
  const [outSpeed, setOutSpeedState] = useState(sim.outSpeed());
  // 配比初值从仿真读取：启动时若还原了存档，这里才会显示存档里的配比。
  const [mix, setMix] = useState(() => ({
    half: sim.config.mixHalf,
    quarter: sim.config.mixQuarter,
    fragment: sim.config.mixFragment,
  }));
  const [dims, setDims] = useState<Record<string, number>>(() => ({ ...sim.slideParams() }));
  const [camSwing, setCamSwingState] = useState(sim.camSwing());
  const [camThick, setCamThickState] = useState(sim.camThickness());
  const [camShift, setCamShiftState] = useState(sim.camShift());
  const [baffleDia, setBaffleDia] = useState(sim.baffleDiameter());
  const [baffleShift, setBaffleShift] = useState(sim.baffleShift());
  // 摆动挡板：摆幅、摆频、长度、厚度、位移。
  const [gateSwingV, setGateSwingV] = useState(sim.gateSwing());
  const [gateSpeedV, setGateSpeedV] = useState(sim.gateSpeed());
  const [gateLen, setGateLen] = useState(sim.gateLength());
  const [gateThickV, setGateThickV] = useState(sim.gateThick());
  const [gateShiftV, setGateShiftV] = useState(sim.gateShift());
  const [railInset, setRailInset] = useState(sim.railInset());
  const [railOutset, setRailOutset] = useState(sim.railOutset());
  const [tightThreshold, setTightThreshold] = useState(sim.tightThreshold());
  const [camText, setCamText] = useState(() => sim.camProfileText());
  const [camMsg, setCamMsg] = useState("");
  const [camErr, setCamErr] = useState(false);
  // 配置存档状态：是否已有存档，以及保存/清除后的提示。
  const [cfgSaved, setCfgSaved] = useState(() => sim.hasSavedConfig());
  const [cfgMsg, setCfgMsg] = useState(() => (sim.hasSavedConfig() ? "已载入上次保存的配置" : ""));
  const [cfgErr, setCfgErr] = useState(false);
  // 两个浮层的折叠状态与拖动位置：默认左贴边、右贴边，可自由拖动。
  const [leftCollapsed, setLeftCollapsed] = useState(false);
  const [rightCollapsed, setRightCollapsed] = useState(false);
  const leftDrag = useDrag({ x: 12, y: 12 }, 372);
  const rightDrag = useDrag(
    { x: typeof window !== "undefined" ? Math.max(12, window.innerWidth - 448) : 12, y: 12 },
    436,
  );

  // 统一从仿真读取最新快照，供所有参数控件和统计面板刷新。
  const refresh = () => setStats(sim.snapshot());

  // 把所有参数控件从仿真重新读一遍，重置布局等整体性操作后使用。
  const syncAll = () => {
    setVib(sim.vibAmp());
    setMode(sim.mode());
    setCamSpeed(sim.camSpeed());
    setIncline(sim.incline());
    setSpeed(sim.feedSpeed());
    setOutSpeedState(sim.outSpeed());
    setMix({
      half: sim.config.mixHalf,
      quarter: sim.config.mixQuarter,
      fragment: sim.config.mixFragment,
    });
    setDims({ ...sim.slideParams() });
    setCamSwingState(sim.camSwing());
    setCamThickState(sim.camThickness());
    setCamShiftState(sim.camShift());
    setBaffleDia(sim.baffleDiameter());
    setBaffleShift(sim.baffleShift());
    setGateSwingV(sim.gateSwing());
    setGateSpeedV(sim.gateSpeed());
    setGateLen(sim.gateLength());
    setGateThickV(sim.gateThick());
    setGateShiftV(sim.gateShift());
    setRailInset(sim.railInset());
    setRailOutset(sim.railOutset());
    setTightThreshold(sim.tightThreshold());
    setCamText(sim.camProfileText());
  };

  // 应用型线并同步文本框、提示和三维几何（refresh 触发 React 重渲染）。
  const applyProfile = (points: P2[], label: string) => {
    const err = sim.setCamProfile(points);
    if (err) {
      setCamErr(true);
      setCamMsg(err);
      return;
    }
    setCamErr(false);
    setCamMsg(`已应用${label}：${points.length} 个控制点`);
    setCamText(sim.camProfileText());
    refresh();
  };

  // 统计每 200ms 刷新；卸载页面时清理定时器。
  useEffect(() => {
    const id = setInterval(refresh, 200);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sim]);

  // 状态优先级：暂停 > 堵塞 > 正常。
  const status = !stats.running
    ? { label: "已暂停", cls: "idle" }
    : stats.jammed
      ? { label: "检测到堵塞", cls: "blocked" }
      : { label: "运行正常", cls: "ok" };

  // 汇总指标统一格式化为“名称, 数值”后交给网格渲染。
  const items: Array<[string, string]> = [
    ["仿真时间", `${stats.time.toFixed(1)} s`],
    ["吞吐量", `${stats.throughputPerMin} 个/min`],
    ["A 通道占比", `${stats.splitA}%`],
    ["堵塞次数", `${stats.jamCount}`],
    ["收集 A / B", `${stats.collectedA} / ${stats.collectedB}`],
    ["堵塞时长", `${stats.jamTime.toFixed(1)} s`],
    ["队列 A / B", `${stats.queueA} / ${stats.queueB}`],
    ["上游队列", `${stats.queueJ}`],
    ["通道带粒数", `${stats.beltCount}`],
    ["粒间距", `${stats.headway} s`],
    ["掉落丢失", `${stats.lost}`],
    // 紧密出料失败：失败物料总数 + 失败率（失败数/总出料数）。
    ["出料失败", `${stats.tightFailA + stats.tightFailB}（${stats.tightFailRate.toFixed(1)}%）`],
  ];

  // 配比 state 的键映射到仿真配置字段。
  const mixKey = { half: "mixHalf", quarter: "mixQuarter", fragment: "mixFragment" } as const;

  return (
    <div className="app">
      {/* 左侧：参数控制浮层，按住顶部标题条可拖动，可折叠。 */}
      <aside
        className={`panel panel-left${leftCollapsed ? " collapsed" : ""}`}
        style={{ left: leftDrag.pos.x, top: leftDrag.pos.y }}
      >
        <div className="panel-handle" {...leftDrag.handlers}>
          <span className="handle-title">核桃双通道分料仿真</span>
          <button
            className="collapse"
            onClick={() => setLeftCollapsed((v) => !v)}
            title={leftCollapsed ? "展开" : "收起"}
          >
            {leftCollapsed ? "+" : "−"}
          </button>
          <span className="grip">⠿</span>
        </div>

        <div className="card">
        <div className="device-editor">
          {/* 分料机构切换：凸轮往复摆动，固定圆柱模式可调直径和安装位。 */}
          <div className="mode-row">
            <span className="slider-label">分料机构</span>
            <button
              className={`btn${mode === MODE_CAM ? " primary" : ""}`}
              onClick={() => {
                sim.setMode(MODE_CAM);
                setMode(MODE_CAM);
                refresh();
              }}
            >
              摆动凸轮
            </button>
            <button
              className={`btn${mode === MODE_PADDLE ? " primary" : ""}`}
              onClick={() => {
                sim.setMode(MODE_PADDLE);
                setMode(MODE_PADDLE);
                refresh();
              }}
            >
              固定圆柱
            </button>
            <button
              className={`btn${mode === MODE_GATE ? " primary" : ""}`}
              onClick={() => {
                sim.setMode(MODE_GATE);
                setMode(MODE_GATE);
                refresh();
              }}
            >
              摆动挡板
            </button>
            <button
              className={`btn${mode === MODE_WEDGE ? " primary" : ""}`}
              onClick={() => {
                sim.setMode(MODE_WEDGE);
                setMode(MODE_WEDGE);
                refresh();
              }}
            >
              菱形分流器
            </button>
            <button
              className={`btn${mode === MODE_ELLIPSE ? " primary" : ""}`}
              onClick={() => {
                sim.setMode(MODE_ELLIPSE);
                setMode(MODE_ELLIPSE);
                refresh();
              }}
            >
              椭圆分流器
            </button>
            <button
              className={`btn${mode === MODE_AIRFOIL ? " primary" : ""}`}
              onClick={() => {
                sim.setMode(MODE_AIRFOIL);
                setMode(MODE_AIRFOIL);
                refresh();
              }}
            >
              水滴翼型
            </button>
            <button
              className={`btn${mode === MODE_FISH ? " primary" : ""}`}
              onClick={() => {
                sim.setMode(MODE_FISH);
                setMode(MODE_FISH);
                refresh();
              }}
            >
              鱼嘴形
            </button>
            <button
              className={`btn${mode === MODE_TWINPOST ? " primary" : ""}`}
              onClick={() => {
                sim.setMode(MODE_TWINPOST);
                setMode(MODE_TWINPOST);
                refresh();
              }}
            >
              双圆柱
            </button>
            <button
              className={`btn${mode === MODE_SQUARE ? " primary" : ""}`}
              onClick={() => {
                sim.setMode(MODE_SQUARE);
                setMode(MODE_SQUARE);
                refresh();
              }}
            >
              方形柱
            </button>
            <button
              className={`btn${mode === MODE_WIDEELLIPSE ? " primary" : ""}`}
              onClick={() => {
                sim.setMode(MODE_WIDEELLIPSE);
                setMode(MODE_WIDEELLIPSE);
                refresh();
              }}
            >
              横向椭圆
            </button>
            <button
              className={`btn${mode === MODE_POLY ? " primary" : ""}`}
              onClick={() => {
                sim.setMode(MODE_POLY);
                setMode(MODE_POLY);
                refresh();
              }}
            >
              多边形
            </button>
            <button
              className={`btn${mode === MODE_TILT ? " primary" : ""}`}
              onClick={() => { sim.setMode(MODE_TILT); setMode(MODE_TILT); refresh(); }}
            >
              斜置矩形
            </button>
            <button
              className={`btn${mode === MODE_DUAL ? " primary" : ""}`}
              onClick={() => { sim.setMode(MODE_DUAL); setMode(MODE_DUAL); refresh(); }}
            >
              双矩形
            </button>
            <button
              className={`btn${mode === MODE_VEE ? " primary" : ""}`}
              onClick={() => { sim.setMode(MODE_VEE); setMode(MODE_VEE); refresh(); }}
            >
              V形导流
            </button>
            <button
              className={`btn${mode === MODE_COMB ? " primary" : ""}`}
              onClick={() => { sim.setMode(MODE_COMB); setMode(MODE_COMB); refresh(); }}
            >
              梳齿
            </button>
          </div>
          {mode === MODE_CAM ? (
            <>
              <label className="slider">
                <span className="slider-label">
                  凸轮摆动 <b>{camSpeed.toFixed(2)}</b> Hz
                </span>
                <input
                  type="range"
                  min={0.2}
                  max={1.6}
                  step={0.05}
                  value={camSpeed}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    sim.setCamSpeed(v);
                    setCamSpeed(v);
                    refresh();
                  }}
                />
              </label>
              {/* 摆幅即时生效，只改运动学相位，不需要重建碰撞体。 */}
              <label className="slider">
                <span className="slider-label">
                  凸轮摆幅 <b>±{camSwing}</b> °（总行程 {camSwing * 2}°）
                </span>
                <input
                  type="range"
                  min={30}
                  max={180}
                  step={5}
                  value={camSwing}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    sim.setCamSwing(v);
                    setCamSwingState(v);
                    refresh();
                  }}
                />
              </label>
              {/* 厚度沿滑道法向挤出：改动会同步重建渲染网格与 Cannon 碰撞体。 */}
              <label className="slider">
                <span className="slider-label">
                  凸轮厚度 <b>{(camThick * 100).toFixed(1)}</b> cm（法向高度）
                </span>
                <input
                  type="range"
                  min={CAM_THICKNESS_MIN}
                  max={CAM_THICKNESS_MAX}
                  step={0.005}
                  value={camThick}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    sim.setCamThickness(v);
                    setCamThickState(sim.camThickness());
                    refresh();
                  }}
                />
              </label>
              {/* 凸轮沿斜面纵向移动：0 为默认安装位，正值向下游（箭头方向）、负值向上游。 */}
              <label className="slider">
                <span className="slider-label">
                  凸轮沿斜面位移{" "}
                  <b>
                    {camShift > 0 ? "+" : ""}
                    {(camShift * 100).toFixed(0)}
                  </b>{" "}
                  cm（+ 下游 / − 上游）
                </span>
                <input
                  type="range"
                  min={CAM_SHIFT_MIN}
                  max={CAM_SHIFT_MAX}
                  step={0.005}
                  value={camShift}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    sim.setCamShift(v);
                    setCamShiftState(sim.camShift());
                    refresh();
                  }}
                />
              </label>
              {/* 凸轮型线编辑：折叠收起，避免撑高左栏；同一份控制点同时驱动渲染与碰撞体。 */}
              <details className="cam-fold">
                <summary>凸轮型线（高级，当前 {sim.camProfile.length} 点）</summary>
              <div className="cam-editor">
                <textarea
                  className="cam-text"
                  rows={6}
                  spellCheck={false}
                  value={camText}
                  onChange={(e) => setCamText(e.target.value)}
                />
                <div className="cam-btns">
                  <button
                    className="btn primary"
                    onClick={() => {
                      const r = parseCamProfile(camText);
                      if (typeof r === "string") {
                        setCamErr(true);
                        setCamMsg(r);
                        return;
                      }
                      applyProfile(r, "自定义曲线");
                    }}
                  >
                    应用曲线
                  </button>
                  <button className="btn" onClick={() => applyProfile(DEFAULT_CAM_PROFILE, "CAD 原型")}>
                    CAD 原型
                  </button>
                  <button
                    className="btn"
                    onClick={() => applyProfile(mirrorCamProfile(sim.camProfile), "左右镜像")}
                  >
                    左右镜像
                  </button>
                  <button
                    className="btn"
                    onClick={() => applyProfile(symmetricCamProfile(sim.camProfile), "左右对称")}
                  >
                    左右对称
                  </button>
                  <button className="btn" onClick={() => applyProfile(circularCamProfile(), "圆形")}>
                    圆形
                  </button>
                </div>
                <div className={`cam-msg${camErr ? " err" : ""}`}>{camMsg}</div>
              </div>
              </details>
            </>
          ) : mode === MODE_GATE ? (
            // 摆动挡板（道岔式）：一端铰接在滑道中心线，另一端横跨滑道左右摆动，
            // 交替放行 A/B。长度/厚度改变几何需重建，摆幅/摆频只改运动学。
            <div className="param-grid">
              <label className="slider">
                <span className="slider-label">
                  挡板长度 <b>{Math.round(gateLen * 100)}</b> cm
                </span>
                <input
                  type="range"
                  min={GATE_LENGTH_MIN}
                  max={GATE_LENGTH_MAX}
                  step={0.005}
                  value={gateLen}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    sim.setGateLength(v);
                    setGateLen(sim.gateLength());
                    refresh();
                  }}
                />
              </label>
              <label className="slider">
                <span className="slider-label">
                  挡板厚度 <b>{Math.round(gateThickV * 1000)}</b> mm
                </span>
                <input
                  type="range"
                  min={GATE_THICK_MIN}
                  max={GATE_THICK_MAX}
                  step={0.002}
                  value={gateThickV}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    sim.setGateThick(v);
                    setGateThickV(sim.gateThick());
                    refresh();
                  }}
                />
              </label>
              <label className="slider">
                <span className="slider-label">
                  摆动幅度 <b>±{Math.round(gateSwingV)}</b> °
                </span>
                <input
                  type="range"
                  min={GATE_SWING_MIN}
                  max={GATE_SWING_MAX}
                  step={1}
                  value={gateSwingV}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    sim.setGateSwing(v);
                    setGateSwingV(v);
                    refresh();
                  }}
                />
              </label>
              <label className="slider">
                <span className="slider-label">
                  摆动频率 <b>{gateSpeedV.toFixed(2)}</b> Hz
                </span>
                <input
                  type="range"
                  min={GATE_SPEED_MIN}
                  max={GATE_SPEED_MAX}
                  step={0.05}
                  value={gateSpeedV}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    sim.setGateSpeed(v);
                    setGateSpeedV(v);
                    refresh();
                  }}
                />
              </label>
              <label className="slider wide">
                <span className="slider-label">
                  挡板前后位置 <b>{gateShiftV > 0 ? "+" : ""}{Math.round(gateShiftV * 100)}</b> cm（+ 下游）
                </span>
                <input
                  type="range"
                  min={CAM_SHIFT_MIN}
                  max={CAM_SHIFT_MAX}
                  step={0.005}
                  value={gateShiftV}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    sim.setGateShift(v);
                    setGateShiftV(sim.gateShift());
                    refresh();
                  }}
                />
              </label>
            </div>
          ) : (
            <>
              {/* 圆柱直径：改动会重建渲染网格与 Cannon 碰撞体。 */}
              <label className="slider">
                <span className="slider-label">
                  圆柱直径 <b>{(baffleDia * 100).toFixed(1)}</b> cm
                </span>
                <input
                  type="range"
                  min={BAFFLE_DIAMETER_MIN}
                  max={BAFFLE_DIAMETER_MAX}
                  step={0.005}
                  value={baffleDia}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    sim.setBaffleDiameter(v);
                    setBaffleDia(sim.baffleDiameter());
                    refresh();
                  }}
                />
              </label>
              {/* 圆柱沿斜面纵向移动：0 为默认安装位，正值向下游（分叉方向）、负值向上游。 */}
              <label className="slider">
                <span className="slider-label">
                  圆柱沿斜面位移{" "}
                  <b>
                    {baffleShift > 0 ? "+" : ""}
                    {(baffleShift * 100).toFixed(0)}
                  </b>{" "}
                  cm（+ 下游 / − 上游）
                </span>
                <input
                  type="range"
                  min={BAFFLE_SHIFT_MIN}
                  max={BAFFLE_SHIFT_MAX}
                  step={0.005}
                  value={baffleShift}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    sim.setBaffleShift(v);
                    setBaffleShift(sim.baffleShift());
                    refresh();
                  }}
                />
              </label>
            </>
          )}
          {/* 滑道尺寸变化会重建整板几何，并重新对齐两条出料带。 */}
          <div className="group-sep">
            <span className="slider-label">滑道几何</span>
          </div>
          {DIM_FIELDS.map((f) => (
            <label className="slider" key={f.key}>
              <span className="slider-label">
                {f.label} <b>{f.deg ? dims[f.key] : Math.round(dims[f.key] * 100)}</b>
                {f.deg ? " °" : " cm"}
              </span>
              <input
                type="range"
                min={f.min}
                max={f.max}
                step={f.step}
                value={dims[f.key]}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  sim.setSlideParams({ [f.key]: v });
                  setDims({ ...dims, [f.key]: v });
                  refresh();
                }}
              />
            </label>
          ))}
          {/* 传动与上料：上料强度、滑道姿态、带速。 */}
          <div className="group-sep">
            <span className="slider-label">传动与上料</span>
          </div>
          {/* 振动幅度影响盘底上下速度和实际出料间隔；大幅度时上料间隔会饱和。 */}
          <label className="slider">
            <span className="slider-label">
              振动幅度 <b>{vib.toFixed(2)}</b> m/s
            </span>
            <input
              type="range"
              min={VIB_AMP_MIN}
              max={VIB_AMP_MAX}
              step={0.05}
              value={vib}
              onChange={(e) => {
                const v = Number(e.target.value);
                sim.setVibAmp(v);
                setVib(v);
                refresh();
              }}
            />
          </label>
          {/* 倾角越大，核桃沿滑道下滑的重力分量越大。 */}
          <label className="slider">
            <span className="slider-label">
              滑道倾角 <b>{incline}</b> °
            </span>
            <input
              type="range"
              min={10}
              max={35}
              step={1}
              value={incline}
              onChange={(e) => {
                const v = Number(e.target.value);
                sim.setIncline(v);
                setIncline(v);
                refresh();
              }}
            />
          </label>
          {/* 只修改 feed=1 的上料带，不改变两条出料带速度。 */}
          <label className="slider">
            <span className="slider-label">
              上料带速 <b>{speed.toFixed(1)}</b> m/s
            </span>
            <input
              type="range"
              min={0.5}
              max={2.5}
              step={0.1}
              value={speed}
              onChange={(e) => {
                const v = Number(e.target.value);
                sim.setFeedSpeed(v);
                setSpeed(v);
                refresh();
              }}
            />
          </label>
          {/* 只修改 obs=1 的两条出料带，A/B 双通道共用同一速度。 */}
          <label className="slider">
            <span className="slider-label">
              出料带速 <b>{outSpeed.toFixed(1)}</b> m/s
            </span>
            <input
              type="range"
              min={0.1}
              max={1.5}
              step={0.1}
              value={outSpeed}
              onChange={(e) => {
                const v = Number(e.target.value);
                sim.setOutSpeed(v);
                setOutSpeedState(v);
                refresh();
              }}
            />
          </label>
          {/* 出料带护栏与失败判定。 */}
          <div className="group-sep">
            <span className="slider-label">出料带护栏与判定</span>
          </div>
          {/* 出料带四条护栏分内外两组对称调：内侧=两条带之间，外侧=远离另一条带。 */}
          <label className="slider">
            <span className="slider-label">
              内侧护栏偏移{" "}
              <b>
                {railInset > 0 ? "+" : ""}
                {(railInset * 100).toFixed(1)}
              </b>{" "}
              cm（+ 向两条带之间）
            </span>
            <input
              type="range"
              min={RAIL_INSET_MIN}
              max={RAIL_INSET_MAX}
              step={0.005}
              value={railInset}
              onChange={(e) => {
                const v = Number(e.target.value);
                sim.setRailInset(v);
                setRailInset(sim.railInset());
                refresh();
              }}
            />
          </label>
          <label className="slider">
            <span className="slider-label">
              外侧护栏偏移{" "}
              <b>
                {railOutset > 0 ? "+" : ""}
                {(railOutset * 100).toFixed(1)}
              </b>{" "}
              cm（+ 向外）
            </span>
            <input
              type="range"
              min={RAIL_OUTSET_MIN}
              max={RAIL_OUTSET_MAX}
              step={0.005}
              value={railOutset}
              onChange={(e) => {
                const v = Number(e.target.value);
                sim.setRailOutset(v);
                setRailOutset(sim.railOutset());
                refresh();
              }}
            />
          </label>
          {/* 紧密出料阈值：同通道相邻两粒间隔小于它时，两粒都判为失败物料。 */}
          <label className="slider">
            <span className="slider-label">
              紧密出料阈值 <b>{tightThreshold.toFixed(2)}</b> s
            </span>
            <input
              type="range"
              min={TIGHT_THRESHOLD_MIN}
              max={TIGHT_THRESHOLD_MAX}
              step={0.05}
              value={tightThreshold}
              onChange={(e) => {
                const v = Number(e.target.value);
                sim.setTightThreshold(v);
                setTightThreshold(sim.tightThreshold());
                refresh();
              }}
            />
          </label>
          {/* 物料配比。 */}
          <div className="group-sep">
            <span className="slider-label">物料配比</span>
          </div>
          {/* 三类核桃的配比直接传给仿真，生成时按权重随机选择。 */}
          {WALNUT_KINDS.map((k) => (
            <label className="slider" key={k}>
              <span className="slider-label">
                {KIND_LABEL[k]}配比 <b>{mix[k]}</b>
              </span>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={mix[k]}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  const next = { ...mix, [k]: v };
                  setMix(next);
                  sim.setConfig({ [mixKey[k]]: v });
                  refresh();
                }}
              />
            </label>
          ))}
        </div>
        </div>

        {/* 底部操作条：暂停 / 重置 / 配置存档。 */}
        <div className="controls">
          <button
            className="btn primary"
            onClick={() => {
              sim.running = !sim.running;
              refresh();
            }}
          >
            {stats.running ? "暂停" : "继续"}
          </button>
          <button
            className="btn"
            onClick={() => {
              sim.reset();
              refresh();
            }}
          >
            重置仿真
          </button>
          <button
            className="btn"
            onClick={() => {
              sim.resetLayout();
              syncAll();
              setCamMsg("");
              setCamErr(false);
              refresh();
            }}
          >
            重置布局
          </button>
          <button
            className="btn"
            onClick={() => {
              const err = sim.saveConfig();
              setCfgErr(err !== null);
              setCfgSaved(sim.hasSavedConfig());
              setCfgMsg(err ?? "已保存当前配置，下次打开自动还原");
            }}
          >
            保存配置
          </button>
          <button
            className="btn"
            disabled={!cfgSaved}
            onClick={() => {
              sim.clearSavedConfig();
              setCfgSaved(false);
              setCfgErr(false);
              setCfgMsg("已清除保存的配置，下次打开恢复默认（当前运行不受影响）");
            }}
          >
            清除保存
          </button>
          {cfgMsg && <span className={`cfg-msg${cfgErr ? " err" : ""}`}>{cfgMsg}</span>}
        </div>
      </aside>

      {/* 中间：三维舞台，画布铺满独立圆角卡片。 */}
      <div className="stage">
        <WalnutScene sim={sim} />
        <div className="stage-hud">
          <span className={`badge ${status.cls}`}>{status.label}</span>
        </div>
      </div>

      {/* 右侧：数据分析浮层，按住顶部标题条可拖动，可折叠。 */}
      <aside
        className={`panel panel-right${rightCollapsed ? " collapsed" : ""}`}
        style={{ left: rightDrag.pos.x, top: rightDrag.pos.y }}
      >
        <div className="panel-handle" {...rightDrag.handlers}>
          <span className="handle-title">数据分析</span>
          <span className={`badge ${status.cls}`}>{status.label}</span>
          <button
            className="collapse"
            onClick={() => setRightCollapsed((v) => !v)}
            title={rightCollapsed ? "展开" : "收起"}
          >
            {rightCollapsed ? "+" : "−"}
          </button>
          <span className="grip">⠿</span>
        </div>

        <div className="kpi-row">
          <div className="kpi warn">
            <div className="kpi-value">
              {stats.tightFailRate.toFixed(1)}
              <span>%</span>
            </div>
            <div className="kpi-label">出料失败率</div>
          </div>
          <div className="kpi good">
            <div className="kpi-value">
              {Math.round(stats.throughputPerMin * (1 - stats.tightFailRate / 100))}
              <span>/min</span>
            </div>
            <div className="kpi-label">有效产出</div>
          </div>
          <div className="kpi info">
            <div className="kpi-value">
              {stats.splitA}
              <span>%</span>
            </div>
            <div className="kpi-label">A 通道占比</div>
          </div>
        </div>

        <DischargeStats stats={stats} />

        <div className="stats-grid">
          {items.map(([label, value]) => (
            <div className="stat" key={label}>
              <div className="stat-value">{value}</div>
              <div className="stat-label">{label}</div>
            </div>
          ))}
        </div>
        <QueueChart stats={stats} />
      </aside>
    </div>
  );
}