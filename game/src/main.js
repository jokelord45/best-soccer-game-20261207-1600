// Golden Boot — Harbor Five: match state, input, physics, HUD and screens.
"use strict";
const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const params = new URLSearchParams(location.search);
const SHOT = params.get("shot");

const G = {
  players: makeTeams(),
  ball: { x: PITCH.cx, y: PITCH.cy, vx: 0, vy: 0, z: 0, vz: 0, spin: 0, owner: null, lastTouch: 0, shotBy: null },
  state: "title",            // title | play | goal | paused | fulltime
  score: [0, 0], clock: 0, difficulty: 1, controlled: null,
  charge: 0, charging: false, banner: "", bannerSub: "", bannerT: 0,
  commentary: "Welcome to Harbor Five — five a side, ninety minutes, one golden boot.",
  stats: { shots: [0, 0], passes: [0, 0], tackles: [0, 0], possession: [0, 0] },
  confetti: [], excitement: 0, time: 0, demo: false, scorer: null,
};
const keys = {};
const mouse = { x: PITCH.r, y: PITCH.cy, down: false };

function say(line) { G.commentary = line; }
function banner(text, sub, seconds) { G.banner = text; G.bannerSub = sub || ""; G.bannerT = seconds || 2.2; }

function kickoff(team, announce) {
  const fw = resetPositions(G.players, team);
  G.ball.x = PITCH.cx; G.ball.y = PITCH.cy; G.ball.vx = G.ball.vy = 0;
  G.ball.z = 0; G.ball.owner = fw; G.ball.shotBy = null; G.ball.lastTouch = team;
  G.controlled = nearestHomeOutfield();
  if (announce) say(TEAMS[team].name + " to kick off. " + fw.name + " rolls it back into play.");
}
function nearestHomeOutfield() {
  return nearestTo(G.players.filter(p => p.team === 0 && p.role !== "GK"), G.ball);
}
function startMatch() {
  G.score = [0, 0]; G.clock = 0;
  G.stats = { shots: [0, 0], passes: [0, 0], tackles: [0, 0], possession: [0, 0] };
  for (const p of G.players) p.stamina = 1;
  G.state = "play"; kickoff(0, true);
  banner("KICK OFF", TEAMS[0].name + " vs " + TEAMS[1].name + " — " + DIFFICULTY[G.difficulty].label, 1.6);
  Sound.ensure(); Sound.whistle(1);
}

// ---- Actions shared by the human and the AI -------------------------------
G.pass = function (p, mate) {
  if (G.ball.owner !== p || !mate) return;
  const lead = 0.32;
  const tx = mate.x + mate.vx * lead, ty = mate.y + mate.vy * lead;
  const d = Math.hypot(tx - p.x, ty - p.y), a = Math.atan2(ty - p.y, tx - p.x);
  const speed = clamp(d * 2.6, 300, 720);
  G.ball.owner = null; G.ball.shotBy = null; G.ball.lastTouch = p.team;
  G.ball.vx = Math.cos(a) * speed; G.ball.vy = Math.sin(a) * speed; G.ball.z = 0;
  p.kickCd = 0.35; G.stats.passes[p.team]++;
  Sound.kick(0.35);
  if (Math.random() < 0.30) say(p.name + " slides it to " + mate.name + " — Harbor Five keep it moving.".replace("Harbor Five", TEAMS[p.team].name));
};
G.shoot = function (p, power) {
  if (G.ball.owner !== p) return;
  const goal = goalOf(p.team);
  const aimY = PITCH.cy + (Math.random() < 0.5 ? -1 : 1) * GOAL_HALF * (0.35 + Math.random() * 0.5);
  let a = Math.atan2(aimY - p.y, goal.x - p.x);
  if (p.team === 0 && !G.demo) a = Math.atan2(mouse.y - p.y, Math.max(mouse.x, p.x + 60) - p.x) * 0.35 + a * 0.65;
  const speed = 560 + power * 620;
  G.ball.owner = null; G.ball.shotBy = p; G.ball.lastTouch = p.team;
  G.ball.vx = Math.cos(a) * speed; G.ball.vy = Math.sin(a) * speed;
  G.ball.vz = 90 + power * 190; G.ball.z = 1;
  p.kickCd = 0.4; G.stats.shots[p.team]++;
  Sound.kick(power);
  say(p.name + " lets fly for " + TEAMS[p.team].name + "!");
};
G.tackle = function (p) {
  const owner = G.ball.owner;
  if (!owner || owner.team === p.team || p.tackleCd > 0) return;
  p.tackleCd = 0.85;
  const reach = dist(p, owner);
  if (reach < 40 && Math.random() < (p.team === 0 ? 0.82 : 0.55 + DIFFICULTY[G.difficulty].press * 0.25)) {
    G.ball.owner = null; G.ball.shotBy = null;
    const a = angleTo(owner, p) + (Math.random() - 0.5);
    G.ball.vx = Math.cos(a) * 240; G.ball.vy = Math.sin(a) * 240;
    G.stats.tackles[p.team]++; Sound.tackle();
    say(p.name + " wins it cleanly for " + TEAMS[p.team].name + "!");
    if (p.team === 0) G.controlled = p;
  } else if (reach < 46) {
    say(owner.name + " rides the challenge and keeps the ball.");
  }
};

