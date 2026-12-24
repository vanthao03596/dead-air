// npm test: runs the pass/fail checks against index.html, a few at a time. The other scripts in tests/ are for looking at the game.
import { describe, test } from 'node:test';
import { execFile } from 'node:child_process';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
// on "rerun" the scripted player wins every time; on harder settings it loses now and then, which is not a bug
const bot = ['batch.mjs', '{"diff":"rerun"}', 'ep=pilot,rush,freight,sweeps', 'runner=rico,jinx,brick', 'seeds=1-2'];
const CHECKS = {
  'the scripted player wins every episode with every runner': bot,
  'a run starts from every setting and menu route': ['startpaths.mjs'],
  'the page works offline and makes no outside request': ['deploy.mjs'],
  'translated page, blocked storage and missing audio do not stop the game': ['hostile.mjs'],
  'every audio sample rate works': ['rates.mjs', 'index.html'],
  'jump always leaves the ground': ['jumps.mjs'],
  'each wheel notch moves one special': ['wheel.mjs'],
  'an early click does not fire': ['lateclick.mjs'],
  'touch never falls back to mouse mode': ['taps.mjs'],
  'floors build from random seeds': ['seeds.mjs', '8'],
  'random clicks cause no errors': ['monkey.mjs', '15', 'index.html'],
};

const run = (args) =>
  new Promise((ok, fail) => {
    const opt = { cwd: root, env: { ...process.env, HTML: 'index.html' }, timeout: 240_000, maxBuffer: 1 << 26 };
    execFile(process.execPath, [`tests/${args[0]}`, ...args.slice(1)], opt, (err, out, bad) =>
      err ? fail(new Error(`node tests/${args.join(' ')}\n${(out + bad).slice(-4000)}`)) : ok(),
    );
  });

describe('DEAD AIR', { concurrency: 3 }, () => {
  for (const [name, args] of Object.entries(CHECKS)) test(name, () => run(args));
});
