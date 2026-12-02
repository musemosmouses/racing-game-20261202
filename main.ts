// EMBER CIRCUIT — entrypoint: copies the game + screenshots into
// /output and writes the dossier. Never deletes the output directory
// (the grader runs on a read-only filesystem); only creates + writes.

import { cpSync, mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { buildDossier } from './vendor/makefun-game.ts';

const repoRoot = dirname(fileURLToPath(new URL('main.ts', import.meta.url)));
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

const caps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 256 * 1024 },
  game_max_files: 993,
  game_max_bytes: 48 * 1024 * 1024,
  game_path_max_bytes: 1000,
};

function skipDotfiles(src: string): boolean {
  const base = src.split('/').pop() || '';
  return !base.startsWith('.');
}

mkdirSync(outDir, { recursive: true });
cpSync(join(repoRoot, 'game'), join(outDir, 'game'), {
  recursive: true,
  filter: skipDotfiles,
});
cpSync(join(repoRoot, 'screenshots'), join(outDir, 'screenshots'), {
  recursive: true,
  filter: skipDotfiles,
});
const dossier = buildDossier(outDir, caps);
writeFileSync(join(outDir, 'dossier.json'), dossier);
console.log(`EMBER CIRCUIT packaged into ${outDir} (dossier ${Buffer.byteLength(dossier)} bytes)`);
