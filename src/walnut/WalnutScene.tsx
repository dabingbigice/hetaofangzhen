// 核桃三维场景：渲染设备、实例化核桃仁。
import { useEffect, useMemo, useRef, type ReactNode } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import { MAX_WALNUTS, type WalnutSim } from "./WalnutSim";
import { makeWalnutGeometry, WALNUT_KINDS, type WalnutKind } from "./geometry";
import type { DeviceState } from "./devices";
import {
  AIRFOIL_HEIGHT,
  AIRFOIL_L,
  AIRFOIL_R,
  airfoilMountS,
  BAFFLE_HEIGHT,
  BELT_TOP,
  baffleMountS,
  camGeometry,
  camMountS,
  ELLIPSE_HEIGHT,
  ELLIPSE_LEN_SCALE,
  ELLIPSE_R,
  ellipseMountS,
  FISH_HEIGHT,
  FISH_L,
  FISH_R,
  fishMountS,
  GATE_HEIGHT,
  gateMountS,
  MODE_AIRFOIL,
  MODE_CAM,
  MODE_ELLIPSE,
  MODE_FISH,
  MODE_COMB,
  MODE_DUAL,
  MODE_GATE,
  MODE_POLY,
  MODE_SQUARE,
  MODE_TILT,
  MODE_TWINPOST,
  MODE_VEE,
  MODE_WEDGE,
  MODE_WIDEELLIPSE,
  outRailGeometry,
  POST1_RATIO,
  post1MountS,
  post2MountS,
  slideSolidGeometry,
  WEDGE_HEIGHT,
  WEDGE_LEN_SCALE,
  WEDGE_RADIUS,
  wedgeMountS,
} from "./devices";

// 物理固定步长：每秒 60 步，保证不同屏幕刷新率下运动速度一致。
const STEP = 1 / 60;

// 生成可平铺的深色带面纹理，运行时的滚动由 SceneContent 统一处理。
function makeBeltTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#3a4046";
  ctx.fillRect(0, 0, 64, 64);
  ctx.fillStyle = "rgba(255,255,255,0.07)";
  ctx.fillRect(0, 0, 6, 64);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 2);
  return tex;
}

// 单个设备的渲染组件，根据类型切换传送带、振动盘或滑道结构。
// 出料带护栏：上游端按滑道倾角斜切，与滑道腿外壁端面共面对接。
// 渲染与碰撞（devices.ts 的 outRailGeometry）共用同一几何，改倾角时一起重建。
// 横向位置由内侧/外侧偏移决定，用 useFrame 每帧同步，拖动滑杆后立即生效。
function OutRail({
  incline,
  length,
  baseY,
  side,
  isInner,
  halfWidth,
  sim,
}: {
  incline: number;
  length: number;
  baseY: number;
  side: number; // +1 或 -1，表示带面两侧
  isInner: boolean; // 是否内侧护栏（两条带之间那侧）
  halfWidth: number; // 出料带半宽
  sim: WalnutSim;
}) {
  const geo = useMemo(() => outRailGeometry(incline, length), [incline, length]);
  const ref = useRef<THREE.Mesh>(null);
  useEffect(() => () => geo.dispose(), [geo]);
  useFrame(() => {
    if (!ref.current) return;
    const off = isInner ? sim.railInsetM : sim.railOutsetM;
    ref.current.position.z = side * (halfWidth + 0.04 + off);
  });
  return (
    <mesh ref={ref} geometry={geo} position={[0, baseY + 0.2, 0]} castShadow>
      <meshStandardMaterial color="#f2f5f7" metalness={0.1} roughness={0.35} />
    </mesh>
  );
}

