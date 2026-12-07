// Teams, kits and the ball: construction plus all player rendering.
"use strict";
function makeTeams() {
  const players = [];
  for (let team = 0; team < 2; team++) {
    ROLES.forEach((r, i) => {
      const fx = team === 0 ? r.x : 1 - r.x;
      players.push({
        team, role: r.role, pace: r.pace, name: NAMES[team][i], number: [1, 4, 5, 8, 9][i],
        homeX: PITCH.x + fx * PITCH.w, homeY: PITCH.y + r.y * PITCH.h,
        x: 0, y: 0, vx: 0, vy: 0, face: team === 0 ? 0 : Math.PI,
        stamina: 1, tackleCd: 0, kickCd: 0, dive: 0, celebrate: 0, runPhase: Math.random() * 7,
      });
    });
  }
  return players;
}

function resetPositions(players, kickoffTeam) {
  for (const p of players) {
    p.x = p.homeX; p.y = p.homeY; p.vx = p.vy = 0; p.dive = 0;
    p.face = p.team === 0 ? 0 : Math.PI;
  }
  const fw = players.find(p => p.team === kickoffTeam && p.role === "FW");
  fw.x = PITCH.cx + (kickoffTeam === 0 ? -16 : 16); fw.y = PITCH.cy;
  return fw;
}

function drawPlayer(ctx, p, time, isControlled, hasBall) {
  const kit = TEAMS[p.team];
  const speed = Math.hypot(p.vx, p.vy);
  const bob = Math.sin(p.runPhase) * clamp(speed / 220, 0, 1) * 2.2;
  ctx.save(); ctx.translate(p.x, p.y);
  // Shadow.
  ctx.fillStyle = "rgba(0,0,0,.30)";
  ctx.beginPath(); ctx.ellipse(3, 17, 15, 5.5, 0, 0, 7); ctx.fill();
  if (isControlled) {
    ctx.strokeStyle = "#ffd166"; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(0, 15, 19, 8, 0, 0, 7); ctx.stroke();
    ctx.fillStyle = "#ffd166";
    ctx.beginPath(); ctx.moveTo(-6, -34 + Math.sin(time * 6) * 2);
    ctx.lineTo(6, -34 + Math.sin(time * 6) * 2); ctx.lineTo(0, -25 + Math.sin(time * 6) * 2); ctx.fill();
  }
  const diveLean = p.dive * 0.9;
  ctx.rotate(clamp(Math.sin(p.face), -1, 1) * 0.10 + diveLean * (p.vy >= 0 ? 0.5 : -0.5));
  ctx.translate(0, bob - p.celebrate * Math.abs(Math.sin(time * 9 + p.number)) * 9);
  // Legs in stride.
  const stride = Math.sin(p.runPhase) * clamp(speed / 200, 0, 1) * 8;
  ctx.strokeStyle = kit.skin[p.number % 5]; ctx.lineWidth = 5; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(-4, 6); ctx.lineTo(-4 + stride, 17); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(4, 6); ctx.lineTo(4 - stride, 17); ctx.stroke();
  ctx.fillStyle = "#16161d";
  ctx.beginPath(); ctx.arc(-4 + stride, 18, 3.4, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.arc(4 - stride, 18, 3.4, 0, 7); ctx.fill();
  // Shorts and striped shirt.
  ctx.fillStyle = kit.shorts; ctx.fillRect(-8, 1, 16, 8);
  ctx.fillStyle = kit.kit;
  ctx.beginPath(); ctx.roundRect(-10, -14, 20, 17, 6); ctx.fill();
  ctx.fillStyle = kit.trim; ctx.fillRect(-10, -8, 20, 3.4); ctx.fillRect(-10, -1.5, 20, 2.4);
  // Arms swing opposite the legs; keeper arms spread wide.
  const armSwing = p.role === "GK" ? 13 : Math.sin(p.runPhase) * 5;
  ctx.strokeStyle = kit.skin[p.number % 5]; ctx.lineWidth = 4.6;
  ctx.beginPath(); ctx.moveTo(-9, -11); ctx.lineTo(-14, -3 + armSwing * 0.5); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(9, -11); ctx.lineTo(14, -3 - armSwing * 0.5); ctx.stroke();
  if (p.role === "GK") {
    ctx.fillStyle = "#ffd166";
    ctx.beginPath(); ctx.arc(-14, -3 + armSwing * 0.5, 4.4, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.arc(14, -3 - armSwing * 0.5, 4.4, 0, 7); ctx.fill();
  }
  // Head, hair, shirt number.
  ctx.fillStyle = kit.skin[p.number % 5];
  ctx.beginPath(); ctx.arc(0, -20, 7.4, 0, 7); ctx.fill();
  ctx.fillStyle = ["#201612", "#4a2c14", "#0d0d0d", "#6b4423", "#2d2d2d"][p.number % 5];
  ctx.beginPath(); ctx.arc(0, -22.5, 7.2, Math.PI, 0); ctx.fill();
  ctx.fillStyle = "#ffffff"; ctx.font = "bold 10px Arial, Helvetica, sans-serif"; ctx.textAlign = "center";
  ctx.fillText(String(p.number), 0, -4.5);
  ctx.restore();
  if (hasBall || isControlled) {
    ctx.font = "bold 12px Arial, Helvetica, sans-serif"; ctx.textAlign = "center";
    ctx.fillStyle = "rgba(0,0,0,.55)";
    const w = ctx.measureText(p.name).width + 12;
    ctx.beginPath(); ctx.roundRect(p.x - w / 2, p.y - 52, w, 17, 8); ctx.fill();
    ctx.fillStyle = "#fff"; ctx.fillText(p.name, p.x, p.y - 40);
  }
}

function drawBall(ctx, ball, time) {
  const lift = ball.z || 0;
  ctx.fillStyle = "rgba(0,0,0,.32)";
  ctx.beginPath(); ctx.ellipse(ball.x + 3, ball.y + 8, 10 - lift * 0.12, 4, 0, 0, 7); ctx.fill();
  const r = 9 + lift * 0.10, y = ball.y - lift;
  ctx.save(); ctx.translate(ball.x, y); ctx.rotate(ball.spin);
  ctx.fillStyle = "#ffffff"; ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.fill();
  ctx.strokeStyle = "rgba(20,20,30,.35)"; ctx.lineWidth = 1; ctx.stroke();
  ctx.fillStyle = "#16161d";
  ctx.beginPath(); ctx.arc(0, 0, r * 0.34, 0, 7); ctx.fill();
  for (let i = 0; i < 5; i++) {
    const a = i * Math.PI * 2 / 5;
    ctx.beginPath(); ctx.arc(Math.cos(a) * r * 0.78, Math.sin(a) * r * 0.78, r * 0.20, 0, 7); ctx.fill();
  }
  ctx.restore();
}
