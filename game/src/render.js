// render.js — pseudo-3D chase view: aurora sky, ember isles, rings, storms, runways, Lumen-7.

import { clamp, makeRng } from './config.js';

export const VIEW_W = 1280;
export const VIEW_H = 720;
const FOCAL = 920;

export function makeCamera(plane, view) {
  const dist = view === 'cockpit' ? 0 : 150;
  const height = view === 'cockpit' ? 6 : 42;
  return {
    x: plane.x - Math.sin(plane.heading) * dist,
    z: plane.z - Math.cos(plane.heading) * dist,
    alt: plane.alt + height,
    heading: plane.heading,
    horizonY: 318 + plane.pitch * 300 + (view === 'landing' ? 26 : 0),
  };
}

export function project(camera, x, z, alt) {
  const dx = x - camera.x;
  const dz = z - camera.z;
  const sinH = Math.sin(camera.heading);
  const cosH = Math.cos(camera.heading);
  const fwd = dx * sinH + dz * cosH;
  const right = dx * cosH - dz * sinH;
  if (fwd < 8) return null;
  const scale = FOCAL / fwd;
  return {
    x: VIEW_W / 2 + right * scale,
    y: camera.horizonY - (alt - camera.alt) * scale * 0.62,
    scale,
    fwd,
  };
}

function pillLabel(ctx, text, cx, cy, font, fg, bg, border) {
  ctx.font = font;
  const fontSize = Number((font.match(/(\d+)px/) || [])[1] || 14);
  const w = ctx.measureText(text).width + 26;
  const h = fontSize + 15;
  const x = clamp(cx - w / 2, 8, VIEW_W - 8 - w);
  const y = clamp(cy - h / 2, 76, VIEW_H - 44);
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 8);
  ctx.fill();
  if (border) { ctx.strokeStyle = border; ctx.lineWidth = 1.5; ctx.stroke(); }
  ctx.fillStyle = fg;
  ctx.textAlign = 'center';
  ctx.fillText(text, x + w / 2, y + h / 2 + fontSize * 0.36);
  ctx.textAlign = 'left';
  return { x, y, w, h };
}

export function drawWorld(ctx, game) {
  const { plane, world, run } = game;
  const camera = makeCamera(plane, game.view);
  drawSky(ctx, game, camera);
  drawSea(ctx, game, camera);
  const isles = [...world.isles].sort((a, b) => dist2(camera, b) - dist2(camera, a));
  for (const isle of isles) drawIsle(ctx, camera, isle, run.time);
  for (const thermal of world.thermals) drawThermal(ctx, camera, thermal, run.time);
  const fieldOrder = world.airfields
    .map((field) => ({ field, p: project(camera, field.x, field.z, 60) }))
    .filter((item) => item.p)
    .sort((a, b) => a.p.fwd - b.p.fwd);
  const labelField = fieldOrder.find((item) => item.p.scale > 0.12 && item.p.fwd < 4200 && item.p.y < 520 && item.p.x > 90 && item.p.x < 1020);
  const labelFieldId = labelField ? labelField.field.id : -1;
  for (const field of world.airfields) drawRunway(ctx, camera, field, game, field.id === labelFieldId);

  // Rings: one hero target ring, at most four faint neighbours in range and
  // in the player's altitude band. Faint rings draw before storm cells so
  // clouds occlude them; the hero ring draws after, huge and bright.
  const heroRing = game.view === 'landing' ? null : game.nextRing;
  const faint = [];
  for (const ring of world.rings) {
    if (ring.taken || (heroRing && ring.id === heroRing.id)) continue;
    const p = project(camera, ring.x, ring.z, ring.alt);
    if (!p || p.fwd > 2700) continue;
    if (Math.abs(ring.alt - plane.alt) > 700) continue;
    const r = 85 * p.scale;
    if (r < 7 || r > 170) continue;
    faint.push({ ring, p, r });
  }
  faint.sort((a, b) => a.p.fwd - b.p.fwd);
  const faintDrawn = faint.slice(0, 4).sort((a, b) => b.p.fwd - a.p.fwd);
  for (const item of faintDrawn) drawFaintRing(ctx, item, run.time);

  let nearestStormId = -1;
  let nearestStormFwd = Infinity;
  for (const cell of world.stormCells) {
    const p = project(camera, cell.x, cell.z, 1050);
    if (p && p.fwd < nearestStormFwd) { nearestStormFwd = p.fwd; nearestStormId = cell.id; }
  }
  for (const cell of world.stormCells) drawStormCell(ctx, camera, cell, run.time, cell.id === nearestStormId);
  if (heroRing && !heroRing.taken) drawHeroRing(ctx, camera, heroRing, game);
  if (game.mission && game.mission.needsBeacon) drawBeacon(ctx, camera, world.beacons[game.mission.isle], run.time);

  const rivals = [];
  for (const ace of game.aces) {
    if (!ace.visible) continue;
    const p = project(camera, ace.x, ace.z, ace.alt);
    if (!p || p.fwd > 3800) continue;
    if (p.x < -40 || p.x > VIEW_W + 40 || p.y < 60 || p.y > VIEW_H + 20) continue;
    const s = clamp(p.scale * 0.55, 0.1, 0.85);
    if (s < 0.13) continue;
    rivals.push({ ace, p, s });
  }
  rivals.sort((a, b) => b.p.fwd - a.p.fwd);
  const heroScreen = heroRing ? project(camera, heroRing.x, heroRing.z, heroRing.alt) : null;
  const labelEligible = rivals.filter((item) => item.s >= 0.24 && item.p.y >= 190 && item.p.y <= 520 && item.p.x >= 130 && item.p.x <= 1150);
  const labeledIds = new Set(labelEligible.slice(-2).map((item) => item.ace.name));
  rivals.forEach((item) => {
    drawRivalPlane(ctx, item, game, heroScreen, labeledIds.has(item.ace.name));
  });

  if (game.view !== 'cockpit') {
    drawPlaneShadow(ctx, camera, plane);
    const landing = game.view === 'landing';
    drawBiplane(
      ctx, VIEW_W / 2, landing ? 322 : 392, landing ? 1.32 : 1.68,
      plane.bank * 0.55 + Math.sin(run.time * 2.1) * 0.012, game,
    );
  } else {
    drawCockpitFrame(ctx, game);
  }
  if (game.view === 'landing') drawLandingGuide(ctx, game, camera);
  drawPopups(ctx, game);
  if (plane.stormShake > 0.05) drawStormVignette(ctx, plane.stormShake, run.time);
}

function dist2(camera, target) {
  const dx = target.cx - camera.x;
  const dz = target.cz - camera.z;
  return dx * dx + dz * dz;
}

