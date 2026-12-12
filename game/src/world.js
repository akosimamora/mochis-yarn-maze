// The floating pastel island Mochi's maze grows on: hedge walls as
// instanced smooth "pill" shrubs, a checkerboard path, trees, drifting
// clouds, the golden gate and glowing yarn balls.
import * as THREE from '../vendor/three.min.js';
import { wallSegments } from './maze.js';

export const CELL = 2; // world units per maze cell

export function cellToWorld(n, cx, cy) {
  return { x: (cx - (n - 1) / 2) * CELL, z: (cy - (n - 1) / 2) * CELL };
}
export function worldToCell(n, x, z) {
  return {
    x: Math.max(0, Math.min(n - 1, Math.round(x / CELL + (n - 1) / 2))),
    y: Math.max(0, Math.min(n - 1, Math.round(z / CELL + (n - 1) / 2))),
  };
}

function checkerTexture(n, dusk) {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d');
  const step = 512 / n;
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      g.fillStyle = (x + y) % 2 ? (dusk ? '#5b6b8c' : '#f7ead2') : (dusk ? '#66779c' : '#fdf3df');
      g.fillRect(x * step, y * step, step, step);
    }
  }
  // Speckles so the path reads as sandy garden gravel, not a chessboard.
  for (let i = 0; i < 2600; i++) {
    g.fillStyle = `rgba(180,150,105,${0.05 + Math.random() * 0.1})`;
    g.beginPath();
    g.arc(Math.random() * 512, Math.random() * 512, 1 + Math.random() * 2.2, 0, Math.PI * 2);
    g.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function buildIsland(n, rng) {
  const group = new THREE.Group();
  const half = n; // maze spans -n..n in world units
  const islandR = half + 4.6;

  const rock = new THREE.Mesh(
    new THREE.CylinderGeometry(islandR, islandR * 0.34, 4.6, 72, 1),
    new THREE.MeshStandardMaterial({ color: 0xc9a17e, roughness: 0.95, flatShading: false }),
  );
  rock.position.y = -2.32;
  rock.receiveShadow = true;
  group.add(rock);

  const tip = new THREE.Mesh(
    new THREE.ConeGeometry(islandR * 0.34, 3.4, 48),
    new THREE.MeshStandardMaterial({ color: 0xb98d68, roughness: 0.95 }),
  );
  tip.rotation.x = Math.PI;
  tip.position.y = -6.3;
  group.add(tip);

  const grass = new THREE.Mesh(
    new THREE.CylinderGeometry(islandR, islandR * 0.97, 0.34, 72),
    new THREE.MeshStandardMaterial({ color: 0x8fd07a, roughness: 0.9 }),
  );
  grass.position.y = -0.17;
  grass.receiveShadow = true;
  group.add(grass);

  const path = new THREE.Mesh(
    new THREE.PlaneGeometry(n * CELL + 0.7, n * CELL + 0.7),
    new THREE.MeshStandardMaterial({ map: checkerTexture(n, false), roughness: 0.95 }),
  );
  path.rotation.x = -Math.PI / 2;
  path.position.y = 0.02;
  path.receiveShadow = true;
  group.add(path);

  // A ring of smooth trees and flowers outside the maze walls.
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x8a5a3b, roughness: 0.9 });
  const leafMats = [0x4da35e, 0x63b873, 0x3f9254].map(
    (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.85 }));
  const appleMat = new THREE.MeshStandardMaterial({ color: 0xff5d6c, roughness: 0.45 });
  const treeCount = 14;
  for (let i = 0; i < treeCount; i++) {
    const ang = (i / treeCount) * Math.PI * 2 + rng() * 0.3;
    const rad = half + 2.5 + rng() * 1.4;
    const x = Math.cos(ang) * rad, z = Math.sin(ang) * rad;
    if (Math.abs(x) < half + 1.6 && Math.abs(z) < half + 1.6) continue;
    const tree = new THREE.Group();
    const s = 0.85 + rng() * 0.6;
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.19, 0.9, 20), trunkMat);
    trunk.position.y = 0.45;
    trunk.castShadow = true;
    tree.add(trunk);
    for (let b = 0; b < 3; b++) {
      const blob = new THREE.Mesh(
        new THREE.SphereGeometry(0.62 - b * 0.13, 36, 26),
        leafMats[Math.floor(rng() * leafMats.length)],
      );
      blob.position.set((rng() - 0.5) * 0.5, 1.15 + b * 0.42, (rng() - 0.5) * 0.5);
      blob.castShadow = true;
      tree.add(blob);
    }
    for (let a = 0; a < 4; a++) {
      const apple = new THREE.Mesh(new THREE.SphereGeometry(0.085, 20, 14), appleMat);
      const aa = rng() * Math.PI * 2;
      apple.position.set(Math.cos(aa) * 0.55, 1 + rng() * 0.8, Math.sin(aa) * 0.55);
      tree.add(apple);
    }
    tree.position.set(x, 0, z);
    tree.scale.setScalar(s);
    group.add(tree);
  }

  // Scattered grass tufts and tiny flowers on the lawn ring.
  const tuftGeo = new THREE.ConeGeometry(0.09, 0.26, 12);
  const tuftMat = new THREE.MeshStandardMaterial({ color: 0x5cab63, roughness: 0.9 });
  const tufts = new THREE.InstancedMesh(tuftGeo, tuftMat, 220);
  const dummy = new THREE.Object3D();
  let placed = 0;
  while (placed < 220) {
    const ang = rng() * Math.PI * 2;
    const rad = half + 0.8 + rng() * 3.4;
    const x = Math.cos(ang) * rad, z = Math.sin(ang) * rad;
    if (Math.abs(x) < half + 0.55 && Math.abs(z) < half + 0.55) continue;
    dummy.position.set(x, 0.12, z);
    dummy.rotation.set((rng() - 0.5) * 0.35, rng() * Math.PI, (rng() - 0.5) * 0.35);
    dummy.scale.setScalar(0.8 + rng() * 0.9);
    dummy.updateMatrix();
    tufts.setMatrixAt(placed++, dummy.matrix);
  }
  group.add(tufts);
  return group;
}

