// main.js — game loop, screens, mission flow, screenshot staging, and the autopilot self-test.

import { CENSUS, UPGRADES, clamp, wrapAngle } from './config.js';
import { buildWorld, nextRingFor } from './world.js';
import { buildMissions, buyUpgrade, flightTuning, freshProgress, upgradeCost } from './missions.js';
import { bearingTo, distanceTo, freshPlane, ringThreaded, stepPlane } from './plane.js';
import { spawnAces, stepAces, wakeStealApplies } from './rivals.js';
import { drawIsleChart, drawWorld, project, makeCamera } from './render.js';
import { drawHud } from './hud.js';
import { createAudio } from './audio.js';
import { createInput } from './input.js';

const SEED = 20261220;
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const audio = createAudio();
const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot') || params.get('scene') || '';
const testMode = params.get('test') === '1';

const game = {
  screen: 'map',
  view: 'chase',
  world: buildWorld(SEED),
  missions: [],
  mission: null,
  aces: [],
  plane: null,
  tuning: null,
  progress: loadProgress(),
  selectedMission: 0,
  selectedIsle: 0,
  selectedUpgrade: 0,
  upgradeDefs: UPGRADES,
  upgradeCost: (id) => upgradeCost(game.progress, id),
  run: freshRun(),
  popups: [],
  eventLine: '',
  eventTimer: 0,
  guideTarget: null,
  nextRing: null,
  census: CENSUS,
  framesRendered: 0,
};
game.missions = buildMissions(game.world);
game.tuning = flightTuning(game.progress);
game.plane = freshPlane(game.tuning);
game.mission = game.missions[0];

function freshRun() {
  return {
    score: 0, ringsThreaded: 0, time: 0, timeLeft: 300,
    escortTime: 0, beaconReached: false, medicBeat: false,
    bumpCooldown: 0, phantomCooldown: 0, hawkTimer: 20,
    thermalCooldown: 0, outcome: '', outcomeLine: '',
  };
}

function loadProgress() {
  try {
    const raw = window.localStorage.getItem('aurora-skyline-progress');
    if (raw) return { ...freshProgress(), ...JSON.parse(raw) };
  } catch (err) { /* storage unavailable: play in memory */ }
  return freshProgress();
}

function saveProgress() {
  try {
    window.localStorage.setItem('aurora-skyline-progress', JSON.stringify(game.progress));
  } catch (err) { /* storage unavailable: play in memory */ }
}

export function startMission(missionIndex) {
  game.world = buildWorld(SEED);
  game.missions = buildMissions(game.world);
  game.mission = game.missions[missionIndex];
  game.selectedMission = missionIndex;
  game.selectedIsle = game.mission.isle;
  game.tuning = flightTuning(game.progress);
  game.plane = freshPlane(game.tuning);
  const isle = game.world.isles[game.mission.isle];
  game.plane.x = isle.cx;
  game.plane.z = isle.cz - 2400;
  game.plane.alt = 900;
  game.plane.heading = 0;
  game.aces = spawnAces(game.world, game.mission);
  game.run = freshRun();
  game.run.timeLeft = game.mission.timeLimit;
  game.popups = [];
  game.eventLine = '';
  game.screen = 'fly';
  game.view = 'chase';
  updateGuideTarget();
  announce('Mission started: ' + game.mission.name);
}

function announce(text) {
  if (statusEl) statusEl.textContent = text;
}

function updateGuideTarget() {
  const mission = game.mission;
  game.nextRing = nextRingFor(game.world, mission);
  if (mission.needsBeacon && !game.run.beaconReached) {
    game.guideTarget = game.world.beacons[mission.isle];
  } else if (game.run.ringsThreaded < mission.ringGoal && game.nextRing) {
    game.guideTarget = game.nextRing;
  } else {
    game.guideTarget = game.world.airfields[mission.targetField];
  }
}

function addPopup(text, x, y, color, size) {
  game.popups.push({ text, x, y, color: color || '#ffd84d', size: size || 30, life: 1.6 });
}

function showEvent(text) {
  game.eventLine = text;
  game.eventTimer = 4;
}

