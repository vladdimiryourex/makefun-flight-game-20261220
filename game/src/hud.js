// hud.js — broadcast top bar, content strip, flight instruments, heading tape, minimap.

import { CONTENT_STRIP, clamp, headingDeg } from './config.js';
import { bearingTo, distanceTo } from './plane.js';

export function drawHud(ctx, game) {
  drawTopBar(ctx, game);
  drawHeadingTape(ctx, game);
  drawMissionLine(ctx, game);
  drawInstrumentCluster(ctx, game);
  drawMinimap(ctx, game);
  drawWarnings(ctx, game);
  if (game.screen === 'paused') drawPaused(ctx);
  if (game.screen === 'debrief') drawDebrief(ctx, game);
}

function pillText(ctx, text, cx, cy, font, fg, bg, border) {
  ctx.font = font;
  const w = ctx.measureText(text).width + 26;
  const h = 28;
  const x = clamp(cx - w / 2, 8, 1272 - w);
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.roundRect(x, cy - h / 2, w, h, 8);
  ctx.fill();
  if (border) { ctx.strokeStyle = border; ctx.lineWidth = 1.5; ctx.stroke(); }
  ctx.fillStyle = fg;
  ctx.textAlign = 'center';
  ctx.fillText(text, x + w / 2, cy + 5);
  ctx.textAlign = 'left';
  return w;
}

function drawTopBar(ctx, game) {
  ctx.fillStyle = 'rgba(8,10,28,0.92)';
  ctx.fillRect(0, 0, 1280, 44);
  ctx.fillStyle = '#ff3b57';
  ctx.beginPath(); ctx.arc(24, 22, 7, 0, Math.PI * 2); ctx.fill();
  ctx.font = '900 19px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffffff';
  ctx.fillText('LIVE', 40, 29);
  ctx.fillStyle = '#ffe98a';
  ctx.fillText('AURORA SKYLINE', 102, 29);
  ctx.font = '700 16px system-ui, sans-serif';
  ctx.fillStyle = '#cdd8ff';
  ctx.fillText('Night Mail over the Ember Isles', 308, 29);

  ctx.textAlign = 'right';
  ctx.font = '800 17px system-ui, sans-serif';
  ctx.fillStyle = '#ffd84d';
  ctx.fillText('SCORE ' + game.run.score, 1256, 29);
  ctx.textAlign = 'left';

  // Census strip on its own slim gold bar, clear of the heading tape below.
  ctx.fillStyle = 'rgba(46,34,6,0.94)';
  ctx.fillRect(0, 44, 1280, 26);
  ctx.fillStyle = '#ffd84d';
  ctx.fillRect(0, 69, 1280, 2);
  ctx.textAlign = 'center';
  ctx.font = '900 15px system-ui, sans-serif';
  ctx.fillStyle = '#ffd84d';
  ctx.fillText(CONTENT_STRIP, 640, 62);
  ctx.textAlign = 'left';

  const missionName = game.mission ? game.mission.name.toUpperCase() : '';
  if (missionName) {
    ctx.font = '800 14px system-ui, sans-serif';
    const missionWidth = ctx.measureText(missionName).width;
    pillText(ctx, missionName, 1256 - missionWidth / 2 - 4, 100, '800 14px system-ui, sans-serif', '#e8ecff', 'rgba(8,10,28,0.9)', '#4a5a96');
  }
}

function drawHeadingTape(ctx, game) {
  const heading = headingDeg(game.plane.heading);
  const cx = 640;
  const y = 104;
  ctx.fillStyle = 'rgba(8,10,28,0.78)';
  ctx.fillRect(cx - 210, y - 16, 420, 34);
  ctx.strokeStyle = '#4a5a96';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(cx - 210, y - 16, 420, 34);
  ctx.font = '700 14px system-ui, sans-serif';
  ctx.textAlign = 'center';
  for (let offset = -60; offset <= 60; offset += 15) {
    const deg = ((heading + offset) % 360 + 360) % 360;
    const x = cx + offset * 3.2;
    const label = deg === 0 ? 'N' : deg === 90 ? 'E' : deg === 180 ? 'S' : deg === 270 ? 'W' : String(deg).padStart(3, '0');
    ctx.fillStyle = offset === 0 ? '#ffd84d' : '#cdd8ff';
    ctx.fillText(label, x, y + 8);
    ctx.fillRect(x - 1, y - 14, 2, 7);
  }
  ctx.fillStyle = '#ffd84d';
  ctx.beginPath();
  ctx.moveTo(cx - 7, y + 20); ctx.lineTo(cx + 7, y + 20); ctx.lineTo(cx, y + 12);
  ctx.closePath(); ctx.fill();
  ctx.font = '900 17px system-ui, sans-serif';
  ctx.fillStyle = '#ffd84d';
  ctx.fillText('HDG ' + String(heading).padStart(3, '0') + '°', cx, y + 38);
  ctx.textAlign = 'left';
}

