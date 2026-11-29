// 核桃三维场景：渲染设备、实例化核桃仁，并处理挡板拖动交互。
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Canvas, useFrame, type ThreeEvent } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import { MAX_WALNUTS, type WalnutSim } from "./WalnutSim";
import { makeWalnutGeometry, WALNUT_KINDS, type WalnutKind } from "./geometry";
import type { DeviceState } from "./devices";
import { BELT_TOP, CAM_S, camGeometry, camMountS, MODE_CAM, MODE_PADDLE, slideSolidGeometry } from "./devices";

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
function DeviceMesh({
  d,
  sim,
  beltTex,
  rotating,
  onDown,
}: {
  d: DeviceState;
  sim: WalnutSim;
  beltTex: THREE.Texture;
  rotating: boolean;
  onDown: (e: ThreeEvent<PointerEvent>) => void;
}) {
  const p = d.params;
  // 凸轮每帧跟随仿真相位做往复摆动，摆幅与型线均可在界面调整。
  const camRef = useRef<THREE.Group>(null);
  const camRootRef = useRef<THREE.Group>(null);
  const camBaseRef = useRef<THREE.Group>(null);
  // 凸轮与底座环每帧直接取仿真的纵向位移，拖动滑杆后立即贴着斜面跟随；
  // 固定挡板模式下凸轮不显示，底座环留在默认安装位。
  const camX = camMountS(p.trunk, p.mode === MODE_CAM ? sim.camShiftM : 0);
  useFrame(() => {
    if (camRef.current) camRef.current.rotation.y = sim.camPhase;
    const x = camMountS(p.trunk, sim.mode() === MODE_CAM ? sim.camShiftM : 0);
    if (camRootRef.current) camRootRef.current.position.x = x;
    if (camBaseRef.current) camBaseRef.current.position.x = x;
  });
  // 型线或厚度变化时（camVersion 递增）重建网格，与碰撞体保持同一份参数。
  const camGeo = useMemo(
    () => camGeometry(sim.camThicknessM, sim.camProfile),
    [sim.camVersion, sim.camProfile, sim.camThicknessM],
  );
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
          <mesh position={[0, baseY + 0.1, 0]} castShadow receiveShadow>
            <boxGeometry args={[p.length, 0.2, p.width]} />
            <meshStandardMaterial map={beltTex} roughness={0.6} />
          </mesh>
          {[1, -1].map((s) => (
            <mesh key={s} position={[0, baseY + 0.26, s * (p.width / 2 + 0.04)]} castShadow>
              <boxGeometry args={[p.length, 0.12, 0.08]} />
              {railMat}
            </mesh>
          ))}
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
      // 整板绕 Z 轴倾斜，板上的凸轮/挡板与物理模型使用同一安装坐标。
      const t = (p.incline * Math.PI) / 180;
      const c = Math.cos(t);
      const T = p.trunk;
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
            <group ref={camBaseRef} position={[camX, 0, 0]}>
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
              <group ref={camRootRef} onPointerDown={onDown} position={[camX, 0, 0]}>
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
            ) : (
              // 挡板模式：拖动时高亮，旋转角由指针在带面上的位置决定。
              <group onPointerDown={onDown} position={[CAM_S, 0.045, 0]}>
                <group rotation-y={(p.angle * Math.PI) / 180}>
                  <mesh position={[0.08, 0, 0]} castShadow>
                    <boxGeometry args={[0.16, 0.012, 0.04]} />
                    <meshStandardMaterial
                      color={rotating ? "#8cc6ff" : "#e6ebef"}
                      metalness={0.1}
                      roughness={0.3}
                    />
                  </mesh>
                </group>
                <mesh>
                  <cylinderGeometry args={[0.02, 0.02, 0.06, 16]} />
                  <meshStandardMaterial color="#8d979f" metalness={0.6} roughness={0.3} />
                </mesh>
              </group>
            )}
          </group>
          {/* 拖动时显示凸轮旋转范围提示圈。 */}
          {rotating && (
            <mesh rotation-x={-Math.PI / 2} position={[(T - 0.06) * c, BELT_TOP - (T - 0.06) * Math.sin(t) + 0.02, 0]}>
              <circleGeometry args={[0.1, 40]} />
              <meshBasicMaterial color="#4da3ff" transparent opacity={0.25} depthWrite={false} />
            </mesh>
          )}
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
  const [rotating, setRotating] = useState(false);
  // plane/hit 用于把鼠标射线投影到水平面，hit 复用避免每次分配向量。
  const plane = useMemo(() => new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), []);
  const hit = useMemo(() => new THREE.Vector3(), []);
  const beltTex = useMemo(makeBeltTexture, []);
  // 每类核桃只生成一份几何，分别用一个 InstancedMesh 批量绘制。
  const geos = useMemo(
    () => Object.fromEntries(WALNUT_KINDS.map((k) => [k, makeWalnutGeometry(k)])),
    [],
  );
  const meshRefs = useRef<Partial<Record<WalnutKind, THREE.InstancedMesh | null>>>({});
  const acc = useRef(0);
  const tmp = useMemo(() => new THREE.Object3D(), []);

  // 指针在设备外松开时也要结束拖动，因此监听 window 的 pointerup。
  useEffect(() => {
    const up = () => setRotating(false);
    window.addEventListener("pointerup", up);
    return () => window.removeEventListener("pointerup", up);
  }, []);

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

  // 挡板按下后进入拖动状态，并阻止 OrbitControls 同时旋转相机。
  const onPaddleDown = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    setRotating(true);
  };

  // 鼠标在地面移动时，按相对挡板支点的方位角计算 -10°~10° 档板角度。
  const onFloorMove = (e: ThreeEvent<PointerEvent>) => {
    if (!rotating || sim.mode() !== MODE_PADDLE) return;
    const d = sim.devices.find((v) => v.type === "slide");
    if (!d || !e.ray.intersectPlane(plane, hit)) return;
    const t = (d.params.incline * Math.PI) / 180;
    const px = d.x + CAM_S * Math.cos(t) + 0.045 * Math.sin(t);
    const deg = (Math.atan2(-(hit.z - d.z), hit.x - px) * 180) / Math.PI;
    sim.setAngle(deg);
  };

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
      {/* 地面同时作为挡板拖动的射线接收面。 */}
      <mesh
        rotation-x={-Math.PI / 2}
        position-y={-0.8}
        receiveShadow
        onPointerMove={onFloorMove}
      >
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
          rotating={rotating && d.type === "slide"}
          onDown={onPaddleDown}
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

      {/* 拖动挡板时禁用相机控制，避免两个交互互相干扰。 */}
      <OrbitControls
        target={[0, 0.2, 0]}
        enabled={!rotating}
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
    <Canvas shadows dpr={[1, 2]} camera={{ position: [-4, 8, 9], fov: 45 }}>
      <color attach="background" args={["#dfe3e6"]} />
      <SceneContent sim={sim} />
    </Canvas>
  );
}