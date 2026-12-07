// Harbor Cup — Golden Boot Soccer.
// Five-a-side arcade soccer: you captain the teal Harbor side against the
// crimson AI. Pass, sprint, tackle and charge your shots; a full match is
// ninety match-minutes squeezed into two real minutes.
import { ensureAudio, toggleMute, sfx, muted } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const W = 960, H = 600;
const PITCH = { l: 64, r: 896, t: 96, b: 548 };
const GOAL = { top: 262, bottom: 382, depth: 30 };
const MATCH_SECONDS = 120;
const params = new URLSearchParams(location.search);
const shotMode = params.get('shot');

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const lerp = (a, b, t) => a + (b - a) * t;
let seed = Number(params.get('seed') || 7) >>> 0;
function rand() { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }

const DIFFICULTY = [
  { name: 'Harbour League', aiSpeed: 168, aiShot: 430, aiThink: 0.55, tackle: 0.82 },
  { name: 'Cup Semi-Final', aiSpeed: 192, aiShot: 500, aiThink: 0.38, tackle: 0.72 },
  { name: 'Golden Boot Final', aiSpeed: 216, aiShot: 565, aiThink: 0.26, tackle: 0.62 },
];

const ROSTER = {
  harbor: [
    ['Marlin', 1, 'GK', 92, 322], ['Coral', 4, 'DF', 235, 215], ['Beacon', 5, 'DF', 235, 430],
    ['Tide', 8, 'MF', 405, 322], ['Gull', 9, 'FW', 455, 322],
  ],
  crimson: [
    ['Ember', 1, 'GK', 868, 322], ['Flint', 3, 'DF', 725, 215], ['Rust', 6, 'DF', 725, 430],
    ['Blaze', 10, 'MF', 555, 322], ['Ash', 11, 'FW', 505, 322],
  ],
};

const game = {
  mode: 'title', difficulty: 1, time: 0, clock: 0, paused: false,
  score: { harbor: 0, crimson: 0 }, message: '', messageUntil: 0,
  commentary: 'Welcome to the Harbor Cup final under the floodlights.',
  kickoffTimer: 0, goalTimer: 0, lastScorer: null, charge: 0, charging: false,
  stamina: 1, stats: null, confetti: [], shake: 0, flash: 0,
};
let players = [];
let ball = null;
let selected = null;
let receiver = null;
let kickCooldown = 0;

function freshStats() {
  return {
    shots: { harbor: 0, crimson: 0 }, onTarget: { harbor: 0, crimson: 0 },
    passes: { harbor: 0, crimson: 0 }, tackles: { harbor: 0, crimson: 0 },
    possession: { harbor: 0, crimson: 0 }, saves: { harbor: 0, crimson: 0 },
  };
}

function makePlayers() {
  players = [];
  for (const team of ['harbor', 'crimson']) {
    for (const [name, num, role, hx, hy] of ROSTER[team]) {
      players.push({
        team, name, num, role, homeX: hx, homeY: hy, x: hx, y: hy,
        vx: 0, vy: 0, face: team === 'harbor' ? 0 : Math.PI,
        speed: role === 'GK' ? 215 : 205 + rand() * 22,
        cooldown: 0, stumble: 0, dive: 0, think: rand() * 0.4, runPhase: rand() * 6,
      });
    }
  }
}

function resetPositions(kickoffTeam) {
  for (const p of players) {
    p.x = p.homeX; p.y = p.homeY; p.vx = 0; p.vy = 0; p.cooldown = 0; p.stumble = 0; p.dive = 0;
  }
  ball = { x: 480, y: 322, vx: 0, vy: 0, owner: null, spin: 0, looseFor: 0 };
  const taker = players.find(p => p.team === kickoffTeam && p.role === 'FW');
  taker.x = 480 + (kickoffTeam === 'harbor' ? -22 : 22); taker.y = 322;
  ball.owner = taker;
  receiver = null; kickCooldown = 0.4;
  selected = players.find(p => p.team === 'harbor' && p.role === 'MF');
  if (kickoffTeam === 'harbor') selected = taker;
}

function startMatch() {
  ensureAudio();
  game.score = { harbor: 0, crimson: 0 };
  game.clock = 0; game.stats = freshStats(); game.confetti = [];
  game.paused = false; game.charge = 0; game.charging = false; game.stamina = 1;
  makePlayers();
  resetPositions('harbor');
  game.mode = 'kickoff'; game.kickoffTimer = 1.6;
  say('Harbor to kick off. The crowd is in full voice!');
  sfx.whistle();
}

function say(text) { game.commentary = text; }
function banner(text, seconds = 1.6) {
  game.message = text; game.messageUntil = game.time + seconds;
}

const keys = new Set();
const touch = { x: 0, y: 0, active: false };
addEventListener('keydown', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab'].includes(e.code)) e.preventDefault();
  if (e.repeat) return;
  keys.add(e.code);
  ensureAudio();
  if (game.mode === 'title') {
    if (e.code === 'Digit1') game.difficulty = 0;
    if (e.code === 'Digit2') game.difficulty = 1;
    if (e.code === 'Digit3') game.difficulty = 2;
    if (e.code === 'Enter' || e.code === 'Space') startMatch();
    sfx.ui();
    return;
  }
  if (game.mode === 'fulltime' && (e.code === 'Enter' || e.code === 'Space')) { game.mode = 'title'; return; }
  if (e.code === 'KeyP' || e.code === 'Escape') game.paused = !game.paused;
  if (e.code === 'KeyM') banner(toggleMute() ? 'Sound off' : 'Sound on', 0.9);
  if (game.paused || game.mode !== 'play') return;
  if (e.code === 'KeyJ' || e.code === 'KeyX') pressPass();
  if (e.code === 'KeyL' || e.code === 'Tab') switchPlayer();
  if (e.code === 'KeyK' || e.code === 'Space') pressShoot();
});
addEventListener('keyup', (e) => {
  keys.delete(e.code);
  if ((e.code === 'KeyK' || e.code === 'Space') && game.charging) releaseShot();
});
canvas.addEventListener('pointerdown', () => {
  ensureAudio();
  if (game.mode === 'title') startMatch();
  else if (game.mode === 'fulltime') game.mode = 'title';
});

