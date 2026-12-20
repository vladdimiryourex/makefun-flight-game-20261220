// main.ts — AURORA SKYLINE entry program for the best-flight-game bounty.
//
// Copies game/ and screenshots/ beside this file to /output (MAKEFUN_OUTPUT_DIR
// stands in outside the grader), verifies the entry honestly, then writes
// /output/dossier.json with buildDossier from vendor/makefun-game.ts.
//
// Verification, all from the files themselves:
//   1. Census honesty — the counts the screenshots advertise (6 isles, 12 aces,
//      48 rings, 24 thermals, 36 storm cells, 9 airfields, 18 missions,
//      6 upgrades) must match config.js constants and the generation loops in
//      world.js / missions.js that actually build them.
//   2. Screenshot geometry — exactly 4 JPEGs, each 1280x720 and under 256 KiB,
//      read from the JPEG frame headers.
//   3. Offline purity — no game file names a network address or loads over the
//      network; index.html stays under 1 MiB.
//
// Serve locally with `node serve.ts`, then open the printed address.
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

const problems: string[] = [];
verifyCensusHonesty(problems);
verifyScreenshotGeometry(problems);
verifyOfflinePurity(problems);

if (problems.length > 0) {
  console.error('main.ts: verification failed, no dossier written:');
  for (const problem of problems) console.error('  ' + problem);
  process.exitCode = 1;
} else {
  try {
    writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
    console.log('main.ts: verification passed, dossier.json written');
  } catch (err) {
    if (!(err instanceof DossierError)) throw err;
    console.error('main.ts: buildDossier refused this entry: ' + err.message);
    process.exitCode = 1;
  }
}

function readGameFile(rel: string): string {
  return readFileSync(join(here, 'game', rel), 'utf8');
}

function verifyCensusHonesty(found: string[]): void {
  const config = readGameFile('src/config.js');
  const world = readGameFile('src/world.js');
  const missions = readGameFile('src/missions.js');
  const expected: Record<string, number> = {
    isles: 6, aces: 12, rings: 48, thermals: 24,
    stormCells: 36, airfields: 9, missions: 18, upgrades: 6,
  };
  for (const [key, value] of Object.entries(expected)) {
    const match = config.match(new RegExp(key + ':\\s*(\\d+)'));
    if (!match || Number(match[1]) !== value) {
      found.push('census: config.js CENSUS.' + key + ' is not ' + value);
    }
  }
  const countOf = (text: string, pattern: RegExp): number => (text.match(pattern) ?? []).length;
  if (countOf(config, /behavior:/g) !== 12) found.push('census: ACE_ROSTER does not hold 12 aces');
  if (countOf(config, /\{ id: '/g) !== 6) found.push('census: UPGRADES does not hold 6 upgrades');
  if (countOf(config, /hue: \d+/g) !== 6) found.push('census: ISLES does not hold 6 isles');
  if (!/i < 8/.test(world)) found.push('census: world.js does not build 8 rings per isle (48 total)');
  if (!/i < 4/.test(world)) found.push('census: world.js does not build 4 thermals per isle (24 total)');
  if (!/i < 6/.test(world)) found.push('census: world.js does not build 6 storm cells per isle (36 total)');
  if (!/isleIndex < 3 \? 2 : 1/.test(world)) found.push('census: world.js airfield plan is not 2+2+2+1+1+1 (9 total)');
  if (!/slot < 3/.test(missions)) found.push('census: missions.js does not build 3 missions per isle (18 total)');
  const strip = '6 ISLES • 12 ACES • 48 RINGS • 24 THERMALS • 36 STORM CELLS • 9 AIRFIELDS • 6 UPGRADES • 18 MISSIONS';
  if (!config.includes(strip)) found.push('census: advertised content strip missing from config.js');
}

function verifyScreenshotGeometry(found: string[]): void {
  const dir = join(here, 'screenshots');
  if (!existsSync(dir)) {
    found.push('screenshots: directory missing');
    return;
  }
  const names = readdirSync(dir).filter((name) => !name.startsWith('.')).sort();
  if (names.length !== 4) found.push('screenshots: expected 4 images, found ' + names.length);
  for (const name of names) {
    const bytes = readFileSync(join(dir, name));
    if (bytes.length > 262144) found.push('screenshots: ' + name + ' is ' + bytes.length + ' bytes (max 262144)');
    const size = jpegSize(bytes);
    if (!size) found.push('screenshots: ' + name + ' is not a readable JPEG');
    else if (size.width !== 1280 || size.height !== 720) {
      found.push('screenshots: ' + name + ' is ' + size.width + 'x' + size.height + ' (expected 1280x720)');
    }
  }
}

function jpegSize(bytes: Buffer): { width: number; height: number } | null {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  let offset = 2;
  while (offset + 9 < bytes.length) {
    if (bytes[offset] !== 0xff) return null;
    const marker = bytes[offset + 1]!;
    if (marker === 0xc0 || marker === 0xc2) {
      return { height: bytes.readUInt16BE(offset + 5), width: bytes.readUInt16BE(offset + 7) };
    }
    const length = bytes.readUInt16BE(offset + 2);
    offset += 2 + length;
  }
  return null;
}

function verifyOfflinePurity(found: string[]): void {
  const indexBytes = statSync(join(here, 'game', 'index.html')).size;
  if (indexBytes > 1024 * 1024) found.push('offline: game/index.html is ' + indexBytes + ' bytes (max 1048576)');
  const forbidden = ['http:', 'https:', 'fetch(', 'XMLHttpRequest', 'WebSocket', 'sendBeacon'];
  const walk = (rel: string): void => {
    for (const entry of readdirSync(join(here, 'game', rel), { withFileTypes: true })) {
      const path = rel === '' ? entry.name : rel + '/' + entry.name;
      if (entry.isDirectory()) walk(path);
      else if (entry.isFile()) {
        const text = readGameFile(path);
        for (const needle of forbidden) {
          if (text.includes(needle)) found.push('offline: game/' + path + ' contains ' + needle);
        }
      }
    }
  };
  walk('');
}