export function stepSimulation(dt, inputState) {
  if (game.screen !== 'fly') return;
  const plane = game.plane;
  const run = game.run;
  run.time += dt;
  run.timeLeft -= dt;
  run.bumpCooldown = Math.max(0, run.bumpCooldown - dt);
  run.phantomCooldown = Math.max(0, run.phantomCooldown - dt);
  run.thermalCooldown = Math.max(0, run.thermalCooldown - dt);
  game.eventTimer = Math.max(0, game.eventTimer - dt);
  if (game.eventTimer === 0) game.eventLine = '';

  const contact = stepPlane(plane, inputState, game.tuning, game.world, dt);
  const events = [];
  stepAces(game.aces, plane, game.world, game.mission, run, dt, events);
  for (const text of events) showEvent(text);
  if (run.bumpCooldown === 4) plane.hull = Math.max(0, plane.hull - 6 * game.tuning.damageTaken);

  for (const ring of game.world.rings) {
    if (ring.taken || ring.isle !== game.mission.isle) continue;
    if (ringThreaded(plane, ring)) {
      ring.taken = true;
      run.ringsThreaded += 1;
      let points = game.tuning.ringScore;
      if (wakeStealApplies(game.aces, plane)) {
        points = Math.floor(points * 0.4);
        showEvent('SABLE stole wake credit — shake the tail');
      }
      run.score += points;
      const camera = makeCamera(plane, game.view);
      const at = project(camera, ring.x, ring.z, ring.alt);
      addPopup('+' + points + '  RING ' + run.ringsThreaded + '/' + game.mission.ringGoal, at ? at.x : 640, at ? at.y - 70 : 300, '#ffd84d', 32);
      audio.ringChime();
    }
  }

  if (game.mission.needsBeacon && !run.beaconReached) {
    const beacon = game.world.beacons[game.mission.isle];
    if (distanceTo(plane, beacon) < 260 && Math.abs(plane.alt - beacon.alt) < 320) {
      run.beaconReached = true;
      run.score += 180;
      addPopup('+180  BEACON REACHED', 640, 260, '#7CFFB2', 30);
      audio.ringChime();
    }
  }

  if (plane.thermalLift > 60 && run.thermalCooldown <= 0) {
    run.thermalCooldown = 6;
    run.score += 25;
    addPopup('THERMAL LIFT +25', 640, 340, '#7CFFB2', 24);
    audio.thermalRise();
  }

  for (const popup of game.popups) { popup.life -= dt * 0.55; popup.y -= dt * 22; }
  game.popups = game.popups.filter((p) => p.life > 0);

  updateGuideTarget();
  audio.setEngine(plane.throttle, plane.speedKt, true);

  if (plane.hull <= 0) return finishSortie('crashed', 'The hull gave out over the ember sea.');
  if (contact === 'crashed') return finishSortie('crashed', 'Lumen-7 went down — check gear, speed and sink next time.');
  if (contact === 'hardLanding') {
    showEvent('Hard landing — hull damaged');
    audio.landingThud();
    plane.speedKt = 0;
    return finishSortie('landed', 'You bent the gear but walked away.');
  }
  if (contact === 'landed') {
    audio.landingThud();
    plane.speedKt = 0;
    const goalsMet =
      run.ringsThreaded >= game.mission.ringGoal &&
      (!game.mission.needsBeacon || run.beaconReached) &&
      (game.mission.type !== 'escort' || run.escortTime >= game.mission.escortSeconds);
    if (goalsMet) {
      let reward = game.mission.reward + Math.floor(run.score / 8);
      if (run.medicBeat) reward = Math.floor(reward / 2);
      game.progress.credits += reward;
      game.progress.score += run.score;
      if (!game.progress.completed.includes(game.mission.id)) game.progress.completed.push(game.mission.id);
      saveProgress();
      return finishSortie('complete', 'Delivered before dawn. +' + reward + ' ledger credits.');
    }
    return finishSortie('landed', 'Safe landing, but the mail goal was not met.');
  }
  if (run.timeLeft <= 0) return finishSortie('dawn', 'Dawn caught the night mail — sortie over.');
}