function drawMissionLine(ctx, game) {
  if (!game.mission) return;
  const run = game.run;
  const ringText = 'RINGS ' + run.ringsThreaded + '/' + game.mission.ringGoal;
  const beaconText = game.mission.needsBeacon ? (run.beaconReached ? 'BEACON ✓' : 'BEACON —') : '';
  const escortText = game.mission.type === 'escort' ? 'FORMATION ' + Math.floor(run.escortTime) + '/' + game.mission.escortSeconds + 's' : '';
  const timeText = 'DAWN IN ' + Math.max(0, Math.ceil(run.timeLeft)) + 's';
  const parts = [game.mission.brief, ringText, beaconText, escortText, timeText].filter(Boolean);
  ctx.font = '800 16px system-ui, sans-serif';
  const text = parts.join('   •   ');
  const width = ctx.measureText(text).width + 28;
  ctx.fillStyle = 'rgba(8,10,28,0.88)';
  ctx.fillRect(20, 150, Math.min(width, 900), 30);
  ctx.strokeStyle = '#4a5a96';
  ctx.strokeRect(20, 150, Math.min(width, 900), 30);
  ctx.fillStyle = '#fff0c8';
  ctx.fillText(text, 34, 171);
}

function drawInstrumentCluster(ctx, game) {
  const plane = game.plane;
  const cockpit = game.view === 'cockpit';
  const baseY = cockpit ? 565 : 600;
  const gaugeR = cockpit ? 48 : 46;
  const xs = cockpit ? [415, 535, 655, 775] : [70, 186, 302, 418];

  if (!cockpit) {
    // Dark backing panel so runways and isles never draw over gauge labels.
    ctx.fillStyle = 'rgba(8,10,28,0.9)';
    ctx.beginPath();
    ctx.roundRect(10, 542, 862, 168, 10);
    ctx.fill();
    ctx.strokeStyle = '#4a5a96';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  drawAttitudeGauge(ctx, xs[0], baseY, gaugeR, plane);
  drawNeedleGauge(ctx, xs[1], baseY, gaugeR, 'AIRSPEED', plane.speedKt, 0, 200, Math.round(plane.speedKt) + ' kt');
  drawNeedleGauge(ctx, xs[2], baseY, gaugeR, 'ALTITUDE', plane.alt, 0, 4200, Math.round(plane.alt) + ' ft');
  drawNeedleGauge(ctx, xs[3], baseY, gaugeR, 'VERT SPEED', plane.verticalFpm, -2000, 2000, Math.round(plane.verticalFpm) + '');

  const barX = cockpit ? 838 : 492;
  const barW = cockpit ? 78 : 240;
  drawBar(ctx, barX, baseY - 44, barW, 'FUEL', plane.fuel / game.tuning.fuelCap, Math.round(plane.fuel), '#7CFFB2');
  drawBar(ctx, barX, baseY - 14, barW, 'HULL', plane.hull / 100, Math.round(plane.hull) + '%', plane.hull < 35 ? '#ff5d73' : '#8be9fd');
  drawBar(ctx, barX, baseY + 16, barW, 'THROTTLE', plane.throttle, Math.round(plane.throttle * 100) + '%', '#ffd84d');

  ctx.font = '800 15px system-ui, sans-serif';
  ctx.fillStyle = plane.gearDown ? '#7CFFB2' : '#9fb0e8';
  ctx.fillText(plane.gearDown ? 'GEAR DOWN' : 'GEAR UP — press G', barX, baseY + 58);
  if (plane.thermalLift > 40) {
    ctx.fillStyle = '#7CFFB2';
    ctx.fillText('THERMAL LIFT +' + Math.round(plane.thermalLift), barX, baseY + 80);
  }
}

function drawAttitudeGauge(ctx, x, y, r, plane) {
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = '#101736'; ctx.fill();
  ctx.strokeStyle = '#8be9fd'; ctx.lineWidth = 3; ctx.stroke();
  ctx.save();
  ctx.beginPath(); ctx.arc(x, y, r - 4, 0, Math.PI * 2); ctx.clip();
  ctx.translate(x, y);
  ctx.rotate(-plane.bank * 0.7);
  const pitchShift = plane.pitch * r * 1.4;
  ctx.fillStyle = '#2b5ea7';
  ctx.fillRect(-r, -r + pitchShift, r * 2, r);
  ctx.fillStyle = '#7a4a2c';
  ctx.fillRect(-r, pitchShift, r * 2, r);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-r, pitchShift); ctx.lineTo(r, pitchShift); ctx.stroke();
  ctx.restore();
  ctx.strokeStyle = '#ffd84d';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(x - r * 0.5, y); ctx.lineTo(x - 8, y); ctx.lineTo(x, y + 6); ctx.lineTo(x + 8, y); ctx.lineTo(x + r * 0.5, y); ctx.stroke();
  gaugeLabel(ctx, x, y + r + 17, 'ATTITUDE');
}