function drawSky(ctx, game, camera) {
  const dawn = game.view === 'landing' ? 0.55 : 0.12;
  const grad = ctx.createLinearGradient(0, 0, 0, camera.horizonY + 40);
  grad.addColorStop(0, '#070b2e');
  grad.addColorStop(0.55, '#141a4d');
  grad.addColorStop(0.85, '#2b2358');
  grad.addColorStop(1, dawn > 0.3 ? '#7a3b4d' : '#3a2a5e');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, camera.horizonY + 60);

  const rng = makeRng(4242);
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  for (let i = 0; i < 130; i++) {
    const sx = rng() * VIEW_W;
    const sy = rng() * 300;
    const r = rng() * 1.6 + 0.4;
    ctx.globalAlpha = 0.35 + rng() * 0.6;
    ctx.fillRect(sx, sy, r, r);
  }
  ctx.globalAlpha = 1;

  drawMoon(ctx, 1035, 108, 62);
  drawAurora(ctx, game.run.time, camera.horizonY);
  if (dawn > 0.3) {
    const glow = ctx.createRadialGradient(1280, camera.horizonY, 40, 1280, camera.horizonY, 620);
    glow.addColorStop(0, 'rgba(255,150,70,0.5)');
    glow.addColorStop(1, 'rgba(255,150,70,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(620, 0, 660, camera.horizonY + 60);
  }
}

