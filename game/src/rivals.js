// rivals.js — the 12 night-aces, each with a distinct behaviour that changes how a sortie plays.

import { ACE_ROSTER, clamp, wrapAngle } from './config.js';
import { nextRingFor } from './world.js';

export function spawnAces(world, mission) {
  const isle = world.isles[mission.isle];
  return ACE_ROSTER.map((def, index) => {
    const ang = (index / ACE_ROSTER.length) * Math.PI * 2;
    return {
      ...def,
      x: isle.cx + Math.cos(ang) * 1500,
      z: isle.cz + Math.sin(ang) * 1500,
      alt: 700 + index * 55,
      heading: ang + Math.PI / 2,
      speedKt: 108,
      visible: true,
      score: 0,
      state: 0,
      label: def.name + ' — ' + def.role,
    };
  });
}

export function stepAces(aces, plane, world, mission, run, dt, events) {
  for (const ace of aces) {
    const fn = BEHAVIOURS[ace.behavior];
    if (fn) fn(ace, plane, world, mission, run, dt, events);
    moveAce(ace, dt);
    ace.visible = ace.behavior === 'phantom' ? Math.sin(run.time * 0.9 + ace.state) > -0.2 : true;
  }
}

function moveAce(ace, dt) {
  const units = ace.speedKt * 1.9;
  ace.x += Math.sin(ace.heading) * units * dt;
  ace.z += Math.cos(ace.heading) * units * dt;
}

function steerToward(ace, target, dt, rate) {
  const desired = Math.atan2(target.x - ace.x, target.z - ace.z);
  ace.heading = wrapAngle(ace.heading + clamp(wrapAngle(desired - ace.heading), -rate * dt, rate * dt));
}

function orbit(ace, center, radius, dt) {
  const ang = Math.atan2(ace.x - center.x, ace.z - center.z) + dt * 0.55;
  steerToward(ace, { x: center.x + Math.sin(ang) * radius, z: center.z + Math.cos(ang) * radius }, dt, 1.4);
}