function buildHedges(cells, rng) {
  const n = cells.length;
  const segs = wallSegments(cells);
  // One elongated smooth sphere per wall segment: a pill-shaped shrub.
  const geo = new THREE.SphereGeometry(0.5, 30, 22);
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.88, metalness: 0 });
  const hedges = new THREE.InstancedMesh(geo, mat, segs.length);
  hedges.castShadow = true;
  hedges.receiveShadow = true;
  const dummy = new THREE.Object3D();
  const greens = [new THREE.Color(0x2f8f52), new THREE.Color(0x3aa35f),
    new THREE.Color(0x27804a), new THREE.Color(0x46b06a)];
  const colliders = [];
  segs.forEach((seg, i) => {
    const cx = seg.horizontal ? seg.x : seg.x - 0.5;
    const cy = seg.horizontal ? seg.y - 0.5 : seg.y;
    const { x, z } = cellToWorld(n, cx, cy);
    dummy.position.set(x, 0.46, z);
    dummy.rotation.set(0, seg.horizontal ? 0 : Math.PI / 2, 0);
    dummy.scale.set(2.18, 0.98 + rng() * 0.12, 0.6);
    dummy.updateMatrix();
    hedges.setMatrixAt(i, dummy.matrix);
    hedges.setColorAt(i, greens[Math.floor(rng() * greens.length)]);
    const t = 0.31; // collider half-thickness, a touch inside the shrub
    if (seg.horizontal) colliders.push({ minX: x - 1.02, maxX: x + 1.02, minZ: z - t, maxZ: z + t });
    else colliders.push({ minX: x - t, maxX: x + t, minZ: z - 1.02, maxZ: z + 1.02 });
  });

  // Pink and white blossoms sprinkled over the hedge tops.
  const blossomGeo = new THREE.SphereGeometry(0.075, 16, 12);
  const blossomMat = new THREE.MeshStandardMaterial({ roughness: 0.6 });
  const blossoms = new THREE.InstancedMesh(blossomGeo, blossomMat, 260);
  const pinks = [new THREE.Color(0xffb3c1), new THREE.Color(0xffffff), new THREE.Color(0xff8fab)];
  for (let i = 0; i < 260; i++) {
    const seg = segs[Math.floor(rng() * segs.length)];
    const cx = seg.horizontal ? seg.x : seg.x - 0.5;
    const cy = seg.horizontal ? seg.y - 0.5 : seg.y;
    const { x, z } = cellToWorld(n, cx, cy);
    const along = (rng() - 0.5) * 1.8;
    dummy.position.set(
      x + (seg.horizontal ? along : (rng() - 0.5) * 0.4),
      0.88 + rng() * 0.14,
      z + (seg.horizontal ? (rng() - 0.5) * 0.4 : along),
    );
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(0.75 + rng() * 0.8);
    dummy.updateMatrix();
    blossoms.setMatrixAt(i, dummy.matrix);
    blossoms.setColorAt(i, pinks[Math.floor(rng() * pinks.length)]);
  }
  const group = new THREE.Group();
  group.add(hedges, blossoms);
  return { group, colliders };
}

