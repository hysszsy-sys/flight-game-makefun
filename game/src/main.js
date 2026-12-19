// Swordflight — a third-person pseudo-3D sword-riding flight game.
// Ink-wash mountains, golden rings, near-miss sword intent, and a dash
// that splits a cracked mountain in two. Canvas 2D, no libraries.
import { GameAudio } from './audio.js';

const W = 1280, H = 720;
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = W; canvas.height = H;

const PAPER = '#EFE9DA', FAR = '#91A6A5', INK = '#202A2B';
const GOLD = '#D7A849', VERMILION = '#C8321E', MIST = '#F7F2E4';

const params = new URLSearchParams(location.search);
const shotMode = params.get('shot'); // 1..4 scripted screenshot scenes
let seed = (parseInt(params.get('seed') || '7', 10) >>> 0) || 7;
function rand() { // mulberry32, deterministic worlds per seed
  seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;

const rider = new Image();
rider.src = './rider.png';

// ---------------------------------------------------------------- state
const S = {
  mode: 'title', // title | play | pause | over
  t: 0, dist: 0, timeLeft: 120,
  px: 0, py: 46, vx: 0, vy: 0, // player lateral / altitude (metres)
  speed: 42, baseSpeed: 42, heading: 0,
  score: 0, combo: 0, bestCombo: 0, rings: 0, splits: 0, orbs: 0,
  intent: 0, dashT: 0, dashCD: 0, empowered: false,
  shake: 0, hitstop: 0, flash: 0, slashT: 0, hurtT: 0,
  entities: [], particles: [], popups: [], spawnedTo: 0, gateCount: 0,
  message: '', messageT: 0,
};
const keys = new Set();
const mouse = { x: W / 2, y: H / 2, active: false };
const audio = new GameAudio();

function reset() {
  seed = (parseInt(params.get('seed') || '7', 10) >>> 0) || 7;
  Object.assign(S, {
    mode: 'play', t: 0, dist: 0, timeLeft: 120, px: 0, py: 46, vx: 0, vy: 0,
    speed: 42, heading: 0, score: 0, combo: 0, bestCombo: 0, rings: 0,
    splits: 0, orbs: 0, intent: 0, dashT: 0, dashCD: 0, empowered: false,
    shake: 0, hitstop: 0, flash: 0, slashT: 0, hurtT: 0,
    entities: [], particles: [], popups: [], spawnedTo: 0, gateCount: 0,
    message: '', messageT: 0,
  });
  spawnAhead();
}

// ------------------------------------------------------------- world gen
// Entities live at absolute distances; the player flies +dist forever.
function spawnAhead() {
  while (S.spawnedTo < S.dist + 1500) {
    const z = S.spawnedTo + 90 + rand() * 70;
    S.spawnedTo = z;
    const roll = rand();
    if (z > 700 && Math.floor(z / 950) > S.gateCount) {
      S.gateCount = Math.floor(z / 950);
      S.entities.push({ kind: 'gate', z, x: (rand() - 0.5) * 30, h: 120, w: 78, split: 0, passed: false, seed: rand() * 10 });
      continue;
    }
    if (roll < 0.42) { // golden ring, sometimes a short chain
      const cx = (rand() - 0.5) * 110, cy = 26 + rand() * 62;
      const n = rand() < 0.35 ? 3 : 1;
      for (let i = 0; i < n; i++) {
        S.entities.push({ kind: 'ring', z: z + i * 55, x: cx + Math.sin(i * 1.2) * 14, y: cy + Math.cos(i * 1.2) * 8, r: 15, passed: false });
      }
      S.spawnedTo = z + n * 55;
    } else if (roll < 0.58) { // spirit orbs in an arc
      const cx = (rand() - 0.5) * 120, cy = 24 + rand() * 60;
      for (let i = 0; i < 5; i++) {
        S.entities.push({ kind: 'orb', z: z + i * 26, x: cx + Math.sin(i / 4 * Math.PI) * 18, y: cy + Math.sin(i / 4 * Math.PI) * 10, passed: false });
      }
      S.spawnedTo = z + 130;
    } else if (roll < 0.86) { // ink peak to skim or avoid
      const side = rand() < 0.5 ? -1 : 1;
      S.entities.push({ kind: 'peak', z, x: side * (18 + rand() * 62), h: 42 + rand() * 58, w: 30 + rand() * 26, passed: false, seed: rand() * 10 });
      if (rand() < 0.45) {
        S.entities.push({ kind: 'peak', z: z + 40, x: -side * (30 + rand() * 55), h: 36 + rand() * 52, w: 26 + rand() * 24, passed: false, seed: rand() * 10 });
      }
    } else { // stone bridge across the valley
      S.entities.push({ kind: 'bridge', z, y: 30 + rand() * 26, passed: false, seed: rand() * 10 });
    }
  }
  S.entities = S.entities.filter(e => e.z > S.dist - 160);
}

// -------------------------------------------------------------- gameplay
function popup(text, color = GOLD, big = false) {
  S.popups.push({ text, color, big, t: 0, x: W / 2 + (rand() - 0.5) * 120, y: H * 0.38 });
}
function say(text) { S.message = text; S.messageT = 2.6; }
function burst(x, y, color, n = 22, power = 260) {
  for (let i = 0; i < n; i++) {
    const a = rand() * Math.PI * 2, v = (0.3 + rand() * 0.7) * power;
    S.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, t: 0, life: 0.5 + rand() * 0.7, color, r: 1.5 + rand() * 3 });
  }
}
function addScore(base, label, color) {
  S.combo += 1;
  S.bestCombo = Math.max(S.bestCombo, S.combo);
  const pts = base * (1 + Math.floor(S.combo / 5));
  S.score += pts;
  popup(`${label} +${pts}`, color);
}
function gainIntent(n) {
  const was = S.intent;
  S.intent = clamp(S.intent + n, 0, 100);
  if (was < 100 && S.intent >= 100) { say('SWORD INTENT FULL — SPACE TO DASH'); audio.shing(); }
}
function softCrash() {
  if (S.hurtT > 0) return;
  S.hurtT = 0.9; S.shake = Math.max(S.shake, 9);
  S.combo = 0; S.speed = Math.max(20, S.speed * 0.45);
  S.intent = Math.max(0, S.intent - 18);
  popup('GRAZED!', VERMILION);
  burst(W / 2, H * 0.58, VERMILION, 18, 200);
  audio.thud();
}
function tryDash() {
  if (S.mode !== 'play' || S.dashCD > 0) return;
  S.dashT = 0.85; S.dashCD = 1.15; S.slashT = 0.4;
  S.empowered = S.intent >= 100;
  if (S.empowered) say('ONE SWORD — SPLIT THE MOUNTAIN');
  audio.dash();
}