function finishSortie(outcome, line) {
  game.run.outcome = outcome;
  game.run.outcomeLine = line;
  game.screen = 'debrief';
  audio.setEngine(0, 0, false);
  if (outcome === 'crashed') audio.crash();
  announce(line);
}

function render() {
  ctx.clearRect(0, 0, 1280, 720);
  if (game.screen === 'map') {
    drawIsleChart(ctx, game);
  } else {
    drawWorld(ctx, game);
    drawHud(ctx, game);
  }
  game.framesRendered += 1;
  if (shotName && game.framesRendered >= 3) window.__shotReady = true;
}

const input = createInput(canvas, {
  mouseFlightActive: () => game.screen === 'fly' && !shotName,
  onKey(code) {
    audio.unlock();
    if (code === 'Enter') {
      if (game.screen === 'map') startMission(game.selectedMission);
      else if (game.screen === 'debrief') { game.screen = 'map'; game.selectedIsle = game.mission.isle; }
    }
    if (code === 'KeyP' && (game.screen === 'fly' || game.screen === 'paused')) {
      game.screen = game.screen === 'fly' ? 'paused' : 'fly';
    }
    if (code === 'KeyR' && game.screen !== 'map') startMission(game.selectedMission);
    if (code === 'KeyM') { game.screen = 'map'; audio.setEngine(0, 0, false); }
    if (code === 'KeyG' && game.screen === 'fly') game.plane.gearDown = !game.plane.gearDown;
    if (code === 'KeyC' && game.screen === 'fly') game.view = game.view === 'cockpit' ? 'chase' : 'cockpit';
    if (game.screen === 'map') {
      if (code === 'ArrowDown') game.selectedMission = (game.selectedMission + 1) % game.missions.length;
      if (code === 'ArrowUp') game.selectedMission = (game.selectedMission + game.missions.length - 1) % game.missions.length;
      if (code === 'ArrowRight') game.selectedUpgrade = (game.selectedUpgrade + 1) % UPGRADES.length;
      if (code === 'ArrowLeft') game.selectedUpgrade = (game.selectedUpgrade + UPGRADES.length - 1) % UPGRADES.length;
      game.selectedIsle = game.missions[game.selectedMission].isle;
      if (code === 'KeyU') {
        if (buyUpgrade(game.progress, UPGRADES[game.selectedUpgrade].id)) { saveProgress(); audio.buyClick(); }
      }
    }
  },
  onPointer(x, y) {
    audio.unlock();
    if (game.screen !== 'map') return;
    game.missions.forEach((mission, index) => {
      const col = index < 9 ? 0 : 1;
      const row = index % 9;
      const mx = 756 + 16 + col * 244;
      const my = 222 + row * 32;
      if (x >= mx - 6 && x <= mx + 226 && y >= my - 17 && y <= my + 14) {
        if (game.selectedMission === index) startMission(index);
        else { game.selectedMission = index; game.selectedIsle = mission.isle; }
      }
    });
    UPGRADES.forEach((def, index) => {
      const ux = 52 + index * 198;
      if (x >= ux - 6 && x <= ux + 182 && y >= 576 && y <= 638) {
        if (game.selectedUpgrade === index) {
          if (buyUpgrade(game.progress, def.id)) { saveProgress(); audio.buyClick(); }
        } else game.selectedUpgrade = index;
      }
    });
  },
});