function inputVector() {
  let x = 0, y = 0;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) x -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) x += 1;
  if (keys.has('KeyW') || keys.has('ArrowUp')) y -= 1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) y += 1;
  if (touch.active) { x = touch.x; y = touch.y; }
  const len = Math.hypot(x, y);
  return len > 1 ? { x: x / len, y: y / len } : { x, y };
}

function harborOutfield() { return players.filter(p => p.team === 'harbor' && p.role !== 'GK'); }

function switchPlayer() {
  const sorted = harborOutfield().slice().sort((a, b) => dist(a, ball) - dist(b, ball));
  const idx = sorted.indexOf(selected);
  selected = sorted[(idx + 1) % sorted.length] || sorted[0];
  sfx.ui();
}

function pressPass() {
  if (ball.owner && ball.owner.team === 'harbor') doPass(ball.owner);
  else switchPlayer();
}

function pressShoot() {
  if (ball.owner && ball.owner.team === 'harbor') { game.charging = true; game.charge = 0; }
  else if (selected) doTackle(selected);
}

function releaseShot() {
  game.charging = false;
  if (game.mode !== 'play' || !ball.owner || ball.owner.team !== 'harbor') return;
  const input = inputVector();
  shoot(ball.owner, 430 + game.charge * 540, input.y * 130);
  game.charge = 0;
}

function doPass(p) {
  const mates = players.filter(m => m.team === p.team && m !== p && m.role !== 'GK');
  const dir = p.team === 'harbor' ? 1 : -1;
  let best = null, bestScore = -1e9;
  for (const m of mates) {
    const forward = (m.x - p.x) * dir;
    const openness = Math.min(...players.filter(o => o.team !== p.team).map(o => dist(o, m)));
    const score = forward * 1.4 + openness * 1.1 - dist(p, m) * 0.35 + rand() * 24;
    if (score > bestScore) { bestScore = score; best = m; }
  }
  if (!best) return;
  const lead = 0.32;
  const tx = best.x + best.vx * lead, ty = best.y + best.vy * lead;
  const d = Math.hypot(tx - ball.x, ty - ball.y);
  const speed = clamp(d * 2.6, 300, 620);
  ball.vx = (tx - ball.x) / d * speed;
  ball.vy = (ty - ball.y) / d * speed;
  ball.owner = null; ball.looseFor = 0.18; receiver = best; kickCooldown = 0.22;
  game.stats.passes[p.team]++;
  say(`${p.name} threads it to ${best.name}.`);
  sfx.pass();
}

function shoot(p, power, aimOffset) {
  const goalX = p.team === 'harbor' ? PITCH.r + 14 : PITCH.l - 14;
  const aimY = clamp(322 + aimOffset + (rand() - 0.5) * (power > 800 ? 64 : 30), GOAL.top - 26, GOAL.bottom + 26);
  const d = Math.hypot(goalX - ball.x, aimY - ball.y);
  ball.vx = (goalX - ball.x) / d * power;
  ball.vy = (aimY - ball.y) / d * power;
  ball.owner = null; ball.looseFor = 0.25; receiver = null; kickCooldown = 0.3;
  game.stats.shots[p.team]++;
  if (aimY > GOAL.top && aimY < GOAL.bottom) game.stats.onTarget[p.team]++;
  say(power > 800 ? `${p.name} absolutely leathers it!` : `${p.name} shoots!`);
  sfx.kick(power / 1000);
}

function doTackle(p) {
  if (p.cooldown > 0 || !ball.owner || ball.owner.team === p.team) return;
  p.cooldown = 0.75;
  const victim = ball.owner;
  const d = dist(p, victim);
  p.vx += Math.cos(p.face) * 190; p.vy += Math.sin(p.face) * 190;
  if (d > 46) { say(`${p.name} lunges and misses!`); return; }
  const chance = p.team === 'harbor' ? 0.86 : DIFFICULTY[game.difficulty].tackle;
  if (rand() < chance) {
    ball.owner = null; ball.looseFor = 0.12; receiver = p;
    ball.vx = (p.x - victim.x) * 3.2; ball.vy = (p.y - victim.y) * 3.2;
    victim.stumble = 0.55;
    game.stats.tackles[p.team]++;
    say(`Crunching tackle by ${p.name} — ball won!`);
    sfx.tackle();
  } else {
    victim.stumble = 0.18;
    say(`${victim.name} rides the challenge from ${p.name}.`);
    sfx.tackle();
  }
}

function moveToward(p, tx, ty, speed, dt) {
  const dx = tx - p.x, dy = ty - p.y;
  const d = Math.hypot(dx, dy);
  if (d < 4) { p.vx = lerp(p.vx, 0, 0.25); p.vy = lerp(p.vy, 0, 0.25); return; }
  const want = Math.min(speed, d * 4.5);
  p.vx = lerp(p.vx, dx / d * want, 1 - Math.pow(0.0001, dt));
  p.vy = lerp(p.vy, dy / d * want, 1 - Math.pow(0.0001, dt));
  p.face = Math.atan2(p.vy, p.vx);
}

function homeTarget(p) {
  const shift = clamp((ball.x - 480) * 0.34, -105, 105);
  const teamHas = ball.owner && ball.owner.team === p.team;
  const push = teamHas ? (p.team === 'harbor' ? 42 : -42) : (p.team === 'harbor' ? -18 : 18);
  return {
    x: clamp(p.homeX + shift + push, PITCH.l + 26, PITCH.r - 26),
    y: clamp(p.homeY + (ball.y - 322) * 0.22, PITCH.t + 24, PITCH.b - 24),
  };
}