function goalScored(team) {
  G.score[team]++;
  const scorer = G.ball.shotBy || G.ball.owner;
  G.scorer = scorer; G.state = "goal"; G.bannerT = 3.0;
  banner("GOAL!", TEAMS[team].name + " " + G.score[0] + "–" + G.score[1] + " " + TEAMS[1].name +
         (scorer ? " · " + scorer.name + " scores" : ""), 3.0);
  say("GOAL for " + TEAMS[team].name + "! The crowd is on its feet!");
  G.excitement = 1; Sound.cheer(); Sound.whistle(1);
  for (const p of G.players) p.celebrate = p.team === team ? 1 : 0;
  const gx = team === 0 ? PITCH.r : PITCH.x;
  for (let i = 0; i < 160; i++) {
    G.confetti.push({ x: gx + (Math.random() - 0.5) * 260, y: PITCH.cy + (Math.random() - 0.5) * 260,
      vx: (Math.random() - 0.5) * 260, vy: -Math.random() * 320 - 60,
      c: ["#ffd166", "#ef476f", "#0fb5a8", "#ffffff"][i % 4], r: Math.random() * 7, life: 2.6 });
  }
  setTimeout(() => {
    for (const p of G.players) p.celebrate = 0;
    if (G.clock >= MATCH_SECONDS) return fullTime();
    G.state = "play"; kickoff(1 - team, true);
  }, SHOT ? 60000 : 3000);
}
function fullTime() {
  G.state = "fulltime"; Sound.whistle(3);
  const winner = G.score[0] === G.score[1] ? "Honours even" :
    TEAMS[G.score[0] > G.score[1] ? 0 : 1].name + " lift the Harbor Cup";
  banner("FULL TIME", TEAMS[0].name + " " + G.score[0] + "–" + G.score[1] + " " + TEAMS[1].name + " · " + winner, 999);
  say("Full time at Harbor Five. " + winner + ".");
}

