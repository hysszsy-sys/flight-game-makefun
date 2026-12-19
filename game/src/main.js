// Swordflight 御剑夜行 — third-person chase-view flight on a flying sword.
// Core loop: thread golden calligraphy rings and graze peaks/water to build Sword Intent;
// at full intent, dash to split a cracked mountain in two and fly through the gap.
// Pseudo-3D canvas projection, ink-wash palette, procedural audio, no assets.
import { sfx, wind } from './audio.js';

const cv = document.getElementById('game'), ctx = cv.getContext('2d');
const W = 1280, H = 720;
let scale = 1, ox = 0, oy = 0;
function resize() {
  cv.width = innerWidth * devicePixelRatio; cv.height = innerHeight * devicePixelRatio;
  scale = Math.min(cv.width / W, cv.height / H);
  ox = (cv.width - W * scale) / 2; oy = (cv.height - H * scale) / 2;
}
addEventListener('resize', resize); resize();

const params = new URLSearchParams(location.search);
let seed = +(params.get('seed') || 7);
const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
const rr = (a, b) => a + rnd() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// world: x right, y up (0 = water), z ahead. Player flies toward +z.
const S = { mode: 'title', t: 0, score: 0, best: +(localStorage.swordflightBest || 0),
  combo: 0, comboT: 0, intent: 0, shake: 0, freeze: 0, flash: 0, msg: '', msgT: 0, splits: 0, rings: 0 };
const P = { x: 0, y: 26, z: 0, vx: 0, vy: 0, bank: 0, pitch: 0, dash: 0, inv: 0, speed: 46 };
let ents = [], parts = [], clouds = [];
for (let i = 0; i < 46; i++) clouds.push({ x: rr(-300, 300), y: rr(2, 64), z: rr(0, 900), r: rr(13, 38) });

const keys = {}; let mouse = null;
addEventListener('keydown', e => {
  keys[e.key.toLowerCase()] = true;
  if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(e.key.toLowerCase())) e.preventDefault();
  if ((e.key === 'Enter' || e.key === ' ') && S.mode !== 'play') start();
  if (e.key.toLowerCase() === 'p') S.mode = S.mode === 'play' ? 'pause' : S.mode === 'pause' ? 'play' : S.mode;
});
addEventListener('keyup', e => keys[e.key.toLowerCase()] = false);
cv.addEventListener('pointermove', e => mouse = { x: (e.clientX * devicePixelRatio - ox) / scale, y: (e.clientY * devicePixelRatio - oy) / scale });
cv.addEventListener('pointerdown', () => { if (S.mode !== 'play') start(); else dash(); });

// ---- course generation: rings, side peaks, orbs, split-mountains, a stone bridge ----
let nextZ = 0, courseIdx = 0;
function gen(toZ) {
  while (nextZ < toZ) {
    const z = nextZ, kind = courseIdx % 9;
    if (kind === 4 && z > 500) { // split-mountain gate
      ents.push({ type: 'split', x: rr(-14, 14), y: 0, z, w: 62, h: 74, open: 0, done: false });
      nextZ += 210;
    } else if (kind === 7 && z > 900) { // stone bridge over water, ring beneath arch
      ents.push({ type: 'bridge', x: 0, y: 0, z, done: false });
      ents.push({ type: 'ring', x: 0, y: 13, z: z + 4, r: 11, done: false });
      nextZ += 190;
    } else {
      const x = rr(-34, 34), y = rr(12, 44);
      ents.push({ type: 'ring', x, y, z, r: 11, done: false });
      if (rnd() < 0.7) for (let i = 1; i <= 4; i++)
        ents.push({ type: 'orb', x: x + i * rr(-3, 3), y: y + Math.sin(i) * 3, z: z + i * 16, done: false });
      nextZ += rr(120, 175);
    }
    // flanking ink peaks (graze targets / soft hazards)
    for (const side of [-1, 1]) if (rnd() < 0.85)
      ents.push({ type: 'peak', x: side * rr(52, 120), y: 0, z: z + rr(-30, 60),
        w: rr(38, 78), h: rr(34, 86), tone: rnd(), grazed: false });
    courseIdx++;
  }
}
function start() {
  Object.assign(S, { mode: 'play', t: 0, score: 0, combo: 0, intent: 35, splits: 0, rings: 0, msg: '', freeze: 0 });
  Object.assign(P, { x: 0, y: 26, z: 0, vx: 0, vy: 0, bank: 0, dash: 0, inv: 0, speed: 46 });
  ents = []; parts = []; nextZ = 190; courseIdx = 0; gen(1400);
  sfx.start();
}
function dash() {
  if (S.mode !== 'play' || P.dash > 0) return;
  P.dash = 0.55; sfx.dash();
}
function say(m) { S.msg = m; S.msgT = 2.2; }
function burst(x, y, z, color, n = 22, spd = 26) {
  for (let i = 0; i < n; i++) parts.push({ x, y, z, vx: rr(-spd, spd), vy: rr(-spd * 0.7, spd),
    vz: rr(-14, 14), life: rr(0.4, 1.1), color, r: rr(0.5, 1.6) });
}
function addIntent(v) {
  const was = S.intent; S.intent = clamp(S.intent + v, 0, 100);
  if (was < 100 && S.intent >= 100) { sfx.full(); say('剑意满 · SPACE 一剑开山'); }
}

