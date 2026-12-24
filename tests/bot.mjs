// usage: node tests/bot.mjs '{"ep":"pilot","diff":"prime"}' ...  — each arg is one run, all in one page
import { open } from './lib.mjs'; const { b, p } = await open({ w: 320, h: 200 });
for (const a of process.argv.slice(2)) { const o = JSON.parse(a); const t = Date.now(); const r = await p.evaluate(o => window.__DEADAIR.run(o), o); const { log, stats, ...q } = r; console.log(JSON.stringify(o), '\n ', JSON.stringify(q), '\n ', JSON.stringify(log), '\n ', JSON.stringify(stats), (Date.now() - t) + 'ms'); }
await b.close();
