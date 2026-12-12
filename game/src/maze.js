// Maze generation and pathfinding for Mochi's Yarn Maze.
// A maze is an n x n grid of cells; each cell stores its four walls
// in the order [north, east, south, west].

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const DIRS = [
  { dx: 0, dy: -1, wall: 0, opposite: 2 }, // north
  { dx: 1, dy: 0, wall: 1, opposite: 3 },  // east
  { dx: 0, dy: 1, wall: 2, opposite: 0 },  // south
  { dx: -1, dy: 0, wall: 3, opposite: 1 }, // west
];

// Recursive-backtracker maze, then a light "braid" pass knocks out a few
// extra walls so the maze has loops: a wrong turn costs time, not the run.
export function genMaze(n, rng, braidRatio = 0.09) {
  const cells = [];
  for (let y = 0; y < n; y++) {
    const row = [];
    for (let x = 0; x < n; x++) row.push({ x, y, w: [true, true, true, true], seen: false });
    cells.push(row);
  }
  const stack = [cells[0][0]];
  cells[0][0].seen = true;
  while (stack.length) {
    const cur = stack[stack.length - 1];
    const options = DIRS.filter((d) => {
      const nx = cur.x + d.dx, ny = cur.y + d.dy;
      return nx >= 0 && ny >= 0 && nx < n && ny < n && !cells[ny][nx].seen;
    });
    if (!options.length) { stack.pop(); continue; }
    const d = options[Math.floor(rng() * options.length)];
    const nxt = cells[cur.y + d.dy][cur.x + d.dx];
    cur.w[d.wall] = false;
    nxt.w[d.opposite] = false;
    nxt.seen = true;
    stack.push(nxt);
  }
  // Braid: remove a few interior walls to create shortcuts and loops.
  const extra = Math.floor(n * n * braidRatio);
  for (let i = 0; i < extra; i++) {
    const x = Math.floor(rng() * n), y = Math.floor(rng() * n);
    const d = DIRS[Math.floor(rng() * 4)];
    const nx = x + d.dx, ny = y + d.dy;
    if (nx < 0 || ny < 0 || nx >= n || ny >= n) continue;
    cells[y][x].w[d.wall] = false;
    cells[ny][nx].w[d.opposite] = false;
  }
  for (const row of cells) for (const c of row) delete c.seen;
  return cells;
}

// Breadth-first shortest path between two cells, as a list of {x, y}.
// Used for par time, the sniff hint trail and the logic tests.
export function bfsPath(cells, sx, sy, tx, ty) {
  const n = cells.length;
  const prev = new Map();
  const key = (x, y) => y * n + x;
  const queue = [[sx, sy]];
  prev.set(key(sx, sy), null);
  while (queue.length) {
    const [x, y] = queue.shift();
    if (x === tx && y === ty) break;
    for (const d of DIRS) {
      if (cells[y][x].w[d.wall]) continue;
      const nx = x + d.dx, ny = y + d.dy;
      if (nx < 0 || ny < 0 || nx >= n || ny >= n) continue;
      if (prev.has(key(nx, ny))) continue;
      prev.set(key(nx, ny), [x, y]);
      queue.push([nx, ny]);
    }
  }
  if (!prev.has(key(tx, ty))) return null;
  const path = [];
  let cur = [tx, ty];
  while (cur) { path.push({ x: cur[0], y: cur[1] }); cur = prev.get(key(cur[0], cur[1])); }
  return path.reverse();
}

// Every wall segment of the maze, once each, in cell coordinates.
// A segment is {x, y, horizontal}: the wall on the north edge of cell
// (x, y) when horizontal, on its west edge otherwise. The south and east
// outer borders are emitted as segments of the last row / column + 1.
export function wallSegments(cells) {
  const n = cells.length;
  const segs = [];
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      if (cells[y][x].w[0]) segs.push({ x, y, horizontal: true });
      if (cells[y][x].w[3]) segs.push({ x, y, horizontal: false });
      if (y === n - 1 && cells[y][x].w[2]) segs.push({ x, y: y + 1, horizontal: true });
      if (x === n - 1 && cells[y][x].w[1]) segs.push({ x: x + 1, y, horizontal: false });
    }
  }
  return segs;
}

// Cells whose centre is at least `minDist` steps (Manhattan) from a point,
// shuffled with rng: where yarn balls like to hide.
export function scatterCells(n, rng, count, avoid) {
  const pool = [];
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      if (avoid.some((a) => Math.abs(a.x - x) + Math.abs(a.y - y) < a.r)) continue;
      pool.push({ x, y });
    }
  }
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const picked = [];
  for (const c of pool) {
    if (picked.length >= count) break;
    if (picked.some((p) => Math.abs(p.x - c.x) + Math.abs(p.y - c.y) < 3)) continue;
    picked.push(c);
  }
  return picked;
}