function DeviceMesh({
  d,
  sim,
  beltTex,
}: {
  d: DeviceState;
  sim: WalnutSim;
  beltTex: THREE.Texture;
}) {
  const p = d.params;
  // 凸轮每帧跟随仿真相位做往复摆动，摆幅与型线均可在界面调整。
  const camRef = useRef<THREE.Group>(null);
  const camRootRef = useRef<THREE.Group>(null);
  const camBaseRef = useRef<THREE.Group>(null);
  const baffleRef = useRef<THREE.Group>(null);
  // 摆动挡板：绕铰接轴跟随 sim.gatePhase 摆动，纵向位置跟随 gateShift。
  const gateRef = useRef<THREE.Group>(null);
  // 出料带带面：宽度与中心随内外护栏偏移同步调整（渲染与碰撞保持一致）。
  const beltRef = useRef<THREE.Mesh>(null);
  // 凸轮、固定圆柱与底座环每帧直接取仿真的纵向位移，拖动滑杆后立即贴着斜面跟随；
  // 凸轮模式底座环围着凸轮，固定圆柱模式底座环围着圆柱。
  const isCam = p.mode === MODE_CAM;
  const camX = camMountS(p.trunk, isCam ? sim.camShiftM : 0);
  const baffleX = baffleMountS(sim.baffleShiftM);
  useFrame(() => {
    if (camRef.current) camRef.current.rotation.y = sim.camPhase;
    const cx = camMountS(p.trunk, sim.mode() === MODE_CAM ? sim.camShiftM : 0);
    const bx = baffleMountS(sim.baffleShiftM);
    if (camRootRef.current) camRootRef.current.position.x = cx;
    if (camBaseRef.current) camBaseRef.current.position.x = sim.mode() === MODE_CAM ? cx : bx;
    if (baffleRef.current) baffleRef.current.position.x = bx;
    if (gateRef.current) {
      gateRef.current.position.x = gateMountS(sim.gateShiftM);
      gateRef.current.rotation.y = sim.gatePhase;
    }
    // 出料带带面随护栏偏移同步调宽度与中心：scale.z 缩放出新宽度，position.z 平移中心。
    if (beltRef.current) {
      const w = p.obs ? p.width + sim.railInsetM + sim.railOutsetM : p.width;
      const offPlus = d.z < 0 ? sim.railInsetM : sim.railOutsetM;
      const offMinus = d.z < 0 ? sim.railOutsetM : sim.railInsetM;
      beltRef.current.scale.z = w / (p.width || 1);
      beltRef.current.position.z = (offPlus - offMinus) / 2;
    }
  });
  // 型线或厚度变化时（camVersion 递增）重建网格，与碰撞体保持同一份参数。
  const camGeo = useMemo(
    () => camGeometry(sim.camThicknessM, sim.camProfile),
    [sim.camVersion, sim.camProfile, sim.camThicknessM],
  );
  // 菱形分流器网格：与物理碰撞体用同一套顶点变换（先绕 Y 转 45° 成菱形，再沿 x 拉长）。
  const wedgeGeo = useMemo(() => {
    const g = new THREE.CylinderGeometry(WEDGE_RADIUS, WEDGE_RADIUS, WEDGE_HEIGHT, 4);
    g.rotateY(Math.PI / 4);
    g.scale(WEDGE_LEN_SCALE, 1, 1);
    return g;
  }, []);
  // 椭圆分流器网格：与碰撞体同一套顶点变换（圆柱拉长成椭圆，尺寸随 shapeScale 缩放）。
  const ellipseGeo = useMemo(() => {
    const R = ELLIPSE_R * sim.shapeScaleM;
    const g = new THREE.CylinderGeometry(R, R, ELLIPSE_HEIGHT, 28);
    g.scale(ELLIPSE_LEN_SCALE, 1, 1);
    return g;
  }, [sim.shapeScaleM]);
  // 水滴翼型 / 鱼嘴形网格：与碰撞体使用完全相同的 Shape 描点与挤出参数。
  const airfoilGeo = useMemo(() => {
    const R = AIRFOIL_R * sim.shapeScaleM;
    const L = AIRFOIL_L;
    const x0 = -L / 2;
    const shape = new THREE.Shape();
    shape.moveTo(x0, R);
    shape.absarc(x0, 0, R, Math.PI / 2, -Math.PI / 2, false);
    shape.quadraticCurveTo(L * 0.1, -R * 0.55, L / 2, 0);
    shape.quadraticCurveTo(L * 0.1, R * 0.55, x0, R);
    const g = new THREE.ExtrudeGeometry(shape, {
      depth: AIRFOIL_HEIGHT,
      bevelEnabled: false,
      curveSegments: 20,
    });
    g.rotateX(-Math.PI / 2);
    return g;
  }, [sim.shapeScaleM]);
  const fishGeo = useMemo(() => {
    const R = FISH_R * sim.shapeScaleM;
    const L = FISH_L;
    const x1 = L / 2 - R;
    const shape = new THREE.Shape();
    shape.moveTo(-L / 2, 0);
    shape.quadraticCurveTo(0, -R * 0.95, x1, -R);
    shape.absarc(x1, 0, R, -Math.PI / 2, Math.PI / 2, false);
    shape.quadraticCurveTo(0, R * 0.95, -L / 2, 0);
    const g = new THREE.ExtrudeGeometry(shape, {
      depth: FISH_HEIGHT,
      bevelEnabled: false,
      curveSegments: 20,
    });
    g.rotateX(-Math.PI / 2);
    return g;
  }, [sim.shapeScaleM]);

  // 只有影响滑道形状的参数变化时才重建几何，避免拖动无关控件时重复计算。
  const slideGeo = useMemo(
    () => slideSolidGeometry(p),
    [p.trunk, p.legLen, p.legAngle, p.legWidth, p.width, p.incline],
  );
  const railMat = (
    <meshStandardMaterial color="#f2f5f7" metalness={0.1} roughness={0.35} />
  );
  let body: ReactNode = null;

  switch (d.type) {
    case "belt": {
      // 传送带由带面、两侧护边和可选居中直槽组成。
      const baseY = p.baseY ?? 0;
      body = (
        <>
          <mesh ref={beltRef} position={[0, baseY + 0.1, 0]} castShadow receiveShadow>
            <boxGeometry args={[p.length, 0.2, p.width]} />
            <meshStandardMaterial map={beltTex} roughness={0.6} />
          </mesh>
          {p.obs && p.railIncline != null ? (
            // 出料带护栏：斜切端头贴合滑道外壁（渲染与碰撞同一几何）。
            // 内外侧护栏横向位置可调：内侧 = 靠近 z=0 那侧（s 与 d.z 异号）。
            [1, -1].map((s) => (
              <OutRail
                key={s}
                incline={p.railIncline}
                length={p.length}
                baseY={baseY}
                side={s}
                isInner={s * d.z < 0}
                halfWidth={p.width / 2}
                sim={sim}
              />
            ))
          ) : (
            [1, -1].map((s) => (
              <mesh key={s} position={[0, baseY + 0.26, s * (p.width / 2 + 0.04)]} castShadow>
                <boxGeometry args={[p.length, 0.12, 0.08]} />
                {railMat}
              </mesh>
            ))
          )}
          {p.feed
            ? [1, -1].map((s) => (
                <group key={`feed${s}`}>
                  <mesh position={[0, baseY + 0.25, s * 0.09]} castShadow>
                    <boxGeometry args={[p.length, 0.1, 0.03]} />
                    {railMat}
                  </mesh>
                  <mesh
                    position={[-p.length / 2 + 0.25, baseY + 0.25, s * 0.16]}
                    rotation-y={s * 0.18}
                    castShadow
                  >
                    <boxGeometry args={[0.5, 0.1, 0.03]} />
                    {railMat}
                  </mesh>
                </group>
              ))
            : null}
        </>
      );
      break;
    }
    case "bowl": {
      // 振动盘：底座、倾斜盘面和七段围壁。
      body = (
        <>
          <mesh position={[0, 0.25, 0]}>
            <cylinderGeometry args={[0.29, 0.24, 0.4, 24]} />
            <meshStandardMaterial color="#8d979f" metalness={0.5} roughness={0.4} />
          </mesh>
          <mesh position={[0, 0.45, 0]} rotation-z={-0.3}>
            <boxGeometry args={[0.5, 0.04, 0.5]} />
            <meshStandardMaterial color="#aab4bc" metalness={0.4} roughness={0.5} />
          </mesh>
          {Array.from({ length: 7 }, (_, i) => i + 1).map((i) => {
            const a = (i * Math.PI) / 4;
            return (
              <mesh
                key={i}
                position={[0.27 * Math.cos(a), 0.53, -0.27 * Math.sin(a)]}
                rotation-y={a + Math.PI / 2}
                castShadow
              >
                <boxGeometry args={[0.21, 0.16, 0.024]} />
                <meshStandardMaterial color="#8d979f" metalness={0.5} roughness={0.4} />
              </mesh>
            );
          })}
        </>
      );
      break;
    }
    case "slide": {
      // 整板绕 Z 轴倾斜，板上的凸轮/圆柱与物理模型使用同一安装坐标。
      const t = (p.incline * Math.PI) / 180;
      // 装饰轴与支撑柱跟随凸轮厚度，厚凸轮不会被短轴穿过、薄凸轮也不会顶出长轴。
      const camT = sim.camThicknessM;
      const camAxisH = camT + 0.002;
      const camPostH = Math.max(0.09, 0.03 + camT / 2 + 0.03);
      const plateMat = (
        <meshStandardMaterial color="#c8ced3" metalness={0.3} roughness={0.25} />
      );
      body = (
        <>
          <group rotation-z={-t} position-y={BELT_TOP}>
            <mesh geometry={slideGeo} castShadow receiveShadow>
              {plateMat}
            </mesh>
            <group ref={camBaseRef} position={[isCam ? camX : baffleX, 0, 0]}>
              <mesh position={[0, -0.014, 0]} rotation-x={-Math.PI / 2}>
                <circleGeometry args={[0.15, 32]} />
                <meshStandardMaterial color="#22262b" roughness={0.8} />
              </mesh>
              <mesh rotation-x={-Math.PI / 2}>
                <torusGeometry args={[0.15, 0.006, 8, 40]} />
                {plateMat}
              </mesh>
            </group>
            {p.mode === MODE_CAM ? (
              // 凸轮模式：内部凸轮网格跟随 camPhase 做往复摆动，整体沿斜面纵向可移。
              <group ref={camRootRef} position={[camX, 0, 0]}>
                <group ref={camRef} position={[0, 0.03, 0]}>
                  <mesh geometry={camGeo} castShadow>
                    <meshStandardMaterial color="#9aa4ad" metalness={0.6} roughness={0.3} />
                  </mesh>
                  <mesh position={[0, 0.001, 0]}>
                    <cylinderGeometry args={[0.02, 0.02, camAxisH, 24]} />
                    <meshStandardMaterial color="#22262b" roughness={0.8} />
                  </mesh>
                  <mesh position={[0, 0.001, 0.022]}>
                    <boxGeometry args={[0.012, camAxisH, 0.01]} />
                    <meshStandardMaterial color="#22262b" roughness={0.8} />
                  </mesh>
                </group>
                <mesh position={[0, camPostH / 2 - 0.005, 0]}>
                  <cylinderGeometry args={[0.014, 0.014, camPostH, 16]} />
                  <meshStandardMaterial color="#8d979f" metalness={0.6} roughness={0.3} />
                </mesh>
              </group>
            ) : p.mode === MODE_GATE ? (
              // 摆动挡板（道岔式）：铰接端在滑道中心线，向 +z 伸出，绕铰接轴左右摆动，
              // 末端扫过 A/B 两侧交替放行；几何与碰撞体共用 gateLength/gateThick。
              <group ref={gateRef} position={[gateMountS(sim.gateShiftM), 0, 0]}>
                <mesh
                  position={[sim.gateLengthM / 2, GATE_HEIGHT / 2 - 0.006, 0]}
                  castShadow
                >
                  <boxGeometry args={[sim.gateLengthM, GATE_HEIGHT, sim.gateThickM]} />
                  <meshStandardMaterial color="#8d979f" metalness={0.6} roughness={0.3} />
                </mesh>
                {/* 铰接轴：立在小圆盘中心，挡板绕它转动。 */}
                <mesh position={[0, GATE_HEIGHT / 2, 0]}>
                  <cylinderGeometry args={[0.01, 0.01, GATE_HEIGHT, 16]} />
                  <meshStandardMaterial color="#22262b" roughness={0.8} />
                </mesh>
              </group>
            ) : p.mode === MODE_WEDGE ? (
              // 菱形分流器：前尖后尖的流线型静态导流柱，平滑劈开料流。
              <group position={[wedgeMountS(sim.baffleShiftM), 0, 0]}>
                <mesh
                  geometry={wedgeGeo}
                  position={[0, WEDGE_HEIGHT / 2 - 0.006, 0]}
                  castShadow
                >
                  <meshStandardMaterial color="#8d979f" metalness={0.6} roughness={0.3} />
                </mesh>
              </group>
            ) : p.mode === MODE_ELLIPSE ? (
              // 椭圆分流器：与最优圆柱同横向尺寸、沿滑道拉长的流线型静态导流柱。
              <group position={[ellipseMountS(sim.baffleShiftM), 0, 0]}>
                <mesh
                  geometry={ellipseGeo}
                  position={[0, ELLIPSE_HEIGHT / 2 - 0.006, 0]}
                  castShadow
                >
                  <meshStandardMaterial color="#8d979f" metalness={0.6} roughness={0.3} />
                </mesh>
              </group>
            ) : p.mode === MODE_AIRFOIL || p.mode === MODE_FISH ? (
              // 仿生流线型分流器：水滴翼型（前圆后尖）与鱼嘴形（前尖后圆）。
              <group
                position={[
                  (p.mode === MODE_AIRFOIL ? airfoilMountS : fishMountS)(sim.baffleShiftM),
                  0,
                  0,
                ]}
              >
                <mesh
                  geometry={p.mode === MODE_AIRFOIL ? airfoilGeo : fishGeo}
                  position={[0, -0.006, 0]}
                  castShadow
                >
                  <meshStandardMaterial color="#8d979f" metalness={0.6} roughness={0.3} />
                </mesh>
              </group>
            ) : p.mode === MODE_TWINPOST ? (
              // 双圆柱串联：上游小圆柱（制造尾流缓冲区）+ 下游大圆柱（分叉口二次稀释）。
              <>
                <group position={[post1MountS(sim.baffleShiftM, sim.postGapM), 0, 0]}>
                  <mesh position={[0, BAFFLE_HEIGHT / 2 - 0.006, 0]} castShadow>
                    <cylinderGeometry
                      args={[
                        (sim.baffleDiameterM * POST1_RATIO) / 2,
                        (sim.baffleDiameterM * POST1_RATIO) / 2,
                        BAFFLE_HEIGHT,
                        32,
                      ]}
                    />
                    <meshStandardMaterial color="#8d979f" metalness={0.6} roughness={0.3} />
                  </mesh>
                </group>
                <group position={[post2MountS(sim.baffleShiftM), 0, 0]}>
                  <mesh position={[0, BAFFLE_HEIGHT / 2 - 0.006, 0]} castShadow>
                    <cylinderGeometry
                      args={[sim.baffleDiameterM / 2, sim.baffleDiameterM / 2, BAFFLE_HEIGHT, 32]}
                    />
                    <meshStandardMaterial color="#8d979f" metalness={0.6} roughness={0.3} />
                  </mesh>
                </group>
              </>
            ) : p.mode === MODE_TILT ? (
              // 斜置矩形：最优宽体矩形绕法向旋转 tiltAngle。
              <group position={[baffleMountS(sim.baffleShiftM), 0, 0]}>
                <mesh
                  position={[0, BAFFLE_HEIGHT / 2 - 0.006, 0]}
                  rotation-y={(sim.tiltAngleM * Math.PI) / 180}
                  castShadow
                >
                  <boxGeometry
                    args={[sim.baffleDiameterM, BAFFLE_HEIGHT, sim.baffleDiameterM * sim.rectRatioM]}
                  />
                  <meshStandardMaterial color="#8d979f" metalness={0.6} roughness={0.3} />
                </mesh>
              </group>
            ) : p.mode === MODE_DUAL ? (
              // 双矩形：两块窄矩形中间留缝。
              <group position={[baffleMountS(sim.baffleShiftM), 0, 0]}>
                {[1, -1].map((side) => {
                  const totalW = sim.baffleDiameterM * sim.rectRatioM;
                  const w = Math.max(0.03, (totalW - sim.structGapM) / 2);
                  return (
                    <mesh
                      key={side}
                      position={[0, BAFFLE_HEIGHT / 2 - 0.006, side * (sim.structGapM / 2 + w / 2)]}
                      castShadow
                    >
                      <boxGeometry args={[sim.baffleDiameterM, BAFFLE_HEIGHT, w]} />
                      <meshStandardMaterial color="#8d979f" metalness={0.6} roughness={0.3} />
                    </mesh>
                  );
                })}
              </group>
            ) : p.mode === MODE_VEE ? (
              // V 形导流：两块斜板开口朝上游。
              <group position={[baffleMountS(sim.baffleShiftM), 0, 0]}>
                {[1, -1].map((side) => {
                  const th = (sim.veeAngleM * Math.PI) / 180;
                  const L = sim.baffleDiameterM;
                  return (
                    <mesh
                      key={side}
                      position={[
                        (L / 2) * Math.cos(th),
                        BAFFLE_HEIGHT / 2 - 0.006,
                        side * (L / 2) * Math.sin(th),
                      ]}
                      rotation-y={-side * th}
                      castShadow
                    >
                      <boxGeometry args={[L, BAFFLE_HEIGHT, 0.06]} />
                      <meshStandardMaterial color="#8d979f" metalness={0.6} roughness={0.3} />
                    </mesh>
                  );
                })}
              </group>
            ) : p.mode === MODE_COMB ? (
              // 梳齿：多个细齿横向排列。
              <group position={[baffleMountS(sim.baffleShiftM), 0, 0]}>
                {Array.from({ length: Math.max(2, Math.round(sim.polySidesM)) }, (_, i) => {
                  const N = Math.max(2, Math.round(sim.polySidesM));
                  const span = sim.baffleDiameterM * sim.rectRatioM;
                  const z = (i - (N - 1) / 2) * (span / N);
                  return (
                    <mesh key={i} position={[0, BAFFLE_HEIGHT / 2 - 0.006, z]} castShadow>
                      <boxGeometry args={[sim.baffleDiameterM, BAFFLE_HEIGHT, 0.03]} />
                      <meshStandardMaterial color="#8d979f" metalness={0.6} roughness={0.3} />
                    </mesh>
                  );
                })}
              </group>
            ) : p.mode === MODE_POLY ? (
              // 多边形柱：正 N 边形截面。
              <group position={[baffleMountS(sim.baffleShiftM), 0, 0]}>
                <mesh position={[0, BAFFLE_HEIGHT / 2 - 0.006, 0]} castShadow>
                  <cylinderGeometry
                    args={[
                      sim.baffleDiameterM / 2,
                      sim.baffleDiameterM / 2,
                      BAFFLE_HEIGHT,
                      sim.polySidesM,
                    ]}
                  />
                  <meshStandardMaterial color="#8d979f" metalness={0.6} roughness={0.3} />
                </mesh>
              </group>
            ) : p.mode === MODE_SQUARE ? (
              // 方形柱：俯视正方形，尾流区更宽更深。
              <group position={[baffleMountS(sim.baffleShiftM), 0, 0]}>
                <mesh position={[0, BAFFLE_HEIGHT / 2 - 0.006, 0]} castShadow>
                  <boxGeometry
                    args={[
                      sim.baffleDiameterM,
                      BAFFLE_HEIGHT,
                      sim.baffleDiameterM * sim.rectRatioM,
                    ]}
                  />
                  <meshStandardMaterial color="#8d979f" metalness={0.6} roughness={0.3} />
                </mesh>
              </group>
            ) : p.mode === MODE_WIDEELLIPSE ? (
              // 横向椭圆：圆柱沿横向（z）拉长，覆盖面更宽。
              <group position={[baffleMountS(sim.baffleShiftM), 0, 0]}>
                <mesh
                  position={[0, BAFFLE_HEIGHT / 2 - 0.006, 0]}
                  scale={[1, 1, sim.wideScaleM]}
                  castShadow
                >
                  <cylinderGeometry
                    args={[
                      sim.baffleDiameterM / 2,
                      sim.baffleDiameterM / 2,
                      BAFFLE_HEIGHT,
                      28,
                    ]}
                  />
                  <meshStandardMaterial color="#8d979f" metalness={0.6} roughness={0.3} />
                </mesh>
              </group>
            ) : (
              // 固定圆柱模式：立在滑道上的圆形挡销，直径与安装位和碰撞体共用同一份参数。
              <group ref={baffleRef} position={[baffleX, 0, 0]}>
                <mesh position={[0, BAFFLE_HEIGHT / 2 - 0.006, 0]} castShadow>
                  <cylinderGeometry
                    args={[sim.baffleDiameterM / 2, sim.baffleDiameterM / 2, BAFFLE_HEIGHT, 32]}
                  />
                  <meshStandardMaterial color="#8d979f" metalness={0.6} roughness={0.3} />
                </mesh>
              </group>
            )}
          </group>
        </>
      );
      break;
    }
  }

  // 所有设备网格放在同一个本地变换组中，实现统一平移和 yaw 旋转。
  return (
    <group position={[d.x, 0, d.z]} rotation-y={d.yaw}>
      {body}
    </group>
  );
}