// ---- Ball physics ----------------------------------------------------------
function updateBall(dt) {
  const b = G.ball;
  if (b.owner) {
    const o = b.owner, ahead = 17;
    b.x = o.x + Math.cos(o.face) * ahead; b.y = o.y + Math.sin(o.face) * ahead + 6;
    b.vx = o.vx; b.vy = o.vy; b.z = 0;
    b.spin += Math.hypot(o.vx, o.vy) * dt / 9;
    G.stats.possession[o.team] += dt;
    return;
  }
  b.x += b.vx * dt; b.y += b.vy * dt;
  b.spin += Math.hypot(b.vx, b.vy) * dt / 9;
  if (b.z > 0 || b.vz > 0) { b.z += b.vz * dt; b.vz -= 620 * dt; if (b.z < 0) { b.z = 0; b.vz = 0; } }
  const friction = Math.pow(0.42, dt);
  b.vx *= friction; b.vy *= friction;

  // Posts.
  for (const gx of [PITCH.x, PITCH.r]) for (const gy of [PITCH.cy - GOAL_HALF, PITCH.cy + GOAL_HALF]) {
    if (Math.hypot(b.x - gx, b.y - gy) < 13 && Math.hypot(b.vx, b.vy) > 180) {
      b.vx = -b.vx * 0.72; b.vy = (b.y < gy ? -1 : 1) * Math.abs(b.vy) * 0.6 + (Math.random() - 0.5) * 120;
      b.x += b.vx * dt * 2; Sound.post(); say("Off the post! So close!");
    }
  }
  // Goals and dead-ball lines.
  const inMouth = Math.abs(b.y - PITCH.cy) < GOAL_HALF - 4;
  if (b.x < PITCH.x - 8 || b.x > PITCH.r + 8) {
    if (inMouth) return goalScored(b.x > PITCH.cx ? 0 : 1);
    const attackingTeam = b.x > PITCH.cx ? 0 : 1;
    const corner = b.lastTouch === attackingTeam;
    banner(corner ? "GOAL KICK" : "CORNER", "", 1.1);
    const gk = G.players.find(p => p.team === 1 - attackingTeam && p.role === "GK");
    const taker = corner ? gk : nearestTo(G.players.filter(p => p.team === attackingTeam && p.role !== "GK"), b);
    b.x = corner ? (attackingTeam === 0 ? PITCH.r - 70 : PITCH.x + 70)
                 : (attackingTeam === 0 ? PITCH.r - 26 : PITCH.x + 26);
    b.y = corner ? PITCH.cy : (b.y < PITCH.cy ? PITCH.y + 26 : PITCH.b - 26);
    taker.x = b.x; taker.y = b.y; b.owner = taker; b.vx = b.vy = 0; b.shotBy = null;
    say(corner ? "Goal kick to " + TEAMS[1 - attackingTeam].name + "." : "Corner to " + TEAMS[attackingTeam].name + "!");
    return;
  }
  if (b.y < PITCH.y - 6 || b.y > PITCH.b + 6) {
    banner("THROW-IN", "", 1.0);
    const team = 1 - b.lastTouch;
    const taker = nearestTo(G.players.filter(p => p.team === team && p.role !== "GK"), b);
    b.y = clamp(b.y, PITCH.y + 14, PITCH.b - 14); b.x = clamp(b.x, PITCH.x + 30, PITCH.r - 30);
    taker.x = b.x; taker.y = b.y; b.owner = taker; b.vx = b.vy = 0; b.shotBy = null;
    say("Throw-in to " + TEAMS[team].name + ".");
    return;
  }
  // Pickups, interceptions and keeper saves.
  for (const p of G.players) {
    if (p.kickCd > 0) continue;
    const d = dist(p, b), speed = Math.hypot(b.vx, b.vy);
    if (p.role === "GK" && b.shotBy && b.shotBy.team !== p.team && d < 46) {
      p.dive = 1;
      if (speed < 880 || Math.random() < 0.45) {
        b.owner = p; b.vx = b.vy = 0; b.shotBy = null; b.lastTouch = p.team;
        say(p.name + " gathers it! A fine save for " + TEAMS[p.team].name + ".");
        setTimeout(() => { if (G.ball.owner === p && G.state === "play") {
          const mate = choosePass(p, null); if (mate) G.pass(p, mate); } }, 650);
      } else {
        const a = angleTo(b, { x: PITCH.cx, y: b.y < PITCH.cy ? PITCH.y + 60 : PITCH.b - 60 });
        b.vx = Math.cos(a) * 380; b.vy = Math.sin(a) * 380; b.shotBy = null; b.lastTouch = p.team;
        say(p.name + " parries it away at full stretch!");
      }
      return;
    }
    if (d < 24 && speed < 640) {
      b.owner = p; b.lastTouch = p.team; b.shotBy = null;
      if (p.team === 0 && !G.demo) G.controlled = p;
      return;
    }
    if (d < 20 && speed >= 640) {          // a block deflects a driven ball
      b.vx *= -0.35; b.vy = (Math.random() - 0.5) * 420; b.lastTouch = p.team; b.shotBy = null;
      say("Blocked by " + p.name + "!");
      return;
    }
  }
}

