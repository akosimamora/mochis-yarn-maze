// Mochi the cat, modelled from smooth-shaded primitives only.
// Every curved surface uses dense segments and smooth normals: no facets.
import * as THREE from '../vendor/three.min.js';

const ORANGE = 0xf59b42;
const CREAM = 0xfff1dd;
const DARK = 0x3a2a20;
const PINK = 0xff8fab;

function ball(r, color, sx = 1, sy = 1, sz = 1) {
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(r, 40, 28),
    new THREE.MeshStandardMaterial({ color, roughness: 0.75, metalness: 0 }),
  );
  mesh.scale.set(sx, sy, sz);
  mesh.castShadow = true;
  return mesh;
}

// Builds Mochi facing +Z. Returns { group, animate(speed, t) } where
// animate trots the legs, bobs the body and sways the tail.
export function buildCat() {
  const cat = new THREE.Group();

  const body = ball(0.34, ORANGE, 0.92, 0.86, 1.25);
  body.position.y = 0.42;
  cat.add(body);

  const belly = ball(0.27, CREAM, 0.8, 0.72, 1.05);
  belly.position.set(0, 0.34, 0.1);
  cat.add(belly);

  // Back stripes: thin tori hugging the body.
  for (let i = 0; i < 3; i++) {
    const stripe = new THREE.Mesh(
      new THREE.TorusGeometry(0.315 - i * 0.012, 0.028, 12, 40),
      new THREE.MeshStandardMaterial({ color: 0xd97c2b, roughness: 0.8 }),
    );
    stripe.position.set(0, 0.44, -0.05 - i * 0.17);
    stripe.scale.set(0.94, 0.88, 1);
    cat.add(stripe);
  }

  const head = new THREE.Group();
  head.position.set(0, 0.72, 0.42);
  const skull = ball(0.27, ORANGE, 1, 0.94, 0.96);
  head.add(skull);
  const muzzle = ball(0.15, CREAM, 1.05, 0.72, 0.8);
  muzzle.position.set(0, -0.09, 0.17);
  head.add(muzzle);
  const nose = ball(0.045, PINK, 1.25, 0.8, 0.7);
  nose.position.set(0, -0.03, 0.31);
  head.add(nose);
  for (const side of [-1, 1]) {
    const eye = ball(0.042, DARK, 1, 1.35, 0.6);
    eye.position.set(side * 0.11, 0.05, 0.235);
    head.add(eye);
    const glint = ball(0.014, 0xffffff);
    glint.position.set(side * 0.125, 0.085, 0.265);
    head.add(glint);
    const ear = new THREE.Mesh(
      new THREE.ConeGeometry(0.11, 0.24, 28),
      new THREE.MeshStandardMaterial({ color: ORANGE, roughness: 0.75 }),
    );
    ear.position.set(side * 0.16, 0.26, -0.02);
    ear.rotation.z = side * -0.28;
    ear.castShadow = true;
    head.add(ear);
    const innerEar = new THREE.Mesh(
      new THREE.ConeGeometry(0.06, 0.15, 24),
      new THREE.MeshStandardMaterial({ color: PINK, roughness: 0.85 }),
    );
    innerEar.position.set(side * 0.155, 0.25, 0.045);
    innerEar.rotation.z = side * -0.28;
    head.add(innerEar);
    const cheek = ball(0.055, 0xffb3c1, 1, 0.7, 0.45);
    cheek.position.set(side * 0.19, -0.08, 0.17);
    head.add(cheek);
  }
  cat.add(head);

  // Legs pivot at the shoulder/hip so the trot reads clearly.
  const legs = [];
  const legGeo = new THREE.CapsuleGeometry(0.075, 0.2, 10, 20);
  const legMat = new THREE.MeshStandardMaterial({ color: ORANGE, roughness: 0.8 });
  const pawMat = new THREE.MeshStandardMaterial({ color: CREAM, roughness: 0.85 });
  for (const [lx, lz] of [[-0.17, 0.26], [0.17, 0.26], [-0.17, -0.3], [0.17, -0.3]]) {
    const leg = new THREE.Group();
    leg.position.set(lx, 0.34, lz);
    const limb = new THREE.Mesh(legGeo, legMat);
    limb.position.y = -0.15;
    limb.castShadow = true;
    leg.add(limb);
    const paw = ball(0.085, 0xffffff, 1, 0.62, 1.25);
    paw.material = pawMat;
    paw.position.set(0, -0.3, 0.035);
    leg.add(paw);
    cat.add(leg);
    legs.push(leg);
  }

  // Tail: a smooth tube along a curling curve, wagged from its base.
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0.52, -0.42);
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.05, 0.22, -0.24),
    new THREE.Vector3(0.16, 0.48, -0.3),
    new THREE.Vector3(0.3, 0.62, -0.16),
  ]);
  const tail = new THREE.Mesh(
    new THREE.TubeGeometry(curve, 36, 0.07, 16, false),
    new THREE.MeshStandardMaterial({ color: ORANGE, roughness: 0.8 }),
  );
  tail.castShadow = true;
  tailPivot.add(tail);
  const tailTip = ball(0.085, CREAM);
  tailTip.position.set(0.3, 0.62, -0.16);
  tailPivot.add(tailTip);
  cat.add(tailPivot);

  // A little pink collar with a gold bell.
  const collar = new THREE.Mesh(
    new THREE.TorusGeometry(0.21, 0.035, 14, 40),
    new THREE.MeshStandardMaterial({ color: PINK, roughness: 0.6 }),
  );
  collar.position.set(0, 0.6, 0.34);
  collar.rotation.x = Math.PI / 2 - 0.35;
  cat.add(collar);
  const bell = new THREE.Mesh(
    new THREE.SphereGeometry(0.055, 24, 18),
    new THREE.MeshStandardMaterial({ color: 0xffd166, roughness: 0.3, metalness: 0.7 }),
  );
  bell.position.set(0, 0.44, 0.5);
  cat.add(bell);

  let trotPhase = 0;
  function animate(speed, t, dt) {
    trotPhase += dt * (4 + speed * 5.2);
    const swing = Math.min(1, speed / 3) * 0.75;
    legs[0].rotation.x = Math.sin(trotPhase) * swing;
    legs[3].rotation.x = Math.sin(trotPhase) * swing;
    legs[1].rotation.x = Math.sin(trotPhase + Math.PI) * swing;
    legs[2].rotation.x = Math.sin(trotPhase + Math.PI) * swing;
    body.position.y = 0.42 + Math.abs(Math.sin(trotPhase)) * 0.035 * Math.min(1, speed / 2);
    head.position.y = 0.72 + Math.sin(t * 2.1) * 0.012;
    head.rotation.y = Math.sin(t * 0.7) * 0.08 * (speed < 0.4 ? 1 : 0.25);
    tailPivot.rotation.y = Math.sin(t * 2.6) * 0.32;
    tailPivot.rotation.x = Math.sin(trotPhase * 0.5) * 0.1 * Math.min(1, speed / 2);
  }

  return { group: cat, animate };
}
