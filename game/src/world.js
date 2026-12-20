// world.js — deterministic generation of isles, mail rings, thermals, storm cells, airfields.

import { ISLES, WORLD, makeRng } from './config.js';

export function buildWorld(seed) {
  const rng = makeRng(seed);
  const rings = [];
  const thermals = [];
  const stormCells = [];
  const airfields = [];
  const beacons = [];

  ISLES.forEach((isle, isleIndex) => {
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2 + rng() * 0.5;
      const dist = isle.radius * (1.25 + rng() * 0.9);
      rings.push({
        id: rings.length,
        isle: isleIndex,
        x: isle.cx + Math.cos(ang) * dist,
        z: isle.cz + Math.sin(ang) * dist,
        alt: 620 + rng() * 900,
        taken: false,
      });
    }
    for (let i = 0; i < 4; i++) {
      const ang = rng() * Math.PI * 2;
      const dist = isle.radius * (0.7 + rng() * 0.8);
      thermals.push({
        id: thermals.length,
        isle: isleIndex,
        x: isle.cx + Math.cos(ang) * dist,
        z: isle.cz + Math.sin(ang) * dist,
        radius: WORLD.thermalRadius,
        lift: 260 + rng() * 220,
        phase: rng() * Math.PI * 2,
      });
    }
    for (let i = 0; i < 6; i++) {
      const ang = rng() * Math.PI * 2;
      const dist = isle.radius * (1.6 + rng() * 1.4);
      stormCells.push({
        id: stormCells.length,
        isle: isleIndex,
        x: isle.cx + Math.cos(ang) * dist,
        z: isle.cz + Math.sin(ang) * dist,
        radius: WORLD.stormRadius * (0.8 + rng() * 0.5),
        drift: rng() * Math.PI * 2,
        flash: rng() * 4,
      });
    }
    const fieldCount = isleIndex < 3 ? 2 : 1;
    for (let i = 0; i < fieldCount; i++) {
      const ang = rng() * Math.PI * 2;
      const dist = isle.radius * 0.45;
      airfields.push({
        id: airfields.length,
        isle: isleIndex,
        name: isle.name + (i === 0 ? ' Field' : ' Strip'),
        x: isle.cx + Math.cos(ang) * dist,
        z: isle.cz + Math.sin(ang) * dist,
        heading: Math.floor(rng() * 8) * (Math.PI / 4),
        length: 620,
        width: 90,
      });
    }
    beacons.push({
      id: beacons.length,
      isle: isleIndex,
      x: isle.cx + (rng() - 0.5) * isle.radius,
      z: isle.cz + (rng() - 0.5) * isle.radius,
      alt: 500,
    });
  });

  return { isles: ISLES, rings, thermals, stormCells, airfields, beacons };
}

export function terrainHeightAt(world, x, z) {
  let height = 0;
  for (const isle of world.isles) {
    const d = Math.hypot(x - isle.cx, z - isle.cz);
    if (d < isle.radius) {
      const h = isle.height * (1 - (d / isle.radius) * (d / isle.radius));
      if (h > height) height = h;
    }
  }
  return height;
}

export function nearestAirfield(world, x, z) {
  let best = null;
  let bestDist = Infinity;
  for (const field of world.airfields) {
    const d = Math.hypot(x - field.x, z - field.z);
    if (d < bestDist) { bestDist = d; best = field; }
  }
  return { field: best, dist: bestDist };
}

export function nextRingFor(world, mission) {
  for (const ring of world.rings) {
    if (ring.isle === mission.isle && !ring.taken) return ring;
  }
  return null;
}