// ---- Human control ---------------------------------------------------------
function humanVelocity(p, dt) {
  let dx = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
  let dy = (keys.down ? 1 : 0) - (keys.up ? 1 : 0);
  if (!dx && !dy && mouse.steer) { dx = mouse.x - p.x; dy = mouse.y - p.y; if (Math.hypot(dx, dy) < 26) { dx = dy = 0; } }
  const len = Math.hypot(dx, dy);
  const sprinting = keys.sprint && p.stamina > 0.03 && len > 0;
  p.stamina = clamp(p.stamina + (sprinting ? -dt * 0.34 : dt * 0.16), 0, 1);
  if (!len) return { vx: 0, vy: 0 };
  const speed = 252 * p.pace * (sprinting ? 1.38 : 1) * (G.ball.owner === p ? 0.94 : 1);
  return { vx: dx / len * speed, vy: dy / len * speed };
}
function humanPass() {
  const owner = G.ball.owner;
  if (!owner || owner.team !== 0) return;
  const mate = choosePass(owner, Math.atan2(mouse.y - owner.y, mouse.x - owner.x));
  if (mate) { G.pass(owner, mate); G.controlled = mate; }
}
function switchPlayer() {
  const list = G.players.filter(p => p.team === 0 && p.role !== "GK")
    .sort((a, b) => dist(a, G.ball) - dist(b, G.ball));
  G.controlled = list[0] === G.controlled && list[1] ? list[1] : list[0];
}

// ---- Update ----------------------------------------------------------------
function update(dt) {
  G.time += dt;
  G.excitement = Math.max(0, G.excitement - dt * 0.35);
  if (G.bannerT > 0 && G.bannerT < 900) G.bannerT -= dt;
  for (const c of G.confetti) { c.x += c.vx * dt; c.y += c.vy * dt; c.vy += 420 * dt; c.r += dt * 7; c.life -= dt; }
  G.confetti = G.confetti.filter(c => c.life > 0);
  if (G.state !== "play" && G.state !== "goal") return;
  if (G.state === "play") {
    G.clock += dt;
    if (G.clock >= MATCH_SECONDS) { G.clock = MATCH_SECONDS; return fullTime(); }
  }
  if (!G.demo && G.state === "play" && (!G.controlled || G.ball.owner && G.ball.owner.team === 0)) {
    if (G.ball.owner && G.ball.owner.team === 0) G.controlled = G.ball.owner;
    else if (!G.controlled) G.controlled = nearestHomeOutfield();
  }
  for (const p of G.players) {
    p.tackleCd = Math.max(0, p.tackleCd - dt);
    p.kickCd = Math.max(0, p.kickCd - dt);
    p.dive = Math.max(0, p.dive - dt * 2.4);
    let v;
    if (G.state === "goal") v = { vx: 0, vy: 0 };
    else if (!G.demo && p === G.controlled) v = humanVelocity(p, dt);
    else v = aiVelocity(p, dt);
    const accel = 1 - Math.pow(0.0001, dt);
    p.vx = lerp(p.vx, v.vx, accel); p.vy = lerp(p.vy, v.vy, accel);
    p.x = clamp(p.x + p.vx * dt, PITCH.x - 22, PITCH.r + 22);
    p.y = clamp(p.y + p.vy * dt, PITCH.y - 16, PITCH.b + 16);
    const sp = Math.hypot(p.vx, p.vy);
    if (sp > 24) { p.face = Math.atan2(p.vy, p.vx); p.runPhase += dt * sp / 15; }
    if (G.ball.owner === p && p.team === 0 && !G.demo) p.face = Math.atan2(mouse.y - p.y, mouse.x - p.x) * 0.25 + p.face * 0.75;
  }
  // Gentle separation so players never stack into one sprite.
  for (let i = 0; i < G.players.length; i++) for (let j = i + 1; j < G.players.length; j++) {
    const a = G.players[i], b = G.players[j], d = dist(a, b);
    if (d > 0 && d < 26) {
      const push = (26 - d) / 2, ux = (b.x - a.x) / d, uy = (b.y - a.y) / d;
      a.x -= ux * push; a.y -= uy * push; b.x += ux * push; b.y += uy * push;
    }
  }
  if (G.charging) G.charge = clamp(G.charge + dt * 1.5, 0, 1);
  updateBall(dt);
}

