import { open, shots } from './lib.mjs'; import { mkdirSync } from 'node:fs'; mkdirSync(shots, { recursive: true });
const { b, p, errs } = await open({ w: 800, h: 500 }); 
await p.evaluate(() => { const T = window.__DEADAIR, G = T.G; G.manual = true; G.seed = 5; G.save.seen = 1; G.input.free = true; G.game.start('pilot'); G.paused = false; G.ui.unmount(); });
for (let i = 0; i < 3; i++) { const ms = await p.evaluate(n => { const T = window.__DEADAIR, G = T.G; G.god = true; G.paused = false; G.noDraw = true; for (let i = 0; i < n; i++) T.tick(1 / 30); G.noDraw = false; const t = performance.now(); T.tick(1 / 60); const gl = G.gfx.r.getContext(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); return performance.now() - t; }, [2, 25, 40][i]); console.log('render ms', ms.toFixed(0)); await p.screenshot({ path: `${shots}/core${i}.png` }); }
console.log(await p.evaluate(() => { const G = window.__DEADAIR.G; return JSON.stringify({ st: G.state, ph: G.ep?.phase, clock: G.clock, pos: [G.player.x, G.player.y, G.player.z], en: G.enemies.length, calls: G.gfx.r.info.render }); }));
await b.close();
