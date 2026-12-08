// TokenLaunch Radar entrypoint (Node 22, standard library only).
// Reads /input/snapshot.json (or --input), computes empirical category-calibrated
// pre-token launch valuations and concrete farming plans, writes /output/board.json,
// /output/data.js, copies dashboard/ and screenshots/, and builds /output/dossier.json.

import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildRadar, parseSnapshot, serializeDataJs, validateBoard } from './lib/model.ts';
import { buildDossier } from './vendor/makefun-board.ts';

const ROOT = fileURLToPath(new URL('.', import.meta.url));
const TEXT_MAX_BYTES = 65_536;
const SCREENSHOT_CAPS = { max: 4, max_bytes: 524_288 };
const DASHBOARD_CAPS = { max_files: 400, max_bytes: 4_194_304 };
const VALID_NAME = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/;

function cliArg(name: string, fallback: string): string {
  const idx = process.argv.indexOf(`--${name}`);
  if (idx >= 0 && idx + 1 < process.argv.length) return process.argv[idx + 1]!;
  const prefix = `--${name}=`;
  const eq = process.argv.find((a) => a.startsWith(prefix));
  return eq !== undefined ? eq.slice(prefix.length) : fallback;
}

function copyFlatDir(srcDir: string, dstDir: string): string[] {
  if (!existsSync(srcDir)) return [];
  mkdirSync(dstDir, { recursive: true });
  const names = readdirSync(srcDir).sort();
  const copied: string[] = [];
  for (const name of names) {
    if (name.startsWith('.')) continue;
    const full = join(srcDir, name);
    if (!statSync(full).isFile()) continue;
    copyFileSync(full, join(dstDir, name));
    copied.push(name);
  }
  return copied;
}

function run(): void {
  const inputArg = cliArg('input', '/input');
  const snapshotPath = inputArg.endsWith('.json') ? inputArg : join(inputArg, 'snapshot.json');
  if (!existsSync(snapshotPath)) {
    process.stderr.write(`token-radar-pro: snapshot not found at ${snapshotPath}\n`);
    process.exit(2);
  }

  const outDir = cliArg('output', process.env.MAKEFUN_OUTPUT_DIR ?? '/output');
  const snapshot = parseSnapshot(readFileSync(snapshotPath, 'utf8'));
  const { board, payload } = buildRadar(snapshot);

  const err = validateBoard(board, snapshot);
  if (err !== null) {
    process.stderr.write(`token-radar-pro: board validation failed: ${err}\n`);
    process.exit(1);
  }

  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, 'board.json'), `${JSON.stringify({ rows: board })}\n`);
  writeFileSync(join(outDir, 'data.js'), serializeDataJs(payload));

  const dashFiles = copyFlatDir(join(ROOT, 'dashboard'), join(outDir, 'dashboard'));
  let dashBytes = 0;
  for (const f of dashFiles) {
    dashBytes += statSync(join(outDir, 'dashboard', f)).size;
  }
  if (dashBytes > 62_000) {
    process.stderr.write(`token-radar-pro: warning: dashboard source (${dashBytes} bytes) approaches 65536-byte dossier cap\n`);
  }
  const shots = copyFlatDir(join(ROOT, 'screenshots'), join(outDir, 'screenshots'));

  const allowMissingShots = process.argv.includes('--allow-no-screenshots');
  if (!allowMissingShots) {
    if (shots.length < 3 || shots.length > 4) {
      process.stderr.write(`token-radar-pro: expected 3-4 screenshots, found ${shots.length}\n`);
      process.exit(1);
    }
    for (const s of shots) {
      if (!VALID_NAME.test(s)) {
        process.stderr.write(`token-radar-pro: invalid screenshot filename ${s}\n`);
        process.exit(1);
      }
    }
    const dossier = buildDossier(outDir, {
      text_max_bytes: TEXT_MAX_BYTES,
      screenshots: SCREENSHOT_CAPS,
      dashboard: DASHBOARD_CAPS,
    });
    writeFileSync(join(outDir, 'dossier.json'), dossier);
  }

  process.stdout.write(
    `token-radar-pro: ${snapshot.protocols.length} protocols -> ${board.length} ranked pre-token rows ` +
      `(${payload.watchlist_size} watchlist, ${payload.early_size} early, ${payload.live_size} live comps, ` +
      `${payload.excluded_derivatives} derivatives + ${payload.excluded_live_siblings} live-token siblings excluded)\n` +
      `token-radar-pro: wrote board.json, data.js, dashboard (${dashFiles.length} files, ${dashBytes} B), screenshots (${shots.length})\n`,
  );
}

run();