// ---- Rendering -------------------------------------------------------------
function drawScoreboard() {
  ctx.fillStyle = "rgba(4,22,36,.92)";
  ctx.beginPath(); ctx.roundRect(322, 8, 636, 42, 12); ctx.fill();
  ctx.strokeStyle = "#ffd166"; ctx.lineWidth = 2; ctx.stroke();
  ctx.textAlign = "center"; ctx.font = "bold 22px Arial, Helvetica, sans-serif";
  ctx.fillStyle = TEAMS[0].kit; ctx.fillText(TEAMS[0].short, 420, 37);
  ctx.fillStyle = "#fff"; ctx.fillText(G.score[0] + " – " + G.score[1], 640, 37);
  ctx.fillStyle = TEAMS[1].kit; ctx.fillText(TEAMS[1].short, 742, 37);
  const mins = Math.floor(G.clock / MATCH_SECONDS * 90);
  const secs = Math.floor((G.clock / MATCH_SECONDS * 90 - mins) * 60);
  ctx.fillStyle = "#ffd166"; ctx.font = "bold 19px Arial, Helvetica, sans-serif";
  ctx.fillText(String(mins).padStart(2, "0") + ":" + String(secs).padStart(2, "0") + "'", 862, 37);
  ctx.fillStyle = "rgba(255,255,255,.75)"; ctx.font = "bold 11px Arial, Helvetica, sans-serif";
  ctx.fillText(DIFFICULTY[G.difficulty].label.toUpperCase(), 520, 36);
  // Commentary ticker.
  ctx.fillStyle = "rgba(4,22,36,.85)";
  ctx.beginPath(); ctx.roundRect(190, H - 34, 900, 26, 13); ctx.fill();
  ctx.fillStyle = "#f4f1de"; ctx.font = "italic 14px Arial, Helvetica, sans-serif";
  ctx.fillText(G.commentary, 640, H - 17);
}
function drawBars() {
  const p = G.controlled;
  if (!p || G.demo || G.state !== "play") return;
  ctx.fillStyle = "rgba(0,0,0,.55)"; ctx.beginPath(); ctx.roundRect(24, H - 92, 190, 46, 10); ctx.fill();
  ctx.fillStyle = "#fff"; ctx.font = "bold 12px Arial, Helvetica, sans-serif"; ctx.textAlign = "left";
  ctx.fillText(p.name + " · stamina", 36, H - 74);
  ctx.fillStyle = "#334155"; ctx.fillRect(36, H - 66, 166, 9);
  ctx.fillStyle = p.stamina > 0.3 ? "#2ee6a8" : "#ef476f"; ctx.fillRect(36, H - 66, 166 * p.stamina, 9);
  if (G.charging || G.charge > 0) {
    ctx.fillStyle = "rgba(0,0,0,.55)"; ctx.beginPath(); ctx.roundRect(1066, H - 92, 190, 46, 10); ctx.fill();
    ctx.fillStyle = "#fff"; ctx.fillText("SHOT POWER", 1078, H - 74);
    ctx.fillStyle = "#334155"; ctx.fillRect(1078, H - 66, 166, 9);
    ctx.fillStyle = G.charge > 0.82 ? "#ef476f" : "#ffd166"; ctx.fillRect(1078, H - 66, 166 * G.charge, 9);
  }
  // Aim arrow from the ball carrier toward the mouse.
  if (G.ball.owner === p) {
    ctx.strokeStyle = "rgba(255,209,102,.85)"; ctx.lineWidth = 3; ctx.setLineDash([8, 7]);
    ctx.beginPath(); ctx.moveTo(p.x, p.y);
    ctx.lineTo(p.x + Math.cos(Math.atan2(mouse.y - p.y, mouse.x - p.x)) * 92,
               p.y + Math.sin(Math.atan2(mouse.y - p.y, mouse.x - p.x)) * 92);
    ctx.stroke(); ctx.setLineDash([]);
  }
}
function drawBanner() {
  if (G.bannerT <= 0 || !G.banner) return;
  ctx.fillStyle = "rgba(4,22,36,.72)"; ctx.fillRect(0, 252, W, 150);
  ctx.textAlign = "center";
  ctx.fillStyle = "#ffd166"; ctx.font = "900 72px Arial, Helvetica, sans-serif";
  ctx.fillText(G.banner, 640, 330);
  ctx.fillStyle = "#ffffff"; ctx.font = "bold 24px Arial, Helvetica, sans-serif";
  ctx.fillText(G.bannerSub, 640, 372);
}
function drawTitle() {
  ctx.fillStyle = "rgba(4,22,36,.66)"; ctx.fillRect(0, 0, W, H);
  ctx.textAlign = "center";
  ctx.fillStyle = "#ffd166"; ctx.font = "900 84px Arial, Helvetica, sans-serif";
  ctx.fillText("GOLDEN BOOT", 640, 196);
  ctx.fillStyle = "#ffffff"; ctx.font = "bold 30px Arial, Helvetica, sans-serif";
  ctx.fillText("HARBOR FIVE  ·  five-a-side soccer", 640, 242);
  ctx.font = "19px Arial, Helvetica, sans-serif"; ctx.fillStyle = "#dbeafe";
  const lines = [
    TEAMS[0].name + " (teal, you) attack right — beat " + TEAMS[1].name + " over 90 minutes.",
    "Move WASD / arrows · mouse aims · click or X passes · hold Space to charge a shot",
    "Shift sprints (stamina) · L tackles · Q switches player · P pauses · M mutes",
    "Difficulty: press 1 Friendly · 2 Pro · 3 Legend   (now: " + DIFFICULTY[G.difficulty].label + ")",
  ];
  lines.forEach((line, i) => ctx.fillText(line, 640, 316 + i * 38));
  ctx.fillStyle = "#0fb5a8"; ctx.beginPath(); ctx.roundRect(490, 500, 300, 64, 32); ctx.fill();
  ctx.fillStyle = "#04222b"; ctx.font = "900 27px Arial, Helvetica, sans-serif";
  ctx.fillText("▶  KICK OFF", 640, 542);
  ctx.fillStyle = "rgba(255,255,255,.8)"; ctx.font = "15px Arial, Helvetica, sans-serif";
  ctx.fillText("Enter or click to start", 640, 596);
}
function drawFullTimeStats() {
  if (G.state !== "fulltime") return;
  const poss = G.stats.possession, total = Math.max(1, poss[0] + poss[1]);
  ctx.fillStyle = "rgba(4,22,36,.88)"; ctx.beginPath(); ctx.roundRect(390, 428, 500, 178, 18); ctx.fill();
  ctx.strokeStyle = "#ffd166"; ctx.lineWidth = 2; ctx.stroke();
  ctx.textAlign = "center"; ctx.fillStyle = "#ffd166"; ctx.font = "900 30px Arial, Helvetica, sans-serif";
  ctx.fillText("🏆  MATCH STATS", 640, 470);
  ctx.fillStyle = "#fff"; ctx.font = "19px Arial, Helvetica, sans-serif";
  ctx.fillText("Shots  " + G.stats.shots[0] + " — " + G.stats.shots[1], 640, 508);
  ctx.fillText("Passes  " + G.stats.passes[0] + " — " + G.stats.passes[1] +
               "    Tackles  " + G.stats.tackles[0] + " — " + G.stats.tackles[1], 640, 540);
  ctx.fillText("Possession  " + Math.round(poss[0] / total * 100) + "% — " + Math.round(poss[1] / total * 100) + "%", 640, 572);
  ctx.font = "bold 16px Arial, Helvetica, sans-serif"; ctx.fillStyle = "#2ee6a8";
  ctx.fillText("Press R for a rematch", 640, 598);
}
function render() {
  drawStands(ctx, G.time, G.excitement);
  drawPitch(ctx);
  const sorted = [...G.players].sort((a, b) => a.y - b.y);
  for (const p of sorted) drawPlayer(ctx, p, G.time, !G.demo && p === G.controlled && G.state === "play", G.ball.owner === p);
  drawBall(ctx, G.ball, G.time);
  for (const c of G.confetti) {
    ctx.save(); ctx.translate(c.x, c.y); ctx.rotate(c.r); ctx.fillStyle = c.c;
    ctx.fillRect(-4, -2, 8, 4); ctx.restore();
  }
  drawBars();
  drawScoreboard();
  if (G.state === "title") drawTitle();
  else drawBanner();
  drawFullTimeStats();
  if (G.state === "paused") {
    ctx.fillStyle = "rgba(4,22,36,.6)"; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "#fff"; ctx.font = "900 54px Arial, Helvetica, sans-serif"; ctx.textAlign = "center";
    ctx.fillText("PAUSED", 640, 360);
    ctx.font = "19px Arial, Helvetica, sans-serif"; ctx.fillText("Press P to resume", 640, 402);
  }
}

