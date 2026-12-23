// Copperwind Grand Prix submission entrypoint (Node 22, standard library only).
// Copies game/ and screenshots/ into MAKEFUN_OUTPUT_DIR (or /output) and builds
// canonical dossier.json using the unmodified kit library vendor/makefun-game.ts.

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

const DOSSIER_CAPS: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function copyEntryAssets(srcRoot: string, dstRoot: string): void {
  mkdirSync(dstRoot, { recursive: true });
  cpSync(join(srcRoot, 'game'), join(dstRoot, 'game'), { recursive: true });
  const shotDst = join(dstRoot, 'screenshots');
  mkdirSync(shotDst, { recursive: true });
  const shotSrc = join(srcRoot, 'screenshots');
  if (existsSync(shotSrc)) {
    cpSync(shotSrc, shotDst, { recursive: true });
  }
}

function writeCanonicalDossier(dstRoot: string): void {
  try {
    const bytes = buildDossier(dstRoot, DOSSIER_CAPS);
    writeFileSync(join(dstRoot, 'dossier.json'), bytes);
  } catch (err) {
    if (err instanceof DossierError) {
      console.error(`Copperwind GP dossier error (${err.limit ?? 'invalid'}): ${err.message}`);
      process.exitCode = 1;
      return;
    }
    throw err;
  }
}

copyEntryAssets(repoRoot, outputDir);
writeCanonicalDossier(outputDir);