// 场景内容：管理固定步长、设备、实例化核桃、灯光和拖动交互。
function SceneContent({ sim }: { sim: WalnutSim }) {
  const beltTex = useMemo(makeBeltTexture, []);
  // 每类核桃只生成一份几何，分别用一个 InstancedMesh 批量绘制。
  const geos = useMemo(
    () => Object.fromEntries(WALNUT_KINDS.map((k) => [k, makeWalnutGeometry(k)])),
    [],
  );
  const meshRefs = useRef<Partial<Record<WalnutKind, THREE.InstancedMesh | null>>>({});
  const acc = useRef(0);
  const tmp = useMemo(() => new THREE.Object3D(), []);

  // 累加真实帧时间并以固定步长推进，保证不同帧率下物理速度一致。
  useFrame((_state, delta) => {
    acc.current += Math.min(delta, 1);
    while (acc.current >= STEP) {
      sim.step(STEP);
      acc.current -= STEP;
    }
    // 按种类筛选核桃并写入实例矩阵，count 只保留实际存在的数量。
    for (const kind of WALNUT_KINDS) {
      const mesh = meshRefs.current[kind];
      if (!mesh) continue;
      let i = 0;
      for (const w of sim.walnuts) {
        if (w.kind !== kind) continue;
        tmp.position.set(w.body.position.x, w.body.position.y, w.body.position.z);
        const q = w.body.quaternion;
        tmp.quaternion.set(q.x, q.y, q.z, q.w);
        tmp.updateMatrix();
        mesh.setMatrixAt(i++, tmp.matrix);
      }
      mesh.count = i;
      mesh.instanceMatrix.needsUpdate = true;
    }
    // 所有带面共用一张纹理，运行中统一滚动。
    if (sim.running) beltTex.offset.x -= delta * 0.2;
  });

  return (
    <>
      <ambientLight intensity={0.65} />
      <directionalLight
        position={[6, 10, 4]}
        intensity={1.1}
        castShadow
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
        shadow-camera-left={-10}
        shadow-camera-right={10}
        shadow-camera-top={10}
        shadow-camera-bottom={-10}
      />
      <mesh rotation-x={-Math.PI / 2} position-y={-0.8} receiveShadow>
        <planeGeometry args={[60, 60]} />
        <meshStandardMaterial color="#d3d8dc" />
      </mesh>

      {/* 设备 id 稳定，参数变化时 React 只更新对应设备组件。 */}
      {sim.devices.map((d) => (
        <DeviceMesh
          key={d.id}
          d={d}
          sim={sim}
          beltTex={beltTex}
        />
      ))}

      {/* 三类核桃各一个实例网格，最多各画 MAX_WALNUTS 个。 */}
      {WALNUT_KINDS.map((kind) => (
        <instancedMesh
          key={kind}
          ref={(m) => {
            meshRefs.current[kind] = m;
          }}
          args={[geos[kind], undefined, MAX_WALNUTS]}
          frustumCulled={false}
          castShadow
          receiveShadow
        >
          <meshStandardMaterial vertexColors roughness={0.55} />
        </instancedMesh>
      ))}

      <OrbitControls
        target={[-1.2, 0.2, 0]}
        maxPolarAngle={Math.PI / 2.15}
        minDistance={1.2}
        maxDistance={24}
      />
    </>
  );
}

// Canvas 配置阴影、像素比和初始相机，SceneContent 负责逐帧更新。
export function WalnutScene({ sim }: { sim: WalnutSim }) {
  return (
    <Canvas shadows dpr={[1, 2]} camera={{ position: [-4.6, 6.4, 7.6], fov: 44 }}>
      <color attach="background" args={["#dfe3e6"]} />
      <SceneContent sim={sim} />
    </Canvas>
  );
}