export function buildGate() {
  const gate = new THREE.Group();
  const gold = new THREE.MeshStandardMaterial({ color: 0xffc94d, roughness: 0.28, metalness: 0.75 });
  for (const side of [-1, 1]) {
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.17, 1.9, 24), gold);
    pillar.position.set(side * 0.72, 0.95, 0);
    pillar.castShadow = true;
    gate.add(pillar);
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.21, 28, 20), gold);
    orb.position.set(side * 0.72, 2.02, 0);
    gate.add(orb);
  }
  const arch = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.11, 18, 48, Math.PI), gold);
  arch.position.y = 1.9;
  arch.castShadow = true;
  gate.add(arch);
  const star = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.3, 0),
    new THREE.MeshStandardMaterial({
      color: 0xffe08a, roughness: 0.2, metalness: 0.4,
      emissive: 0xffb703, emissiveIntensity: 0.85,
    }),
  );
  star.position.y = 2.85;
  gate.add(star);
  // A soft pillar of light so the way out is worth finding from afar.
  const beacon = new THREE.Mesh(
    new THREE.CylinderGeometry(0.55, 0.85, 7, 32, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0xffd166, transparent: true, opacity: 0.16,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
    }),
  );
  beacon.position.y = 3.5;
  gate.add(beacon);
  const glow = new THREE.PointLight(0xffc94d, 14, 9, 1.8);
  glow.position.y = 1.6;
  gate.add(glow);
  const disc = new THREE.Mesh(
    new THREE.CircleGeometry(0.85, 40),
    new THREE.MeshBasicMaterial({ color: 0xffd166, transparent: true, opacity: 0.35 }),
  );
  disc.rotation.x = -Math.PI / 2;
  disc.position.y = 0.04;
  gate.add(disc);
  return { gate, star, beacon };
}

export function buildYarn(colorHex) {
  const yarn = new THREE.Group();
  const color = new THREE.Color(colorHex);
  const core = new THREE.Mesh(
    new THREE.SphereGeometry(0.3, 36, 26),
    new THREE.MeshStandardMaterial({
      color, roughness: 0.65, emissive: color, emissiveIntensity: 0.28,
    }),
  );
  core.castShadow = true;
  yarn.add(core);
  // Wrapped strands: tori at jaunty angles around the ball.
  const strandMat = new THREE.MeshStandardMaterial({
    color: color.clone().offsetHSL(0, 0, 0.14), roughness: 0.6,
    emissive: color, emissiveIntensity: 0.18,
  });
  for (let i = 0; i < 5; i++) {
    const strand = new THREE.Mesh(new THREE.TorusGeometry(0.295, 0.032, 12, 44), strandMat);
    strand.rotation.set(i * 1.13, i * 0.71, i * 1.97);
    yarn.add(strand);
  }
  const halo = new THREE.Mesh(
    new THREE.CircleGeometry(0.52, 36),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.22 }),
  );
  halo.rotation.x = -Math.PI / 2;
  halo.position.y = -0.42;
  yarn.add(halo);
  return yarn;
}

export function buildClouds(rng) {
  const clouds = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff, roughness: 1, transparent: true, opacity: 0.92,
  });
  for (let i = 0; i < 9; i++) {
    const cloud = new THREE.Group();
    const puffs = 3 + Math.floor(rng() * 3);
    for (let p = 0; p < puffs; p++) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(0.9 + rng() * 0.9, 30, 22), mat);
      puff.position.set(p * 1.05 - puffs * 0.5, (rng() - 0.5) * 0.4, (rng() - 0.5) * 0.8);
      puff.scale.y = 0.62;
      cloud.add(puff);
    }
    const ang = rng() * Math.PI * 2;
    const rad = 17 + rng() * 13;
    cloud.position.set(Math.cos(ang) * rad, 6.5 + rng() * 5, Math.sin(ang) * rad);
    cloud.userData.speed = 0.12 + rng() * 0.22;
    clouds.add(cloud);
  }
  return clouds;
}

// Assemble one level: island + hedges + colliders. Gate, yarn and the cat
// are placed by the game logic in main.js.
export function buildLevel(cells, rng) {
  const n = cells.length;
  const group = new THREE.Group();
  group.add(buildIsland(n, rng));
  const { group: hedges, colliders } = buildHedges(cells, rng);
  group.add(hedges);
  return { group, colliders };
}
