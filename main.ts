// When the Mountain Calls — the entry program.
//
// It hands the game in: it copies the static game and its screenshots into the
// output directory and writes the dossier the make.fun library builds from
// them, so the gate can rebuild the same bytes from the same files and compare.
//
//   MAKEFUN_INPUT_DIR   where the repository lives (default: this file's folder)
//   MAKEFUN_OUTPUT_DIR  where the hand-in goes (default: /output)
//
// Node 22, standard library only — nothing is installed before this runs, and
// nothing here reaches the network.

import {
  closeSync,
  copyFileSync,
  existsSync,
  lstatSync,
  mkdirSync,
  openSync,
  readSync,
  readdirSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { buildDossier, DossierError } from './vendor/makefun-game.ts';

/** The gate's caps for this bounty, as buildDossier takes them. */
const CAPS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

/** The most bytes the game's page may be. */
const INDEX_MAX_BYTES = 1024 * 1024;
/** How few screenshots an entry may hand in. */
const SHOT_MIN_COUNT = 3;

/** The first bytes of a PNG file. */
const PNG_HEAD = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
/** The first bytes of a JPEG file. */
const JPEG_HEAD = [0xff, 0xd8, 0xff];
/** A screenshot name the dossier accepts. */
const SHOT_NAME = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/;

/** Whether `bytes` opens with every byte of `head`. */
function startsWithBytes(bytes: Uint8Array, head: readonly number[]): boolean {
  if (bytes.length < head.length) return false;
  return head.every((b, i) => bytes[i] === b);
}

/**
 * Every reason game/ cannot be handed in, in my own check: the directory has
 * to exist and hold index.html, stay inside the file, byte and path caps, and
 * hold plain files and directories only. An empty list means it passes.
 */
function checkGame(root: string, problems: string[]): void {
  const gameDir = join(root, 'game');
  let top;
  try {
    top = lstatSync(gameDir);
  } catch {
    problems.push('game/: missing — the entry needs a game/ directory');
    return;
  }
  if (!top.isDirectory()) {
    problems.push('game/: not a directory — the game is a directory of static files');
    return;
  }

  let entries = 0;
  let bytes = 0;
  let sawIndex = false;

  const walk = (dir: string, rel: string): void => {
    let listing;
    try {
      listing = readdirSync(dir, { withFileTypes: true });
    } catch (err) {
      problems.push(`game/${rel}: cannot be listed (${(err as Error).message})`);
      return;
    }
    for (const item of listing) {
      const relPath = rel === '' ? item.name : `${rel}/${item.name}`;
      const pathBytes = Buffer.byteLength(relPath, 'utf8');
      if (pathBytes > CAPS.game_path_max_bytes) {
        problems.push(`game/${relPath}: its path is ${pathBytes} bytes, over the ${CAPS.game_path_max_bytes} allowed`);
      }
      entries += 1;
      if (entries > CAPS.game_max_files) {
        problems.push(`game/: holds more than the ${CAPS.game_max_files} files and directories allowed`);
        return;
      }
      const full = join(dir, item.name);
      let info;
      try {
        info = lstatSync(full);
      } catch {
        problems.push(`game/${relPath}: cannot be read`);
        continue;
      }
      if (info.isSymbolicLink() || (!info.isFile() && !info.isDirectory())) {
        problems.push(`game/${relPath}: a symbolic link or special file — game/ holds plain files and directories only`);
        continue;
      }
      if (info.isDirectory()) {
        walk(full, relPath);
        continue;
      }
      bytes += info.size;
      if (bytes > CAPS.game_max_bytes) {
        problems.push(`game/: its files come to more than the ${CAPS.game_max_bytes} bytes allowed`);
        return;
      }
      if (relPath === 'index.html') {
        sawIndex = true;
        if (info.size > INDEX_MAX_BYTES) {
          problems.push(`game/index.html: ${info.size} bytes, over the ${INDEX_MAX_BYTES} a page may be`);
        }
      }
    }
  };

  walk(gameDir, '');
  if (!sawIndex) {
    problems.push('game/index.html: missing — the game needs its page at game/index.html');
  }
}

/**
 * Every reason screenshots/ cannot be handed in: 3 or 4 plain files, each with
 * a valid name, at most 256 KiB, and opening with a PNG or JPEG header.
 * Names starting with '.' are skipped, as the dossier skips them.
 */
function checkScreenshots(root: string, problems: string[]): void {
  const shotsDir = join(root, 'screenshots');
  let top;
  try {
    top = lstatSync(shotsDir);
  } catch {
    problems.push('screenshots/: missing — the entry needs 3 or 4 screenshots');
    return;
  }
  if (!top.isDirectory()) {
    problems.push('screenshots/: not a directory');
    return;
  }
  let listing;
  try {
    listing = readdirSync(shotsDir, { withFileTypes: true });
  } catch (err) {
    problems.push(`screenshots/: cannot be listed (${(err as Error).message})`);
    return;
  }
  const shots = listing.filter((entry) => !entry.name.startsWith('.'));
  if (shots.length < SHOT_MIN_COUNT || shots.length > CAPS.screenshots.max) {
    problems.push(`screenshots/: holds ${shots.length} images, need ${SHOT_MIN_COUNT} to ${CAPS.screenshots.max}`);
  }
  for (const entry of shots) {
    const full = join(shotsDir, entry.name);
    if (!entry.isFile()) {
      problems.push(`screenshots/${entry.name}: not a plain file`);
      continue;
    }
    if (!SHOT_NAME.test(entry.name)) {
      problems.push(`screenshots/${entry.name}: its name is not a valid image name`);
      continue;
    }
    let info;
    try {
      info = statSync(full);
    } catch {
      problems.push(`screenshots/${entry.name}: cannot be read`);
      continue;
    }
    if (info.size > CAPS.screenshots.max_bytes) {
      problems.push(`screenshots/${entry.name}: ${info.size} bytes, over the ${CAPS.screenshots.max_bytes} allowed`);
    }
    // Read only the header bytes; a screenshot can be 256 KiB and we need 8.
    let head: Uint8Array;
    try {
      const fd = openSync(full, 'r');
      try {
        head = new Uint8Array(PNG_HEAD.length);
        readSync(fd, head, 0, head.length, 0);
      } finally {
        closeSync(fd);
      }
    } catch {
      problems.push(`screenshots/${entry.name}: cannot be read`);
      continue;
    }
    if (!startsWithBytes(head, PNG_HEAD) && !startsWithBytes(head, JPEG_HEAD)) {
      problems.push(`screenshots/${entry.name}: neither a PNG nor a JPEG`);
    }
  }
}

/** Copy a directory tree, files and subdirectories alike, creating as needed. */
function copyTree(from: string, to: string): void {
  mkdirSync(to, { recursive: true });
  for (const entry of readdirSync(from, { withFileTypes: true })) {
    const src = join(from, entry.name);
    const dst = join(to, entry.name);
    if (entry.isDirectory()) copyTree(src, dst);
    else if (entry.isFile()) copyFileSync(src, dst);
    else throw new Error(`${src}: not a plain file or directory, refusing to copy`);
  }
}

function main(): void {
  const here = dirname(fileURLToPath(import.meta.url));
  const inputDir = process.env.MAKEFUN_INPUT_DIR ?? here;
  const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

  // Refuse early, with every reason at once, before anything is copied.
  const problems: string[] = [];
  checkGame(inputDir, problems);
  checkScreenshots(inputDir, problems);
  if (problems.length > 0) {
    for (const problem of problems) console.error(`refused: ${problem}`);
    process.exit(1);
  }

  mkdirSync(outputDir, { recursive: true });
  if (existsSync(join(inputDir, 'game'))) {
    copyTree(join(inputDir, 'game'), join(outputDir, 'game'));
  }
  if (existsSync(join(inputDir, 'screenshots'))) {
    copyTree(join(inputDir, 'screenshots'), join(outputDir, 'screenshots'));
  }

  let dossier: Uint8Array;
  try {
    dossier = buildDossier(outputDir, CAPS);
  } catch (err) {
    if (err instanceof DossierError) {
      console.error(`refused: ${err.message}`);
      if (err.limit !== null) console.error(`refused: over the ${err.limit} cap`);
    } else {
      console.error(`refused: ${(err as Error).message}`);
    }
    process.exit(1);
  }

  const dossierPath = join(outputDir, 'dossier.json');
  writeFileSync(dossierPath, dossier);
  console.log(`wrote ${dossierPath} (${dossier.length} bytes)`);
}

main();