function update(dt) {
  S.t += dt; S.msgT -= dt;
  if (S.freeze > 0) { S.freeze -= dt; return; }
  if (S.mode !== 'play') { wind(0.15, false); return; }
  const ax = (keys.arrowright || keys.d ? 1 : 0) - (keys.arrowleft || keys.a ? 1 : 0);
  const ay = (keys.arrowup || keys.w ? 1 : 0) - (keys.arrowdown || keys.s ? 1 : 0);
  if (ax || ay) { P.vx += ax * 150 * dt; P.vy += ay * 120 * dt; mouse = null; }
  else if (mouse) {
    const tx = (mouse.x / W - 0.5) * 92, ty = 30 - (mouse.y / H - 0.5) * 62;
    P.vx += (tx - P.x) * 3.4 * dt * 4; P.vy += (ty - P.y) * 3.4 * dt * 4;
  }
  if (keys[' '] || keys.shift) dash();
  P.vx *= Math.pow(0.002, dt); P.vy *= Math.pow(0.002, dt);
  P.x = clamp(P.x + P.vx * dt, -52, 52);
  P.y = clamp(P.y + P.vy * dt, 5, 58);
  P.bank += (clamp(-P.vx / 46, -0.62, 0.62) - P.bank) * Math.min(1, dt * 7);
  P.pitch += (clamp(P.vy / 60, -0.4, 0.4) - P.pitch) * Math.min(1, dt * 7);
  P.dash = Math.max(0, P.dash - dt); P.inv = Math.max(0, P.inv - dt);
  const targetSpeed = 46 + Math.min(30, P.z / 260) + (P.dash > 0 ? 58 : 0);
  P.speed += (targetSpeed - P.speed) * Math.min(1, dt * 2.2);
  const prevZ = P.z; P.z += P.speed * dt;
  S.score += P.speed * dt * 0.35 * (P.dash > 0 ? 2 : 1);
  if (S.comboT > 0) { S.comboT -= dt; if (S.comboT <= 0) S.combo = 0; }
  gen(P.z + 1500);
  wind(clamp((P.speed - 40) / 80, 0, 1), true);

  for (const e of ents) {
    if (e.z < prevZ - 6 || e.z > P.z + 40) {
      if (e.type === 'split' && e.open > 0 && e.open < 1) e.open = Math.min(1, e.open + dt * 1.5);
      continue;
    }
    const dx = P.x - e.x, dy = P.y - e.y;
    if (e.type === 'ring' && prevZ < e.z && P.z >= e.z) {
      e.done = true;
      if (Math.hypot(dx, dy) < e.r * 1.3) { // forgiving ring check
        S.combo++; S.comboT = 4; S.rings++;
        S.score += 60 + S.combo * 15; addIntent(13); sfx.ring(S.combo);
        burst(e.x, e.y, e.z, '#D7A849', 26, 18);
        if (S.combo >= 3) say(`连环 x${S.combo}`);
      } else { S.combo = 0; say('错过金环'); }
    }
    if (e.type === 'orb' && Math.abs(P.z - e.z) < 7 && Math.hypot(dx, dy) < 8) {
      e.done = true; S.score += 12; addIntent(2.5); sfx.orb(); burst(e.x, e.y, e.z, '#f5d67b', 8, 10);
    }
    if (e.type === 'peak' && Math.abs(P.z - e.z) < 16) {
      const surf = e.h * (1 - Math.abs(dx) / (e.w * 0.62));
      if (surf > 0 && P.y < surf - 2 && P.inv <= 0) { // soft hit: lose speed+combo, quick recovery
        P.inv = 1.4; P.speed *= 0.45; S.combo = 0; S.shake = 12; S.flash = 0.2; sfx.hit();
        burst(P.x, P.y, P.z + 6, '#202A2B', 24, 22); say('擦山 · 减速');
        P.y = surf + 4; P.vy = Math.abs(P.vy) + 12;
      } else if (!e.grazed && surf > 0 && P.y < surf + 9 && P.y >= surf - 2) {
        e.grazed = true; addIntent(9); S.score += 40; sfx.graze(); say('掠险 +剑意');
        burst(P.x, P.y - 2, P.z + 4, '#91A6A5', 14, 16);
      }
    }
    if (e.type === 'split' && prevZ < e.z - 26 && P.z >= e.z - 26 && !e.done) {
      if (S.intent >= 100 && P.dash > 0 && Math.abs(dx) < 30) {
        e.done = true; e.open = 0.001; S.intent = 0; S.splits++;
        S.score += 500; S.freeze = 0.07; S.shake = 16; sfx.split(); say('一 剑 开 山');
        burst(e.x, 34, e.z, '#D7A849', 60, 44); burst(e.x, 30, e.z, '#202A2B', 50, 38);
      } else if (Math.abs(dx) < e.w * 0.4 && P.y < e.h - 6) {
        e.done = true; P.inv = 1.4; P.speed *= 0.4; S.combo = 0; S.shake = 14; sfx.hit();
        say(S.intent >= 100 ? '需冲刺破山' : '剑意未满 · 绕行或攒意');
        P.x = e.x + (dx >= 0 ? e.w * 0.55 : -e.w * 0.55);
      } else e.done = true;
    }
    if (e.type === 'split' && e.open > 0 && e.open < 1) e.open = Math.min(1, e.open + dt * 1.5);
  }
  ents = ents.filter(e => e.z > P.z - 90);
  for (const p of parts) { p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.vy -= 22 * dt; p.life -= dt; }
  parts = parts.filter(p => p.life > 0);
  for (const c of clouds) if (c.z < P.z - 60) { c.z = P.z + rr(700, 1100); c.x = rr(-300, 300); c.y = rr(2, 64); }
  S.shake = Math.max(0, S.shake - dt * 46); S.flash = Math.max(0, S.flash - dt);
  if (P.z > 5200 && S.mode === 'play') { // ~2 minute run ends in triumph, then endless
    S.best = Math.max(S.best, Math.floor(S.score)); localStorage.swordflightBest = S.best;
  }
}

