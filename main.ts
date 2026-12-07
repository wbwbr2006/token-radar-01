// Token radar entrypoint, rewritten from scratch (v1 fix, 2026-12-07).
// One file, one job: turn the sealed snapshot into the /output the gate checks.
// The pipeline has four stages: parse the snapshot, score it, check the board, write the outputs.
// What it does, end to end: read the sealed snapshot (input/snapshot.json, or a
// path given with --input), score every pre-token protocol with the fitted curve
// in lib/model.ts, and lay out the output directory (or --output, or
// MAKEFUN_OUTPUT_DIR when run outside the grader's container): board.json with
// the ranked rows, data.js feeding the static dashboard, the dashboard/ and
// screenshots/ trees copied verbatim, and dossier.json last — the summary the
// judge reads, which the scorer rebuilds from the same output directory, so
// these bytes have to match what the scorer rebuilds.
// Notes for running it: plain Node 22, standard library only. No packages,
// no network, no secrets. Local run:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <snapshot.json|dir>

import { copyFileSync, existsSync, mkdirSync } from 'node:fs';
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join as joinPath } from 'node:path';
import { fileURLToPath as toFilePath } from 'node:url';
import { boardIssue, buildRadar } from './lib/model.ts';
import { dataScript, parseSnapshot } from './lib/model.ts';
import { buildDossier as makeDossier } from './vendor/makefun-board.ts';

// Caps the scorer enforces (reference/gate.json). The text cap shapes how many
// dashboard bytes the judge ever sees; the other caps refuse outright.
const DOSSIER_TEXT_LIMIT = 65_536;
const SHOT_LIMITS = { max: 4, max_bytes: 524_288 };
const SHOT_NAME_RE = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/;
const DASHBOARD_LIMITS = { max_files: 400, max_bytes: 4_194_304 };

/** Print an error to stderr and stop with the given status. */
function die(message: string, code: number): never {
  process.stderr.write(`${message}\n`);
  process.exit(code);
}

/** Read a `--name value` or `--name=value` flag out of argv, else the fallback. */
function flag(name: string, fallback: string): string {
  const argv = process.argv;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    if (a === `--${name}` && i + 1 < argv.length) return argv[i + 1]!;
    if (a.startsWith(`--${name}=`)) return a.slice(`--${name}=`.length);
  }
  return fallback;
}

/**
 * Copy one directory's regular files into `dst`, skipping dotfiles, and hand
 * back the names copied. A missing source directory copies nothing.
 */
function copyDir(src: string, dst: string): string[] {
  const names: string[] = [];
  if (!existsSync(src)) return names;
  mkdirSync(dst, { recursive: true });
  for (const entry of readdirSync(src)) {
    if (entry.startsWith('.')) continue;
    const from = joinPath(src, entry);
    if (!statSync(from).isFile()) continue;
    copyFileSync(from, joinPath(dst, entry));
    names.push(entry);
  }
  return names;
}

function run(): void {
  const root = toFilePath(new URL('.', import.meta.url));

  // The snapshot is a file when the path ends in .json, else a directory
  // holding snapshot.json. Refuse loudly when it is not there at all.
  const inputPath = flag('input', '/input');
  const snapshotPath = inputPath.endsWith('.json') ? inputPath : joinPath(inputPath, 'snapshot.json');
  if (!existsSync(snapshotPath)) {
    die(`token radar: no snapshot at ${snapshotPath}: pass --input <snapshot.json|directory> or mount the sealed /input`, 2);
  }

  const outDir = flag('output', process.env.MAKEFUN_OUTPUT_DIR ?? '/output');
  const snapshot = parseSnapshot(readFileSync(snapshotPath, 'utf8'));
  const { board, radar } = buildRadar(snapshot);

  // The gate refuses some boards outright; never write one it would refuse.
  const issue = boardIssue(board, snapshot);
  if (issue) {
    die(`token radar: the model wrote a board the gate refuses: ${issue}`, 1);
  }

  mkdirSync(outDir, { recursive: true });
  writeFileSync(joinPath(outDir, 'board.json'), `${JSON.stringify({ rows: board })}\n`);
  writeFileSync(joinPath(outDir, 'data.js'), dataScript(radar));

  const dashboardFiles = copyDir(joinPath(root, 'dashboard'), joinPath(outDir, 'dashboard'));
  const shots = copyDir(joinPath(root, 'screenshots'), joinPath(outDir, 'screenshots'));
  if (shots.length < 3) {
    die(`token radar: screenshots/ holds ${shots.length} image${shots.length === 1 ? '' : 's'}: hand in 3, the board, a detail view and a filtered view`, 1);
  }
  for (const shot of shots) {
    if (!SHOT_NAME_RE.test(shot)) {
      die(`token radar: screenshots/${shot}: a name is letters, digits and . _ -, 1 to 128 characters`, 1);
    }
  }

  // The dossier goes last: the scorer rebuilds it from this output directory
  // and compares bytes, so everything above has to be in place first.
  writeFileSync(
    joinPath(outDir, 'dossier.json'),
    makeDossier(outDir, { text_max_bytes: DOSSIER_TEXT_LIMIT, screenshots: SHOT_LIMITS, dashboard: DASHBOARD_LIMITS }),
  );

  const report = [
    `token radar: ${snapshot.protocols.length} protocols, ${snapshot.watchlist.length} on the watchlist, ${board.length} rows scored (${radar.early_size} early, ${radar.live_size} live set aside)`,
    `token radar: wrote ${joinPath(outDir, 'board.json')}, ${joinPath(outDir, 'data.js')}, ${joinPath(outDir, 'dashboard')} (${dashboardFiles.length} files), ${joinPath(outDir, 'screenshots')} (${shots.length} images) and ${joinPath(outDir, 'dossier.json')}`,
  ].join('\n');
  process.stdout.write(`${report}\n`);
}

run();
