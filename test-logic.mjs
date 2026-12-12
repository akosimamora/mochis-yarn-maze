// Logic tests: every generated maze is solvable, walls are symmetric,
// and the solution path never crosses a wall. Run: node test-logic.mjs
import { genMaze, bfsPath, wallSegments, mulberry32 } from './game/src/maze.js';

let pass = 0;
let fail = 0;
for (const n of [9, 11, 13, 15, 17, 19]) {
  for (let s = 0; s < 60; s++) {
    const cells = genMaze(n, mulberry32(1000 + s * 131 + n));
    const path = bfsPath(cells, 0, n - 1, n - 1, 0);
    if (path && path.length >= 2 * n - 1) pass++;
    else { fail++; console.log('UNSOLVABLE', n, s); }
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        if (x + 1 < n && cells[y][x].w[1] !== cells[y][x + 1].w[3]) { fail++; console.log('ASYM E', n, s, x, y); }
        if (y + 1 < n && cells[y][x].w[2] !== cells[y + 1][x].w[0]) { fail++; console.log('ASYM S', n, s, x, y); }
      }
    }
    if (path) {
      for (let i = 1; i < path.length; i++) {
        const a = path[i - 1], b = path[i];
        const dx = b.x - a.x, dy = b.y - a.y;
        const wall = dy === -1 ? 0 : dx === 1 ? 1 : dy === 1 ? 2 : 3;
        if (Math.abs(dx) + Math.abs(dy) !== 1 || cells[a.y][a.x].w[wall]) {
          fail++; console.log('PATH CROSSES WALL', n, s, i);
        }
      }
    }
    if (!wallSegments(cells).length) { fail++; console.log('NO WALLS', n, s); }
  }
}
console.log(`solvable mazes: ${pass}/360, failures: ${fail}`);
process.exit(fail ? 1 : 0);