function updateKeeper(p, dt) {
  const ownGoalX = p.team === 'harbor' ? PITCH.l + 20 : PITCH.r - 20;
  const threat = ball.owner && ball.owner.team !== p.team;
  const shotComing = !ball.owner && Math.sign(ball.vx) === (p.team === 'harbor' ? -1 : 1)
    && Math.abs(ball.vx) > 240 && Math.abs(ball.x - ownGoalX) < 330;
  let targetY = clamp(322 + (ball.y - 322) * 0.62, GOAL.top + 16, GOAL.bottom - 16);
  let speed = 235;
  if (shotComing) {
    const t = Math.abs((ownGoalX - ball.x) / ball.vx);
    targetY = clamp(ball.y + ball.vy * t, GOAL.top - 6, GOAL.bottom + 6);
    speed = 430; p.dive = 0.45;
  } else if (threat && Math.abs(ball.x - ownGoalX) < 190) {
    targetY = clamp(ball.y, GOAL.top + 10, GOAL.bottom - 10);
    speed = 300;
  }
  const comeOut = threat && Math.abs(ball.x - ownGoalX) < 120 ? 34 : 0;
  const tx = ownGoalX + (p.team === 'harbor' ? comeOut : -comeOut);
  moveToward(p, tx, targetY, speed, dt);
  // A keeper who reaches a loose ball parries it wide or gathers a slow one.
  if (!ball.owner && dist(p, ball) < 24 && ball.looseFor <= 0) {
    const pace = Math.hypot(ball.vx, ball.vy);
    if (pace > 300) {
      const away = p.team === 'harbor' ? 1 : -1;
      ball.vx = away * (260 + rand() * 160);
      ball.vy = (ball.y < 322 ? -1 : 1) * (190 + rand() * 160);
      ball.looseFor = 0.3; receiver = null;
      game.stats.saves[p.team]++;
      say(`What a stop by ${p.name}! Strong wrists, pushed away.`);
      banner('SAVED!', 0.9); sfx.save();
    } else if (pace < 260) {
      ball.owner = p; receiver = null;
      say(`${p.name} gathers it safely.`);
      setTimeout(() => { if (ball && ball.owner === p && game.mode === 'play') doPass(p); }, 650);
    }
  }
}

function updateCrimsonAI(p, dt) {
  const diff = DIFFICULTY[game.difficulty];
  p.think -= dt;
  if (ball.owner === p) {
    const goalX = PITCH.l;
    const nearest = Math.min(...players.filter(o => o.team === 'harbor').map(o => dist(o, p)));
    if (p.x < 330 && rand() < dt * 1.7) { shoot(p, diff.aiShot + rand() * 90, (rand() - 0.5) * 120); return; }
    if (nearest < 74 && p.think <= 0) {
      p.think = diff.aiThink + rand() * 0.4;
      if (rand() < 0.62) { doPass(p); return; }
    }
    const weave = Math.sin(game.time * 2.4 + p.num) * 66;
    moveToward(p, goalX + 40, clamp(322 + weave, PITCH.t + 50, PITCH.b - 50), diff.aiSpeed, dt);
    return;
  }
  if (!ball.owner && receiver === p) { moveToward(p, ball.x, ball.y, diff.aiSpeed + 28, dt); return; }
  const crimsonBall = ball.owner && ball.owner.team === 'crimson';
  const nearestChaser = players.filter(o => o.team === 'crimson' && o.role !== 'GK')
    .sort((a, b) => dist(a, ball) - dist(b, ball))[0];
  if (!crimsonBall && p === nearestChaser) {
    moveToward(p, ball.x, ball.y, diff.aiSpeed + 16, dt);
    if (ball.owner && ball.owner.team === 'harbor' && dist(p, ball.owner) < 40 && p.cooldown <= 0) doTackle(p);
    return;
  }
  const home = homeTarget(p);
  moveToward(p, home.x, home.y, diff.aiSpeed * 0.82, dt);
}

function updateHarborAI(p, dt) {
  if (p === selected) return;
  if (!ball.owner && receiver === p) { moveToward(p, ball.x, ball.y, 232, dt); return; }
  const harborBall = ball.owner && ball.owner.team === 'harbor';
  if (!harborBall && ball.owner) {
    const helpers = harborOutfield().filter(o => o !== selected)
      .sort((a, b) => dist(a, ball) - dist(b, ball));
    if (p === helpers[0] && dist(p, ball) < 210) {
      moveToward(p, ball.x, ball.y, 198, dt);
      return;
    }
  }
  const home = homeTarget(p);
  moveToward(p, home.x, home.y, 196, dt);
}

function updateSelected(dt) {
  if (!selected) return;
  const input = inputVector();
  const sprinting = (keys.has('ShiftLeft') || keys.has('ShiftRight')) && game.stamina > 0.03
    && Math.hypot(input.x, input.y) > 0.1;
  if (sprinting) game.stamina = clamp(game.stamina - dt * 0.34, 0, 1);
  else game.stamina = clamp(game.stamina + dt * 0.2, 0, 1);
  const withBall = ball.owner === selected;
  const speed = (sprinting ? 292 : 222) * (withBall ? 0.92 : 1) * (selected.stumble > 0 ? 0.45 : 1);
  if (Math.hypot(input.x, input.y) > 0.08) {
    selected.vx = lerp(selected.vx, input.x * speed, 1 - Math.pow(0.000001, dt));
    selected.vy = lerp(selected.vy, input.y * speed, 1 - Math.pow(0.000001, dt));
    selected.face = Math.atan2(input.y, input.x);
  } else {
    selected.vx = lerp(selected.vx, 0, 1 - Math.pow(0.0001, dt));
    selected.vy = lerp(selected.vy, 0, 0.18);
  }
  if (game.charging) game.charge = clamp(game.charge + dt / 0.85, 0, 1);
}

function integratePlayers(dt) {
  for (const p of players) {
    p.cooldown = Math.max(0, p.cooldown - dt);
    p.stumble = Math.max(0, p.stumble - dt);
    p.dive = Math.max(0, p.dive - dt);
    p.x += p.vx * dt; p.y += p.vy * dt;
    p.x = clamp(p.x, PITCH.l - 18, PITCH.r + 18);
    p.y = clamp(p.y, PITCH.t + 14, PITCH.b - 14);
    const pace = Math.hypot(p.vx, p.vy);
    if (pace > 24) p.runPhase += dt * pace * 0.055;
  }
  // Gentle separation so shirts never merge into one blob.
  for (let i = 0; i < players.length; i++) {
    for (let j = i + 1; j < players.length; j++) {
      const a = players[i], b = players[j];
      const d = dist(a, b);
      if (d > 0.01 && d < 27) {
        const push = (27 - d) / 2;
        const ux = (b.x - a.x) / d, uy = (b.y - a.y) / d;
        a.x -= ux * push; a.y -= uy * push;
        b.x += ux * push; b.y += uy * push;
      }
    }
  }
}

