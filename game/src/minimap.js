// The minimap: a parchment square that fills in as Mochi explores.
// Unexplored cells stay blank; explored walls, yarn, the golden gate
// (once seen) and Mochi herself are drawn each frame.

export class Minimap {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
  }

  draw({ cells, explored, playerCell, exitCell, yarnCells, hintPath, dusk }) {
    const { ctx, canvas } = this;
    const n = cells.length;
    const size = canvas.width;
    const cell = size / n;
    ctx.clearRect(0, 0, size, size);

    // Parchment base with a soft vignette feel.
    ctx.fillStyle = dusk ? '#2c3350' : '#fdf6e3';
    ctx.fillRect(0, 0, size, size);

    // Explored floor tiles.
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        if (!explored[y][x]) continue;
        ctx.fillStyle = (x + y) % 2 ? (dusk ? '#3d4a6b' : '#eaf6df') : (dusk ? '#46557a' : '#f4fbec');
        ctx.fillRect(x * cell, y * cell, cell, cell);
      }
    }

    // Sniff hint trail: paw dots along the true route.
    if (hintPath) {
      ctx.fillStyle = '#ff5d8f';
      for (const p of hintPath) {
        ctx.beginPath();
        ctx.arc((p.x + 0.5) * cell, (p.y + 0.5) * cell, Math.max(2, cell * 0.13), 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Walls of explored cells, drawn as rounded hedge strokes.
    ctx.strokeStyle = dusk ? '#7fd08c' : '#2e7d4f';
    ctx.lineWidth = Math.max(2, cell * 0.16);
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        if (!explored[y][x]) continue;
        const w = cells[y][x].w;
        const x0 = x * cell, y0 = y * cell, x1 = x0 + cell, y1 = y0 + cell;
        if (w[0]) { ctx.moveTo(x0, y0); ctx.lineTo(x1, y0); }
        if (w[1]) { ctx.moveTo(x1, y0); ctx.lineTo(x1, y1); }
        if (w[2]) { ctx.moveTo(x0, y1); ctx.lineTo(x1, y1); }
        if (w[3]) { ctx.moveTo(x0, y0); ctx.lineTo(x0, y1); }
      }
    }
    ctx.stroke();

    // Yarn balls still waiting in explored cells.
    for (const yarn of yarnCells) {
      if (yarn.taken || !explored[yarn.y][yarn.x]) continue;
      ctx.fillStyle = yarn.color;
      ctx.beginPath();
      ctx.arc((yarn.x + 0.5) * cell, (yarn.y + 0.5) * cell, Math.max(2.5, cell * 0.2), 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.85)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }

    // The golden gate, once its cell has been explored: a star marker.
    if (explored[exitCell.y][exitCell.x]) {
      const cx = (exitCell.x + 0.5) * cell, cy = (exitCell.y + 0.5) * cell;
      const r = Math.max(5, cell * 0.42);
      ctx.fillStyle = '#ffb703';
      ctx.strokeStyle = '#b97e04';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const ang = -Math.PI / 2 + (i * Math.PI) / 5;
        const rad = i % 2 ? r * 0.45 : r;
        const px = cx + Math.cos(ang) * rad, py = cy + Math.sin(ang) * rad;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Mochi: an orange dot with ears, ringed in white.
    const px = (playerCell.x + 0.5) * cell, py = (playerCell.y + 0.5) * cell;
    const pr = Math.max(4, cell * 0.3);
    ctx.fillStyle = '#f59b42';
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(px + side * pr * 0.85, py - pr * 0.35);
      ctx.lineTo(px + side * pr * 0.45, py - pr * 1.25);
      ctx.lineTo(px + side * pr * 0.05, py - pr * 0.55);
      ctx.closePath();
      ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(px, py, pr, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
}