// ---- Input -----------------------------------------------------------------
const KEYMAP = { KeyW: "up", ArrowUp: "up", KeyS: "down", ArrowDown: "down",
  KeyA: "left", ArrowLeft: "left", KeyD: "right", ArrowRight: "right",
  ShiftLeft: "sprint", ShiftRight: "sprint" };
addEventListener("keydown", e => {
  if (KEYMAP[e.code]) { keys[KEYMAP[e.code]] = true; e.preventDefault(); }
  Sound.ensure();
  if (e.code === "Enter" && G.state === "title") startMatch();
  if (["Digit1", "Digit2", "Digit3"].includes(e.code)) G.difficulty = Number(e.code.slice(-1)) - 1;
  if (e.code === "KeyM") Sound.muted = !Sound.muted;
  if (e.code === "KeyP" && (G.state === "play" || G.state === "paused"))
    G.state = G.state === "play" ? "paused" : "play";
  if (e.code === "KeyR" && (G.state === "fulltime" || G.state === "play")) startMatch();
  if (G.state !== "play" || G.demo) return;
  if (e.code === "KeyX" || e.code === "KeyK") humanPass();
  if (e.code === "KeyQ") switchPlayer();
  if (e.code === "KeyL" || e.code === "KeyC") { if (G.controlled) G.tackle(G.controlled); }
  if (e.code === "Space" && !G.charging && G.ball.owner && G.ball.owner.team === 0) {
    G.charging = true; G.charge = 0; e.preventDefault();
  }
});
addEventListener("keyup", e => {
  if (KEYMAP[e.code]) keys[KEYMAP[e.code]] = false;
  if (e.code === "Space" && G.charging) {
    G.charging = false;
    if (G.ball.owner && G.ball.owner.team === 0) G.shoot(G.ball.owner, 0.25 + G.charge * 0.75);
    G.charge = 0;
  }
});
function canvasPoint(e) {
  const r = canvas.getBoundingClientRect();
  return { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * H };
}
canvas.addEventListener("mousemove", e => { const p = canvasPoint(e); mouse.x = p.x; mouse.y = p.y; });
canvas.addEventListener("mousedown", e => {
  Sound.ensure();
  const p = canvasPoint(e); mouse.x = p.x; mouse.y = p.y; mouse.down = true;
  if (G.state === "title") return startMatch();
  if (G.state === "fulltime") return startMatch();
  if (G.state === "play" && !G.demo) {
    if (G.ball.owner && G.ball.owner.team === 0) humanPass();
    else { mouse.steer = true; switchPlayer(); }
  }
});
addEventListener("mouseup", () => { mouse.down = false; mouse.steer = false; });
for (const btn of document.querySelectorAll("#touch button")) {
  btn.addEventListener("touchstart", e => {
    e.preventDefault(); Sound.ensure();
    if (G.state === "title") return startMatch();
    const k = btn.dataset.key;
    if (k === "pass") humanPass();
    if (k === "tackle" && G.controlled) G.tackle(G.controlled);
    if (k === "sprint") keys.sprint = true;
    if (k === "shoot" && G.ball.owner && G.ball.owner.team === 0) G.shoot(G.ball.owner, 0.75);
  }, { passive: false });
  btn.addEventListener("touchend", () => { keys.sprint = false; });
}