function stageShot(name) {
  startMission(0);
  const plane = game.plane;
  const world = game.world;
  game.run.time = 12.4;
  if (name === 'cover') {
    world.rings[0].x = 260; world.rings[0].z = -1020; world.rings[0].alt = 885;
    world.airfields[0].x = -1150; world.airfields[0].z = 1180; world.airfields[0].heading = 0.5;
    world.stormCells[0].x = 860; world.stormCells[0].z = -420;
    plane.x = 0; plane.z = -1550; plane.alt = 850; plane.heading = 0.06;
    plane.bank = 0.42; plane.pitch = 0.03; plane.speedKt = 121; plane.throttle = 0.72;
    plane.fuel = 78; plane.hull = 92; plane.verticalFpm = 180;
    game.run.score = 750; game.run.ringsThreaded = 2; game.run.timeLeft = 214;
    const bramble = game.aces[1];
    bramble.x = -430; bramble.z = -520; bramble.alt = 855; bramble.heading = 0.08;
    const sableCover = game.aces[0];
    sableCover.x = 1500; sableCover.z = 900; sableCover.alt = 940;
    const marloweCover = game.aces[5];
    marloweCover.x = 1500; marloweCover.z = 1500; marloweCover.alt = 980;
    game.view = 'chase';
  } else if (name === 'cockpit') {
    world.rings[0].x = 40; world.rings[0].z = -280; world.rings[0].alt = 815;
    plane.x = 0; plane.z = -950; plane.alt = 800; plane.heading = 0.02;
    plane.bank = 0.18; plane.pitch = 0.02; plane.speedKt = 118; plane.throttle = 0.7;
    plane.fuel = 64; plane.hull = 88; plane.verticalFpm = 120;
    game.run.score = 1250; game.run.ringsThreaded = 3; game.run.timeLeft = 168;
    const sable = game.aces[0];
    sable.x = -250; sable.z = -300; sable.alt = 800; sable.heading = 0.05;
    const wren = game.aces[6];
    wren.x = 150; wren.z = -380; wren.alt = 790;
    game.aces[2].x = -700; game.aces[2].z = -1600; game.aces[2].alt = 900;
    game.aces[3].x = 500; game.aces[3].z = -1400; game.aces[3].alt = 880;
    game.aces[4].x = 600; game.aces[4].z = -1500; game.aces[4].alt = 920;
    addPopup('+250  RING 3/4', 640, 270, '#ffd84d', 36);
    showEvent('SABLE on your wing — thread the ring clean');
    game.view = 'cockpit';
  } else if (name === 'landing') {
    game.mission.targetField = 1;
    world.airfields[1].x = 0; world.airfields[1].z = 0; world.airfields[1].heading = 0;
    world.rings[0].x = 3200; world.rings[0].z = 3200; world.rings[0].alt = 1400;
    world.stormCells[0].x = -980; world.stormCells[0].z = -650;
    plane.x = 0; plane.z = -1450; plane.alt = 280; plane.heading = 0;
    plane.bank = 0.05; plane.pitch = -0.05; plane.speedKt = 74; plane.throttle = 0.38;
    plane.gearDown = true; plane.fuel = 31; plane.hull = 84; plane.verticalFpm = -210;
    game.run.score = 1620; game.run.ringsThreaded = 4; game.run.timeLeft = 96;
    showEvent('STORM CELL ASTERN — FINAL APPROACH');
    game.view = 'landing';
  } else if (name === 'map') {
    game.screen = 'map';
    game.selectedMission = 4;
    game.selectedIsle = 1;
    game.selectedUpgrade = 1;
    game.progress.credits = 640;
    game.progress.score = 2870;
    game.progress.completed = [0, 1, 3];
    game.progress.upgradeLevels = { engine: 1, wings: 2, tank: 1, armor: 0, radar: 1, lantern: 2 };
    game.run.time = 8;
    return;
  }
  updateGuideTarget();
  game.nextRing = world.rings[0];
  game.guideTarget = world.rings[0];
  if (name === 'landing') game.guideTarget = world.airfields[game.mission.targetField];
}

