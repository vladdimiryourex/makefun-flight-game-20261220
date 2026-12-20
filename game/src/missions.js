// missions.js — the 18 missions, ledger economy, and upgrade effects.

import { ISLES, MISSION_TYPES, UPGRADES } from './config.js';

export function buildMissions(world) {
  const missions = [];
  ISLES.forEach((isle, isleIndex) => {
    const home = world.airfields.find((f) => f.isle === isleIndex);
    for (let slot = 0; slot < 3; slot++) {
      const kind = MISSION_TYPES[(isleIndex * 3 + slot) % MISSION_TYPES.length];
      missions.push({
        id: missions.length,
        isle: isleIndex,
        isleName: isle.name,
        type: kind.type,
        label: kind.label,
        name: isle.name + ' ' + kind.label,
        ringGoal: kind.type === 'ringRun' ? 4 : kind.type === 'stormThread' ? 3 : kind.type === 'escort' ? 2 : 1,
        escortSeconds: kind.type === 'escort' ? 18 : 0,
        needsBeacon: kind.type === 'rescue' || kind.type === 'medicine',
        targetField: home ? home.id : 0,
        timeLimit: 300 - isleIndex * 12 - slot * 18,
        reward: 220 + isleIndex * 60 + slot * 45,
        brief: briefFor(kind.type, isle.name),
      });
    }
  });
  return missions;
}

function briefFor(type, isleName) {
  if (type === 'ringRun') return 'Thread 4 mail rings over ' + isleName + ', then land.';
  if (type === 'rescue') return 'Reach the rescue beacon, then land the survivor.';
  if (type === 'medicine') return 'Grab the medicine beacon fast, then land.';
  if (type === 'ledger') return 'Thread a ring and land the ledger safely.';
  if (type === 'stormThread') return 'Thread 3 rings near storm cells, then land.';
  return 'Hold formation with WREN, thread 2 rings, land.';
}

export function freshProgress() {
  return {
    credits: 150,
    score: 0,
    completed: [],
    upgradeLevels: { engine: 0, wings: 0, tank: 0, armor: 0, radar: 0, lantern: 0 },
  };
}

export function upgradeCost(progress, upgradeId) {
  const def = UPGRADES.find((u) => u.id === upgradeId);
  const level = progress.upgradeLevels[upgradeId] || 0;
  return level >= 3 ? null : def.cost + level * 160;
}

export function buyUpgrade(progress, upgradeId) {
  const cost = upgradeCost(progress, upgradeId);
  if (cost === null || progress.credits < cost) return false;
  progress.credits -= cost;
  progress.upgradeLevels[upgradeId] += 1;
  return true;
}

export function flightTuning(progress) {
  const lv = progress.upgradeLevels;
  return {
    maxKt: 168 + lv.engine * 14,
    fuelBurn: 1 - lv.engine * 0.1,
    turnRate: 1 + lv.wings * 0.16,
    stallKt: 52 - lv.wings * 4,
    fuelCap: 100 + lv.tank * 35,
    damageTaken: 1 - lv.armor * 0.22,
    chartRange: 5200 + lv.radar * 1600,
    ringScore: 250 + lv.lantern * 60,
  };
}
