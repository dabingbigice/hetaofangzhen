import * as CANNON from "cannon-es";

function makeWorld(iterations) {
  const world = new CANNON.World({ gravity: new CANNON.Vec3(0, -9.82, 0) });
  world.allowSleep = false;
  world.broadphase = new CANNON.SAPBroadphase(world);
  world.solver.iterations = iterations;
  world.defaultContactMaterial.friction = 0.1;
  world.defaultContactMaterial.restitution = 0;
  return world;
}

const beltMat = new CANNON.Material("belt");
const walMat = new CANNON.Material("walnut");

// 快核桃落带后为什么不减速到带速：检查是否建立"滚动"（接触点速度=带速）
function run(label, opts) {
  const { vx0, beltSpeed, friction, iterations, angDamp } = opts;
  const world = makeWorld(iterations);
  world.addContactMaterial(
    new CANNON.ContactMaterial(beltMat, walMat, { friction, restitution: 0 }),
  );
  const belt = new CANNON.Body({ mass: 0, type: CANNON.Body.KINEMATIC, material: beltMat });
  belt.addShape(new CANNON.Box(new CANNON.Vec3(3.5, 0.1, 0.125)));
  belt.position.set(0, 0.1, 0);
  world.addBody(belt);
  const home = belt.position.clone();

  const w = new CANNON.Body({
    mass: 0.005,
    material: walMat,
    linearDamping: 0.05,
    angularDamping: angDamp,
  });
  w.addShape(new CANNON.Sphere(0.025));
  w.addShape(new CANNON.Sphere(0.021), new CANNON.Vec3(0.0195, 0, 0));
  w.addShape(new CANNON.Sphere(0.021), new CANNON.Vec3(-0.0195, 0, 0));
  w.position.set(0, 0.226, 0);
  w.velocity.set(vx0, 0, 0);
  world.addBody(w);

  const R = 0.025;
  const STEP = 1 / 60;
  const drag = 1 - Math.exp(-8 * STEP);
  for (let f = 0; f <= 180; f++) {
    if (f % 30 === 0) {
      const wz = w.angularVelocity.z;
      const contactV = w.velocity.x + wz * R; // 接触点沿带向速度
      console.log(
        `${label} t=${(f / 60).toFixed(2)}s vx=${w.velocity.x.toFixed(3)} wz=${wz.toFixed(1)} 接触点=${contactV.toFixed(3)} y=${w.position.y.toFixed(4)}`,
      );
    }
    belt.velocity.set(beltSpeed, 0, 0);
    for (let i = 0; i < 4; i++) world.step(STEP / 4);
    belt.position.copy(home);
    // 复现 WalnutSim.step 的带面拖曳：落在带上的核桃质心速度向带速收敛
    if (opts.drag && w.position.y >= 0.1 && w.position.y <= 0.35) {
      w.velocity.x += (beltSpeed - w.velocity.x) * drag;
      w.velocity.z += (0 - w.velocity.z) * drag;
    }
  }
  console.log("");
}

run("现状: μ=0.5, angDamp=0.4, iter=6", { vx0: 2.0, beltSpeed: 0.4, friction: 0.5, iterations: 6, angDamp: 0.4 });
run("拖曳修正: drag=true, μ=0.5, angDamp=0.4", { vx0: 2.0, beltSpeed: 0.4, friction: 0.5, iterations: 6, angDamp: 0.4, drag: true });
run("高角阻尼: μ=0.5, angDamp=0.98, iter=6", { vx0: 2.0, beltSpeed: 0.4, friction: 0.5, iterations: 6, angDamp: 0.98 });
run("高迭代: μ=0.5, angDamp=0.4, iter=30", { vx0: 2.0, beltSpeed: 0.4, friction: 0.5, iterations: 30, angDamp: 0.4 });