function onGoal(team) {
  game.score[team]++;
  game.lastScorer = team;
  game.mode = 'goal'; game.goalTimer = 2.6; game.shake = team === 'harbor' ? 7 : 4;
  game.flash = 0.35;
  const scorer = players.filter(p => p.team === team && p.role !== 'GK')
    .sort((a, b) => dist(a, ball) - dist(b, ball))[0];
  if (team === 'harbor') {
    banner('GOAL! HARBOR SCORE!', 2.4);
    say(`GOAL! ${scorer.name} sends the Harbor end into raptures!`);
    sfx.goal(); spawnConfetti();
  } else {
    banner('Crimson score', 2.2);
    say(`Crimson find the net. Harbor must respond.`);
    sfx.concede();
  }
  sfx.whistle();
}

function spawnConfetti() {
  const colors = ['#ffd166', '#2ee6c8', '#ffffff', '#ff7ab6', '#6ecbff'];
  for (let i = 0; i < 150; i++) {
    game.confetti.push({
      x: 480 + (rand() - 0.5) * 520, y: 90 + rand() * 60,
      vx: (rand() - 0.5) * 130, vy: 60 + rand() * 190,
      size: 4 + rand() * 6, rot: rand() * 6.28, vr: (rand() - 0.5) * 9,
      color: colors[i % colors.length], life: 2.6 + rand(),
    });
  }
}

function updateBall(dt) {
  kickCooldown = Math.max(0, kickCooldown - dt);
  if (ball.owner) {
    const o = ball.owner;
    game.stats.possession[o.team] += dt;
    const ahead = o.role === 'GK' ? 20 : 19;
    ball.x = o.x + Math.cos(o.face) * ahead;
    ball.y = o.y + Math.sin(o.face) * ahead;
    ball.vx = o.vx; ball.vy = o.vy;
    if (o.team === 'harbor' && o.role !== 'GK') selected = o;
    return;
  }
  ball.looseFor = Math.max(0, ball.looseFor - dt);
  ball.x += ball.vx * dt; ball.y += ball.vy * dt;
  ball.spin += Math.hypot(ball.vx, ball.vy) * dt * 0.05;
  const friction = Math.pow(0.32, dt);
  ball.vx *= friction; ball.vy *= friction;

  const inMouth = ball.y > GOAL.top && ball.y < GOAL.bottom;
  if (ball.x < PITCH.l - 8 && inMouth) { onGoal('crimson'); return; }
  if (ball.x > PITCH.r + 8 && inMouth) { onGoal('harbor'); return; }
  // Posts.
  for (const gx of [PITCH.l, PITCH.r]) {
    for (const gy of [GOAL.top, GOAL.bottom]) {
      if (Math.hypot(ball.x - gx, ball.y - gy) < 11 && Math.abs(ball.vx) > 120) {
        ball.vx = -ball.vx * 0.72; ball.x += Math.sign(ball.vx) * 8;
        banner('OFF THE POST!', 1.1); say('It crashes off the woodwork!'); sfx.post();
      }
    }
  }
  if (!inMouth && ball.x < PITCH.l + 8) { ball.x = PITCH.l + 8; ball.vx = Math.abs(ball.vx) * 0.68; sfx.bounce(); }
  if (!inMouth && ball.x > PITCH.r - 8) { ball.x = PITCH.r - 8; ball.vx = -Math.abs(ball.vx) * 0.68; sfx.bounce(); }
  if (ball.y < PITCH.t + 8) { ball.y = PITCH.t + 8; ball.vy = Math.abs(ball.vy) * 0.68; sfx.bounce(); }
  if (ball.y > PITCH.b - 8) { ball.y = PITCH.b - 8; ball.vy = -Math.abs(ball.vy) * 0.68; sfx.bounce(); }
  ball.x = clamp(ball.x, PITCH.l - GOAL.depth, PITCH.r + GOAL.depth);
  ball.y = clamp(ball.y, PITCH.t + 6, PITCH.b - 6);

  // First touch: a nearby player collects a loose ball they can control.
  if (ball.looseFor <= 0 && kickCooldown <= 0) {
    const pace = Math.hypot(ball.vx, ball.vy);
    const candidates = players.filter(p => p.role !== 'GK' && p.stumble <= 0)
      .sort((a, b) => dist(a, ball) - dist(b, ball));
    const first = candidates[0];
    if (first && dist(first, ball) < 20 && (pace < 430 || first === receiver)) {
      ball.owner = first;
      first.face = first.team === 'harbor' ? 0 : Math.PI;
      if (receiver && receiver !== first) say(`${first.name} intercepts!`);
      receiver = null;
      if (first.team === 'harbor') selected = first;
    }
  }
}