function crossEntity(e) {
  // Called the frame the player passes the entity's distance plane.
  if (e.kind === 'ring') {
    const d = Math.hypot(S.px - e.x, S.py - e.y);
    if (d < e.r) {
      S.rings++; gainIntent(16); addScore(100, 'RING', GOLD);
      burst(W / 2, H * 0.52, GOLD, 26, 300); audio.ring(S.combo);
      S.timeLeft = Math.min(150, S.timeLeft + 1.5);
    } else if (d < e.r * 1.7) {
      popup('SO CLOSE', MIST);
    }
  } else if (e.kind === 'orb') {
    if (Math.hypot(S.px - e.x, S.py - e.y) < 11) {
      S.orbs++; gainIntent(6); S.score += 25;
      burst(W / 2, H * 0.55, '#BFE3D8', 12, 180); audio.orb();
    }
  } else if (e.kind === 'peak') {
    const dx = Math.abs(S.px - e.x);
    if (dx < e.w * 0.52 && S.py < e.h) {
      softCrash();
    } else if (dx < e.w * 0.95 && S.py < e.h + 14) {
      gainIntent(13); addScore(60, 'NEAR MISS', '#BFE3D8'); audio.nearMiss();
    }
  } else if (e.kind === 'bridge') {
    if (Math.abs(S.py - e.y) < 6) softCrash();
    else if (S.py < e.y) { gainIntent(8); addScore(50, 'UNDER THE BRIDGE', '#BFE3D8'); }
  } else if (e.kind === 'gate') {
    const dx = Math.abs(S.px - e.x);
    if (S.empowered && S.dashT > 0 && dx < e.w * 0.8 && S.py < e.h + 20) {
      e.split = 0.0001; S.splits++; S.intent = 0; S.empowered = false;
      S.hitstop = 0.11; S.shake = 16; S.flash = 0.85; S.slashT = 0.7;
      addScore(600, 'MOUNTAIN SPLIT', GOLD);
      burst(W / 2, H * 0.5, GOLD, 60, 520);
      burst(W / 2, H * 0.5, MIST, 40, 380);
      audio.splitBoom();
      say('THE MOUNTAIN OPENS');
    } else if (dx < e.w * 0.5 && S.py < e.h) {
      softCrash();
      if (S.intent >= 100) say('DASH WITH SPACE TO SPLIT IT');
    } else {
      popup('OVER THE CRACKED PEAK', MIST);
    }
  }
}

