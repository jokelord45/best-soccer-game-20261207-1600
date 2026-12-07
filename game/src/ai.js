// Team AI: support runs, pressing, keeper positioning and decisions on the ball.
"use strict";
function goalOf(team) { return { x: team === 0 ? PITCH.r : PITCH.x, y: PITCH.cy }; }
function ownGoalOf(team) { return { x: team === 0 ? PITCH.x : PITCH.r, y: PITCH.cy }; }
function teammatesOf(p) { return G.players.filter(q => q.team === p.team && q !== p); }
function opponentsOf(p) { return G.players.filter(q => q.team !== p.team); }
function nearestTo(list, point) {
  let best = null, bd = 1e9;
  for (const p of list) { const d = dist(p, point); if (d < bd) { bd = d; best = p; } }
  return best;
}

// Where an off-ball player wants to stand: home shape shifted toward the ball,
// forwards stretching the pitch, defenders goal-side of their nearest rival.
function supportSpot(p) {
  const ballPull = p.role === "GK" ? 0.08 : p.role === "DF" ? 0.30 : 0.42;
  let x = lerp(p.homeX, G.ball.x, ballPull);
  let y = lerp(p.homeY, G.ball.y, ballPull * 0.8);
  const attacking = G.ball.owner && G.ball.owner.team === p.team;
  if (attacking && p.role === "FW") x += (p.team === 0 ? 90 : -90);
  if (attacking && p.role === "MF") y += (p.homeY < PITCH.cy ? -70 : 70);
  if (!attacking && p.role === "DF") {
    const rival = nearestTo(opponentsOf(p).filter(q => q.role !== "GK"), p);
    if (rival) { x = lerp(x, (rival.x + ownGoalOf(p.team).x) / 2, 0.45); y = lerp(y, rival.y, 0.45); }
  }
  return { x: clamp(x, PITCH.x + 24, PITCH.r - 24), y: clamp(y, PITCH.y + 24, PITCH.b - 24) };
}

// Keeper: tracks the ball's angle, rushes a loose ball close in, dives at shots.
function keeperSpot(p) {
  const goal = ownGoalOf(p.team), dir = p.team === 0 ? 1 : -1;
  const threat = clamp(1 - Math.abs(G.ball.x - goal.x) / 520, 0, 1);
  return {
    x: goal.x + dir * (26 + threat * 34),
    y: clamp(PITCH.cy + (G.ball.y - PITCH.cy) * (0.35 + threat * 0.45),
             PITCH.cy - GOAL_HALF - 18, PITCH.cy + GOAL_HALF + 18),
  };
}

// Best pass: forward, open, and not straight at a marker.
function choosePass(p, aimAngle) {
  let best = null, bestScore = -1e9;
  for (const mate of teammatesOf(p)) {
    if (mate.role === "GK") continue;
    const d = dist(p, mate);
    if (d < 55 || d > 520) continue;
    const forward = (mate.x - p.x) * (p.team === 0 ? 1 : -1);
    const marker = nearestTo(opponentsOf(p), mate);
    const openness = marker ? clamp(dist(marker, mate), 0, 180) : 180;
    let score = forward * 0.9 + openness * 1.1 - Math.abs(d - 230) * 0.35;
    if (aimAngle !== null && aimAngle !== undefined) {
      let diff = Math.abs(angleTo(p, mate) - aimAngle);
      if (diff > Math.PI) diff = Math.PI * 2 - diff;
      score -= diff * 260;
    }
    if (score > bestScore) { bestScore = score; best = mate; }
  }
  return best;
}

// One AI brain tick for a player the human is not controlling.
// Returns a desired velocity; decisions (pass/shoot/tackle) fire through G actions.
function aiVelocity(p, dt) {
  const diff = DIFFICULTY[G.difficulty];
  const paceMul = (p.team === 1 ? diff.aiPace : 0.97) * p.pace;
  const base = 238 * paceMul;
  let target = null, speed = base * 0.72;

  if (G.ball.owner === p) {
    // On the ball: drive at goal, veer from the nearest presser, decide.
    const goal = goalOf(p.team);
    const presser = nearestTo(opponentsOf(p).filter(q => q.role !== "GK"), p);
    const pressure = presser ? dist(presser, p) : 999;
    target = { x: goal.x, y: PITCH.cy + clamp((p.y - PITCH.cy) * 0.4, -70, 70) };
    if (presser && pressure < 120) target.y += (p.y < presser.y ? -95 : 95);
    speed = base * (pressure < 90 ? 1.02 : 0.92);
    p.decideCd = (p.decideCd || 0) - dt;
    if (p.decideCd <= 0) {
      p.decideCd = 0.35 + Math.random() * 0.4;
      const shotRange = 300 * (p.team === 1 ? diff.shot : 1);
      if (Math.abs(goal.x - p.x) < shotRange && Math.random() < 0.72) {
        G.shoot(p, 0.55 + Math.random() * 0.4);
      } else if (pressure < 105 && Math.random() < 0.78) {
        const mate = choosePass(p, null);
        if (mate) G.pass(p, mate);
      }
    }
  } else if (p.role === "GK") {
    target = keeperSpot(p); speed = base * 1.05;
    if (!G.ball.owner && dist(p, G.ball) < 95 && Math.abs(G.ball.x - ownGoalOf(p.team).x) < 190) {
      target = G.ball; speed = base * 1.18;      // rush and smother a loose ball
    }
  } else if (!G.ball.owner) {
    const chasers = G.players.filter(q => q.team === p.team && q.role !== "GK")
      .sort((a, b) => dist(a, G.ball) - dist(b, G.ball));
    if (chasers[0] === p || chasers[1] === p) { target = G.ball; speed = base; }
    else target = supportSpot(p);
  } else if (G.ball.owner.team !== p.team) {
    // Defending: closest presses the ball, second screens, rest hold shape.
    const pressers = G.players.filter(q => q.team === p.team && q.role !== "GK")
      .sort((a, b) => dist(a, G.ball.owner) - dist(b, G.ball.owner));
    const pressMul = p.team === 1 ? diff.press : 0.85;
    if (pressers[0] === p) {
      target = { x: G.ball.owner.x + G.ball.owner.vx * 0.22, y: G.ball.owner.y + G.ball.owner.vy * 0.22 };
      speed = base * (0.92 + pressMul * 0.22);
      if (dist(p, G.ball.owner) < 34 && p.tackleCd <= 0) G.tackle(p);
    } else if (pressers[1] === p) {
      const goal = ownGoalOf(p.team);
      target = { x: (G.ball.owner.x + goal.x) / 2, y: (G.ball.owner.y + goal.y) / 2 };
      speed = base * 0.85;
    } else target = supportSpot(p);
  } else {
    target = supportSpot(p);
    if (p.role === "FW") speed = base * 0.95;    // stretch the last line
  }

  if (!target) return { vx: 0, vy: 0 };
  const d = dist(p, target);
  if (d < 8) return { vx: 0, vy: 0 };
  const a = angleTo(p, target), s = Math.min(speed, d * 4.2);
  return { vx: Math.cos(a) * s, vy: Math.sin(a) * s };
}