function drawNeedleGauge(ctx, x, y, r, label, value, min, max, readout) {
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = '#101736'; ctx.fill();
  ctx.strokeStyle = '#8be9fd'; ctx.lineWidth = 3; ctx.stroke();
  const frac = clamp((value - min) / (max - min), 0, 1);
  const angle = Math.PI * 0.75 + frac * Math.PI * 1.5;
  ctx.strokeStyle = '#5a6cae';
  ctx.lineWidth = 2;
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * (r - 10), y + Math.sin(a) * (r - 10));
    ctx.lineTo(x + Math.cos(a) * (r - 4), y + Math.sin(a) * (r - 4));
    ctx.stroke();
  }
  ctx.strokeStyle = '#ffd84d';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + Math.cos(angle) * (r - 12), y + Math.sin(angle) * (r - 12));
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(x, y, 5, 0, Math.PI * 2); ctx.fill();
  ctx.font = '900 16px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(readout, x, y + r * 0.55);
  gaugeLabel(ctx, x, y + r + 17, label);
  ctx.textAlign = 'left';
}

function gaugeLabel(ctx, x, y, label) {
  ctx.font = '800 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#cdd8ff';
  ctx.fillText(label, x, y);
  ctx.textAlign = 'left';
}

function drawBar(ctx, x, y, w, label, frac, readout, color) {
  ctx.font = '800 14px system-ui, sans-serif';
  ctx.fillStyle = '#cdd8ff';
  ctx.fillText(label, x, y + 14);
  ctx.fillStyle = 'rgba(10,14,40,0.85)';
  ctx.fillRect(x + 92, y, w, 16);
  ctx.fillStyle = color;
  ctx.fillRect(x + 92, y, w * clamp(frac, 0, 1), 16);
  ctx.strokeStyle = '#4a5a96';
  ctx.strokeRect(x + 92, y, w, 16);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(String(readout), x + 100 + w, y + 14);
}