function update(dt) {
  game.time += dt;
  game.shake = Math.max(0, game.shake - dt * 16);
  game.flash = Math.max(0, game.flash - dt);
  for (const c of game.confetti) {
    c.x += c.vx * dt; c.y += c.vy * dt; c.vy += 130 * dt; c.rot += c.vr * dt; c.life -= dt;
  }
  game.confetti = game.confetti.filter(c => c.life > 0 && c.y < H + 20);
  if (shotMode === 'play') return; // staged screenshot scene stays posed
  if (game.paused || game.mode === 'title' || game.mode === 'fulltime') return;
  if (!ball) return;

  if (game.mode === 'kickoff') {
    game.kickoffTimer -= dt;
    integratePlayers(dt);
    if (game.kickoffTimer <= 0) { game.mode = 'play'; banner('PLAY!', 0.7); sfx.whistle(); }
    return;
  }
  if (game.mode === 'goal') {
    game.goalTimer -= dt;
    ball.x += ball.vx * dt * 0.25; ball.y += ball.vy * dt * 0.25;
    ball.vx *= Math.pow(0.05, dt); ball.vy *= Math.pow(0.05, dt);
    integratePlayers(dt);
    if (game.goalTimer <= 0) {
      if (game.clock >= MATCH_SECONDS) { endMatch(); return; }
      resetPositions(game.lastScorer === 'harbor' ? 'crimson' : 'harbor');
      game.mode = 'kickoff'; game.kickoffTimer = 1.25;
    }
    return;
  }
  // play
  game.clock += dt;
  if (game.clock >= MATCH_SECONDS) { endMatch(); return; }
  updateSelected(dt);
  for (const p of players) {
    if (p.role === 'GK') updateKeeper(p, dt);
    else if (p.team === 'crimson') updateCrimsonAI(p, dt);
    else updateHarborAI(p, dt);
  }
  integratePlayers(dt);
  updateBall(dt);
  // Keep control on the Harbor shirt nearest the action when defending.
  if (ball.owner && ball.owner.team === 'crimson') {
    const nearest = harborOutfield().slice().sort((a, b) => dist(a, ball) - dist(b, ball))[0];
    if (nearest && dist(nearest, ball) < dist(selected, ball) - 130) selected = nearest;
  }
}

function endMatch() {
  game.mode = 'fulltime'; game.charging = false;
  sfx.whistle(true);
  if (game.score.harbor > game.score.crimson) { spawnConfetti(); sfx.goal(); }
}