function update(dt) {
  S.t += dt;
  if (S.mode !== 'play') return;
  if (S.hitstop > 0) { S.hitstop -= dt; return; } // freeze-frame on split

  S.timeLeft -= dt;
  if (S.timeLeft <= 0) {
    S.timeLeft = 0; S.mode = 'over'; audio.fanfare(); audio.setWind(0.1, false);
    return;
  }

  // Steering: keys accelerate, mouse pulls toward the pointer offset.
  const ax = (keys.has('right') ? 1 : 0) - (keys.has('left') ? 1 : 0);
  const ay = (keys.has('up') ? 1 : 0) - (keys.has('down') ? 1 : 0);
  S.vx += ax * 150 * dt; S.vy += ay * 125 * dt;
  if (mouse.active && !shotMode) {
    S.vx += clamp((mouse.x - W / 2) / 26, -46, 46) * dt * 3.2;
    S.vy += clamp((H * 0.55 - mouse.y) / 22, -40, 40) * dt * 3.2;
  }
  if (shotMode) autopilot(dt);
  S.vx *= Math.pow(0.12, dt); S.vy *= Math.pow(0.12, dt);
  S.px = clamp(S.px + S.vx * dt, -95, 95);
  S.py = clamp(S.py + S.vy * dt, 8, 118);
  S.heading = ((S.heading + S.vx * dt * 0.55) % 360 + 360) % 360;

  S.dashCD = Math.max(0, S.dashCD - dt);
  const dashing = S.dashT > 0;
  if (dashing) S.dashT -= dt;
  const target = dashing ? 118 : S.baseSpeed + Math.min(26, S.dist / 220);
  S.speed = lerp(S.speed, target, 1 - Math.pow(dashing ? 0.001 : 0.25, dt));
  const prevDist = S.dist;
  S.dist += S.speed * dt;
  spawnAhead();

  for (const e of S.entities) {
    if (!e.passed && prevDist < e.z && S.dist >= e.z) { e.passed = true; crossEntity(e); }
    if (e.kind === 'gate' && e.split > 0 && e.split < 1) e.split = Math.min(1, e.split + dt * 0.55);
  }

  S.shake = Math.max(0, S.shake - dt * 42);
  S.flash = Math.max(0, S.flash - dt * 2.4);
  S.slashT = Math.max(0, S.slashT - dt);
  S.hurtT = Math.max(0, S.hurtT - dt);
  S.messageT = Math.max(0, S.messageT - dt);
  for (const p of S.particles) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 300 * dt; }
  S.particles = S.particles.filter(p => p.t < p.life);
  for (const p of S.popups) { p.t += dt; p.y -= 42 * dt; }
  S.popups = S.popups.filter(p => p.t < 1.5);
  audio.setWind(clamp((S.speed - 30) / 90, 0, 1), dashing);
}

// Screenshot autopilot: steer at the nearest ring/orb ahead.
function autopilot(dt) {
  let best = null, bestDz = 1e9;
  for (const e of S.entities) {
    if ((e.kind === 'ring' || e.kind === 'orb') && e.z > S.dist && e.z - S.dist < bestDz) {
      best = e; bestDz = e.z - S.dist;
    }
  }
  if (best) {
    S.vx += clamp((best.x - S.px) * 2.4, -70, 70) * dt * 4;
    S.vy += clamp((best.y - S.py) * 2.4, -60, 60) * dt * 4;
  }
}

// ---------------------------------------------------------------- render
function project(x, y, z) {
  const dz = Math.max(6, z - S.dist);
  const fov = S.dashT > 0 ? 690 : 540; // dash widens the lens
  const s = fov / dz;
  return { x: W / 2 + (x - S.px) * s, y: H * 0.56 + (S.py - y) * s, s, dz };
}

function ridge(baseY, amp, color, parallax, jag) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(-40, H + 40);
  for (let x = -40; x <= W + 40; x += 26) {
    const u = (x + S.dist * parallax + S.px * parallax * 6) * 0.004;
    const y = baseY
      - Math.abs(Math.sin(u * 2.1 + jag)) * amp
      - Math.abs(Math.sin(u * 5.7 + jag * 2)) * amp * 0.38
      - Math.sin(u * 13.3) * amp * 0.1;
    ctx.lineTo(x, y);
  }
  ctx.lineTo(W + 40, H + 40);
  ctx.closePath(); ctx.fill();
}