function drawMinimap(ctx, game) {
  const plane = game.plane;
  const size = 196;
  const x0 = 1280 - size - 20;
  const y0 = 720 - size - 20;
  ctx.fillStyle = 'rgba(8,10,28,0.88)';
  ctx.fillRect(x0, y0, size, size);
  ctx.strokeStyle = '#4a5a96';
  ctx.lineWidth = 2;
  ctx.strokeRect(x0, y0, size, size);
  ctx.font = '800 13px system-ui, sans-serif';
  ctx.fillStyle = '#ffe98a';
  ctx.fillText('CHART', x0 + 8, y0 + 18);

  const range = game.tuning.chartRange;
  const toMap = (wx, wz) => ({
    x: x0 + size / 2 + ((wx - plane.x) / range) * (size / 2),
    y: y0 + size / 2 - ((wz - plane.z) / range) * (size / 2),
  });
  for (const isle of game.world.isles) {
    const c = toMap(isle.cx, isle.cz);
    const r = (isle.radius / range) * (size / 2);
    ctx.beginPath(); ctx.ellipse(c.x, c.y, r, r * 0.75, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#3d2c55'; ctx.fill();
    ctx.strokeStyle = 'rgba(255,170,90,0.7)'; ctx.stroke();
  }
  for (const field of game.world.airfields) {
    const c = toMap(field.x, field.z);
    ctx.fillStyle = '#ffe9a8';
    ctx.fillRect(c.x - 4, c.y - 2, 8, 4);
  }
  for (const ring of game.world.rings) {
    if (ring.taken) continue;
    const c = toMap(ring.x, ring.z);
    if (c.x < x0 || c.x > x0 + size || c.y < y0 || c.y > y0 + size) continue;
    ctx.fillStyle = game.nextRing && ring.id === game.nextRing.id ? '#ffd84d' : 'rgba(255,200,90,0.6)';
    ctx.beginPath(); ctx.arc(c.x, c.y, game.nextRing && ring.id === game.nextRing.id ? 4 : 2.5, 0, Math.PI * 2); ctx.fill();
  }
  for (const cell of game.world.stormCells) {
    const c = toMap(cell.x, cell.z);
    if (c.x < x0 || c.x > x0 + size || c.y < y0 || c.y > y0 + size) continue;
    ctx.fillStyle = 'rgba(140,160,255,0.55)';
    ctx.beginPath(); ctx.arc(c.x, c.y, 4, 0, Math.PI * 2); ctx.fill();
  }
  for (const ace of game.aces) {
    if (!ace.visible) continue;
    const c = toMap(ace.x, ace.z);
    if (c.x < x0 || c.x > x0 + size || c.y < y0 || c.y > y0 + size) continue;
    ctx.fillStyle = ace.color;
    ctx.beginPath(); ctx.arc(c.x, c.y, 3, 0, Math.PI * 2); ctx.fill();
  }
  const cx = x0 + size / 2;
  const cy = y0 + size / 2;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(plane.heading);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(0, -9); ctx.lineTo(6, 7); ctx.lineTo(0, 3); ctx.lineTo(-6, 7);
  ctx.closePath(); ctx.fill();
  ctx.restore();

  const target = game.guideTarget;
  if (target) {
    const bearing = bearingTo(plane, target);
    const dist = Math.round(distanceTo(plane, target));
    ctx.font = '700 13px system-ui, sans-serif';
    ctx.fillStyle = '#ffd84d';
    ctx.fillText('TARGET ' + dist + 'm', x0 + 8, y0 + size - 8);
    ctx.save();
    ctx.translate(x0 + size - 24, y0 + 24);
    ctx.rotate(bearing);
    ctx.fillStyle = '#ffd84d';
    ctx.beginPath(); ctx.moveTo(0, -10); ctx.lineTo(5, 6); ctx.lineTo(-5, 6); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
}

function drawWarnings(ctx, game) {
  const plane = game.plane;
  const warnings = [];
  if (plane.speedKt < game.tuning.stallKt + 6 && game.screen === 'fly') warnings.push('STALL — add throttle');
  if (plane.fuel < game.tuning.fuelCap * 0.2) warnings.push('LOW FUEL — land soon');
  if (plane.hull < 35) warnings.push('HULL CRITICAL');
  if (plane.stormShake > 0.35) warnings.push('STORM CELL — turn away');
  // Event line and warnings live in pill-backed rows below the mission
  // line, clear of the heading tape and of each other. Score popups stack
  // between the event row and the warnings (see render.js drawPopups).
  if (game.eventLine) {
    pillText(ctx, game.eventLine, 640, 198, '800 16px system-ui, sans-serif', '#ffd84d', 'rgba(8,10,28,0.9)', '#8a6d1f');
  }
  warnings.forEach((text, index) => {
    pillText(ctx, text, 640, 332 + index * 34, '900 17px system-ui, sans-serif', index % 2 === 0 ? '#ff8fa0' : '#ffd84d', 'rgba(8,10,28,0.9)', '#7a2a3a');
  });
}

function drawPaused(ctx) {
  ctx.fillStyle = 'rgba(6,8,24,0.72)';
  ctx.fillRect(0, 0, 1280, 720);
  ctx.textAlign = 'center';
  ctx.font = '900 52px system-ui, sans-serif';
  ctx.fillStyle = '#ffe98a';
  ctx.fillText('PAUSED', 640, 330);
  ctx.font = '700 20px system-ui, sans-serif';
  ctx.fillStyle = '#cdd8ff';
  ctx.fillText('P resume  •  R restart sortie  •  M mission chart', 640, 378);
  ctx.textAlign = 'left';
}

function drawDebrief(ctx, game) {
  ctx.fillStyle = 'rgba(6,8,24,0.78)';
  ctx.fillRect(0, 0, 1280, 720);
  ctx.textAlign = 'center';
  ctx.font = '900 50px system-ui, sans-serif';
  ctx.fillStyle = game.run.outcome === 'complete' ? '#7CFFB2' : '#ff5d73';
  ctx.fillText(game.run.outcome === 'complete' ? 'MAIL DELIVERED' : game.run.outcome === 'crashed' ? 'LUMEN-7 DOWN' : 'SORTIE OVER', 640, 280);
  ctx.font = '700 22px system-ui, sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(game.run.outcomeLine, 640, 330);
  ctx.font = '700 19px system-ui, sans-serif';
  ctx.fillStyle = '#ffd84d';
  ctx.fillText('Score ' + game.run.score + '  •  Rings ' + game.run.ringsThreaded + '  •  Ledger ' + game.progress.credits + ' credits', 640, 372);
  ctx.font = '700 18px system-ui, sans-serif';
  ctx.fillStyle = '#cdd8ff';
  ctx.fillText('ENTER mission chart  •  R fly again', 640, 420);
  ctx.textAlign = 'left';
}