function roundRect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawCrowd() {
  ctx.fillStyle = '#0b2438';
  ctx.fillRect(0, 0, W, 78);
  const colors = ['#ffd166', '#7fd8ff', '#ff8fa3', '#c8f7c5', '#f4f1de', '#2ee6c8'];
  let s = 12345;
  const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  for (let row = 0; row < 4; row++) {
    for (let i = 0; i < 118; i++) {
      const x = 8 + i * 8 + rnd() * 3;
      const y = 10 + row * 15 + Math.sin(game.time * 3 + i * 0.7 + row) * 1.6;
      ctx.fillStyle = colors[Math.floor(rnd() * colors.length)];
      ctx.globalAlpha = 0.5 + rnd() * 0.5;
      ctx.beginPath(); ctx.arc(x, y, 2.6, 0, 6.29); ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
  // Floodlight glow.
  for (const x of [70, 890]) {
    const grad = ctx.createRadialGradient(x, 30, 4, x, 30, 210);
    grad.addColorStop(0, 'rgba(255,246,200,0.34)');
    grad.addColorStop(1, 'rgba(255,246,200,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(x - 210, 0, 420, 320);
  }
}

function drawPitch() {
  const grad = ctx.createLinearGradient(0, PITCH.t, 0, PITCH.b);
  grad.addColorStop(0, '#27a34c'); grad.addColorStop(1, '#17753a');
  ctx.fillStyle = '#0e5c2e';
  ctx.fillRect(0, 78, W, H - 78);
  ctx.fillStyle = grad;
  ctx.fillRect(PITCH.l, PITCH.t, PITCH.r - PITCH.l, PITCH.b - PITCH.t);
  // Mowing stripes.
  const stripeW = (PITCH.r - PITCH.l) / 12;
  for (let i = 0; i < 12; i += 2) {
    ctx.fillStyle = 'rgba(255,255,255,0.055)';
    ctx.fillRect(PITCH.l + i * stripeW, PITCH.t, stripeW, PITCH.b - PITCH.t);
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.lineWidth = 3;
  ctx.strokeRect(PITCH.l, PITCH.t, PITCH.r - PITCH.l, PITCH.b - PITCH.t);
  ctx.beginPath(); ctx.moveTo(480, PITCH.t); ctx.lineTo(480, PITCH.b); ctx.stroke();
  ctx.beginPath(); ctx.arc(480, 322, 74, 0, 6.29); ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.arc(480, 322, 4, 0, 6.29); ctx.fill();
  for (const side of [0, 1]) {
    const gx = side === 0 ? PITCH.l : PITCH.r;
    const dir = side === 0 ? 1 : -1;
    ctx.strokeRect(side === 0 ? gx : gx - 118, 196, 118, 252);
    ctx.strokeRect(side === 0 ? gx : gx - 52, 248, 52, 148);
    ctx.beginPath(); ctx.arc(gx + dir * 84, 322, 4, 0, 6.29); ctx.fill();
    ctx.beginPath();
    ctx.arc(gx + dir * 84, 322, 58, side === 0 ? -0.93 : Math.PI - 0.93, side === 0 ? 0.93 : Math.PI + 0.93);
    ctx.stroke();
    drawGoal(gx, dir);
  }
  // Corner arcs.
  for (const [cx, cy, a0] of [[PITCH.l, PITCH.t, 0], [PITCH.r, PITCH.t, 1.57], [PITCH.r, PITCH.b, 3.14], [PITCH.l, PITCH.b, 4.71]]) {
    ctx.beginPath(); ctx.arc(cx, cy, 14, a0, a0 + 1.57); ctx.stroke();
  }
}

function drawGoal(gx, dir) {
  const x0 = dir === 1 ? gx - GOAL.depth : gx;
  ctx.fillStyle = 'rgba(240,248,255,0.20)';
  ctx.fillRect(x0, GOAL.top, GOAL.depth, GOAL.bottom - GOAL.top);
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.lineWidth = 1;
  for (let i = 1; i < 4; i++) {
    ctx.beginPath();
    ctx.moveTo(x0 + i * GOAL.depth / 4, GOAL.top);
    ctx.lineTo(x0 + i * GOAL.depth / 4, GOAL.bottom);
    ctx.stroke();
  }
  for (let i = 1; i < 7; i++) {
    const y = GOAL.top + i * (GOAL.bottom - GOAL.top) / 7;
    ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x0 + GOAL.depth, y); ctx.stroke();
  }
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(gx, GOAL.top); ctx.lineTo(gx, GOAL.bottom); ctx.stroke();
  ctx.fillStyle = '#ffd166';
  for (const gy of [GOAL.top, GOAL.bottom]) {
    ctx.beginPath(); ctx.arc(gx, gy, 5, 0, 6.29); ctx.fill();
  }
}

const KITS = {
  harbor: { shirt: '#0fb5a8', trim: '#eafffb', shorts: '#073b4c', skin: '#f2c49b' },
  crimson: { shirt: '#d92b3a', trim: '#ffe9ec', shorts: '#2b0a12', skin: '#c98a5e' },
};

function drawPlayer(p) {
  const kit = KITS[p.team];
  const isKeeper = p.role === 'GK';
  const shirt = isKeeper ? (p.team === 'harbor' ? '#ffd166' : '#8b5cf6') : kit.shirt;
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath(); ctx.ellipse(p.x, p.y + 17, 15, 5.5, 0, 0, 6.29); ctx.fill();
  if (p === selected && game.mode !== 'title') {
    ctx.strokeStyle = '#ffe45e'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(p.x, p.y + 16, 19, 7, 0, 0, 6.29); ctx.stroke();
    ctx.fillStyle = '#ffe45e';
    ctx.beginPath();
    ctx.moveTo(p.x - 7, p.y - 34); ctx.lineTo(p.x + 7, p.y - 34); ctx.lineTo(p.x, p.y - 25);
    ctx.closePath(); ctx.fill();
  }
  const lean = clamp(Math.hypot(p.vx, p.vy) / 300, 0, 1) * 0.16;
  const diveTilt = p.dive > 0 ? clamp(p.vy / 420, -0.9, 0.9) : 0;
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(diveTilt);
  const legSwing = Math.sin(p.runPhase) * 8;
  ctx.strokeStyle = kit.skin; ctx.lineWidth = 5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-4, 7); ctx.lineTo(-5 + legSwing * 0.6, 17); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(4, 7); ctx.lineTo(5 - legSwing * 0.6, 17); ctx.stroke();
  ctx.fillStyle = kit.shorts;
  roundRect(-8, 1, 16, 9, 3); ctx.fill();
  // Arms.
  ctx.strokeStyle = shirt; ctx.lineWidth = 5;
  const armReach = isKeeper ? 13 : 9;
  ctx.beginPath(); ctx.moveTo(-8, -8); ctx.lineTo(-armReach, 1 - legSwing * 0.35); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(8, -8); ctx.lineTo(armReach, 1 + legSwing * 0.35); ctx.stroke();
  // Shirt with a sash stripe.
  ctx.save();
  ctx.rotate(lean * Math.cos(p.face));
  ctx.fillStyle = shirt;
  roundRect(-10, -15, 20, 18, 6); ctx.fill();
  ctx.fillStyle = kit.trim;
  ctx.save();
  roundRect(-10, -15, 20, 18, 6); ctx.clip();
  ctx.rotate(-0.6); ctx.fillRect(-14, -3, 28, 5);
  ctx.restore();
  ctx.fillStyle = '#10222e';
  ctx.font = '800 10px Trebuchet MS, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(String(p.num), 0, -6);
  ctx.restore();
  // Head.
  ctx.fillStyle = kit.skin;
  ctx.beginPath(); ctx.arc(0, -21, 7, 0, 6.29); ctx.fill();
  ctx.fillStyle = p.num % 2 ? '#2b2118' : '#5a3a1e';
  ctx.beginPath(); ctx.arc(0, -24, 7, Math.PI, 6.29); ctx.fill();
  ctx.restore();
  // Name plate for the ball carrier.
  if (ball && ball.owner === p) {
    ctx.font = '700 11px Trebuchet MS, sans-serif';
    ctx.textAlign = 'center';
    const w = ctx.measureText(p.name).width + 12;
    ctx.fillStyle = 'rgba(4,24,38,0.72)';
    roundRect(p.x - w / 2, p.y - 50, w, 16, 8); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.fillText(p.name, p.x, p.y - 41);
  }
}

function drawBall() {
  if (!ball) return;
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath(); ctx.ellipse(ball.x, ball.y + 8, 9, 3.6, 0, 0, 6.29); ctx.fill();
  ctx.save();
  ctx.translate(ball.x, ball.y);
  ctx.rotate(ball.spin);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(0, 0, 9, 0, 6.29); ctx.fill();
  ctx.strokeStyle = '#9db4c0'; ctx.lineWidth = 1; ctx.stroke();
  ctx.fillStyle = '#14242f';
  ctx.beginPath();
  for (let i = 0; i < 5; i++) {
    const a = -Math.PI / 2 + i * 6.283 / 5;
    const px = Math.cos(a) * 4.4, py = Math.sin(a) * 4.4;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath(); ctx.fill();
  for (let i = 0; i < 5; i++) {
    const a = -Math.PI / 2 + i * 6.283 / 5;
    ctx.beginPath(); ctx.arc(Math.cos(a) * 8, Math.sin(a) * 8, 1.8, 0, 6.29); ctx.fill();
  }
  ctx.restore();
}

function matchMinute() {
  return clamp(Math.floor(game.clock / MATCH_SECONDS * 90), 0, 90);
}

function drawScoreboard() {
  ctx.fillStyle = 'rgba(4,24,38,0.88)';
  roundRect(262, 8, 436, 62, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(140,225,255,0.5)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#2ee6c8';
  ctx.font = '900 21px Trebuchet MS, sans-serif';
  ctx.fillText('HARBOR', 345, 30);
  ctx.fillStyle = '#ff6b7a';
  ctx.fillText('CRIMSON', 618, 30);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 34px Trebuchet MS, sans-serif';
  ctx.fillText(`${game.score.harbor} – ${game.score.crimson}`, 480, 32);
  ctx.font = '800 17px Trebuchet MS, sans-serif';
  ctx.fillStyle = '#ffd166';
  const clockText = game.mode === 'fulltime' ? 'FULL TIME' : `${String(matchMinute()).padStart(2, '0')}'`;
  ctx.fillText(clockText, 480, 57);
  // Commentary ticker.
  ctx.fillStyle = 'rgba(4,24,38,0.78)';
  roundRect(150, 562, 660, 30, 15); ctx.fill();
  ctx.fillStyle = '#eaf6ff';
  ctx.font = '600 15px Trebuchet MS, sans-serif';
  ctx.fillText(game.commentary, 480, 578);
}

function drawHud() {
  // Stamina + shot charge, bottom-left above the ticker.
  ctx.fillStyle = 'rgba(4,24,38,0.75)';
  roundRect(70, 516, 168, 38, 10); ctx.fill();
  ctx.fillStyle = '#bfe9ff';
  ctx.font = '700 11px Trebuchet MS, sans-serif';
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText('SPRINT', 82, 528);
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  roundRect(82, 536, 142, 9, 5); ctx.fill();
  ctx.fillStyle = game.stamina > 0.25 ? '#2ee6c8' : '#ff6b7a';
  roundRect(82, 536, 142 * game.stamina, 9, 5); ctx.fill();
  if (game.charging) {
    ctx.fillStyle = 'rgba(4,24,38,0.85)';
    roundRect(722, 516, 168, 38, 10); ctx.fill();
    ctx.fillStyle = '#ffe9b0';
    ctx.fillText('SHOT POWER', 734, 528);
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    roundRect(734, 536, 142, 9, 5); ctx.fill();
    ctx.fillStyle = game.charge > 0.85 ? '#ff5252' : '#ffd166';
    roundRect(734, 536, 142 * game.charge, 9, 5); ctx.fill();
  }
  ctx.fillStyle = 'rgba(234,246,255,0.85)';
  ctx.font = '600 12px Trebuchet MS, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(muted ? 'M: sound off' : 'P pause · M mute', 848, 540);
}

function bigBanner(text, sub) {
  ctx.fillStyle = 'rgba(3,18,30,0.55)';
  ctx.fillRect(0, 228, W, 150);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = '900 58px Trebuchet MS, sans-serif';
  ctx.fillStyle = '#ffd166';
  ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = 14;
  ctx.fillText(text, 480, 288);
  ctx.shadowBlur = 0;
  if (sub) {
    ctx.font = '700 20px Trebuchet MS, sans-serif';
    ctx.fillStyle = '#eaf6ff';
    ctx.fillText(sub, 480, 338);
  }
}

function drawTitle() {
  ctx.fillStyle = 'rgba(3,18,30,0.62)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffd166';
  ctx.font = '900 76px Trebuchet MS, sans-serif';
  ctx.shadowColor = 'rgba(0,0,0,0.7)'; ctx.shadowBlur = 18;
  ctx.fillText('HARBOR CUP', 480, 150);
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#2ee6c8';
  ctx.font = '800 27px Trebuchet MS, sans-serif';
  ctx.fillText('GOLDEN BOOT SOCCER', 480, 202);
  ctx.fillStyle = '#eaf6ff';
  ctx.font = '600 18px Trebuchet MS, sans-serif';
  ctx.fillText('Five-a-side under the floodlights. You are Harbor (teal), attacking right.', 480, 248);
  ctx.fillText('WASD / arrows move · Shift sprint · J pass or switch · hold K / Space to shoot', 480, 282);
  ctx.fillText('K / Space tackles when Crimson have it · L switches player · P pauses', 480, 310);
  DIFFICULTY.forEach((d, i) => {
    const y = 356 + i * 44;
    const active = game.difficulty === i;
    ctx.fillStyle = active ? 'rgba(255,209,102,0.92)' : 'rgba(255,255,255,0.14)';
    roundRect(330, y - 18, 300, 36, 18); ctx.fill();
    ctx.fillStyle = active ? '#173042' : '#eaf6ff';
    ctx.font = '800 18px Trebuchet MS, sans-serif';
    ctx.fillText(`${i + 1}  ${d.name}`, 480, y);
  });
  const pulse = 0.75 + Math.sin(game.time * 4) * 0.25;
  ctx.globalAlpha = pulse;
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 24px Trebuchet MS, sans-serif';
  ctx.fillText('Press ENTER or tap to kick off', 480, 522);
  ctx.globalAlpha = 1;
}

function drawFullTime() {
  ctx.fillStyle = 'rgba(3,18,30,0.68)';
  ctx.fillRect(0, 0, W, H);
  const won = game.score.harbor > game.score.crimson;
  const drew = game.score.harbor === game.score.crimson;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = '900 62px Trebuchet MS, sans-serif';
  ctx.fillStyle = won ? '#ffd166' : '#eaf6ff';
  ctx.fillText(won ? 'HARBOR LIFT THE CUP!' : drew ? 'HONOURS EVEN' : 'CRIMSON TAKE IT', 480, 132);
  ctx.font = '900 44px Trebuchet MS, sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(`Harbor ${game.score.harbor} – ${game.score.crimson} Crimson`, 480, 196);
  const s = game.stats || freshStats();
  const possTotal = Math.max(1, s.possession.harbor + s.possession.crimson);
  const rows = [
    ['Shots (on target)', `${s.shots.harbor} (${s.onTarget.harbor})`, `${s.shots.crimson} (${s.onTarget.crimson})`],
    ['Possession', `${Math.round(s.possession.harbor / possTotal * 100)}%`, `${Math.round(s.possession.crimson / possTotal * 100)}%`],
    ['Passes', s.passes.harbor, s.passes.crimson],
    ['Tackles won', s.tackles.harbor, s.tackles.crimson],
    ['Saves', s.saves.harbor, s.saves.crimson],
  ];
  ctx.font = '700 19px Trebuchet MS, sans-serif';
  rows.forEach((row, i) => {
    const y = 262 + i * 42;
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    roundRect(270, y - 18, 420, 36, 10); ctx.fill();
    ctx.fillStyle = '#2ee6c8'; ctx.textAlign = 'right'; ctx.fillText(String(row[1]), 400, y);
    ctx.fillStyle = '#eaf6ff'; ctx.textAlign = 'center'; ctx.fillText(row[0], 480, y);
    ctx.fillStyle = '#ff6b7a'; ctx.textAlign = 'left'; ctx.fillText(String(row[2]), 560, y);
  });
  if (won) {
    ctx.font = '900 30px Trebuchet MS, sans-serif';
    ctx.fillStyle = '#ffd166'; ctx.textAlign = 'center';
    ctx.fillText('🏆  Golden Boot: the Harbor captain  🏆', 480, 492);
  }
  ctx.font = '800 20px Trebuchet MS, sans-serif';
  ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center';
  ctx.fillText('Press ENTER for the title screen', 480, 540);
}

function draw() {
  ctx.save();
  if (game.shake > 0) {
    ctx.translate((rand() - 0.5) * game.shake, (rand() - 0.5) * game.shake);
  }
  drawCrowd();
  drawPitch();
  const sorted = players.slice().sort((a, b) => a.y - b.y);
  for (const p of sorted) drawPlayer(p);
  drawBall();
  for (const c of game.confetti) {
    ctx.save();
    ctx.translate(c.x, c.y); ctx.rotate(c.rot);
    ctx.globalAlpha = clamp(c.life, 0, 1);
    ctx.fillStyle = c.color;
    ctx.fillRect(-c.size / 2, -c.size / 4, c.size, c.size / 2);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
  ctx.restore();
  if (game.flash > 0) {
    ctx.fillStyle = `rgba(255,244,200,${game.flash * 0.5})`;
    ctx.fillRect(0, 0, W, H);
  }
  drawScoreboard();
  if (game.mode === 'play' || game.mode === 'kickoff' || game.mode === 'goal') drawHud();
  if (game.mode === 'kickoff') {
    bigBanner('KICK OFF', game.kickoffTimer > 0.8 ? 'Harbor in teal, attacking right' : 'Get ready…');
  } else if (game.message && game.time < game.messageUntil && game.mode !== 'title') {
    bigBanner(game.message, '');
  }
  if (game.paused && game.mode !== 'title') bigBanner('PAUSED', 'Press P to resume');
  if (game.mode === 'title') drawTitle();
  if (game.mode === 'fulltime') drawFullTime();
}

// Touch controls: virtual stick plus PASS / SHOOT buttons.
const stick = document.getElementById('stick');
const nub = document.getElementById('nub');
function stickMove(e) {
  const rect = stick.getBoundingClientRect();
  let dx = (e.clientX - (rect.left + rect.width / 2)) / (rect.width / 2);
  let dy = (e.clientY - (rect.top + rect.height / 2)) / (rect.height / 2);
  const len = Math.hypot(dx, dy);
  if (len > 1) { dx /= len; dy /= len; }
  touch.x = dx; touch.y = dy; touch.active = true;
  nub.style.left = `${37 + dx * 34}px`;
  nub.style.top = `${37 + dy * 34}px`;
}
stick.addEventListener('pointerdown', (e) => { stick.setPointerCapture(e.pointerId); stickMove(e); });
stick.addEventListener('pointermove', (e) => { if (touch.active) stickMove(e); });
const stickEnd = () => {
  touch.active = false; touch.x = 0; touch.y = 0;
  nub.style.left = '37px'; nub.style.top = '37px';
};
stick.addEventListener('pointerup', stickEnd);
stick.addEventListener('pointercancel', stickEnd);
document.getElementById('btnPass').addEventListener('pointerdown', (e) => {
  e.preventDefault(); ensureAudio();
  if (game.mode === 'title') startMatch(); else if (game.mode === 'play') pressPass();
});
const shootBtn = document.getElementById('btnShoot');
shootBtn.addEventListener('pointerdown', (e) => {
  e.preventDefault(); ensureAudio();
  if (game.mode === 'play') pressShoot();
});
shootBtn.addEventListener('pointerup', () => { if (game.charging) releaseShot(); });

// Staged scenes for screenshots: ?shot=title|play|goal|end
function stageShot() {
  makePlayers();
  game.stats = freshStats();
  if (shotMode === 'play') {
    resetPositions('harbor');
    game.mode = 'play'; game.clock = 52;
    game.score = { harbor: 2, crimson: 1 };
    const gull = players.find(p => p.name === 'Gull');
    gull.x = 690; gull.y = 300; gull.face = 0.2; ball.owner = gull; selected = gull;
    ball.x = gull.x + 19; ball.y = gull.y + 4;
    const tide = players.find(p => p.name === 'Tide'); tide.x = 560; tide.y = 410;
    const blaze = players.find(p => p.name === 'Blaze'); blaze.x = 628; blaze.y = 226;
    const flint = players.find(p => p.name === 'Flint'); flint.x = 752; flint.y = 252;
    const rust = players.find(p => p.name === 'Rust'); rust.x = 742; rust.y = 438;
    const ash = players.find(p => p.name === 'Ash'); ash.x = 486; ash.y = 300;
    say('Gull drives at the Crimson box — the crowd rises!');
  } else if (shotMode === 'goal') {
    resetPositions('crimson');
    game.mode = 'goal'; game.goalTimer = 99; game.clock = 84;
    game.score = { harbor: 3, crimson: 2 };
    ball.owner = null; ball.x = PITCH.r + 16; ball.y = 330; ball.vx = 0; ball.vy = 0;
    banner('GOAL! HARBOR SCORE!', 99);
    say('GOAL! Gull sends the Harbor end into raptures!');
    spawnConfetti();
    for (const c of game.confetti) { c.y = 120 + rand() * 260; c.life = 99; }
  } else if (shotMode === 'end') {
    resetPositions('harbor');
    game.mode = 'fulltime'; game.clock = MATCH_SECONDS;
    game.score = { harbor: 3, crimson: 2 };
    game.stats.shots = { harbor: 11, crimson: 8 };
    game.stats.onTarget = { harbor: 7, crimson: 5 };
    game.stats.passes = { harbor: 64, crimson: 51 };
    game.stats.tackles = { harbor: 9, crimson: 7 };
    game.stats.saves = { harbor: 3, crimson: 4 };
    game.stats.possession = { harbor: 68, crimson: 52 };
    spawnConfetti();
    for (const c of game.confetti) { c.y = 90 + rand() * 300; c.life = 99; }
  } else {
    resetPositions('harbor');
    game.mode = 'title';
  }
}
stageShot();

let last = performance.now();
function frame(now) {
  const dt = clamp((now - last) / 1000, 0, 0.05);
  last = now;
  update(dt);
  draw();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Handle for automated playtests.
window.__harbor = {
  game, startMatch,
  get players() { return players; },
  get ball() { return ball; },
  get selected() { return selected; },
};