function drawPeak(e, splitAmt = 0) {
  const base = project(e.x, 0, e.z);
  const top = project(e.x, e.h, e.z);
  const halfW = e.w * base.s;
  if (base.x < -halfW * 2 || base.x > W + halfW * 2) return;
  const halves = splitAmt > 0 ? [-1, 1] : [0];
  for (const side of halves) {
    const off = side * splitAmt * halfW * 0.85;
    const lean = Math.sin(e.seed * 7) * halfW * 0.16;
    const apexX = top.x + lean + off + side * splitAmt * 26;
    const apexY = top.y + splitAmt * 34;
    const leftX = base.x - halfW + off, rightX = base.x + halfW + off;
    const groundY = Math.min(H + 60, base.y + 130 * base.s);
    ctx.beginPath();
    if (side === 0) {
      ctx.moveTo(leftX, groundY);
      ctx.lineTo(apexX - halfW * 0.34, lerp(apexY, groundY, 0.45));
      ctx.lineTo(apexX, apexY);
      ctx.lineTo(apexX + halfW * 0.4, lerp(apexY, groundY, 0.52));
      ctx.lineTo(rightX, groundY);
    } else if (side < 0) {
      ctx.moveTo(leftX, groundY);
      ctx.lineTo(apexX - halfW * 0.3, lerp(apexY, groundY, 0.45));
      ctx.lineTo(apexX, apexY);
      ctx.lineTo(base.x + off - halfW * 0.06, groundY);
    } else {
      ctx.moveTo(base.x + off + halfW * 0.06, groundY);
      ctx.lineTo(apexX, apexY);
      ctx.lineTo(apexX + halfW * 0.36, lerp(apexY, groundY, 0.52));
      ctx.lineTo(rightX, groundY);
    }
    ctx.closePath();
    const grad = ctx.createLinearGradient(0, apexY, 0, groundY);
    grad.addColorStop(0, '#3A4A4C'); grad.addColorStop(0.55, INK); grad.addColorStop(1, '#141D1E');
    ctx.fillStyle = grad; ctx.fill();
    // Ink-wash facet strokes.
    ctx.strokeStyle = 'rgba(239,233,218,0.16)';
    ctx.lineWidth = Math.max(1, 2.2 * base.s);
    for (let i = 1; i <= 3; i++) {
      ctx.beginPath();
      ctx.moveTo(apexX, apexY + i * 4);
      ctx.lineTo(lerp(apexX, side < 0 ? leftX : rightX, i / 3.4), lerp(apexY, groundY, 0.35 + i * 0.18));
      ctx.stroke();
    }
    // Snow cap.
    ctx.fillStyle = 'rgba(247,242,228,0.92)';
    ctx.beginPath();
    ctx.moveTo(apexX - halfW * 0.17, lerp(apexY, groundY, 0.2));
    ctx.lineTo(apexX, apexY);
    ctx.lineTo(apexX + halfW * 0.19, lerp(apexY, groundY, 0.23));
    ctx.lineTo(apexX + halfW * 0.05, lerp(apexY, groundY, 0.3));
    ctx.lineTo(apexX - halfW * 0.06, lerp(apexY, groundY, 0.27));
    ctx.closePath(); ctx.fill();
  }
  if (e.kind === 'gate' && splitAmt === 0) {
    // Golden crack down the face: this mountain can be split.
    const pulse = 0.65 + Math.sin(S.t * 5) * 0.35;
    ctx.strokeStyle = `rgba(215,168,73,${pulse})`;
    ctx.lineWidth = Math.max(1.5, 4.5 * base.s);
    ctx.shadowColor = GOLD; ctx.shadowBlur = 16 * base.s;
    ctx.beginPath();
    let cx = top.x, cy = top.y;
    ctx.moveTo(cx, cy);
    for (let i = 1; i <= 6; i++) {
      cx += Math.sin(e.seed * 9 + i * 2.4) * halfW * 0.09;
      cy = lerp(top.y, Math.min(H, base.y + 60 * base.s), i / 6);
      ctx.lineTo(cx, cy);
    }
    ctx.stroke();
    ctx.shadowBlur = 0;
  }
  if (splitAmt > 0 && splitAmt < 1) {
    // Blade-light seam between the separating halves.
    ctx.strokeStyle = `rgba(255,240,200,${1 - splitAmt})`;
    ctx.lineWidth = 3 + (1 - splitAmt) * 9;
    ctx.shadowColor = GOLD; ctx.shadowBlur = 30;
    ctx.beginPath();
    ctx.moveTo(base.x, top.y - 30);
    ctx.lineTo(base.x + Math.sin(S.t * 30) * 6, Math.min(H, base.y + 80));
    ctx.stroke();
    ctx.shadowBlur = 0;
  }
}

function drawBridge(e) {
  const left = project(-150, e.y, e.z), right = project(150, e.y, e.z);
  const mid = project(0, e.y, e.z);
  const s = mid.s;
  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(1.5, 7 * s);
  ctx.beginPath(); // arched deck
  ctx.moveTo(left.x, left.y + 26 * s);
  ctx.quadraticCurveTo(mid.x, mid.y - 30 * s, right.x, right.y + 26 * s);
  ctx.stroke();
  ctx.lineWidth = Math.max(1, 3 * s);
  ctx.beginPath(); // lower chord
  ctx.moveTo(left.x, left.y + 44 * s);
  ctx.quadraticCurveTo(mid.x, mid.y + 58 * s, right.x, right.y + 44 * s);
  ctx.stroke();
  for (let i = -5; i <= 5; i++) { // posts + balusters
    const p = project(i * 27, e.y, e.z);
    const deckY = p.y - 30 * s * (1 - (i / 5.6) ** 2) + 6 * s;
    ctx.beginPath();
    ctx.moveTo(p.x, deckY);
    ctx.lineTo(p.x, deckY + 52 * s);
    ctx.stroke();
    ctx.fillStyle = VERMILION;
    ctx.beginPath(); ctx.arc(p.x, deckY - 7 * s, Math.max(1.4, 4.4 * s), 0, Math.PI * 2); ctx.fill();
  }
}

function drawRing(e) {
  const p = project(e.x, e.y, e.z);
  const r = e.r * p.s;
  if (r < 2 || p.x < -r * 2 || p.x > W + r * 2) return;
  const next = S.entities.find(o => o.kind === 'ring' && !o.passed && o.z > S.dist);
  const isNext = next === e;
  ctx.save();
  ctx.shadowColor = GOLD; ctx.shadowBlur = isNext ? 26 : 12;
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = Math.max(2, 3.4 * p.s);
  ctx.beginPath(); ctx.ellipse(p.x, p.y, r * 0.82, r, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,238,196,0.95)';
  ctx.lineWidth = Math.max(1, 1.2 * p.s);
  ctx.beginPath(); ctx.ellipse(p.x, p.y, r * 0.82, r, 0, 0, Math.PI * 2); ctx.stroke();
  // Rotating seal ticks around the ring.
  ctx.strokeStyle = 'rgba(200,50,30,0.85)';
  ctx.lineWidth = Math.max(1.5, 2.4 * p.s);
  for (let i = 0; i < 4; i++) {
    const a = S.t * 1.6 + i * Math.PI / 2;
    ctx.beginPath();
    ctx.moveTo(p.x + Math.cos(a) * r * 0.95, p.y + Math.sin(a) * r * 1.14);
    ctx.lineTo(p.x + Math.cos(a) * r * 1.08, p.y + Math.sin(a) * r * 1.3);
    ctx.stroke();
  }
  ctx.restore();
  if (isNext && p.dz > 60) { // guide chevron toward the next ring
    ctx.fillStyle = 'rgba(215,168,73,0.9)';
    const bob = Math.sin(S.t * 6) * 4;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - r - 26 + bob);
    ctx.lineTo(p.x - 11, p.y - r - 42 + bob);
    ctx.lineTo(p.x + 11, p.y - r - 42 + bob);
    ctx.closePath(); ctx.fill();
  }
}