function autopilotInput() {
  const plane = game.plane;
  const landingPhase = game.run.ringsThreaded >= game.mission.ringGoal && (!game.mission.needsBeacon || game.run.beaconReached);
  let target = game.guideTarget;
  let targetAlt = target && target.alt !== undefined ? target.alt : 300;
  let cruiseKt = 122;
  if (landingPhase) {
    const field = game.world.airfields[game.mission.targetField];
    const isle = game.world.isles[game.mission.isle];
    const dirX = Math.sin(field.heading);
    const dirZ = Math.cos(field.heading);
    const plusDist = Math.hypot(field.x + dirX * 900 - isle.cx, field.z + dirZ * 900 - isle.cz);
    const minusDist = Math.hypot(field.x - dirX * 900 - isle.cx, field.z - dirZ * 900 - isle.cz);
    const side = plusDist > minusDist ? 1 : -1;
    const approach = { x: field.x + dirX * side * 900, z: field.z + dirZ * side * 900 };
    const distField = distanceTo(plane, field);
    const distApproach = distanceTo(plane, approach);
    if (distApproach > 200 && distField > 520) {
      target = approach;
      targetAlt = 320;
      cruiseKt = 104;
    } else {
      target = field;
      targetAlt = distField > 384 ? 202 + distField * 0.02 : 118;
      cruiseKt = 64;
      if (distField < 720) plane.gearDown = true;
    }
  }
  if (!target) return input.injectForTest(0, 0, 0);
  const bearing = bearingTo(plane, target);
  const bank = clamp(bearing * 2.2, -1, 1);
  const altError = targetAlt - plane.alt;
  let pitch = clamp(altError / 220, -1, 1);
  if (landingPhase) pitch = clamp(pitch, -0.5, 0.6);
  const throttleDelta = plane.speedKt < cruiseKt - 6 ? 1 : plane.speedKt > cruiseKt + 8 ? -1 : 0;
  return input.injectForTest(bank, pitch, throttleDelta);
}

function runSelfTest() {
  const checks = [];
  const check = (name, ok) => checks.push(name + ':' + (ok ? 'pass' : 'FAIL'));
  startMission(0);
  const startX = game.plane.x;
  const startZ = game.plane.z;
  const startFuel = game.plane.fuel;
  for (let i = 0; i < 150; i++) stepSimulation(1 / 60, input.injectForTest(0, 0, 1));
  check('throttleMovesPlane', Math.hypot(game.plane.x - startX, game.plane.z - startZ) > 120);
  check('fuelDrains', game.plane.fuel < startFuel);
  const headingBefore = game.plane.heading;
  for (let i = 0; i < 120; i++) stepSimulation(1 / 60, input.injectForTest(1, 0, 0));
  check('turnResponds', Math.abs(wrapAngle(game.plane.heading - headingBefore)) > 0.25);

  let steps = 0;
  while (game.screen === 'fly' && steps < 36000) {
    stepSimulation(1 / 60, autopilotInput());
    steps += 1;
  }
  check('ringScores', game.run.ringsThreaded >= 1 && game.run.score > 0);
  const missionOutcome = game.run.outcome + '/' + game.run.ringsThreaded + 'rings';
  check('missionCompletes', game.screen === 'debrief' && game.run.outcome === 'complete');

  startMission(0);
  game.screen = 'paused';
  const frozenTime = game.run.time;
  stepSimulation(1 / 60, input.injectForTest(1, 0, 1));
  check('pauseFreezes', game.run.time === frozenTime);
  game.screen = 'fly';
  startMission(0);
  check('restartResets', game.run.ringsThreaded === 0 && game.screen === 'fly');

  game.plane.alt = 2;
  game.plane.gearDown = false;
  game.plane.speedKt = 120;
  stepSimulation(1 / 60, input.injectForTest(0, 0, 0));
  check('crashReachable', game.screen === 'debrief' && game.run.outcome === 'crashed');

  const passed = checks.every((c) => c.endsWith(':pass'));
  window.__testDone = (passed ? 'PASS ' : 'FAIL ') + checks.join(' ') + ' steps=' + steps + ' mission=' + missionOutcome;
  render();
}

window.__game = game;
window.__aurora = { game, startMission, stepSimulation, autopilotInput };

if (shotName) {
  stageShot(shotName);
  render();
} else if (testMode) {
  runSelfTest();
} else {
  startMission(0);
  game.screen = 'map';
}

let lastStamp = performance.now();
function frame(stamp) {
  const dt = Math.min(0.05, (stamp - lastStamp) / 1000);
  lastStamp = stamp;
  if (!shotName && !testMode && game.screen === 'fly') {
    stepSimulation(dt, input.poll());
  }
  if (game.screen === 'map') game.run.time += dt;
  render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
