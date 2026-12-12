// Mochi's Yarn Maze — game logic: levels, movement with hedge collision,
// yarn collecting, the sniff hint, day/dusk, HUD and overlays.
// The maze itself lives in maze.js, the island in world.js, Mochi in
// cat.js, the parchment map in minimap.js and the synth in audio.js.
import * as THREE from '../vendor/three.min.js';
import { genMaze, bfsPath, scatterCells, mulberry32 } from './maze.js';
import { buildLevel, buildGate, buildYarn, buildClouds, cellToWorld, worldToCell, CELL } from './world.js';
import { buildCat } from './cat.js';
import { Minimap } from './minimap.js';
import { SoundBox } from './audio.js';

const params = new URLSearchParams(location.search);
const SHOT = params.get('shot'); // title | play | dusk | win (screenshot staging)
const BASE_SEED = Number(params.get('seed') || (SHOT ? 7 : Math.floor(Math.random() * 1e9)));

const $ = (id) => document.getElementById(id);
const hud = {
  level: $('hudLevel'), time: $('hudTime'), steps: $('hudSteps'),
  yarn: $('hudYarn'), sniff: $('hudSniff'),
};
const minimap = new Minimap($('minimap'));
const sound = new SoundBox();

// ---------- renderer / scene ----------
const renderer = new THREE.WebGLRenderer({ canvas: $('scene'), antialias: true });
renderer.setPixelRatio(SHOT ? 1 : Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9fdcff);
scene.fog = new THREE.Fog(0xcdeffd, 42, 110);

const camera = new THREE.PerspectiveCamera(46, 1, 0.1, 240);

const hemi = new THREE.HemisphereLight(0xcfeaff, 0x7fae6a, 0.95);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff2d8, 2.5);
sun.castShadow = true;
sun.shadow.mapSize.set(SHOT ? 1024 : 2048, SHOT ? 1024 : 2048);
sun.shadow.bias = -0.0004;
scene.add(sun, sun.target);

const clouds = buildClouds(mulberry32(BASE_SEED ^ 0x9e37));
scene.add(clouds);

// Stars that fade in at dusk.
const starGeo = new THREE.BufferGeometry();
{
  const pts = [];
  const rng = mulberry32(4242);
  for (let i = 0; i < 700; i++) {
    const a = rng() * Math.PI * 2, e = Math.acos(rng() * 0.95);
    const r = 95;
    pts.push(r * Math.sin(e) * Math.cos(a), r * Math.cos(e) + 4, r * Math.sin(e) * Math.sin(a));
  }
  starGeo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
}
const starMat = new THREE.PointsMaterial({
  color: 0xffffff, size: 0.55, transparent: true, opacity: 0, depthWrite: false,
});
scene.add(new THREE.Points(starGeo, starMat));

const cat = buildCat();
scene.add(cat.group);
const { gate, star: gateStar, beacon } = buildGate();
scene.add(gate);

// ---------- particles (collect sparkles + win confetti) ----------
const particles = [];
const particleGeo = new THREE.SphereGeometry(0.07, 12, 10);
function burst(pos, colors, count = 22, power = 2.6) {
  for (let i = 0; i < count; i++) {
    const mat = new THREE.MeshBasicMaterial({ color: colors[i % colors.length], transparent: true });
    const m = new THREE.Mesh(particleGeo, mat);
    m.position.copy(pos);
    const a = Math.random() * Math.PI * 2;
    particles.push({
      mesh: m, life: 0, ttl: 0.8 + Math.random() * 0.5,
      vx: Math.cos(a) * power * (0.4 + Math.random() * 0.8),
      vy: 2.2 + Math.random() * 2.2,
      vz: Math.sin(a) * power * (0.4 + Math.random() * 0.8),
    });
    scene.add(m);
  }
}
function stepParticles(dt) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.life += dt;
    if (p.life >= p.ttl) {
      scene.remove(p.mesh);
      p.mesh.material.dispose();
      particles.splice(i, 1);
      continue;
    }
    p.vy -= 6.5 * dt;
    p.mesh.position.x += p.vx * dt;
    p.mesh.position.y += p.vy * dt;
    p.mesh.position.z += p.vz * dt;
    p.mesh.material.opacity = 1 - p.life / p.ttl;
    const s = 1 - (p.life / p.ttl) * 0.5;
    p.mesh.scale.setScalar(s);
  }
}