// ---- Boot, demo scenes for screenshots, main loop --------------------------
kickoff(0, false);
if (SHOT === "play" || SHOT === "goal" || SHOT === "end") {
  G.demo = true; G.state = "play"; G.clock = SHOT === "end" ? MATCH_SECONDS : 52;
  G.score = SHOT === "play" ? [1, 1] : [2, 1];
  // Stage a live attack: Harbor's forward on the ball, Ember pressing.
  const fw = G.players.find(p => p.team === 0 && p.role === "FW");
  fw.x = 880; fw.y = 300; fw.face = 0.25;
  G.ball.owner = fw; G.ball.lastTouch = 0;
  const presser = G.players.find(p => p.team === 1 && p.role === "DF");
  presser.x = 945; presser.y = 345;
  const mate = G.players.find(p => p.team === 0 && p.role === "MF");
  mate.x = 760; mate.y = 470;
  say("Dario drives at the Ember box — the crowd rises!");
  if (SHOT === "goal") { G.ball.shotBy = fw; G.ball.x = PITCH.r - 12; G.ball.y = PITCH.cy - 20; goalScored(0); }
  if (SHOT === "end") {
    G.stats = { shots: [9, 6], passes: [38, 29], tackles: [7, 5], possession: [64, 56] };
    fullTime();
  }
}
let last = performance.now();
function frame(now) {
  const dt = clamp((now - last) / 1000, 0, 0.05);
  last = now;
  update(dt);
  render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
