// link-preview image for Facebook and friends, 1200x630: node tests/share.mjs [out.jpg]
import { open, root } from './lib.mjs'; import { join } from 'node:path'; const out = process.argv[2] || join(root, 'share.jpg');
const { b, p, errs } = await open({ w: 1200, h: 630, dsf: 2, file: process.env.HTML || 'index.html' });
await p.evaluate(() => {
  const T = window.__DEADAIR, G = T.G, t = document.getElementById('title'), logo = G.ui.logo; G.manual = true; G.gfx.setQuality(2); G.gfx.maxPR = 2; G.gfx.dyn = 1; G.gfx.resize(); G.noDraw = true; for (let i = 0; i < 90; i++) T.tick(1 / 60); G.noDraw = false; T.tick(1 / 60);
  t.style.display = 'none'; const d = document.createElement('div'); d.style.cssText = 'position:fixed;inset:0;z-index:50;color:#F3F0E6;font-family:Anton'; const k = document.createElement('canvas'); k.width = logo.width; k.height = logo.height; k.getContext('2d').drawImage(logo, 0, 0); k.style.cssText = 'position:absolute;left:34px;top:26px;width:610px'; d.append(k);
  const tag = (s, css) => { const e = document.createElement('div'); e.textContent = s; e.style.cssText = 'position:absolute;transform:skewX(-8deg);white-space:nowrap;' + css; d.append(e); };
  tag('KILL TO ADD SECONDS. GET HIT AND LOSE THEM.', "left:52px;top:470px;padding:9px 20px;background:#14101F;font:700 27px 'Barlow Condensed';letter-spacing:.04em"); tag('PLAY FREE IN YOUR BROWSER', 'left:46px;top:530px;padding:8px 24px 10px;background:#FF2E88;box-shadow:0 0 0 4px #F3F0E6;font-size:34px;letter-spacing:.03em'); document.body.append(d);
});
await p.waitForTimeout(300); const png = (await p.screenshot()).toString('base64');
const jpg = await p.evaluate(async s => { const i = new Image(); i.src = 'data:image/png;base64,' + s; await i.decode(); const c = document.createElement('canvas'); c.width = 1200; c.height = 630; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(i, 0, 0, 1200, 630); return c.toDataURL('image/jpeg', .88).split(',')[1]; }, png);
(await import('node:fs')).writeFileSync(out, Buffer.from(jpg, 'base64')); console.log(out, (jpg.length * .75 / 1024).toFixed(0) + ' KB', 'errors', errs.length); await b.close();