// ---------- game state ----------
const YARN_COLORS = ['#ff5d8f', '#4cc9f0', '#b388ff', '#ffd166', '#06d6a0', '#ff8fab', '#f4845f'];
const game = {
  state: 'title', // title | playing | won
  level: 1,
  n: 9,
  cells: null,
  colliders: [],
  levelGroup: null,
  startCell: { x: 0, y: 8 },
  exitCell: { x: 8, y: 0 },
  yarn: [], // {x, y, color, taken, mesh}
  explored: [],
  pos: new THREE.Vector3(),
  vel: new THREE.Vector2(),
  facing: 0,
  time: 0,
  distance: 0,
  steps: 0,
  stepAcc: 0,
  yarnGot: 0,
  sniffs: 1,
  hintPath: null,
  hintUntil: 0,
  hintMeshes: [],
  parTime: 60,
  dusk: false,
  duskMix: 0,
  bumpAt: 0,
};

function fmtTime(s) {
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${m}:${String(sec).padStart(2, '0')}`;
}

let toastTimer = 0;
function toast(msg) {
  const el = $('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2400);
}

function loadLevel(level) {
  game.level = level;
  game.n = Math.min(9 + (level - 1) * 2, 19);
  const n = game.n;
  const rng = mulberry32(BASE_SEED + level * 7919);
  game.cells = genMaze(n, rng);
  game.startCell = { x: 0, y: n - 1 };
  game.exitCell = { x: n - 1, y: 0 };
  const solution = bfsPath(game.cells, game.startCell.x, game.startCell.y, game.exitCell.x, game.exitCell.y);
  game.parTime = Math.round((solution ? solution.length : n * 2) * CELL / 3.1 * 1.45);

  if (game.levelGroup) {
    scene.remove(game.levelGroup);
    game.levelGroup.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material && o.material.map) o.material.map.dispose();
      if (o.material) o.material.dispose();
    });
  }
  for (const y of game.yarn) if (y.mesh) scene.remove(y.mesh);
  clearHint();

  const { group, colliders } = buildLevel(game.cells, rng);
  game.levelGroup = group;
  game.colliders = colliders;
  scene.add(group);

  const exitW = cellToWorld(n, game.exitCell.x, game.exitCell.y);
  gate.position.set(exitW.x, 0, exitW.z);

  const yarnCount = Math.min(4 + level, 8);
  const spots = scatterCells(n, rng, yarnCount, [
    { ...game.startCell, r: 3 }, { ...game.exitCell, r: 2 },
  ]);
  game.yarn = spots.map((s, i) => {
    const color = YARN_COLORS[i % YARN_COLORS.length];
    const mesh = buildYarn(color);
    const w = cellToWorld(n, s.x, s.y);
    mesh.position.set(w.x, 0.55, w.z);
    scene.add(mesh);
    return { x: s.x, y: s.y, color, taken: false, mesh, phase: rng() * Math.PI * 2 };
  });

  game.explored = Array.from({ length: n }, () => Array(n).fill(false));
  const startW = cellToWorld(n, game.startCell.x, game.startCell.y);
  game.pos.set(startW.x, 0, startW.z);
  game.vel.set(0, 0);
  game.facing = Math.PI; // face into the maze (-Z is north)
  game.time = 0;
  game.distance = 0;
  game.steps = 0;
  game.stepAcc = 0;
  game.yarnGot = 0;
  game.sniffs = 1;
  reveal(game.startCell.x, game.startCell.y);

  // Sun shadow frustum hugs the island.
  const ext = n + 7;
  Object.assign(sun.shadow.camera, { left: -ext, right: ext, top: ext, bottom: -ext, near: 1, far: 90 });
  sun.shadow.camera.updateProjectionMatrix();
  updateHud();
}

function reveal(cx, cy) {
  const n = game.n;
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const x = cx + dx, y = cy + dy;
      if (x >= 0 && y >= 0 && x < n && y < n) game.explored[y][x] = true;
    }
  }
}

function updateHud() {
  hud.level.textContent = `Level ${game.level} · ${game.n}×${game.n}`;
  hud.time.textContent = fmtTime(game.time);
  hud.steps.textContent = String(game.steps);
  hud.yarn.textContent = `${game.yarnGot}/${game.yarn.length}`;
  hud.sniff.textContent = String(game.sniffs);
  $('btnSniff').disabled = game.sniffs <= 0 || game.state !== 'playing';
}

// ---------- hint trail ----------
function clearHint() {
  for (const m of game.hintMeshes) scene.remove(m);
  game.hintMeshes = [];
  game.hintPath = null;
}
function useSniff(now) {
  if (game.state !== 'playing') return;
  if (game.sniffs <= 0) { toast('No sniffs left — find a yarn ball! 🧶'); return; }
  const cell = worldToCell(game.n, game.pos.x, game.pos.z);
  const path = bfsPath(game.cells, cell.x, cell.y, game.exitCell.x, game.exitCell.y);
  if (!path) return;
  game.sniffs--;
  clearHint();
  game.hintPath = path;
  game.hintUntil = now + 6;
  const pawGeo = new THREE.SphereGeometry(0.13, 16, 12);
  const pawMat = new THREE.MeshBasicMaterial({ color: 0xff5d8f, transparent: true, opacity: 0.9 });
  path.forEach((p, i) => {
    if (i === 0) return;
    const w = cellToWorld(game.n, p.x, p.y);
    const paw = new THREE.Mesh(pawGeo, pawMat);
    paw.scale.set(1, 0.35, 1.3);
    paw.position.set(w.x, 0.09, w.z);
    scene.add(paw);
    game.hintMeshes.push(paw);
  });
  sound.ensure(); sound.sniff();
  toast('Mochi sniffs out the true route! 👃🐾');
  updateHud();
}

// ---------- input ----------
const keys = new Set();
addEventListener('keydown', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
  keys.add(e.key.toLowerCase());
  if (e.key.toLowerCase() === 'h') useSniff(performance.now() / 1000);
  if (e.key.toLowerCase() === 'r' && game.state === 'playing') restart();
  if (e.key === 'Enter') {
    if (game.state === 'title') startGame();
    else if (game.state === 'won') nextLevel();
  }
});
addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));

let camYaw = Math.PI * 0.78;
let camPitch = 0.86;
let camDist = 13;
let dragging = null;
let joyVec = null;
const canvas = $('scene');
canvas.addEventListener('pointerdown', (e) => {
  sound.ensure();
  if (e.pointerType === 'touch' && e.clientX < innerWidth * 0.42 && game.state === 'playing') {
    joyVec = { id: e.pointerId, ox: e.clientX, oy: e.clientY, x: 0, y: 0 };
  } else {
    dragging = { id: e.pointerId, x: e.clientX, y: e.clientY };
  }
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove', (e) => {
  if (dragging && e.pointerId === dragging.id) {
    camYaw -= (e.clientX - dragging.x) * 0.005;
    camPitch = Math.max(0.35, Math.min(1.25, camPitch + (e.clientY - dragging.y) * 0.004));
    dragging.x = e.clientX; dragging.y = e.clientY;
  } else if (joyVec && e.pointerId === joyVec.id) {
    joyVec.x = Math.max(-1, Math.min(1, (e.clientX - joyVec.ox) / 55));
    joyVec.y = Math.max(-1, Math.min(1, (e.clientY - joyVec.oy) / 55));
  }
});
const endPointer = (e) => {
  if (dragging && e.pointerId === dragging.id) dragging = null;
  if (joyVec && e.pointerId === joyVec.id) joyVec = null;
};
canvas.addEventListener('pointerup', endPointer);
canvas.addEventListener('pointercancel', endPointer);
canvas.addEventListener('wheel', (e) => {
  camDist = Math.max(7.5, Math.min(21, camDist + e.deltaY * 0.012));
}, { passive: true });

function inputVector() {
  let x = 0, y = 0;
  if (keys.has('w') || keys.has('arrowup')) y -= 1;
  if (keys.has('s') || keys.has('arrowdown')) y += 1;
  if (keys.has('a') || keys.has('arrowleft')) x -= 1;
  if (keys.has('d') || keys.has('arrowright')) x += 1;
  if (joyVec && (Math.abs(joyVec.x) > 0.12 || Math.abs(joyVec.y) > 0.12)) {
    x = joyVec.x; y = joyVec.y;
  }
  const len = Math.hypot(x, y);
  if (len > 1) { x /= len; y /= len; }
  return { x, y };
}

// ---------- flow ----------
function startGame() {
  sound.ensure(); sound.click();
  $('titleOverlay').classList.add('hidden');
  game.state = 'playing';
  toast('Find the golden gate! ✨');
  updateHud();
}
function restart() {
  sound.ensure(); sound.click();
  loadLevel(game.level);
  game.state = 'playing';
  $('winOverlay').classList.add('hidden');
  toast('Back to the start, Mochi! 🐱');
}
function nextLevel() {
  sound.ensure(); sound.click();
  $('winOverlay').classList.add('hidden');
  loadLevel(game.level + 1);
  game.state = 'playing';
  toast(`Level ${game.level} — the maze grows! 🌿`);
}
function win() {
  game.state = 'won';
  sound.win();
  const exitW = cellToWorld(game.n, game.exitCell.x, game.exitCell.y);
  burst(new THREE.Vector3(exitW.x, 1.6, exitW.z),
    [0xffd166, 0xff5d8f, 0x4cc9f0, 0x06d6a0], 70, 3.6);
  const yarnFrac = game.yarn.length ? game.yarnGot / game.yarn.length : 1;
  let stars = 1;
  if (game.time <= game.parTime * 1.25) stars++;
  if (yarnFrac >= 0.6 && game.time <= game.parTime * 1.6) stars++;
  $('stars').textContent = '★★★'.slice(0, stars) + '☆☆☆'.slice(0, 3 - stars);
  $('winTime').textContent = fmtTime(game.time);
  $('winSteps').textContent = String(game.steps);
  $('winYarn').textContent = `${game.yarnGot}/${game.yarn.length}`;
  $('winNote').textContent =
    stars === 3 ? 'A flawless garden run — Mochi is very smug.' :
    stars === 2 ? 'Swift paws! A little more yarn for three stars.' :
    'Out at last! Sniff hints and yarn will speed the next run.';
  $('winOverlay').classList.remove('hidden');
  updateHud();
}

$('btnStart').addEventListener('click', startGame);
$('btnNext').addEventListener('click', nextLevel);
$('btnRestart').addEventListener('click', restart);
$('btnSniff').addEventListener('click', () => useSniff(performance.now() / 1000));
$('btnDusk').addEventListener('click', (e) => {
  game.dusk = !game.dusk;
  e.currentTarget.textContent = game.dusk ? '☀️ Day' : '🌇 Dusk';
  sound.ensure(); sound.click();
});
$('btnSound').addEventListener('click', (e) => {
  sound.ensure();
  const muted = sound.toggleMute();
  e.currentTarget.textContent = muted ? '🔇 Muted' : '🔊 Sound';
});

// ---------- movement + collision ----------
function collides(x, z) {
  const r = 0.34;
  for (const c of game.colliders) {
    const nx = Math.max(c.minX, Math.min(x, c.maxX));
    const nz = Math.max(c.minZ, Math.min(z, c.maxZ));
    const dx = x - nx, dz = z - nz;
    if (dx * dx + dz * dz < r * r) return true;
  }
  return false;
}

function stepGame(dt, now) {
  if (game.state !== 'playing') return;
  game.time += dt;
  const input = inputVector();
  // Camera-relative ground directions.
  const fwd = { x: -Math.sin(camYaw), z: -Math.cos(camYaw) };
  const right = { x: -fwd.z, z: fwd.x };
  const wishX = right.x * input.x - fwd.x * input.y;
  const wishZ = right.z * input.x - fwd.z * input.y;
  const MAX = 4.7;
  const accel = 26;
  game.vel.x += wishX * accel * dt;
  game.vel.y += wishZ * accel * dt;
  const damp = Math.exp(-7.5 * dt);
  if (!input.x && !input.y) { game.vel.x *= damp; game.vel.y *= damp; }
  const speed = game.vel.length();
  if (speed > MAX) game.vel.multiplyScalar(MAX / speed);

  const nx = game.pos.x + game.vel.x * dt;
  if (!collides(nx, game.pos.z)) game.pos.x = nx;
  else if (Math.abs(game.vel.x) > 1.6 && now - game.bumpAt > 0.45) { sound.bump(); game.bumpAt = now; }
  const nz = game.pos.z + game.vel.y * dt;
  if (!collides(game.pos.x, nz)) game.pos.z = nz;
  else if (Math.abs(game.vel.y) > 1.6 && now - game.bumpAt > 0.45) { sound.bump(); game.bumpAt = now; }

  const moved = speed * dt;
  game.distance += moved;
  game.stepAcc += moved;
  if (game.stepAcc > 0.58) {
    game.stepAcc = 0;
    game.steps++;
    if (speed > 0.6) sound.step();
  }
  if (speed > 0.35) {
    const target = Math.atan2(game.vel.x, game.vel.y);
    let diff = target - game.facing;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    game.facing += diff * Math.min(1, dt * 11);
  }

  const cell = worldToCell(game.n, game.pos.x, game.pos.z);
  reveal(cell.x, cell.y);

  for (const yarn of game.yarn) {
    if (yarn.taken) continue;
    const w = cellToWorld(game.n, yarn.x, yarn.y);
    if (Math.hypot(game.pos.x - w.x, game.pos.z - w.z) < 0.82) {
      yarn.taken = true;
      yarn.mesh.visible = false;
      game.yarnGot++;
      game.sniffs++;
      sound.collect();
      burst(new THREE.Vector3(w.x, 0.8, w.z), [new THREE.Color(yarn.color).getHex(), 0xffffff], 20, 2);
      toast(`Yarn collected! +1 sniff 🧶 (${game.yarnGot}/${game.yarn.length})`);
      updateHud();
    }
  }

  const exitW = cellToWorld(game.n, game.exitCell.x, game.exitCell.y);
  if (Math.hypot(game.pos.x - exitW.x, game.pos.z - exitW.z) < 0.85) win();
  if (game.hintPath && now > game.hintUntil) clearHint();
  updateHud();
}

// ---------- day / dusk ----------
const DAY = {
  bg: new THREE.Color(0x9fdcff), fog: new THREE.Color(0xcdeffd),
  sun: new THREE.Color(0xfff2d8), sunI: 2.5, hemiI: 0.95,
  sunPos: new THREE.Vector3(16, 26, 10),
};
const DUSK = {
  bg: new THREE.Color(0x35406e), fog: new THREE.Color(0x4a4a78),
  sun: new THREE.Color(0xff9e64), sunI: 1.5, hemiI: 0.5,
  sunPos: new THREE.Vector3(-20, 7, 6),
};
function applySky() {
  const m = game.duskMix;
  scene.background.copy(DAY.bg).lerp(DUSK.bg, m);
  scene.fog.color.copy(DAY.fog).lerp(DUSK.fog, m);
  sun.color.copy(DAY.sun).lerp(DUSK.sun, m);
  sun.intensity = DAY.sunI + (DUSK.sunI - DAY.sunI) * m;
  hemi.intensity = DAY.hemiI + (DUSK.hemiI - DAY.hemiI) * m;
  sun.position.copy(DAY.sunPos).lerp(DUSK.sunPos, m);
  starMat.opacity = m * 0.95;
  beacon.material.opacity = 0.13 + m * 0.14;
}

// ---------- main loop ----------
function resize() {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

const camTarget = new THREE.Vector3();
let last = performance.now() / 1000;
let elapsed = 0;
function frame() {
  requestAnimationFrame(frame);
  const now = performance.now() / 1000;
  const dt = Math.min(0.05, now - last);
  last = now;
  elapsed += dt;

  game.duskMix += ((game.dusk ? 1 : 0) - game.duskMix) * Math.min(1, dt * 2.2);
  applySky();
  stepGame(dt, now);
  stepParticles(dt);

  // Cat placement + animation.
  cat.group.position.copy(game.pos);
  cat.group.rotation.y = game.facing;
  const speed = game.state === 'playing' ? game.vel.length() : 0;
  cat.animate(speed, elapsed, dt);

  // Yarn bob and spin; gate star twirls; beacon breathes.
  for (const yarn of game.yarn) {
    if (yarn.taken) continue;
    yarn.mesh.position.y = 0.55 + Math.sin(elapsed * 2.4 + yarn.phase) * 0.11;
    yarn.mesh.rotation.y += dt * 1.4;
  }
  gateStar.rotation.y += dt * 2;
  gateStar.position.y = 2.85 + Math.sin(elapsed * 2) * 0.09;
  clouds.rotation.y += dt * 0.006;
  for (const cloud of clouds.children) cloud.position.y += Math.sin(elapsed * 0.4 + cloud.position.x) * dt * 0.08;
  for (const paw of game.hintMeshes) {
    const s = 1 + Math.sin(elapsed * 5 + paw.position.x) * 0.18;
    paw.scale.set(s, 0.35, 1.3 * s);
  }

  // Camera: title orbits the island; play follows Mochi.
  if (game.state === 'title') {
    const r = game.n * 2.05;
    const a = elapsed * 0.07 + 0.8;
    camera.position.set(Math.cos(a) * r, game.n * 1.25, Math.sin(a) * r);
    camera.lookAt(0, 0, 0);
  } else {
    camTarget.lerp(new THREE.Vector3(game.pos.x, 0.6, game.pos.z), Math.min(1, dt * 5));
    const dist = camDist + (game.state === 'won' ? 2.5 : 0);
    camera.position.set(
      camTarget.x + Math.sin(camYaw) * Math.cos(camPitch) * dist,
      camTarget.y + Math.sin(camPitch) * dist,
      camTarget.z + Math.cos(camYaw) * Math.cos(camPitch) * dist,
    );
    camera.lookAt(camTarget);
  }

  const cell = worldToCell(game.n, game.pos.x, game.pos.z);
  minimap.draw({
    cells: game.cells, explored: game.explored, playerCell: cell,
    exitCell: game.exitCell, yarnCells: game.yarn,
    hintPath: game.hintPath, dusk: game.duskMix > 0.5,
  });

  renderer.render(scene, camera);
}

// ---------- boot + screenshot staging ----------
loadLevel(SHOT === 'play' || SHOT === 'dusk' ? 2 : 1);
camTarget.set(game.pos.x, 0.6, game.pos.z);

if (SHOT === 'play' || SHOT === 'dusk' || SHOT === 'win') {
  $('titleOverlay').classList.add('hidden');
  game.state = 'playing';
  const solution = bfsPath(game.cells, game.startCell.x, game.startCell.y, game.exitCell.x, game.exitCell.y);
  const at = solution[Math.floor(solution.length * (SHOT === 'win' ? 1 : 0.68))];
  const w = cellToWorld(game.n, at.x, at.y);
  game.pos.set(w.x, 0, w.z);
  game.facing = Math.PI * 0.85;
  for (const p of solution.slice(0, Math.floor(solution.length * 0.82))) reveal(p.x, p.y);
  reveal(at.x, at.y);
  reveal(game.exitCell.x, game.exitCell.y);
  game.time = SHOT === 'win' ? 74 : 37;
  game.steps = SHOT === 'win' ? 132 : 64;
  game.yarn.slice(0, 2).forEach((y) => { y.taken = true; y.mesh.visible = false; });
  game.yarnGot = 2;
  game.sniffs = 2;
  camYaw = Math.PI * 0.82;
  camPitch = 0.66;
  camDist = 12.5;
  camTarget.set(game.pos.x, 0.6, game.pos.z);
  if (SHOT === 'dusk') {
    game.dusk = true;
    game.duskMix = 1;
    $('btnDusk').textContent = '☀️ Day';
    game.sniffs = 3;
    useSniff(performance.now() / 1000);
    game.hintUntil = Infinity;
  }
  if (SHOT === 'win') { game.state = 'playing'; win(); }
  updateHud();
}

// A small handle for automated play-testing.
window.__maze = { game, loadLevel, startGame, useSniff, collides, win, version: 1 };

frame();