function drawMoon(ctx, x, y, radius) {
  const halo = ctx.createRadialGradient(x, y, radius * 0.4, x, y, radius * 2.6);
  halo.addColorStop(0, 'rgba(220,230,255,0.35)');
  halo.addColorStop(1, 'rgba(220,230,255,0)');
  ctx.fillStyle = halo;
  ctx.beginPath(); ctx.arc(x, y, radius * 2.6, 0, Math.PI * 2); ctx.fill();
  const body = ctx.createRadialGradient(x - 18, y - 18, 8, x, y, radius);
  body.addColorStop(0, '#fdfdff');
  body.addColorStop(0.7, '#dfe6ff');
  body.addColorStop(1, '#b9c4e8');
  ctx.fillStyle = body;
  ctx.beginPath(); ctx.arc(x, y, radius, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(150,160,200,0.35)';
  ctx.beginPath(); ctx.arc(x - 20, y + 8, 11, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(x + 16, y - 20, 8, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(x + 24, y + 22, 6, 0, Math.PI * 2); ctx.fill();
}

function drawAurora(ctx, time, horizonY) {
  const bands = [
    { y: 62, amp: 26, color: 'rgba(64,255,170,', width: 46, speed: 0.22 },
    { y: 112, amp: 34, color: 'rgba(80,200,255,', width: 60, speed: 0.16 },
    { y: 168, amp: 22, color: 'rgba(190,120,255,', width: 34, speed: 0.27 },
  ];
  for (const band of bands) {
    ctx.beginPath();
    for (let x = -40; x <= VIEW_W + 40; x += 24) {
      const y = band.y + Math.sin(x * 0.004 + time * band.speed) * band.amp + Math.sin(x * 0.011 - time * band.speed * 1.7) * 10;
      if (x === -40) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    for (let x = VIEW_W + 40; x >= -40; x -= 24) {
      const y = band.y + band.width + Math.sin(x * 0.004 + time * band.speed) * band.amp;
      ctx.lineTo(x, y);
    }
    ctx.closePath();
    const grad = ctx.createLinearGradient(0, band.y - 10, 0, band.y + band.width + 30);
    grad.addColorStop(0, band.color + '0.42)');
    grad.addColorStop(1, band.color + '0)');
    ctx.fillStyle = grad;
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(10,14,40,0.25)';
  ctx.fillRect(0, horizonY - 6, VIEW_W, 8);
}

function drawSea(ctx, game, camera) {
  const grad = ctx.createLinearGradient(0, camera.horizonY, 0, VIEW_H);
  grad.addColorStop(0, '#1b2450');
  grad.addColorStop(0.4, '#121a3d');
  grad.addColorStop(1, '#0a0f2a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, camera.horizonY, VIEW_W, VIEW_H - camera.horizonY);

  ctx.strokeStyle = 'rgba(120,170,255,0.16)';
  ctx.lineWidth = 1;
  const plane = game.plane;
  const spacing = 420;
  const offset = ((plane.x * Math.sin(plane.heading) + plane.z * Math.cos(plane.heading)) % spacing + spacing) % spacing;
  for (let i = 0; i < 16; i++) {
    const fwd = 140 + i * spacing - offset;
    if (fwd < 60) continue;
    const y = camera.horizonY + (camera.alt * 0.62 * FOCAL) / fwd;
    if (y > VIEW_H) continue;
    ctx.globalAlpha = clamp(1.2 - fwd / 7000, 0.08, 0.5);
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(VIEW_W, y); ctx.stroke();
  }
  ctx.globalAlpha = 1;
  for (let i = -8; i <= 8; i++) {
    const near = project(camera, plane.x + Math.sin(plane.heading) * 200 + Math.cos(plane.heading) * i * 500, plane.z + Math.cos(plane.heading) * 200 - Math.sin(plane.heading) * i * 500, 0);
    const far = project(camera, plane.x + Math.sin(plane.heading) * 9000 + Math.cos(plane.heading) * i * 500, plane.z + Math.cos(plane.heading) * 9000 - Math.sin(plane.heading) * i * 500, 0);
    if (near && far) {
      ctx.beginPath(); ctx.moveTo(near.x, near.y); ctx.lineTo(far.x, far.y); ctx.stroke();
    }
  }
}

function drawIsle(ctx, camera, isle, time) {
  const center = project(camera, isle.cx, isle.cz, isle.height * 0.35);
  if (!center) return;
  const rx = isle.radius * center.scale;
  const ry = rx * 0.24;
  if (rx < 4) return;

  const rim = ctx.createRadialGradient(center.x, center.y, rx * 0.2, center.x, center.y, rx * 1.15);
  rim.addColorStop(0, 'rgba(255,140,60,0)');
  rim.addColorStop(0.82, 'rgba(255,140,60,0.28)');
  rim.addColorStop(1, 'rgba(255,140,60,0)');
  ctx.fillStyle = rim;
  ctx.beginPath(); ctx.ellipse(center.x, center.y, rx * 1.15, ry * 1.5, 0, 0, Math.PI * 2); ctx.fill();

  ctx.beginPath();
  const steps = 26;
  for (let i = 0; i <= steps; i++) {
    const ang = (i / steps) * Math.PI * 2;
    const wobble = 1 + Math.sin(ang * 3 + isle.hue) * 0.1 + Math.sin(ang * 7 + isle.hue * 2) * 0.05;
    const px = center.x + Math.cos(ang) * rx * wobble;
    const py = center.y + Math.sin(ang) * ry * wobble;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
  const land = ctx.createLinearGradient(center.x, center.y - ry, center.x, center.y + ry);
  land.addColorStop(0, '#3d2c55');
  land.addColorStop(0.55, '#2a2145');
  land.addColorStop(1, '#171233');
  ctx.fillStyle = land;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,170,90,0.55)';
  ctx.lineWidth = Math.max(1, rx * 0.012);
  ctx.stroke();

  const peak = project(camera, isle.cx, isle.cz, isle.height);
  if (peak && rx > 40) {
    ctx.beginPath();
    ctx.moveTo(center.x - rx * 0.34, center.y);
    ctx.lineTo(peak.x, peak.y);
    ctx.lineTo(center.x + rx * 0.34, center.y);
    ctx.closePath();
    ctx.fillStyle = '#241a40';
    ctx.fill();
    ctx.fillStyle = 'rgba(255,120,50,' + (0.55 + Math.sin(time * 2 + isle.hue) * 0.2) + ')';
    ctx.beginPath(); ctx.arc(peak.x, peak.y + 3, Math.max(2, rx * 0.02), 0, Math.PI * 2); ctx.fill();
  }

  if (rx > 60) {
    const rng = makeRng(1000 + isle.hue * 7);
    ctx.fillStyle = '#ffd98a';
    for (let i = 0; i < 26; i++) {
      const lx = center.x + (rng() - 0.5) * rx * 1.3;
      const ly = center.y + (rng() - 0.5) * ry * 1.1;
      ctx.globalAlpha = 0.5 + rng() * 0.5;
      ctx.fillRect(lx, ly, 2.2, 2.2);
    }
    ctx.globalAlpha = 1;
  }
  if (rx > 150 && center.y + ry + 24 < 532 && center.x > 120 && center.x < 1160) {
    pillLabel(ctx, isle.name.toUpperCase(), center.x, center.y + ry + 18, '700 14px system-ui, sans-serif', '#ffe6be', 'rgba(8,10,28,0.8)', '#4a5a96');
  }
}

function drawThermal(ctx, camera, thermal, time) {
  const base = project(camera, thermal.x, thermal.z, 0);
  const top = project(camera, thermal.x, thermal.z, 1500);
  if (!base || !top || base.fwd > 6000) return;
  const w = thermal.radius * base.scale;
  if (w < 6 || w > 500) return;
  const grad = ctx.createLinearGradient(0, top.y, 0, base.y);
  grad.addColorStop(0, 'rgba(120,255,200,0)');
  grad.addColorStop(0.5, 'rgba(120,255,200,0.13)');
  grad.addColorStop(1, 'rgba(120,255,200,0.2)');
  ctx.fillStyle = grad;
  ctx.fillRect(base.x - w * 0.5, top.y, w, base.y - top.y);
  ctx.strokeStyle = 'rgba(150,255,215,0.5)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 3; i++) {
    const phase = ((time * 0.5 + thermal.phase + i / 3) % 1);
    const y = base.y - phase * (base.y - top.y);
    const rw = w * (0.25 + phase * 0.3);
    ctx.beginPath(); ctx.ellipse(base.x, y, rw, rw * 0.18, 0, 0, Math.PI * 2); ctx.stroke();
  }
}

function drawRunway(ctx, camera, field, game, labelAllowed) {
  const isLandingTarget = game.view === 'landing' && game.mission && field.id === game.mission.targetField;
  if (game.view === 'landing' && !isLandingTarget) return;
  const center = project(camera, field.x, field.z, 6);
  if (!center || center.fwd > 6500) return;
  const halfL = field.length / 2;
  const halfW = field.width * (isLandingTarget ? 1.15 : 0.75);
  const fx = Math.sin(field.heading);
  const fz = Math.cos(field.heading);
  const rx = Math.cos(field.heading);
  const rz = -Math.sin(field.heading);
  const corners = [
    [field.x - fx * halfL - rx * halfW, field.z - fz * halfL - rz * halfW],
    [field.x - fx * halfL + rx * halfW, field.z - fz * halfL + rz * halfW],
    [field.x + fx * halfL + rx * halfW, field.z + fz * halfL + rz * halfW],
    [field.x + fx * halfL - rx * halfW, field.z + fz * halfL - rz * halfW],
  ].map(([x, z]) => project(camera, x, z, 6));
  if (corners.some((c) => !c)) return;
  ctx.beginPath();
  corners.forEach((c, i) => { if (i === 0) ctx.moveTo(c.x, c.y); else ctx.lineTo(c.x, c.y); });
  ctx.closePath();
  ctx.fillStyle = '#2e3a66';
  ctx.fill();
  ctx.strokeStyle = '#ffe9a8';
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = Math.max(1, corners[0].scale * 3);
  ctx.setLineDash([10, 8]);
  ctx.beginPath();
  const midA = project(camera, field.x - fx * halfL * 0.9, field.z - fz * halfL * 0.9, 8);
  const midB = project(camera, field.x + fx * halfL * 0.9, field.z + fz * halfL * 0.9, 8);
  if (midA && midB) { ctx.moveTo(midA.x, midA.y); ctx.lineTo(midB.x, midB.y); ctx.stroke(); }
  ctx.setLineDash([]);

  for (let i = 0; i <= 8; i++) {
    const t = -halfL + (i / 8) * field.length;
    for (const side of [-1, 1]) {
      const p = project(camera, field.x + fx * t + rx * halfW * side, field.z + fz * t + rz * halfW * side, 10);
      if (!p) continue;
      ctx.fillStyle = '#ffe9a8';
      ctx.beginPath(); ctx.arc(p.x, p.y, clamp(p.scale * 4, 1.5, 5), 0, Math.PI * 2); ctx.fill();
    }
  }
  const approachCount = isLandingTarget ? 7 : 5;
  for (let i = 1; i <= approachCount; i++) {
    const t = -halfL - i * 85;
    const p = project(camera, field.x + fx * t, field.z + fz * t, 12);
    if (!p) continue;
    ctx.fillStyle = '#fff6cf';
    ctx.beginPath(); ctx.arc(p.x, p.y, clamp(p.scale * 5, 2, 6), 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,240,190,0.35)';
    ctx.beginPath(); ctx.arc(p.x, p.y, clamp(p.scale * 11, 4, 13), 0, Math.PI * 2); ctx.fill();
  }
  if (isLandingTarget) {
    for (let i = 0; i < 3; i++) {
      const p = project(camera, field.x + rx * (halfW + 42) + fx * (-halfL + 60 + i * 55), field.z + rz * (halfW + 42) + fz * (-halfL + 60 + i * 55), 14);
      if (!p) continue;
      ctx.fillStyle = i === 2 ? '#ff5d73' : '#7CFFB2';
      ctx.beginPath(); ctx.arc(p.x, p.y, clamp(p.scale * 5, 2, 6), 0, Math.PI * 2); ctx.fill();
    }
    pillLabel(ctx, field.name.toUpperCase(), center.x - 175, center.y + 4, '800 14px system-ui, sans-serif', '#fff0c8', 'rgba(8,10,28,0.9)', '#8a6d1f');
    return;
  }
  const labelAt = project(camera, field.x, field.z, 60);
  if (labelAllowed && labelAt) {
    pillLabel(ctx, field.name.toUpperCase(), labelAt.x - 90, labelAt.y - 52, '700 13px system-ui, sans-serif', '#fff0c8', 'rgba(8,10,28,0.85)', '#4a5a96');
  }
}

function drawFaintRing(ctx, item, time) {
  const { ring, p, r } = item;
  const alpha = clamp(1.05 - p.fwd / 2700, 0.16, 0.5);
  ctx.globalAlpha = alpha;
  ctx.lineWidth = clamp(r * 0.09, 1.5, 5);
  ctx.strokeStyle = '#ffbe46';
  ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.stroke();
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = '#fff3c4';
  ctx.beginPath(); ctx.arc(p.x, p.y, r * 0.84, 0, Math.PI * 2); ctx.stroke();
  if (r > 52) {
    ctx.fillStyle = '#fff7d6';
    const ew = r * 0.36;
    const eh = r * 0.24;
    ctx.fillRect(p.x - ew / 2, p.y - eh / 2, ew, eh);
    ctx.strokeStyle = '#c98a1b';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(p.x - ew / 2, p.y - eh / 2, ew, eh);
  }
  ctx.globalAlpha = 1;
  void ring; void time;
}

function drawHeroRing(ctx, camera, ring, game) {
  const p = project(camera, ring.x, ring.z, ring.alt);
  if (!p || p.fwd > 7500) return;
  const r = clamp(85 * p.scale, 12, 330);
  const pulse = 1 + Math.sin(game.run.time * 3 + ring.id) * 0.035;

  const glow = ctx.createRadialGradient(p.x, p.y, r * 0.45, p.x, p.y, r * 1.85);
  glow.addColorStop(0, 'rgba(255,205,70,0.3)');
  glow.addColorStop(1, 'rgba(255,205,70,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(p.x, p.y, r * 1.85, 0, Math.PI * 2); ctx.fill();

  ctx.save();
  ctx.strokeStyle = 'rgba(255,216,77,0.65)';
  ctx.lineWidth = clamp(r * 0.045, 2, 6);
  ctx.setLineDash([16, 12]);
  ctx.lineDashOffset = -game.run.time * 26;
  ctx.beginPath(); ctx.arc(p.x, p.y, r * 1.22 * pulse, 0, Math.PI * 2); ctx.stroke();
  ctx.restore();

  ctx.lineWidth = clamp(r * 0.15, 3, 18);
  ctx.strokeStyle = '#ffd84d';
  ctx.beginPath(); ctx.arc(p.x, p.y, r * pulse, 0, Math.PI * 2); ctx.stroke();
  ctx.lineWidth = clamp(r * 0.055, 1.5, 7);
  ctx.strokeStyle = '#fff6cf';
  ctx.beginPath(); ctx.arc(p.x, p.y, r * pulse * 0.85, 0, Math.PI * 2); ctx.stroke();

  ctx.fillStyle = '#ffd84d';
  for (let i = 0; i < 4; i++) {
    const ang = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const cx = p.x + Math.cos(ang) * r * 1.22;
    const cy = p.y + Math.sin(ang) * r * 1.22;
    const sz = clamp(r * 0.11, 5, 16);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(ang + Math.PI / 2);
    ctx.beginPath();
    ctx.moveTo(0, sz); ctx.lineTo(-sz * 0.7, -sz * 0.6); ctx.lineTo(sz * 0.7, -sz * 0.6);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  const ew = r * 0.46;
  const eh = r * 0.3;
  ctx.fillStyle = '#fff7d6';
  ctx.fillRect(p.x - ew / 2, p.y - eh / 2, ew, eh);
  ctx.strokeStyle = '#c98a1b';
  ctx.lineWidth = clamp(r * 0.03, 1.5, 4);
  ctx.strokeRect(p.x - ew / 2, p.y - eh / 2, ew, eh);
  ctx.beginPath();
  ctx.moveTo(p.x - ew / 2, p.y - eh / 2);
  ctx.lineTo(p.x, p.y + eh * 0.2);
  ctx.lineTo(p.x + ew / 2, p.y - eh / 2);
  ctx.stroke();
  ctx.fillStyle = '#c98a1b';
  ctx.beginPath(); ctx.arc(p.x, p.y + eh * 0.05, clamp(r * 0.035, 2, 5), 0, Math.PI * 2); ctx.fill();

  if (r > 20 && game.view !== 'cockpit') {
    const aboveY = p.y - r * 1.22 - 22;
    const labelY = aboveY < 196 ? p.y + r * 1.22 + 24 : aboveY;
    pillLabel(ctx, 'MAIL RING', p.x, labelY, '800 15px system-ui, sans-serif', '#ffe98a', 'rgba(8,10,28,0.9)', '#8a6d1f');
  }
}

function drawBeacon(ctx, camera, beacon, time) {
  const p = project(camera, beacon.x, beacon.z, beacon.alt);
  if (!p) return;
  const r = clamp(40 * p.scale, 6, 60);
  ctx.strokeStyle = '#7CFFB2';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(p.x, p.y, r * (1 + Math.sin(time * 4) * 0.12), 0, Math.PI * 2); ctx.stroke();
  pillLabel(ctx, 'BEACON', p.x, p.y - r - 16, '800 14px system-ui, sans-serif', '#b8ffd2', 'rgba(8,10,28,0.9)', '#2a7a4a');
}

function drawStormCell(ctx, camera, cell, time, labelAllowed) {
  const p = project(camera, cell.x, cell.z, 1050);
  if (!p || p.fwd > 5000) return;
  const r = Math.min(cell.radius * p.scale * 0.58, 300);
  if (r < 10) return;
  ctx.globalAlpha = p.fwd > 3400 ? clamp(1 - (p.fwd - 3400) / 1800, 0.3, 1) : 1;
  const rng = makeRng(cell.id * 31 + 7);
  for (let i = 0; i < 7; i++) {
    const ox = (rng() - 0.5) * r * 1.3;
    const oy = (rng() - 0.5) * r * 0.4;
    const cr = r * (0.3 + rng() * 0.35);
    const grad = ctx.createRadialGradient(p.x + ox, p.y + oy - cr * 0.3, cr * 0.2, p.x + ox, p.y + oy, cr);
    grad.addColorStop(0, 'rgba(70,76,120,0.95)');
    grad.addColorStop(1, 'rgba(28,30,58,0.85)');
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.arc(p.x + ox, p.y + oy, cr, 0, Math.PI * 2); ctx.fill();
  }
  const flashCycle = (time * 0.4 + cell.flash) % 3;
  if (flashCycle < 0.12) {
    ctx.strokeStyle = 'rgba(255,255,180,0.95)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    let lx = p.x;
    let ly = p.y + r * 0.2;
    ctx.moveTo(lx, ly);
    for (let i = 0; i < 4; i++) { lx += (rng() - 0.5) * 30; ly += r * 0.14; ctx.lineTo(lx, ly); }
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  if (labelAllowed && r > 150 && p.fwd < 3200 && p.y - r * 0.62 > 195 && p.x > 90 && p.x < 1190) {
    pillLabel(ctx, 'STORM CELL', p.x, p.y - r * 0.62, '800 13px system-ui, sans-serif', '#cdd8ff', 'rgba(8,10,28,0.85)', '#4a5a96');
  }
}

function drawRivalPlane(ctx, item, game, heroScreen, showLabel) {
  const { ace, p, s } = item;
  drawChaseBiplane(ctx, p.x, p.y, s, 0.18, {
    body: '#2a2f4a', bodyLight: '#454e78', wing: ace.color, wingDark: ace.color,
    accent: '#fff0c8', time: game.run.time, gear: false, hero: false,
  });
  if (!showLabel || game.view === 'landing' || s < 0.24) return;
  const halfSpan = 150 * s;
  let labelY = p.y - 62 * s - 22;
  if (labelY < 198) labelY = p.y + 62 * s + 24;
  if (heroScreen) {
    const heroR = clamp(85 * heroScreen.scale, 12, 330) * 1.22;
    const dist = Math.hypot(p.x - heroScreen.x, labelY - heroScreen.y);
    if (dist < heroR + 26) labelY = p.y + 62 * s + 24;
  }
  if (p.x - halfSpan < 30 || p.x + halfSpan > VIEW_W - 30) {
    labelY = p.y + 62 * s + 24;
  }
  pillLabel(ctx, ace.label, p.x, labelY, '700 13px system-ui, sans-serif', ace.color, 'rgba(8,10,28,0.92)', ace.color);
}

function wingPath(ctx, span, cy, chord, dihedral) {
  const hs = span / 2;
  ctx.beginPath();
  ctx.moveTo(-hs, cy - dihedral);
  ctx.lineTo(0, cy);
  ctx.lineTo(hs, cy - dihedral);
  ctx.lineTo(hs, cy - dihedral + chord);
  ctx.lineTo(0, cy + chord);
  ctx.lineTo(-hs, cy - dihedral + chord);
  ctx.closePath();
}

function drawChaseBiplane(ctx, x, y, s, bank, opts) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(bank);
  ctx.scale(s, s);

  const pool = ctx.createRadialGradient(0, 26, 6, 0, 26, 160);
  pool.addColorStop(0, opts.hero ? 'rgba(255,210,110,0.34)' : 'rgba(160,180,255,0.16)');
  pool.addColorStop(1, 'rgba(255,210,110,0)');
  ctx.fillStyle = pool;
  ctx.beginPath(); ctx.ellipse(0, 30, 160, 52, 0, 0, Math.PI * 2); ctx.fill();

  // Lower wing, behind the fuselage.
  const lowerGrad = ctx.createLinearGradient(0, 8, 0, 42);
  lowerGrad.addColorStop(0, opts.wing);
  lowerGrad.addColorStop(1, opts.wingDark);
  ctx.fillStyle = lowerGrad;
  wingPath(ctx, 262, 20, 15, 13);
  ctx.fill();
  ctx.strokeStyle = 'rgba(20,14,8,0.55)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = opts.accent;
  ctx.fillRect(-131, 7, 17, 15);
  ctx.fillRect(114, 7, 17, 15);

  // Fuselage, seen from behind-above: nose far, tail near.
  const fusGrad = ctx.createLinearGradient(-22, 0, 22, 0);
  fusGrad.addColorStop(0, opts.body);
  fusGrad.addColorStop(0.5, opts.bodyLight);
  fusGrad.addColorStop(1, opts.body);
  ctx.fillStyle = fusGrad;
  ctx.beginPath();
  ctx.moveTo(0, -80);
  ctx.quadraticCurveTo(15, -58, 19, -28);
  ctx.quadraticCurveTo(21, 2, 15, 32);
  ctx.quadraticCurveTo(10, 56, 0, 68);
  ctx.quadraticCurveTo(-10, 56, -15, 32);
  ctx.quadraticCurveTo(-21, 2, -19, -28);
  ctx.quadraticCurveTo(-15, -58, 0, -80);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(16,8,6,0.7)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,240,200,0.35)';
  ctx.lineWidth = 1.5;
  for (const ly of [-46, -16, 22, 44]) {
    ctx.beginPath();
    ctx.moveTo(-14, ly);
    ctx.quadraticCurveTo(0, ly + 4, 14, ly);
    ctx.stroke();
  }
  ctx.fillStyle = opts.accent;
  ctx.fillRect(-16, 12, 32, 5);
  if (opts.hero) {
    ctx.fillStyle = '#6e452a';
    ctx.fillRect(-19, 26, 9, 13);
    ctx.fillRect(10, 26, 9, 13);
    ctx.strokeStyle = '#3a2a1c';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(-19, 26, 9, 13);
    ctx.strokeRect(10, 26, 9, 13);
  }

  // Upper wing over the fuselage, with roundels and tip stripes.
  const upperGrad = ctx.createLinearGradient(0, -52, 0, -8);
  upperGrad.addColorStop(0, opts.wing);
  upperGrad.addColorStop(1, opts.wingDark);
  ctx.fillStyle = upperGrad;
  wingPath(ctx, 300, -30, 16, 18);
  ctx.fill();
  ctx.strokeStyle = 'rgba(20,14,8,0.6)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = opts.accent;
  ctx.fillRect(-150, -48, 20, 16);
  ctx.fillRect(130, -48, 20, 16);
  ctx.fillRect(-124, -45, 7, 16);
  ctx.fillRect(117, -45, 7, 16);
  for (const rx of [-102, 102]) {
    ctx.fillStyle = '#fff0c8';
    ctx.beginPath(); ctx.arc(rx, -38, 10, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = opts.body;
    ctx.beginPath(); ctx.arc(rx, -38, 6.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = opts.accent;
    ctx.beginPath(); ctx.arc(rx, -38, 3, 0, Math.PI * 2); ctx.fill();
  }

  // Struts between the wings and cabane struts to the fuselage.
  ctx.strokeStyle = '#2c1e12';
  ctx.lineWidth = 4;
  for (const sx of [-100, -46, 46, 100]) {
    const topY = -30 - Math.abs(sx) * 0.12 + 16;
    ctx.beginPath(); ctx.moveTo(sx, topY); ctx.lineTo(sx * 0.92, 24); ctx.stroke();
  }
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(-16, -30); ctx.lineTo(-6, -14); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(16, -30); ctx.lineTo(6, -14); ctx.stroke();

  // Tail: stabilizer at the near end, fin rising toward the viewer.
  ctx.fillStyle = opts.wing;
  wingPath(ctx, 118, 58, 10, 5);
  ctx.fill();
  ctx.strokeStyle = 'rgba(20,14,8,0.55)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = opts.accent;
  ctx.fillRect(-59, 53, 12, 10);
  ctx.fillRect(47, 53, 12, 10);
  ctx.fillStyle = opts.body;
  ctx.beginPath();
  ctx.moveTo(-4, 66);
  ctx.quadraticCurveTo(-5, 40, 2, 26);
  ctx.quadraticCurveTo(11, 38, 9, 58);
  ctx.quadraticCurveTo(8, 66, 3, 68);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(16,8,6,0.7)';
  ctx.stroke();
  ctx.fillStyle = opts.accent;
  ctx.fillRect(0, 34, 7, 4);

  // Cockpit hump, pilot silhouette, scarf, lantern glow.
  if (opts.hero) {
    const lantern = ctx.createRadialGradient(0, 0, 3, 0, 0, 52);
    lantern.addColorStop(0, 'rgba(255,214,120,0.55)');
    lantern.addColorStop(1, 'rgba(255,214,120,0)');
    ctx.fillStyle = lantern;
    ctx.beginPath(); ctx.arc(0, 0, 52, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = '#141a30';
  ctx.beginPath(); ctx.ellipse(0, 0, 13, 16, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(255,240,200,0.5)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#0d0f1e';
  ctx.beginPath(); ctx.arc(0, -4, 7, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#8be9fd';
  ctx.fillRect(-6, -7, 12, 3);
  ctx.fillStyle = '#ffe9b0';
  ctx.beginPath(); ctx.arc(0, 1, 3, 0, Math.PI * 2); ctx.fill();
  if (opts.hero) {
    const flutter = Math.sin(opts.time * 9) * 3;
    ctx.fillStyle = '#ff5d73';
    ctx.beginPath();
    ctx.moveTo(6, -2);
    ctx.lineTo(26, 4 + flutter);
    ctx.lineTo(7, 6);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(200,230,255,0.75)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(0, -12, 8, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
  }

  // Small prop blur ellipse at the far nose.
  ctx.fillStyle = 'rgba(230,235,255,0.16)';
  ctx.beginPath(); ctx.ellipse(0, -80, 31, 8, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(230,235,255,0.4)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  const blade = opts.time * 30;
  ctx.strokeStyle = 'rgba(240,244,255,0.55)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(Math.cos(blade) * -27, -80 + Math.sin(blade) * -6);
  ctx.lineTo(Math.cos(blade) * 27, -80 + Math.sin(blade) * 6);
  ctx.stroke();
  ctx.fillStyle = '#2c2c38';
  ctx.beginPath(); ctx.arc(0, -80, 5.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffd84d';
  ctx.beginPath(); ctx.arc(0, -80, 2.4, 0, Math.PI * 2); ctx.fill();

  // Wingtip lanterns: red port, green starboard.
  for (const [lx, color] of [[-150, '#ff5d73'], [150, '#7CFFB2']]) {
    const halo = ctx.createRadialGradient(lx, -44, 1, lx, -44, 17);
    halo.addColorStop(0, color);
    halo.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = 0.5;
    ctx.fillStyle = halo;
    ctx.beginPath(); ctx.arc(lx, -44, 17, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(lx, -44, 3.6, 0, Math.PI * 2); ctx.fill();
  }

  if (opts.gear) {
    ctx.strokeStyle = '#1c1c26';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(-15, 34); ctx.lineTo(-24, 56); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(15, 34); ctx.lineTo(24, 56); ctx.stroke();
    ctx.fillStyle = '#101018';
    ctx.beginPath(); ctx.ellipse(-25, 60, 6, 8, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(25, 60, 6, 8, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#8be9fd';
    ctx.beginPath(); ctx.arc(-25, 60, 2, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(25, 60, 2, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

function drawPlaneShadow(ctx, camera, plane) {
  const ground = project(camera, plane.x, plane.z, 4);
  if (!ground) return;
  const size = clamp(90 * ground.scale, 10, 150);
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath(); ctx.ellipse(ground.x, ground.y, size, size * 0.22, 0, 0, Math.PI * 2); ctx.fill();
}

export function drawBiplane(ctx, x, y, scale, bank, game) {
  drawChaseBiplane(ctx, x, y, scale, bank, {
    body: '#93331f', bodyLight: '#c0533a', wing: '#9a6538', wingDark: '#6e452a',
    accent: '#f4c95d', time: game.run.time, gear: game.plane.gearDown, hero: true,
  });
  if (game.view !== 'landing') {
    pillLabel(ctx, 'LUMEN-7', x, y + 76 * scale, '800 15px system-ui, sans-serif', '#fff0c8', 'rgba(8,10,28,0.9)', '#8a6d1f');
  }
}

function drawCockpitFrame(ctx, game) {
  // Glareshield and lower structure: the windscreen stays tall, the panel
  // fills the bottom so no dead dark band remains.
  ctx.fillStyle = '#0b0e22';
  ctx.beginPath();
  ctx.moveTo(0, 720); ctx.lineTo(0, 512);
  ctx.quadraticCurveTo(320, 486, 640, 484);
  ctx.quadraticCurveTo(960, 486, 1280, 512);
  ctx.lineTo(1280, 720);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#3a4470';
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,210,110,0.13)';
  ctx.beginPath(); ctx.ellipse(640, 492, 330, 20, 0, 0, Math.PI * 2); ctx.fill();

  // Windscreen pillars and glass glare.
  ctx.fillStyle = '#11162e';
  ctx.beginPath();
  ctx.moveTo(0, 70); ctx.lineTo(118, 70); ctx.lineTo(58, 512); ctx.lineTo(0, 512);
  ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(1280, 70); ctx.lineTo(1162, 70); ctx.lineTo(1222, 512); ctx.lineTo(1280, 512);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(180,210,255,0.05)';
  ctx.beginPath();
  ctx.moveTo(220, 90); ctx.lineTo(360, 90); ctx.lineTo(240, 480); ctx.lineTo(140, 480);
  ctx.closePath(); ctx.fill();

  // Rear-view mirror with a rival silhouette.
  ctx.fillStyle = '#0d1126';
  ctx.beginPath(); ctx.roundRect(884, 126, 150, 46, 8); ctx.fill();
  ctx.strokeStyle = '#4a5a96';
  ctx.lineWidth = 2;
  ctx.stroke();
  const mirrorGrad = ctx.createLinearGradient(0, 130, 0, 168);
  mirrorGrad.addColorStop(0, '#2b3566');
  mirrorGrad.addColorStop(1, '#141a3d');
  ctx.fillStyle = mirrorGrad;
  ctx.beginPath(); ctx.roundRect(888, 130, 142, 38, 6); ctx.fill();
  drawChaseBiplane(ctx, 959, 150, 0.16, 0.1, {
    body: '#2a2f4a', bodyLight: '#454e78', wing: '#ff5d73', wingDark: '#ff5d73',
    accent: '#fff0c8', time: game.run.time, gear: false, hero: false,
  });

  // Instrument panel with rivets, switches, placards and a route card.
  ctx.fillStyle = '#1a2145';
  ctx.beginPath(); ctx.roundRect(190, 505, 862, 192, 10); ctx.fill();
  ctx.strokeStyle = '#4a5a96';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#5a6cae';
  for (let x = 208; x <= 1036; x += 42) {
    ctx.beginPath(); ctx.arc(x, 515, 2.2, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(x, 687, 2.2, 0, Math.PI * 2); ctx.fill();
  }
  for (let y = 540; y <= 670; y += 42) {
    ctx.beginPath(); ctx.arc(200, y, 2.2, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(1042, y, 2.2, 0, Math.PI * 2); ctx.fill();
  }

  const switches = [
    ['LANTERN', true], ['PITOT HEAT', false], ['MAIL LAMP', true],
  ];
  ctx.textAlign = 'left';
  switches.forEach(([label, on], i) => {
    const y = 538 + i * 40;
    ctx.font = '700 12px system-ui, sans-serif';
    ctx.fillStyle = '#cdd8ff';
    ctx.fillText(label, 216, y + 4);
    ctx.fillStyle = '#0d1126';
    ctx.beginPath(); ctx.roundRect(298, y - 9, 34, 18, 5); ctx.fill();
    ctx.strokeStyle = '#4a5a96';
    ctx.stroke();
    ctx.fillStyle = on ? '#7CFFB2' : '#5a6cae';
    ctx.beginPath(); ctx.arc(on ? 322 : 308, y, 5, 0, Math.PI * 2); ctx.fill();
  });

  ctx.fillStyle = '#0d1126';
  ctx.beginPath(); ctx.roundRect(212, 648, 128, 30, 5); ctx.fill();
  ctx.strokeStyle = '#8a6d1f';
  ctx.stroke();
  ctx.font = '800 11px system-ui, sans-serif';
  ctx.fillStyle = '#ffd84d';
  ctx.textAlign = 'center';
  ctx.fillText('EMBERLIGHT MAIL', 276, 667);
  ctx.textAlign = 'left';

  ctx.fillStyle = '#f4ead2';
  ctx.beginPath(); ctx.roundRect(852, 628, 184, 60, 5); ctx.fill();
  ctx.strokeStyle = '#8a6d1f';
  ctx.stroke();
  ctx.strokeStyle = '#93331f';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(866, 668); ctx.lineTo(912, 650); ctx.lineTo(958, 662); ctx.lineTo(1018, 642);
  ctx.stroke();
  ctx.fillStyle = '#93331f';
  for (const [dx, dy] of [[866, 668], [912, 650], [958, 662], [1018, 642]]) {
    ctx.beginPath(); ctx.arc(dx, dy, 3, 0, Math.PI * 2); ctx.fill();
  }
  ctx.font = '800 11px system-ui, sans-serif';
  ctx.fillStyle = '#3a2a1c';
  ctx.fillText('ROUTE — DAWNSPIRE', 866, 644);

  ctx.font = '800 14px system-ui, sans-serif';
  ctx.fillStyle = '#ffe98a';
  ctx.fillText('LUMEN-7  •  NIGHT MAIL PANEL', 216, 692);

  // Control stick boot at the bottom centre.
  ctx.fillStyle = '#0d1126';
  ctx.beginPath(); ctx.ellipse(640, 712, 42, 16, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#2c2c38';
  ctx.lineWidth = 9;
  ctx.beginPath(); ctx.moveTo(640, 714); ctx.lineTo(640, 676); ctx.stroke();
  ctx.fillStyle = '#1c1c26';
  ctx.beginPath(); ctx.roundRect(624, 656, 32, 24, 7); ctx.fill();
  ctx.fillStyle = '#ff5d73';
  ctx.beginPath(); ctx.arc(640, 664, 3.5, 0, Math.PI * 2); ctx.fill();

  // Gunsight-style ring guide centred on the windscreen.
  ctx.strokeStyle = '#ffd84d';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(640, 312, 24, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(640, 276); ctx.lineTo(640, 294); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(640, 330); ctx.lineTo(640, 348); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(604, 312); ctx.lineTo(622, 312); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(658, 312); ctx.lineTo(676, 312); ctx.stroke();
}

function drawLandingGuide(ctx, game, camera) {
  const field = game.world.airfields[game.mission.targetField];
  const p = project(camera, field.x, field.z, 20);
  if (!p) return;
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(Math.PI / 4);
  ctx.strokeStyle = '#7CFFB2';
  ctx.lineWidth = 4;
  ctx.strokeRect(-19, -19, 38, 38);
  ctx.restore();
  ctx.fillStyle = '#7CFFB2';
  ctx.beginPath(); ctx.arc(p.x, p.y, 3.5, 0, Math.PI * 2); ctx.fill();
  pillLabel(ctx, 'FINAL — ' + field.name.toUpperCase(), p.x + 178, p.y, '800 15px system-ui, sans-serif', '#b8ffd2', 'rgba(8,10,28,0.9)', '#2a7a4a');
}

function drawPopups(ctx, game) {
  // Score popups stack in a clear pill-backed zone under the event row,
  // never over the ring's own label or the heading tape.
  game.popups.forEach((popup, index) => {
    ctx.globalAlpha = clamp(popup.life, 0, 1);
    const size = Math.min(popup.size, 30);
    pillLabel(ctx, popup.text, 640, 240 + index * 42, '900 ' + size + 'px system-ui, sans-serif', popup.color, 'rgba(8,10,28,0.92)', '#8a6d1f');
    ctx.globalAlpha = 1;
  });
}

function drawStormVignette(ctx, shake, time) {
  const alpha = clamp(shake * 0.35 + Math.sin(time * 9) * 0.04, 0, 0.4);
  const grad = ctx.createRadialGradient(640, 360, 320, 640, 360, 780);
  grad.addColorStop(0, 'rgba(20,22,50,0)');
  grad.addColorStop(1, 'rgba(20,22,50,' + alpha + ')');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
}

export function drawIsleChart(ctx, game) {
  const grad = ctx.createLinearGradient(0, 0, 0, 720);
  grad.addColorStop(0, '#0a1030');
  grad.addColorStop(1, '#131a42');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  drawAurora(ctx, game.run.time, 300);
  drawMoon(ctx, 1160, 84, 40);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffe98a';
  ctx.font = '900 40px system-ui, sans-serif';
  ctx.fillText('AURORA SKYLINE', 36, 58);
  ctx.font = '700 19px system-ui, sans-serif';
  ctx.fillStyle = '#cdd8ff';
  ctx.fillText('Night Mail over the Ember Isles — choose a mission, buy upgrades, fly before dawn', 36, 88);
  ctx.font = '800 17px system-ui, sans-serif';
  ctx.fillStyle = '#ffd84d';
  ctx.fillText('6 ISLES • 12 ACES • 48 RINGS • 24 THERMALS • 36 STORM CELLS • 9 AIRFIELDS • 6 UPGRADES • 18 MISSIONS', 36, 118);

  const mapX = 36;
  const mapY = 140;
  const mapW = 700;
  const mapH = 380;
  ctx.fillStyle = 'rgba(16,22,54,0.9)';
  ctx.fillRect(mapX, mapY, mapW, mapH);
  ctx.strokeStyle = '#4a5a96';
  ctx.lineWidth = 2;
  ctx.strokeRect(mapX, mapY, mapW, mapH);
  ctx.font = '800 16px system-ui, sans-serif';
  ctx.fillStyle = '#ffe98a';
  ctx.fillText('EMBER ISLES CHART', mapX + 14, mapY + 26);

  const toMap = (wx, wz) => ({
    x: mapX + ((wx + 5200) / 10400) * mapW,
    y: mapY + mapH - ((wz + 3600) / 12400) * mapH,
  });
  game.world.isles.forEach((isle, index) => {
    const c = toMap(isle.cx, isle.cz);
    const r = (isle.radius / 10400) * mapW;
    ctx.beginPath(); ctx.ellipse(c.x, c.y, r, r * 0.72, 0, 0, Math.PI * 2);
    ctx.fillStyle = index === game.selectedIsle ? '#4a3566' : '#2a2145';
    ctx.fill();
    ctx.strokeStyle = index === game.selectedIsle ? '#ffd84d' : 'rgba(255,170,90,0.7)';
    ctx.lineWidth = index === game.selectedIsle ? 3 : 1.5;
    ctx.stroke();
    ctx.fillStyle = '#ff9a3d';
    ctx.beginPath(); ctx.arc(c.x, c.y, 4, 0, Math.PI * 2); ctx.fill();
    ctx.font = '800 14px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff0c8';
    ctx.fillText(isle.name.toUpperCase(), c.x, c.y + r * 0.72 + 17);
    ctx.textAlign = 'left';
  });
  for (const field of game.world.airfields) {
    const c = toMap(field.x, field.z);
    ctx.fillStyle = '#ffe9a8';
    ctx.fillRect(c.x - 5, c.y - 2, 10, 4);
  }
  for (const cell of game.world.stormCells) {
    const c = toMap(cell.x, cell.z);
    ctx.fillStyle = 'rgba(140,160,255,0.5)';
    ctx.beginPath(); ctx.arc(c.x, c.y, 5, 0, Math.PI * 2); ctx.fill();
  }
  for (const thermal of game.world.thermals) {
    const c = toMap(thermal.x, thermal.z);
    ctx.strokeStyle = 'rgba(120,255,200,0.6)';
    ctx.beginPath(); ctx.arc(c.x, c.y, 5, 0, Math.PI * 2); ctx.stroke();
  }

  const panelX = 756;
  ctx.fillStyle = 'rgba(16,22,54,0.92)';
  ctx.fillRect(panelX, 140, 488, 380);
  ctx.strokeStyle = '#4a5a96';
  ctx.strokeRect(panelX, 140, 488, 380);
  ctx.font = '800 17px system-ui, sans-serif';
  ctx.fillStyle = '#ffe98a';
  ctx.fillText('MISSIONS — 18 SORTIES', panelX + 16, 168);
  ctx.font = '700 15px system-ui, sans-serif';
  ctx.fillStyle = '#ffd84d';
  ctx.fillText('LEDGER: ' + game.progress.credits + ' credits   SCORE: ' + game.progress.score, panelX + 16, 194);

  game.missions.forEach((mission, index) => {
    const col = index < 9 ? 0 : 1;
    const row = index % 9;
    const x = panelX + 16 + col * 244;
    const y = 222 + row * 32;
    const selected = index === game.selectedMission;
    if (selected) {
      ctx.fillStyle = 'rgba(255,216,77,0.18)';
      ctx.fillRect(x - 6, y - 17, 232, 32);
      ctx.strokeStyle = '#ffd84d';
      ctx.strokeRect(x - 6, y - 17, 232, 32);
    }
    ctx.font = selected ? '800 14px system-ui, sans-serif' : '600 14px system-ui, sans-serif';
    ctx.fillStyle = game.progress.completed.includes(mission.id) ? '#7CFFB2' : '#e8ecff';
    const done = game.progress.completed.includes(mission.id) ? ' ✓' : '';
    ctx.fillText((index + 1) + '. ' + mission.label + done, x, y);
    ctx.font = '600 12px system-ui, sans-serif';
    ctx.fillStyle = '#9fb0e8';
    ctx.fillText(mission.isleName + ' • ' + mission.reward + 'cr', x, y + 13);
  });

  const upY = 536;
  ctx.fillStyle = 'rgba(16,22,54,0.92)';
  ctx.fillRect(36, upY, 1208, 118);
  ctx.strokeStyle = '#4a5a96';
  ctx.strokeRect(36, upY, 1208, 118);
  ctx.font = '800 17px system-ui, sans-serif';
  ctx.fillStyle = '#ffe98a';
  ctx.fillText('UPGRADES — click or press U to buy the highlighted track', 52, upY + 28);
  game.upgradeDefs.forEach((def, index) => {
    const x = 52 + index * 198;
    const level = game.progress.upgradeLevels[def.id];
    const highlighted = index === game.selectedUpgrade;
    if (highlighted) {
      ctx.fillStyle = 'rgba(255,216,77,0.15)';
      ctx.fillRect(x - 6, upY + 40, 188, 62);
      ctx.strokeStyle = '#ffd84d';
      ctx.strokeRect(x - 6, upY + 40, 188, 62);
    }
    ctx.font = '800 16px system-ui, sans-serif';
    ctx.fillStyle = '#fff0c8';
    ctx.fillText(def.name, x, upY + 60);
    ctx.font = '600 12px system-ui, sans-serif';
    ctx.fillStyle = '#9fb0e8';
    ctx.fillText(def.desc, x, upY + 78);
    ctx.fillStyle = '#ffd84d';
    ctx.fillText('●'.repeat(level) + '○'.repeat(3 - level) + '  ' + (level >= 3 ? 'MAX' : game.upgradeCost(def.id) + 'cr'), x, upY + 96);
  });

  ctx.font = '700 16px system-ui, sans-serif';
  ctx.fillStyle = '#cdd8ff';
  ctx.fillText('ENTER fly  •  ↑↓ choose mission  •  ←→ choose upgrade  •  U buy  •  WASD / mouse fly  •  SHIFT throttle  •  G gear  •  P pause', 36, 692);
}
