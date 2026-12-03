// Entrypoint for SALTWIND — The Night Run (Node 22, standard library only).
// Copies the static game/ bundle and screenshots/ into the output directory
// ($MAKEFUN_OUTPUT_DIR or /output) and builds dossier.json via vendor/makefun-game.ts.

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const SALTWIND_CAPS: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function packageEntry(): void {
  const repoRoot = dirname(fileURLToPath(import.meta.url));
  const targetDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
  const gameSrc = join(repoRoot, 'game');
  const shotsSrc = join(repoRoot, 'screenshots');

  mkdirSync(targetDir, { recursive: true });
  cpSync(gameSrc, join(targetDir, 'game'), { recursive: true });

  const shotsOut = join(targetDir, 'screenshots');
  mkdirSync(shotsOut, { recursive: true });
  if (existsSync(shotsSrc)) {
    cpSync(shotsSrc, shotsOut, { recursive: true });
  }

  try {
    const dossierJson = buildDossier(targetDir, SALTWIND_CAPS);
    writeFileSync(join(targetDir, 'dossier.json'), dossierJson);
  } catch (err) {
    if (err instanceof DossierError) {
      console.error(`SALTWIND dossier build failed: ${err.message}`);
      process.exitCode = 1;
      return;
    }
    throw err;
  }
}

packageEntry();