function drawOrb(e) {
  const p = project(e.x, e.y + Math.sin(S.t * 3 + e.z) * 1.6, e.z);
  if (p.dz < 22) return;
  const r = clamp(3.4 * p.s, 1.6, 26);
  if (p.x < -40 || p.x > W + 40) return;
  const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * 3.2);
  g.addColorStop(0, 'rgba(230,255,246,0.95)');
  g.addColorStop(0.35, 'rgba(140,220,196,0.75)');
  g.addColorStop(1, 'rgba(140,220,196,0)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(p.x, p.y, r * 3.2, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#EFFFF7';
  ctx.beginPath(); ctx.arc(p.x, p.y, r * 0.55, 0, Math.PI * 2); ctx.fill();
}

function drawRider() {
  const bob = Math.sin(S.t * 2.6) * 7;
  const lean = clamp(S.vx * 0.0035, -0.32, 0.32);
  const cx = W / 2 + clamp(S.vx * 0.9, -70, 70);
  const cy = H * 0.66 + bob - clamp(S.vy * 0.5, -34, 34);
  // Sword-glow trail under the rider.
  const trail = ctx.createLinearGradient(cx, cy + 40, cx - S.vx * 1.4, cy + 240);
  trail.addColorStop(0, S.dashT > 0 ? 'rgba(255,224,150,0.85)' : 'rgba(215,168,73,0.45)');
  trail.addColorStop(1, 'rgba(215,168,73,0)');
  ctx.strokeStyle = trail;
  ctx.lineWidth = S.dashT > 0 ? 13 : 7;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx, cy + 46);
  ctx.quadraticCurveTo(cx - S.vx * 0.7, cy + 140, cx - S.vx * 1.5, cy + 250);
  ctx.stroke();
  if (rider.complete && rider.naturalWidth) {
    const hgt = S.dashT > 0 ? 330 : 308;
    const wid = hgt * rider.naturalWidth / rider.naturalHeight;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(lean);
    if (S.hurtT > 0 && Math.floor(S.t * 18) % 2 === 0) ctx.globalAlpha = 0.45;
    ctx.shadowColor = 'rgba(32,42,43,0.35)'; ctx.shadowBlur = 18; ctx.shadowOffsetY = 10;
    ctx.drawImage(rider, -wid / 2, -hgt / 2, wid, hgt);
    ctx.restore();
  }
  if (S.slashT > 0) { // blade arc flash on dash / split
    const a = S.slashT / 0.7;
    ctx.save();
    ctx.strokeStyle = `rgba(255,244,205,${a})`;
    ctx.lineWidth = 5 + a * 7;
    ctx.shadowColor = GOLD; ctx.shadowBlur = 26;
    ctx.beginPath();
    ctx.arc(cx, cy - 30, 190 + (1 - a) * 130, -2.5 + (1 - a) * 1.8, -0.6 + (1 - a) * 1.8);
    ctx.stroke();
    ctx.restore();
  }
}

function drawSpeedLines() {
  if (S.dashT <= 0 && S.speed < 78) return;
  const n = S.dashT > 0 ? 42 : 16;
  ctx.strokeStyle = 'rgba(32,42,43,0.28)';
  ctx.lineWidth = 2;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + Math.sin(i * 37.7) * 0.2;
    const r0 = 240 + ((S.t * 900 + i * 173) % 320);
    const r1 = r0 + 60 + S.speed;
    ctx.beginPath();
    ctx.moveTo(W / 2 + Math.cos(a) * r0, H / 2 + Math.sin(a) * r0 * 0.62);
    ctx.lineTo(W / 2 + Math.cos(a) * r1, H / 2 + Math.sin(a) * r1 * 0.62);
    ctx.stroke();
  }
}

function panel(x, y, w, h) {
  ctx.fillStyle = 'rgba(32,42,43,0.72)';
  ctx.strokeStyle = 'rgba(215,168,73,0.65)';
  ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 10); ctx.fill(); ctx.stroke();
}

