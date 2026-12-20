// config.js — census constants, isle table, ace roster, upgrade table for AURORA SKYLINE.

export const CENSUS = {
  isles: 6,
  aces: 12,
  rings: 48,
  thermals: 24,
  stormCells: 36,
  airfields: 9,
  missions: 18,
  upgrades: 6,
};

export const CONTENT_STRIP =
  '6 ISLES • 12 ACES • 48 RINGS • 24 THERMALS • 36 STORM CELLS • 9 AIRFIELDS • 6 UPGRADES • 18 MISSIONS';

export const WORLD = {
  seaLevel: 0,
  ceilingFt: 4200,
  stallKt: 52,
  cruiseKt: 118,
  maxKt: 168,
  ringRadius: 85,
  ringAltBand: 130,
  thermalRadius: 260,
  stormRadius: 420,
  landingMaxKt: 92,
  landingMaxSink: 260,
};

export const ISLES = [
  { name: 'Emberlight', cx: 0, cz: 0, radius: 1050, height: 240, hue: 24 },
  { name: 'Cinder Cay', cx: 3400, cz: 1500, radius: 900, height: 190, hue: 12 },
  { name: 'Vesper Reef', cx: -3200, cz: 2100, radius: 980, height: 210, hue: 265 },
  { name: 'Halcyon Shoal', cx: 1900, cz: 4300, radius: 860, height: 170, hue: 160 },
  { name: 'Gloam Atoll', cx: -2100, cz: 5200, radius: 1020, height: 230, hue: 285 },
  { name: 'Dawnspire', cx: 300, cz: 7600, radius: 1120, height: 300, hue: 38 },
];

export const ACE_ROSTER = [
  { name: 'SABLE', role: 'WAKE-STEALER', color: '#ff5d73', behavior: 'wakeStealer' },
  { name: 'BRAMBLE', role: 'RING-BLOCKER', color: '#ffb454', behavior: 'ringBlocker' },
  { name: 'TEMPEST', role: 'STORM-RIDER', color: '#8be9fd', behavior: 'stormRider' },
  { name: 'VELOCE', role: 'SPRINTER', color: '#f1fa8c', behavior: 'sprinter' },
  { name: 'ORIEL', role: 'THERMAL-CAMPER', color: '#bd93f9', behavior: 'thermalCamper' },
  { name: 'MARLOWE', role: 'CREDIT-HUNTER', color: '#ff79c6', behavior: 'creditHunter' },
  { name: 'WREN', role: 'FORMATION-WING', color: '#7CFFB2', behavior: 'formationWing' },
  { name: 'SOLACE', role: 'MEDIC-RIVAL', color: '#a4ffff', behavior: 'medicRival' },
  { name: 'NULL', role: 'PHANTOM', color: '#c8c8ff', behavior: 'phantom' },
  { name: 'AURIC', role: 'DAWN-CHASER', color: '#ffd700', behavior: 'dawnChaser' },
  { name: 'SKIM', role: 'REEF-SKIMMER', color: '#ff9e64', behavior: 'reefSkimmer' },
  { name: 'LEDGER', role: 'LEDGER-HAWK', color: '#e0af68', behavior: 'ledgerHawk' },
];

export const UPGRADES = [
  { id: 'engine', name: 'ENGINE', desc: '+top speed, thriftier climb', cost: 300 },
  { id: 'wings', name: 'WINGS', desc: '+turn rate, lower stall', cost: 260 },
  { id: 'tank', name: 'TANK', desc: '+fuel capacity', cost: 220 },
  { id: 'armor', name: 'ARMOR', desc: '-storm & bump damage', cost: 280 },
  { id: 'radar', name: 'RADAR', desc: '+chart range & ring guide', cost: 240 },
  { id: 'lantern', name: 'LANTERN', desc: '+ring score, brighter guide', cost: 200 },
];

export const MISSION_TYPES = [
  { type: 'ringRun', label: 'RING RUN' },
  { type: 'rescue', label: 'RESCUE' },
  { type: 'medicine', label: 'MEDICINE DASH' },
  { type: 'ledger', label: 'LEDGER DELIVERY' },
  { type: 'stormThread', label: 'STORM THREADING' },
  { type: 'escort', label: 'FORMATION ESCORT' },
];

export function makeRng(seed) {
  let a = seed >>> 0;
  return function nextRandom() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function clamp(value, lo, hi) {
  return value < lo ? lo : value > hi ? hi : value;
}

export function wrapAngle(angle) {
  while (angle > Math.PI) angle -= Math.PI * 2;
  while (angle < -Math.PI) angle += Math.PI * 2;
  return angle;
}

export function headingDeg(heading) {
  const deg = Math.round(((heading * 180) / Math.PI) % 360);
  return deg < 0 ? deg + 360 : deg;
}
