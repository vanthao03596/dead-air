// Bundles src/ into one self-contained index.html (engine, CSS, shaders, fonts, licences).
import { build } from 'esbuild'; import { readFileSync, writeFileSync } from 'node:fs'; import { dirname, join } from 'node:path'; import { fileURLToPath } from 'node:url';
const root = dirname(fileURLToPath(import.meta.url)), src = f => join(root, 'src', f), nm = f => join(root, 'node_modules', f); const rd = (f, e = 'utf8') => readFileSync(f, e);
const b64 = f => rd(f, 'base64'); const ff = (fam, w, f) => `@font-face{font-family:'${fam}';font-weight:${w};font-style:normal;font-display:block;src:url(data:font/woff2;base64,${b64(f)}) format('woff2')}`;
const bc = w => nm(`@fontsource/barlow-condensed/files/barlow-condensed-latin-${w}-normal.woff2`);
const fonts = [ff('Anton', 400, nm('@fontsource/anton/files/anton-latin-400-normal.woff2')), ff('Barlow Condensed', 600, bc(600)), ff('Barlow Condensed', 700, bc(700))].join('\n');
const lic = [['three.js r' + JSON.parse(rd(nm('three/package.json'))).version.split('.')[1] + ' (MIT)', nm('three/LICENSE')], ['Anton (SIL Open Font License 1.1)', nm('@fontsource/anton/LICENSE')], ['Barlow Condensed (SIL Open Font License 1.1)', nm('@fontsource/barlow-condensed/LICENSE')]].map(([n, f]) => `=== ${n} ===\n${rd(f).trim()}`).join('\n\n');
const dev = process.argv.includes('--dev');
const r = await build({ entryPoints: [src('main.js')], bundle: true, write: false, format: 'iife', target: 'es2022', minify: !dev, legalComments: 'none', charset: 'utf8', define: { __LICENSES__: JSON.stringify(lic) }, logLevel: 'warning' });
const js = r.outputFiles[0].text.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--'); const css = (await build({ entryPoints: [src('style.css')], write: false, minify: !dev, loader: { '.css': 'css' }, logLevel: 'warning' })).outputFiles[0].text;
let html = rd(src('template.html')); const put = (k, v) => { if (!html.includes(k)) throw new Error('placeholder missing: ' + k); html = html.split(k).join(v); };
put('<!--LICENSES-->', `<!--\nDEAD AIR — Ten Seconds Live. Third-party notices:\n\n${lic.replace(/--/g, '- -')}\n-->`); put('/*FONTS*/', fonts); put('/*CSS*/', css); put('/*JS*/', js); const out = join(root, dev ? 'dev.html' : 'index.html'); writeFileSync(out, html); console.log(out, (html.length / 1024).toFixed(0) + ' KB');