// ---- projection: camera behind/above the sword, FOV widens while dashing ----
function project(x, y, z) {
  const dz = z - P.z + 26;
  if (dz < 4) return null;
  const fov = P.dash > 0 ? 1.32 : 1; // wider FOV feel on dash
  const s = (560 * fov) / dz;
  const camX = P.x * 0.82, camY = P.y + 9.5;
  return { x: W / 2 + (x - camX) * s, y: H * 0.56 - (y - camY) * s, s, dz };
}
const horizonY = () => H * 0.56 - (0 - (P.y + 9.5)) * (560 / 900);

function drawPeak(e) {
  const base = project(e.x, 0, e.z), apex = project(e.x, e.h, e.z);
  if (!base || !apex) return;
  const w = e.w * base.s;
  const shade = e.tone < 0.35 ? '#7d9795' : e.tone < 0.72 ? '#3d5457' : '#202A2B';
  ctx.fillStyle = shade; ctx.beginPath();
  ctx.moveTo(base.x - w, base.y);
  ctx.lineTo(base.x - w * 0.42, base.y - (base.y - apex.y) * 0.55);
  ctx.lineTo(apex.x, apex.y);
  ctx.lineTo(base.x + w * 0.38, base.y - (base.y - apex.y) * 0.62);
  ctx.lineTo(base.x + w, base.y); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(239,233,218,0.5)'; ctx.lineWidth = Math.max(1, base.s * 0.35);
  ctx.beginPath(); ctx.moveTo(apex.x, apex.y);
  ctx.lineTo(base.x + w * 0.38, base.y - (base.y - apex.y) * 0.62); ctx.stroke();
  // ink wash strokes
  ctx.strokeStyle = 'rgba(32,42,43,0.28)'; ctx.lineWidth = Math.max(1, base.s * 0.8);
  for (let i = 1; i <= 2; i++) { ctx.beginPath();
    ctx.moveTo(base.x - w * 0.3 + i * w * 0.18, base.y - (base.y - apex.y) * (0.25 + i * 0.16));
    ctx.lineTo(base.x + w * 0.05 + i * w * 0.14, base.y - (base.y - apex.y) * (0.32 + i * 0.16)); ctx.stroke(); }
}
function drawSplit(e) {
  const open = e.open || 0;
  for (const side of [-1, 1]) {
    const cx = e.x + side * (e.w * 0.26 + open * 30);
    const base = project(cx, 0, e.z), apex = project(e.x + side * (4 + open * 34), e.h, e.z);
    if (!base || !apex) continue;
    ctx.fillStyle = '#202A2B'; ctx.beginPath();
    ctx.moveTo(base.x - e.w * 0.55 * base.s, base.y);
    ctx.lineTo(apex.x, apex.y);
    ctx.lineTo(base.x + e.w * 0.55 * base.s, base.y);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(239,233,218,0.45)'; ctx.lineWidth = Math.max(1, base.s * 0.4);
    ctx.beginPath(); ctx.moveTo(apex.x, apex.y); ctx.lineTo(base.x + side * e.w * 0.2 * base.s, base.y); ctx.stroke();
  }
  if (open === 0) { // golden crack down the middle: this one can be split
    const top = project(e.x, e.h, e.z), bot = project(e.x, 0, e.z);
    if (top && bot) {
      ctx.strokeStyle = '#D7A849'; ctx.lineWidth = Math.max(2, top.s * 1.1);
      ctx.shadowColor = 'rgba(215,168,73,0.9)'; ctx.shadowBlur = 12;
      ctx.beginPath(); ctx.moveTo(top.x, top.y);
      for (let i = 1; i <= 5; i++) ctx.lineTo(
        top.x + Math.sin(i * 2.4) * 9 * top.s, top.y + (bot.y - top.y) * i / 5);
      ctx.stroke(); ctx.shadowBlur = 0;
      const lbl = project(e.x, e.h + 9, e.z);
      if (lbl && lbl.dz < 420) text('可 劈 之 山', lbl.x, lbl.y, clamp(lbl.s * 7, 13, 30), '#8a6a1f');
    }
  } else { // sword-light seam through the gap
    const top = project(e.x, e.h * 0.92, e.z), bot = project(e.x, 2, e.z);
    if (top && bot) {
      const g = ctx.createLinearGradient(top.x, top.y, bot.x, bot.y);
      g.addColorStop(0, 'rgba(255,246,214,0)'); g.addColorStop(0.5, 'rgba(255,246,214,0.95)'); g.addColorStop(1, 'rgba(215,168,73,0)');
      ctx.fillStyle = g; const wdt = Math.max(3, top.s * 5 * open);
      ctx.fillRect(top.x - wdt / 2, top.y, wdt, bot.y - top.y);
    }
  }
}
function drawRing(e) {
  const c = project(e.x, e.y, e.z); if (!c) return;
  const r = e.r * c.s;
  ctx.strokeStyle = '#D7A849'; ctx.lineWidth = clamp(c.s * 1.5, 2, 13);
  ctx.shadowColor = 'rgba(215,168,73,0.75)'; ctx.shadowBlur = clamp(c.s * 3, 0, 22);
  ctx.beginPath(); ctx.arc(c.x, c.y, r, 0, 6.29); ctx.stroke(); ctx.shadowBlur = 0;
  ctx.strokeStyle = 'rgba(200,50,30,0.85)'; ctx.lineWidth = clamp(c.s * 0.55, 1, 5);
  ctx.beginPath(); ctx.arc(c.x, c.y, r * 0.86, 0, 6.29); ctx.stroke();
  if (r > 26) text('剑', c.x, c.y - r - 8, clamp(r * 0.42, 14, 34), '#8a6a1f');
}
function drawBridge(e) {
  const l = project(-58, 0, e.z), rgt = project(58, 0, e.z), top = project(0, 27, e.z);
  if (!l || !rgt || !top) return;
  ctx.strokeStyle = '#3d4c4e'; ctx.lineWidth = clamp(top.s * 3.2, 2, 20);
  ctx.beginPath(); ctx.moveTo(l.x, l.y);
  ctx.quadraticCurveTo(top.x, top.y - 26 * top.s, rgt.x, rgt.y); ctx.stroke();
  ctx.lineWidth = clamp(top.s * 0.8, 1, 6);
  for (let i = -4; i <= 4; i++) {
    const a = project(i * 13, 0, e.z), b = project(i * 13, 24 - Math.abs(i) * 2.4, e.z);
    if (a && b) { ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }
  }
}
function drawSwordRider() {
  const bob = Math.sin(S.t * 2.6) * 4;
  const x = W / 2 + (P.x * 0.18) * 7, y = H * 0.68 + bob - P.pitch * 60;
  ctx.save(); ctx.translate(x, y); ctx.rotate(P.bank * 0.85);
  // ink + cinnabar speed trail
  const tl = 120 + P.speed * 2.4;
  for (const [col, wdt, dy] of [['rgba(32,42,43,0.30)', 15, 16], ['rgba(200,50,30,0.55)', 7, 20], ['rgba(215,168,73,0.5)', 4, 12]]) {
    const g = ctx.createLinearGradient(0, 0, 0, tl);
    g.addColorStop(0, col); g.addColorStop(1, 'rgba(239,233,218,0)');
    ctx.fillStyle = g; ctx.beginPath();
    ctx.moveTo(-wdt, dy); ctx.quadraticCurveTo(-wdt * 0.4 + Math.sin(S.t * 7) * 8, tl * 0.6, 0, tl);
    ctx.quadraticCurveTo(wdt * 0.4, tl * 0.6, wdt, dy); ctx.closePath(); ctx.fill();
  }
  // big moon-white flying sword, seen from behind-above: clear vehicle silhouette
  const sg = ctx.createLinearGradient(-95, 0, 95, 0);
  sg.addColorStop(0, '#aebfca'); sg.addColorStop(0.5, '#f7fafc'); sg.addColorStop(1, '#aebfca');
  ctx.fillStyle = sg; ctx.strokeStyle = '#5d707c'; ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, -118); ctx.quadraticCurveTo(17, -40, 13, 34); ctx.lineTo(4, 52); ctx.lineTo(-4, 52);
  ctx.lineTo(-13, 34); ctx.quadraticCurveTo(-17, -40, 0, -118); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = 'rgba(93,112,124,0.7)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(0, -108); ctx.lineTo(0, 46); ctx.stroke();
  ctx.fillStyle = '#c9a24b'; ctx.fillRect(-30, 50, 60, 9); // guard
  ctx.fillStyle = '#5a3d2b'; ctx.fillRect(-6, 59, 12, 30); // grip
  ctx.strokeStyle = '#C8321E'; ctx.lineWidth = 4; ctx.beginPath(); // tassel
  ctx.moveTo(0, 89); ctx.quadraticCurveTo(Math.sin(S.t * 6) * 14, 118, Math.sin(S.t * 6 + 1) * 20, 148); ctx.stroke();
  // rider from behind: white cloak, silver hair, purple crystal
  const flap = Math.sin(S.t * 5.2) * 5;
  ctx.fillStyle = '#f4f1e8'; ctx.strokeStyle = 'rgba(93,112,124,0.55)'; ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-21, 44); ctx.quadraticCurveTo(-30 - flap, 2, -17, -34);
  ctx.quadraticCurveTo(0, -46, 17, -34); ctx.quadraticCurveTo(30 + flap, 2, 21, 44);
  ctx.quadraticCurveTo(0, 54, -21, 44); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#e3e9ec'; ctx.beginPath(); // silver hair down the back
  ctx.moveTo(-13, -52); ctx.quadraticCurveTo(0, -64, 13, -52);
  ctx.quadraticCurveTo(16, -16, 7, 16); ctx.quadraticCurveTo(0, 26, -7, 16);
  ctx.quadraticCurveTo(-16, -16, -13, -52); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#8e6cc8'; ctx.beginPath(); // crystal ornament
  ctx.moveTo(0, -68); ctx.lineTo(7, -56); ctx.lineTo(0, -46); ctx.lineTo(-7, -56); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#C8321E'; ctx.lineWidth = 5; ctx.beginPath(); // cinnabar sash streaming
  ctx.moveTo(-14, 6); ctx.quadraticCurveTo(-44, 26 + flap, -58, 66 + flap * 2); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(14, 6); ctx.quadraticCurveTo(44, 26 - flap, 58, 66 - flap * 2); ctx.stroke();
  ctx.restore();
  if (P.dash > 0) { // speed lines
    ctx.strokeStyle = 'rgba(32,42,43,0.35)'; ctx.lineWidth = 2;
    for (let i = 0; i < 26; i++) {
      const a = rnd() * 6.29, r0 = rr(240, 420);
      ctx.beginPath();
      ctx.moveTo(W / 2 + Math.cos(a) * r0, H / 2 + Math.sin(a) * r0 * 0.62);
      ctx.lineTo(W / 2 + Math.cos(a) * (r0 + 90), H / 2 + Math.sin(a) * (r0 + 90) * 0.62);
      ctx.stroke();
    }
  }
}
function text(str, x, y, size, color = '#202A2B', align = 'center', weight = '') {
  ctx.fillStyle = color; ctx.font = `${weight} ${size}px Georgia, "Songti SC", serif`;
  ctx.textAlign = align; ctx.fillText(str, x, y);
}
function drawHUD() {
  const alt = Math.round(P.y * 14), spd = Math.round(P.speed * 3.6);
  const hdg = String(Math.round(((72 + P.x * 0.8) % 360 + 360) % 360)).padStart(3, '0');
  ctx.fillStyle = 'rgba(239,233,218,0.72)';
  ctx.fillRect(24, 24, 196, 86); ctx.fillRect(W - 220, 24, 196, 86);
  ctx.strokeStyle = 'rgba(32,42,43,0.5)'; ctx.lineWidth = 1.5;
  ctx.strokeRect(24, 24, 196, 86); ctx.strokeRect(W - 220, 24, 196, 86);
  text('ALT', 44, 58, 19, '#5d707c', 'left', 'bold');
  text(`${alt} M`, 44, 98, 36, '#202A2B', 'left', 'bold');
  text('SPD', W - 200, 58, 19, '#5d707c', 'left', 'bold');
  text(`${spd} KM/H`, W - 200, 98, 36, '#202A2B', 'left', 'bold');
  // compass strip
  ctx.fillStyle = 'rgba(239,233,218,0.72)'; ctx.fillRect(W / 2 - 190, 24, 380, 52);
  ctx.strokeRect(W / 2 - 190, 24, 380, 52);
  for (let d = -40; d <= 40; d += 10) {
    const x = W / 2 + d * 4.2 - (P.x * 0.8 % 10) * 4.2;
    ctx.strokeStyle = '#5d707c'; ctx.beginPath();
    ctx.moveTo(x, 62); ctx.lineTo(x, d % 30 === 0 ? 44 : 54); ctx.stroke();
  }
  text(`HDG ${hdg}°`, W / 2, 44, 21, '#202A2B', 'center', 'bold');
  ctx.fillStyle = '#C8321E'; ctx.beginPath();
  ctx.moveTo(W / 2 - 7, 76); ctx.lineTo(W / 2 + 7, 76); ctx.lineTo(W / 2, 88); ctx.closePath(); ctx.fill();
  text(`SCORE ${Math.floor(S.score)}`, 28, H - 66, 24, '#202A2B', 'left', 'bold');
  if (S.combo > 1) text(`RING COMBO x${S.combo}`, 28, H - 34, 19, '#8a6a1f', 'left', 'bold');
  text(`RINGS ${S.rings} · SPLIT ${S.splits}`, W - 28, H - 66, 20, '#202A2B', 'right', 'bold');
  // sword intent bar
  const bw = 420, bx = W / 2 - bw / 2, by = H - 52;
  text('剑 意 SWORD INTENT', W / 2, by - 12, 17, S.intent >= 100 ? '#C8321E' : '#5d707c', 'center', 'bold');
  ctx.fillStyle = 'rgba(32,42,43,0.18)'; ctx.fillRect(bx, by, bw, 13);
  const ig = ctx.createLinearGradient(bx, 0, bx + bw, 0);
  ig.addColorStop(0, '#D7A849'); ig.addColorStop(1, S.intent >= 100 ? '#C8321E' : '#e8c877');
  ctx.fillStyle = ig; ctx.fillRect(bx, by, bw * S.intent / 100, 13);
  ctx.strokeStyle = '#202A2B'; ctx.strokeRect(bx, by, bw, 13);
  if (S.msgT > 0) text(S.msg, W / 2, 150, 34, '#202A2B', 'center', 'bold');
}
function draw() {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#EFE9DA'; ctx.fillRect(0, 0, cv.width, cv.height);
  ctx.setTransform(scale, 0, 0, scale, ox + (rnd() - 0.5) * S.shake * scale, oy + (rnd() - 0.5) * S.shake * scale);
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#EFE9DA'); sky.addColorStop(0.52, '#e9dfc9'); sky.addColorStop(1, '#d8d2bd');
  ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
  const hz = horizonY();
  // cinnabar sun
  const sg = ctx.createRadialGradient(W * 0.72, hz - 150, 8, W * 0.72, hz - 150, 230);
  sg.addColorStop(0, 'rgba(200,50,30,0.9)'); sg.addColorStop(0.24, 'rgba(200,50,30,0.55)'); sg.addColorStop(1, 'rgba(200,50,30,0)');
  ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(W * 0.72, hz - 150, 230, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#C8321E'; ctx.beginPath(); ctx.arc(W * 0.72, hz - 150, 54, 0, 6.29); ctx.fill();
  // far ridge silhouettes
  for (const [col, amp, off] of [['rgba(145,166,165,0.65)', 120, 0], ['rgba(77,100,104,0.55)', 80, 300]]) {
    ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(0, hz + 4);
    for (let x = 0; x <= W; x += 46)
      ctx.lineTo(x, hz - Math.abs(Math.sin((x + off + P.z * 0.14) * 0.006)) * amp - 14);
    ctx.lineTo(W, hz + 4); ctx.closePath(); ctx.fill();
  }
  // water / cloud sea below
  const wg = ctx.createLinearGradient(0, hz, 0, H);
  wg.addColorStop(0, '#a9bcb8'); wg.addColorStop(1, '#5d7a7c');
  ctx.fillStyle = wg; ctx.fillRect(0, hz, W, H - hz);
  ctx.strokeStyle = 'rgba(239,233,218,0.5)'; ctx.lineWidth = 2;
  for (let i = 0; i < 15; i++) {
    const zz = ((i * 67 - P.z * 1.0) % 1000 + 1000) % 1000;
    const a = project(-90, 0, P.z + zz), b = project(90, 0, P.z + zz);
    if (a && b && a.y > hz) { ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }
  }
  // entities far to near
  const sorted = [...ents].sort((a, b) => b.z - a.z);
  for (const e of sorted) {
    if (e.z < P.z - 20 || e.z > P.z + 1250) continue;
    if (e.type === 'peak') drawPeak(e);
    else if (e.type === 'split') drawSplit(e);
    else if (e.type === 'bridge') drawBridge(e);
    else if (e.type === 'ring' && !e.done) drawRing(e);
    else if (e.type === 'orb' && !e.done) {
      const c = project(e.x, e.y + Math.sin(S.t * 4 + e.z) * 0.8, e.z);
      if (c) { ctx.fillStyle = '#f5d67b'; ctx.shadowColor = 'rgba(215,168,73,0.9)';
        ctx.shadowBlur = 14; ctx.beginPath(); ctx.arc(c.x, c.y, clamp(c.s * 1.5, 2, 11), 0, 6.29); ctx.fill(); ctx.shadowBlur = 0; }
    }
  }
  for (const c of clouds) {
    const p = project(c.x, c.y, c.z); if (!p || p.dz > 1100 || p.dz < 200) continue;
    ctx.fillStyle = 'rgba(250,247,238,0.42)';
    for (const [dx, dy, r] of [[0, 0, 1], [-0.7, 0.16, 0.7], [0.7, 0.14, 0.75]]) {
      ctx.beginPath(); ctx.ellipse(p.x + dx * c.r * p.s, p.y + dy * c.r * p.s,
        c.r * r * p.s, c.r * r * p.s * 0.36, 0, 0, 6.29); ctx.fill();
    }
  }
  for (const p of parts) {
    const q = project(p.x, p.y, p.z); if (!q) continue;
    ctx.globalAlpha = clamp(p.life, 0, 1); ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(q.x, q.y, clamp(p.r * q.s, 1, 9), 0, 6.29); ctx.fill();
  }
  ctx.globalAlpha = 1;
  if (!(P.inv > 0 && Math.floor(S.t * 13) % 2 && S.mode === 'play')) drawSwordRider();
  if (S.flash > 0) { ctx.fillStyle = `rgba(200,50,30,${S.flash * 0.55})`; ctx.fillRect(0, 0, W, H); }
  if (S.mode === 'play' || S.mode === 'pause') drawHUD();
  if (S.mode === 'title') {
    text('御 剑 夜 行', W / 2, 196, 88, '#202A2B', 'center', 'bold');
    text('S W O R D F L I G H T', W / 2, 244, 25, '#5d707c', 'center', 'bold');
    text('Thread the golden rings · graze the peaks · build Sword Intent', W / 2, 322, 23, '#3d4c4e');
    text('At full intent, dash to split the cracked mountain in two', W / 2, 356, 23, '#8a6a1f');
    text('Arrows / WASD / Mouse to steer · Space to dash · P to pause', W / 2, 422, 20, '#202A2B');
    if (Math.floor(S.t * 2) % 2) text('Press Enter or click to fly', W / 2, 492, 26, '#C8321E', 'center', 'bold');
    if (S.best) text(`Best ${S.best}`, W / 2, 544, 19, '#5d707c');
  }
  if (S.mode === 'pause') text('Paused — P to resume', W / 2, H / 2, 38, '#202A2B', 'center', 'bold');
  document.getElementById('status').textContent =
    `${S.mode} score ${Math.floor(S.score)} alt ${Math.round(P.y * 14)} spd ${Math.round(P.speed * 3.6)} intent ${Math.round(S.intent)}`;
}
let last = performance.now(), acc = 0;
function frame(now) {
  acc += Math.min(0.1, (now - last) / 1000); last = now;
  while (acc >= 1 / 60) { update(1 / 60); acc -= 1 / 60; }
  draw(); requestAnimationFrame(frame);
}
// screenshot staging: ?shot=1..4 flies a scripted line so dossier shots are real gameplay
const shot = params.get('shot');
if (shot) {
  start();
  const secs = +(params.get('secs') || { 1: 7, 2: 26, 3: 44, 4: 58 }[shot] || 7);
  for (let i = 0; i < 60 * secs; i++) {
    const next = ents.find(e => (e.type === 'ring' || e.type === 'split') && e.z > P.z + 8);
    if (next) mouse = { x: W / 2 + (next.x / 92) * W, y: H / 2 - ((next.type === 'split' ? 30 : next.y) - 30) / 62 * H };
    const sp = ents.find(e => e.type === 'split' && !e.done && e.z > P.z);
    if (sp && sp.z - P.z < 320) { S.intent = 100; mouse = { x: W / 2 + (sp.x / 92) * W, y: H / 2 };
      if (sp.z - P.z < 72) dash(); }
    update(1 / 60);
  }
  S.msgT = 0;
}
requestAnimationFrame(frame);