const BEHAVIOURS = {
  wakeStealer(ace, plane, world, mission, run, dt) {
    const behind = { x: plane.x - Math.sin(plane.heading) * 260, z: plane.z - Math.cos(plane.heading) * 260 };
    steerToward(ace, behind, dt, 1.1);
    ace.alt += (plane.alt - ace.alt) * dt;
    ace.speedKt = 122;
  },
  ringBlocker(ace, plane, world, mission, run, dt) {
    const ring = nextRingFor(world, mission);
    if (ring) { orbit(ace, ring, 150, dt); ace.alt += (ring.alt - ace.alt) * dt * 2; }
    ace.speedKt = 96;
  },
  stormRider(ace, plane, world, mission, run, dt) {
    let cell = world.stormCells[0];
    let best = Infinity;
    for (const c of world.stormCells) {
      const d = Math.hypot(c.x - plane.x, c.z - plane.z);
      if (d < best) { best = d; cell = c; }
    }
    orbit(ace, cell, cell.radius * 0.85, dt);
    ace.speedKt = 138;
  },
  sprinter(ace, plane, world, mission, run, dt, events) {
    const ring = nextRingFor(world, mission);
    if (ring) {
      steerToward(ace, ring, dt, 1.3);
      ace.alt += (ring.alt - ace.alt) * dt * 2;
      if (Math.hypot(ace.x - ring.x, ace.z - ring.z) < 120 && Math.abs(ace.alt - ring.alt) < 150) {
        ace.score += 100;
        if (events) events.push(ace.name + ' beat you to a ring line');
      }
    }
    ace.speedKt = 152;
  },
  thermalCamper(ace, plane, world, mission, run, dt) {
    let best = world.thermals[0];
    let bestDist = Infinity;
    for (const t of world.thermals) {
      const d = Math.hypot(t.x - plane.x, t.z - plane.z);
      if (d < bestDist) { bestDist = d; best = t; }
    }
    orbit(ace, best, 120, dt);
    ace.speedKt = 84;
  },
  creditHunter(ace, plane, world, mission, run, dt, events) {
    if (run.ringsThreaded > 0) {
      steerToward(ace, plane, dt, 1.2);
      ace.alt += (plane.alt - ace.alt) * dt * 2;
      ace.speedKt = 140;
      const d = Math.hypot(ace.x - plane.x, ace.z - plane.z);
      if (d < 130 && Math.abs(ace.alt - plane.alt) < 90 && run.bumpCooldown <= 0) {
        run.bumpCooldown = 4;
        if (events) events.push('MARLOWE bumped your mail satchel');
      }
    } else {
      orbit(ace, world.isles[mission.isle], 1700, dt);
      ace.speedKt = 104;
    }
  },
  formationWing(ace, plane, world, mission, run, dt) {
    const side = {
      x: plane.x + Math.cos(plane.heading) * 240,
      z: plane.z - Math.sin(plane.heading) * 240,
    };
    steerToward(ace, side, dt, 1.6);
    ace.alt += (plane.alt - ace.alt) * dt * 3;
    ace.speedKt = plane.speedKt;
    const d = Math.hypot(ace.x - plane.x, ace.z - plane.z);
    if (d < 420 && mission.type === 'escort') run.escortTime += dt;
  },
  medicRival(ace, plane, world, mission, run, dt, events) {
    const beacon = world.beacons[mission.isle];
    if (mission.needsBeacon && !run.beaconReached) {
      steerToward(ace, beacon, dt, 1.2);
      ace.speedKt = 146;
      if (Math.hypot(ace.x - beacon.x, ace.z - beacon.z) < 200 && !run.medicBeat) {
        run.medicBeat = true;
        if (events) events.push('SOLACE reached the beacon first — reward halved');
      }
    } else {
      orbit(ace, world.isles[mission.isle], 1400, dt);
      ace.speedKt = 100;
    }
  },
  phantom(ace, plane, world, mission, run, dt, events) {
    const ahead = { x: plane.x + Math.sin(plane.heading) * 700, z: plane.z + Math.cos(plane.heading) * 700 };
    steerToward(ace, ahead, dt, 0.9);
    ace.alt += (plane.alt + 40 - ace.alt) * dt;
    ace.speedKt = 116;
    const d = Math.hypot(ace.x - plane.x, ace.z - plane.z);
    if (d < 300 && ace.visible && run.phantomCooldown <= 0) {
      run.phantomCooldown = 9;
      plane.wobble = 1;
      if (events) events.push('NULL flickered across your nose');
    }
  },
  dawnChaser(ace, plane, world, mission, run, dt) {
    const urgency = clamp(1 - run.timeLeft / Math.max(1, mission.timeLimit), 0, 1);
    ace.speedKt = 110 + urgency * 55;
    const ring = nextRingFor(world, mission);
    if (ring) steerToward(ace, ring, dt, 1.0 + urgency);
  },
  reefSkimmer(ace, plane, world, mission, run, dt) {
    orbit(ace, world.isles[mission.isle], world.isles[mission.isle].radius * 0.92, dt);
    ace.alt += (230 - ace.alt) * dt;
    ace.speedKt = 128;
  },
  ledgerHawk(ace, plane, world, mission, run, dt, events) {
    orbit(ace, plane, 900, dt);
    ace.speedKt = 120;
    run.hawkTimer -= dt;
    if (run.hawkTimer <= 0) {
      run.hawkTimer = 26;
      if (Math.abs(plane.bank) < 0.35 && run.ringsThreaded > 0) {
        run.score = Math.max(0, run.score - 60);
        if (events) events.push('LEDGER skimmed 60 credits — bank hard to shake it');
      }
    }
  },
};

export function wakeStealApplies(aces, plane) {
  const sable = aces.find((a) => a.behavior === 'wakeStealer');
  if (!sable) return false;
  const d = Math.hypot(sable.x - plane.x, sable.z - plane.z);
  return d < 520 && Math.abs(sable.alt - plane.alt) < 160;
}