function drawHUD() {
  ctx.textBaseline = 'middle';
  // Flight instruments, top-left.
  panel(22, 20, 228, 86);
  ctx.fillStyle = GOLD; ctx.font = '700 15px system-ui, sans-serif'; ctx.textAlign = 'left';
  ctx.fillText('ALT', 40, 44); ctx.fillText('SPD', 40, 80);
  ctx.fillStyle = MIST; ctx.font = '800 27px system-ui, sans-serif';
  ctx.fillText(`${Math.round(S.py * 9)} m`, 92, 44);
  ctx.fillText(`${Math.round(S.speed * 3.6)} km/h`, 92, 80);
  // Compass tape, top-center.
  panel(W / 2 - 190, 20, 380, 64);
  ctx.save();
  ctx.beginPath(); ctx.rect(W / 2 - 182, 38, 364, 42); ctx.clip();
  ctx.font = '700 17px system-ui, sans-serif'; ctx.textAlign = 'center';
  for (let d = -60; d <= 60; d += 15) {
    const hdg = ((Math.round(S.heading / 15) * 15 + d) % 360 + 360) % 360;
    const off = ((hdg - S.heading + 540) % 360) - 180;
    const px = W / 2 + off * 3;
    const label = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' }[hdg] || String(Math.round(hdg / 10)).padStart(2, '0');
    ctx.fillStyle = hdg % 90 === 0 ? GOLD : MIST;
    ctx.fillText(label, px, 54);
    ctx.fillRect(px - 1, 66, 2, 8);
  }
  ctx.restore();
  ctx.fillStyle = VERMILION;
  ctx.beginPath();
  ctx.moveTo(W / 2, 82); ctx.lineTo(W / 2 - 8, 70); ctx.lineTo(W / 2 + 8, 70);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = GOLD; ctx.font = '700 13px system-ui, sans-serif'; ctx.textAlign = 'left';
  ctx.fillText('HDG', W / 2 - 176, 32);
  // Score, top-right.
  panel(W - 250, 20, 228, 86);
  ctx.textAlign = 'right';
  ctx.fillStyle = MIST; ctx.font = '800 30px system-ui, sans-serif';
  ctx.fillText(String(S.score).padStart(6, '0'), W - 40, 46);
  ctx.font = '700 16px system-ui, sans-serif';
  ctx.fillStyle = S.combo >= 5 ? GOLD : 'rgba(247,242,228,0.8)';
  ctx.fillText(`COMBO x${S.combo}   TIME ${Math.ceil(S.timeLeft)}s`, W - 40, 80);
  // Sword intent bar, bottom-center.
  const bw = 460, bx = W / 2 - bw / 2, by = H - 52;
  panel(bx - 16, by - 26, bw + 32, 58);
  ctx.textAlign = 'left'; ctx.fillStyle = GOLD; ctx.font = '800 14px system-ui, sans-serif';
  ctx.fillText('SWORD INTENT', bx, by - 10);
  ctx.textAlign = 'right';
  ctx.fillStyle = S.intent >= 100 ? VERMILION : MIST;
  ctx.fillText(S.intent >= 100 ? 'FULL — SPACE!' : `${Math.floor(S.intent)}%`, bx + bw, by - 10);
  ctx.fillStyle = 'rgba(247,242,228,0.22)';
  ctx.beginPath(); ctx.roundRect(bx, by + 2, bw, 14, 7); ctx.fill();
  const fillGrad = ctx.createLinearGradient(bx, 0, bx + bw, 0);
  fillGrad.addColorStop(0, GOLD); fillGrad.addColorStop(1, VERMILION);
  ctx.fillStyle = fillGrad;
  if (S.intent > 0) {
    ctx.beginPath(); ctx.roundRect(bx, by + 2, bw * S.intent / 100, 14, 7); ctx.fill();
  }
  // Centre message + popups.
  if (S.messageT > 0) {
    ctx.textAlign = 'center';
    ctx.font = '800 30px system-ui, sans-serif';
    ctx.fillStyle = `rgba(32,42,43,${clamp(S.messageT, 0, 1)})`;
    ctx.fillText(S.message, W / 2 + 2, 128 + 2);
    ctx.fillStyle = `rgba(200,50,30,${clamp(S.messageT, 0, 1)})`;
    ctx.fillText(S.message, W / 2, 128);
  }
  ctx.textAlign = 'center';
  for (const p of S.popups) {
    ctx.font = `800 ${p.big ? 34 : 24}px system-ui, sans-serif`;
    ctx.globalAlpha = clamp(1.5 - p.t, 0, 1);
    ctx.fillStyle = INK; ctx.fillText(p.text, p.x + 2, p.y + 2);
    ctx.fillStyle = p.color; ctx.fillText(p.text, p.x, p.y);
  }
  ctx.globalAlpha = 1;
}

