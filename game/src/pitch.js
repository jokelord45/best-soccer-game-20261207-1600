// Pitch, stands and goals: everything painted behind the players.
"use strict";
const crowdDots = (() => {
  const rnd = seededRandom(20261207), dots = [];
  const palette = ["#ffd166", "#ef476f", "#0fb5a8", "#f4f1de", "#7fb3d5", "#f7a072"];
  for (let i = 0; i < 900; i++) {
    const top = rnd() < 0.5;
    dots.push({ x: 24 + rnd() * (W - 48), y: top ? 58 + rnd() * 34 : H - 62 + rnd() * 34,
                c: palette[Math.floor(rnd() * palette.length)], p: rnd() * Math.PI * 2 });
  }
  return dots;
})();

function drawStands(ctx, time, excitement) {
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, "#0a2438"); grad.addColorStop(0.5, "#0d3b2e"); grad.addColorStop(1, "#0a2438");
  ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "#123c5c"; ctx.fillRect(0, 48, W, 50); ctx.fillRect(0, H - 68, W, 50);
  ctx.fillStyle = "rgba(255,255,255,.14)";
  for (let i = 0; i < 5; i++) { ctx.fillRect(0, 56 + i * 9, W, 1); ctx.fillRect(0, H - 60 + i * 9, W, 1); }
  for (const d of crowdDots) {
    const bounce = Math.sin(time * (2 + excitement * 7) + d.p) * (0.8 + excitement * 3.2);
    ctx.fillStyle = d.c; ctx.beginPath(); ctx.arc(d.x, d.y + bounce, 2.6, 0, 7); ctx.fill();
  }
  // Floodlight glow in the four corners.
  for (const [x, y] of [[40, 40], [W - 40, 40], [40, H - 40], [W - 40, H - 40]]) {
    const g = ctx.createRadialGradient(x, y, 4, x, y, 260);
    g.addColorStop(0, "rgba(255,250,205,.55)"); g.addColorStop(1, "rgba(255,250,205,0)");
    ctx.fillStyle = g; ctx.fillRect(x - 260, y - 260, 520, 520);
    ctx.fillStyle = "#fffbe8"; ctx.beginPath(); ctx.arc(x, y, 7, 0, 7); ctx.fill();
  }
  // Advertising boards along the touchlines.
  ctx.font = "bold 15px Arial, Helvetica, sans-serif"; ctx.textAlign = "center";
  const boards = ["HARBOR FIVE", "GOLDEN BOOT", "PASS • PRESS • SHOOT", "EST. 2026", "EMBER COLA", "TIDE & TURF"];
  boards.forEach((text, i) => {
    const x = 120 + i * 205;
    ctx.fillStyle = i % 2 ? "#073b4c" : "#5c164e"; ctx.fillRect(x - 96, PITCH.y - 24, 192, 20);
    ctx.fillStyle = "#ffffff"; ctx.fillText(text, x, PITCH.y - 9);
  });
}

function drawPitch(ctx) {
  // Mowing stripes.
  const stripes = 12, sw = PITCH.w / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 ? "#1d8a4c" : "#22a055";
    ctx.fillRect(PITCH.x + i * sw, PITCH.y, sw + 1, PITCH.h);
  }
  // Soft vignette so the centre reads brightest.
  const g = ctx.createRadialGradient(PITCH.cx, PITCH.cy, 120, PITCH.cx, PITCH.cy, 760);
  g.addColorStop(0, "rgba(255,255,220,.10)"); g.addColorStop(1, "rgba(0,40,20,.22)");
  ctx.fillStyle = g; ctx.fillRect(PITCH.x, PITCH.y, PITCH.w, PITCH.h);

  ctx.strokeStyle = "rgba(255,255,255,.92)"; ctx.lineWidth = 3;
  ctx.strokeRect(PITCH.x, PITCH.y, PITCH.w, PITCH.h);
  ctx.beginPath(); ctx.moveTo(PITCH.cx, PITCH.y); ctx.lineTo(PITCH.cx, PITCH.b); ctx.stroke();
  ctx.beginPath(); ctx.arc(PITCH.cx, PITCH.cy, 82, 0, 7); ctx.stroke();
  ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(PITCH.cx, PITCH.cy, 4, 0, 7); ctx.fill();
  for (const side of [0, 1]) {
    const gx = side ? PITCH.r : PITCH.x, dir = side ? -1 : 1;
    ctx.strokeRect(side ? gx - 150 : gx, PITCH.cy - 150, 150, 300);       // penalty box
    ctx.strokeRect(side ? gx - 62 : gx, PITCH.cy - 82, 62, 164);         // six-yard box
    ctx.beginPath(); ctx.arc(gx + dir * 104, PITCH.cy, 4, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.arc(gx + dir * 104, PITCH.cy, 62, side ? Math.PI * 0.62 : -Math.PI * 0.38,
                             side ? Math.PI * 1.38 : Math.PI * 0.38); ctx.stroke();
    for (const cy of [PITCH.y, PITCH.b]) {                                 // corner arcs
      const a0 = side ? (cy === PITCH.y ? Math.PI / 2 : Math.PI) : (cy === PITCH.y ? 0 : -Math.PI / 2);
      ctx.beginPath(); ctx.arc(gx, cy, 16, a0, a0 + Math.PI / 2); ctx.stroke();
    }
    drawGoal(ctx, gx, dir);
  }
}

function drawGoal(ctx, gx, dir) {
  const depth = 34, top = PITCH.cy - GOAL_HALF, bot = PITCH.cy + GOAL_HALF;
  ctx.fillStyle = "rgba(240,248,255,.30)";
  ctx.fillRect(dir > 0 ? gx - depth : gx, top, depth, GOAL_HALF * 2);
  ctx.strokeStyle = "rgba(255,255,255,.55)"; ctx.lineWidth = 1;
  for (let i = 0; i <= 4; i++) {
    const x = gx - dir * (depth * i / 4);
    ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(x, bot); ctx.stroke();
  }
  for (let i = 0; i <= 6; i++) {
    const y = top + (GOAL_HALF * 2 * i / 6);
    ctx.beginPath(); ctx.moveTo(gx, y); ctx.lineTo(gx - dir * depth, y); ctx.stroke();
  }
  ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(gx, top); ctx.lineTo(gx, bot); ctx.stroke();
  ctx.fillStyle = "#ffd166";
  for (const y of [top, bot]) { ctx.beginPath(); ctx.arc(gx, y, 5, 0, 7); ctx.fill(); }
}
