// Golden Boot — Harbor Five: shared constants for every module.
"use strict";
const W = 1280, H = 720;
const PITCH = { x: 76, y: 104, w: 1128, h: 512 };
PITCH.r = PITCH.x + PITCH.w; PITCH.b = PITCH.y + PITCH.h;
PITCH.cx = PITCH.x + PITCH.w / 2; PITCH.cy = PITCH.y + PITCH.h / 2;
const GOAL_HALF = 58;                 // goal mouth half-height in pixels
const MATCH_SECONDS = 120;            // two real minutes shown as 90 match minutes
const TEAMS = [
  { name: "HARBOR", short: "HAR", kit: "#0fb5a8", trim: "#ffd166", shorts: "#073b4c", skin: ["#f2c29b","#c68642","#8d5524","#ffdbac","#e0ac69"] },
  { name: "EMBER",  short: "EMB", kit: "#ef476f", trim: "#ffffff", shorts: "#2b2d5c", skin: ["#8d5524","#ffdbac","#c68642","#f2c29b","#e0ac69"] },
];
const ROLES = [
  { role: "GK", x: 0.045, y: 0.50, pace: 0.82 },
  { role: "DF", x: 0.20,  y: 0.30, pace: 0.94 },
  { role: "DF", x: 0.20,  y: 0.70, pace: 0.94 },
  { role: "MF", x: 0.36,  y: 0.50, pace: 1.00 },
  { role: "FW", x: 0.46,  y: 0.50, pace: 1.06 },
];
const NAMES = [
  ["Marlo", "Bram", "Sef", "Iker", "Dario"],
  ["Vex", "Ondo", "Rurik", "Tam", "Silas"],
];
const DIFFICULTY = [
  { label: "Friendly", aiPace: 0.86, press: 0.55, shot: 0.72 },
  { label: "Pro",      aiPace: 0.98, press: 0.82, shot: 0.92 },
  { label: "Legend",   aiPace: 1.09, press: 1.05, shot: 1.10 },
];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const lerp = (a, b, t) => a + (b - a) * t;
function angleTo(a, b) { return Math.atan2(b.y - a.y, b.x - a.x); }
function seededRandom(seed) {
  let s = seed >>> 0 || 1;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}