function drawTitle() {
  ctx.fillStyle = 'rgba(239,233,218,0.55)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = VERMILION;
  ctx.beginPath(); ctx.arc(W / 2, 208, 74, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = INK;
  ctx.font = '900 84px Georgia, "Times New Roman", serif';
  ctx.fillText('SWORDFLIGHT', W / 2, 222);
  ctx.font = '700 25px system-ui, sans-serif';
  ctx.fillStyle = '#44585A';
  ctx.fillText('Ride the blade. Thread the golden rings. Split the mountain.', W / 2, 286);
  panel(W / 2 - 340, 330, 680, 196);
  ctx.fillStyle = MIST; ctx.font = '600 21px system-ui, sans-serif';
  const lines = [
    'Steer:  Arrow keys / WASD / mouse',
    'SPACE:  dash — at full Sword Intent it splits cracked peaks',
    'Skim mountains and thread rings to charge Sword Intent',
    'Soft crashes only cost speed and combo. 120 seconds.',
  ];
  lines.forEach((line, i) => ctx.fillText(line, W / 2, 372 + i * 40));
  const pulse = 0.72 + Math.sin(S.t * 4) * 0.28;
  ctx.fillStyle = `rgba(200,50,30,${pulse})`;
  ctx.font = '900 32px system-ui, sans-serif';
  ctx.fillText('PRESS ENTER OR CLICK TO FLY', W / 2, 596);
}

function drawOver() {
  ctx.fillStyle = 'rgba(32,42,43,0.62)';
  ctx.fillRect(0, 0, W, H);
  panel(W / 2 - 300, 150, 600, 420);
  ctx.textAlign = 'center';
  ctx.fillStyle = GOLD; ctx.font = '900 52px Georgia, serif';
  ctx.fillText('FLIGHT COMPLETE', W / 2, 222);
  ctx.fillStyle = MIST; ctx.font = '800 64px system-ui, sans-serif';
  ctx.fillText(String(S.score), W / 2, 300);
  ctx.font = '600 22px system-ui, sans-serif';
  const rows = [
    `Rings threaded   ${S.rings}`,
    `Mountains split   ${S.splits}`,
    `Spirit orbs   ${S.orbs}`,
    `Best combo   x${S.bestCombo}`,
    `Distance   ${(S.dist / 1000).toFixed(2)} km`,
  ];
  rows.forEach((row, i) => ctx.fillText(row, W / 2, 362 + i * 36));
  ctx.fillStyle = VERMILION; ctx.font = '900 26px system-ui, sans-serif';
  ctx.fillText('PRESS R TO FLY AGAIN', W / 2, 606);
}

function render() {
  ctx.save();
  if (S.shake > 0) ctx.translate((rand() - 0.5) * S.shake, (rand() - 0.5) * S.shake);
  // Paper sky with a warm wash and the vermilion sun.
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, PAPER); sky.addColorStop(0.55, '#F3E7CE'); sky.addColorStop(1, '#E4D6B8');
  ctx.fillStyle = sky; ctx.fillRect(-30, -30, W + 60, H + 60);
  const sunX = W * 0.72 - S.px * 1.6, sunY = 168 + (46 - S.py) * 0.7;
  const glow = ctx.createRadialGradient(sunX, sunY, 10, sunX, sunY, 230);
  glow.addColorStop(0, 'rgba(200,50,30,0.5)'); glow.addColorStop(1, 'rgba(200,50,30,0)');
  ctx.fillStyle = glow; ctx.fillRect(sunX - 240, sunY - 240, 480, 480);
  ctx.fillStyle = VERMILION;
  ctx.beginPath(); ctx.arc(sunX, sunY, 62, 0, Math.PI * 2); ctx.fill();

  ridge(430, 150, 'rgba(145,166,165,0.55)', 0.35, 1.7);  // far blue-grey range
  ridge(520, 120, 'rgba(145,166,165,0.85)', 0.8, 4.2);
  // Drifting mist bands.
  ctx.fillStyle = 'rgba(247,242,228,0.5)';
  for (let i = 0; i < 5; i++) {
    const y = 360 + i * 62 + Math.sin(S.t * 0.4 + i * 2) * 8;
    const x = ((i * 430 - S.dist * (2 + i)) % (W + 700) + W + 700) % (W + 700) - 350;
    ctx.beginPath(); ctx.ellipse(x, y, 330, 20 + i * 4, 0, 0, Math.PI * 2); ctx.fill();
  }
  ridge(660, 105, 'rgba(58,74,76,0.92)', 2.4, 8.9);      // near ink range
  // Valley floor wash.
  const floor = ctx.createLinearGradient(0, H * 0.72, 0, H);
  floor.addColorStop(0, 'rgba(32,42,43,0)'); floor.addColorStop(1, 'rgba(32,42,43,0.55)');
  ctx.fillStyle = floor; ctx.fillRect(-30, H * 0.72, W + 60, H * 0.28 + 30);

  // World entities, far to near.
  const visible = S.entities
    .filter(e => e.z > S.dist + 24 && e.z < S.dist + 1250)
    .sort((a, b) => b.z - a.z);
  for (const e of visible) {
    const fade = clamp(1 - (e.z - S.dist) / 1250, 0.25, 1);
    ctx.globalAlpha = fade;
    if (e.kind === 'peak') drawPeak(e);
    else if (e.kind === 'gate') drawPeak(e, e.split);
    else if (e.kind === 'bridge') drawBridge(e);
    else if (e.kind === 'ring') drawRing(e);
    else if (e.kind === 'orb') drawOrb(e);
  }
  ctx.globalAlpha = 1;

  drawSpeedLines();
  drawRider();

  // Particles.
  for (const p of S.particles) {
    ctx.globalAlpha = clamp(1 - p.t / p.life, 0, 1);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  if (S.flash > 0) { ctx.fillStyle = `rgba(255,244,205,${S.flash * 0.55})`; ctx.fillRect(-30, -30, W + 60, H + 60); }
  if (S.hurtT > 0.55) { ctx.fillStyle = `rgba(200,50,30,${(S.hurtT - 0.55) * 0.35})`; ctx.fillRect(-30, -30, W + 60, H + 60); }
  ctx.restore();

  if (S.mode === 'title') { drawHUD(); drawTitle(); }
  else if (S.mode === 'over') { drawHUD(); drawOver(); }
  else {
    drawHUD();
    if (S.mode === 'pause') {
      ctx.fillStyle = 'rgba(32,42,43,0.5)'; ctx.fillRect(0, 0, W, H);
      ctx.textAlign = 'center'; ctx.fillStyle = MIST;
      ctx.font = '900 54px Georgia, serif';
      ctx.fillText('PAUSED', W / 2, H / 2 - 10);
      ctx.font = '600 22px system-ui, sans-serif';
      ctx.fillText('Press P to resume', W / 2, H / 2 + 42);
    }
  }
}

// ----------------------------------------------------------------- input
const KEYMAP = {
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
  ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down',
};
addEventListener('keydown', (ev) => {
  if (KEYMAP[ev.code]) { keys.add(KEYMAP[ev.code]); ev.preventDefault(); }
  if (ev.code === 'Space') { ev.preventDefault(); audio.start(); if (S.mode === 'play') tryDash(); else startGame(); }
  if (ev.code === 'Enter' && S.mode !== 'play') startGame();
  if (ev.code === 'KeyR' && S.mode !== 'title') startGame();
  if (ev.code === 'KeyP') {
    if (S.mode === 'play') S.mode = 'pause';
    else if (S.mode === 'pause') S.mode = 'play';
  }
});
addEventListener('keyup', (ev) => { if (KEYMAP[ev.code]) keys.delete(KEYMAP[ev.code]); });
canvas.addEventListener('pointermove', (ev) => {
  const rect = canvas.getBoundingClientRect();
  mouse.x = (ev.clientX - rect.left) / rect.width * W;
  mouse.y = (ev.clientY - rect.top) / rect.height * H;
  mouse.active = true;
});
canvas.addEventListener('pointerdown', () => {
  audio.start();
  if (S.mode === 'play') tryDash(); else startGame();
});
function startGame() { audio.start(); reset(); }
document.getElementById('status').textContent =
  'Swordflight: steer with arrow keys, WASD or mouse. Space dashes; at full sword intent it splits cracked mountains.';

// ------------------------------------------------------- screenshot mode
// ?shot=1..4 stages deterministic scenes for the entry screenshots.
function stageShot(n) {
  reset();
  if (n === 1) { S.dist = 260; S.score = 1250; S.combo = 4; S.intent = 42; }
  if (n === 2) { S.dist = 900; S.score = 4800; S.combo = 9; S.intent = 78; S.speed = 64; }
  if (n === 3) { S.dist = 1600; S.score = 9200; S.combo = 14; S.intent = 100; S.dashT = 0.7; S.slashT = 0.5; S.speed = 112; say('SWORD INTENT FULL — SPACE TO DASH'); }
  if (n === 4) {
    S.dist = 2400; S.score = 15600; S.combo = 18; S.intent = 0; S.splits = 1;
    S.dashT = 0.6; S.slashT = 0.65; S.flash = 0.4; S.speed = 116;
    S.entities.push({ kind: 'gate', z: S.dist + 150, x: 0, h: 125, w: 82, split: 0.32, passed: true, seed: 3.3 });
    burst(W / 2, H * 0.48, GOLD, 50, 460);
    popup('MOUNTAIN SPLIT +900', GOLD, true);
    say('THE MOUNTAIN OPENS');
  }
  S.spawnedTo = Math.max(S.spawnedTo, S.dist + 1500);
  spawnAhead();
  const staged = { 1: [1250, 4, 42], 2: [4800, 9, 78], 3: [9200, 14, 100], 4: [15600, 18, 0] }[n];
  // Warm up a few seconds of autopilot so the frame is mid-action.
  for (let i = 0; i < 150; i++) update(1 / 60);
  [S.score, S.combo, S.intent] = staged;
  S.hurtT = 0; S.timeLeft = 118;
  if (n !== 4) S.popups = S.popups.filter(p => !p.text.includes('GRAZED'));
  if (n === 3) { S.intent = 100; S.dashT = Math.max(S.dashT, 0.55); S.slashT = 0.5; say('SWORD INTENT FULL — SPACE TO DASH'); }
  if (n === 4) {
    const gate = S.entities.find(e => e.kind === 'gate' && e.split > 0);
    if (gate) { gate.z = S.dist + 150; gate.split = 0.34; }
    S.flash = Math.max(S.flash, 0.32); S.slashT = 0.6; S.dashT = Math.max(S.dashT, 0.5);
    S.popups = [{ text: 'MOUNTAIN SPLIT +900', color: GOLD, big: true, t: 0.15, x: W / 2, y: H * 0.34 }];
    say('THE MOUNTAIN OPENS');
  }
}
if (shotMode) stageShot(clamp(parseInt(shotMode, 10) || 1, 1, 4));
else { S.entities = []; S.spawnedTo = 0; spawnAhead(); }

let last = performance.now();
function frame(now) {
  const dt = clamp((now - last) / 1000, 0, 1 / 30);
  last = now;
  if (S.mode === 'title') { S.t += dt; S.dist += 14 * dt; spawnAhead(); }
  else update(dt);
  render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
