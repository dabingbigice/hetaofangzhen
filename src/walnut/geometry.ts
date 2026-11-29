// 核桃仁可视化与碰撞模型：三类仁共用生成逻辑，外形和质量略有区别。
import * as THREE from "three";
import * as CANNON from "cannon-es";

// 半仁、四分之一仁和碎仁三种可生成类型。
export type WalnutKind = "half" | "quarter" | "fragment";

export const WALNUT_KINDS: WalnutKind[] = ["half", "quarter", "fragment"];

// UI 使用的中文名称。
export const KIND_LABEL: Record<WalnutKind, string> = {
  half: "1/2仁",
  quarter: "1/4仁",
  fragment: "碎仁",
};

// 单位球缩放系数，让不同种类看起来具有真实尺寸差异。
const KIND_SCALE: Record<WalnutKind, number> = {
  half: 0.037,
  quarter: 0.024,
  fragment: 0.013,
};

// 从高细分球体出发，逐顶点添加褶皱、沟槽和瓣状轮廓，再写入顶点颜色。
export function makeWalnutGeometry(kind: WalnutKind): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(1, 32, 22);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  const v = new THREE.Vector3();
  const p = new THREE.Vector3();

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).normalize();
    // 多个正弦波叠加形成自然褶皱，groove 用于沟槽和颜色深浅。
    const wrinkle =
      Math.sin(v.x * 9 + Math.sin(v.y * 7)) *
      Math.sin(v.y * 8 + v.z * 5) *
      Math.sin(v.z * 7 + v.x * 4);
    let r: number;
    let groove = 0;

    if (kind === "half") {
      // 半仁：中央沟槽 + 两侧瓣状鼓起，底部压平模拟切面。
      groove = Math.exp(-Math.pow(v.x / 0.28, 2));
      const lobes =
        0.1 * Math.exp(-Math.pow((v.x - 0.55) / 0.45, 2)) +
        0.1 * Math.exp(-Math.pow((v.x + 0.55) / 0.45, 2));
      r = 1 - 0.22 * groove + lobes + 0.05 * wrinkle;
      p.copy(v).multiplyScalar(r);
      p.y *= 0.72;
      p.z *= 0.88;
      if (p.y < -0.25) p.y = -0.25 - (p.y + 0.25) * 0.25;
    } else if (kind === "quarter") {
      // 四分之一仁：沟槽偏在一侧，整体更小更圆。
      groove = Math.exp(-Math.pow((v.x + 0.62) / 0.3, 2));
      const lobe = 0.12 * Math.exp(-Math.pow((v.x - 0.4) / 0.5, 2));
      r = 0.95 - 0.35 * groove + lobe + 0.06 * wrinkle;
      p.copy(v).multiplyScalar(r);
      p.y *= 0.75;
      p.z *= 0.9;
      if (p.y < -0.25) p.y = -0.25 - (p.y + 0.25) * 0.25;
    } else {
      // 碎仁：更强的不规则褶皱，不加规则沟槽。
      const w2 =
        Math.sin(v.x * 13 + v.y * 7) *
        Math.sin(v.y * 11 + v.z * 9) *
        Math.sin(v.z * 12 + v.x * 5);
      r = 0.85 + 0.3 * w2;
      p.copy(v).multiplyScalar(r);
      p.y *= 0.8;
    }

    // 先缩放到实际米制尺寸，再根据褶皱和沟槽计算棕黄色顶点色。
    p.multiplyScalar(KIND_SCALE[kind]);
    pos.setXYZ(i, p.x, p.y, p.z);

    const shade = 0.82 + 0.18 * (wrinkle * 0.5 + 0.5) - 0.3 * groove;
    colors[i * 3] = 0.72 * shade;
    colors[i * 3 + 1] = 0.6 * shade;
    colors[i * 3 + 2] = 0.45 * shade;
  }
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

// 核桃仁质量（kg）：1/2 仁实测 3~4 g，取中间值 3.5 g；
// 1/4 仁体积约为半仁一半，碎仁按更小块取值，三者比例保持 1 : 0.5 : 0.2。
export const KIND_MASS: Record<WalnutKind, number> = {
  half: 0.0035,
  quarter: 0.00175,
  fragment: 0.0007,
};

// 碰撞体使用 1~3 个球体组合，比直接用复杂渲染网格更稳定且计算更快。
export function makeWalnutBody(
  kind: WalnutKind,
  material: CANNON.Material,
): CANNON.Body {
  const body = new CANNON.Body({
    mass: KIND_MASS[kind],
    material,
    linearDamping: 0.05,
    angularDamping: 0.4,
  });
  if (kind === "half") {
    // 半仁用三球纵向排列，近似瓣状外形。
    body.addShape(new CANNON.Sphere(0.025));
    body.addShape(new CANNON.Sphere(0.021), new CANNON.Vec3(0.0195, 0, 0));
    body.addShape(new CANNON.Sphere(0.021), new CANNON.Vec3(-0.0195, 0, 0));
  } else if (kind === "quarter") {
    // 四分之一仁尺寸更小，同样用三球组合。
    body.addShape(new CANNON.Sphere(0.0165));
    body.addShape(new CANNON.Sphere(0.013), new CANNON.Vec3(0.012, 0, 0));
    body.addShape(new CANNON.Sphere(0.013), new CANNON.Vec3(-0.012, 0, 0));
  } else {
    // 碎仁只用单个小球，减少碰撞计算量。
    body.addShape(new CANNON.Sphere(0.012));
  }
  return body;
}