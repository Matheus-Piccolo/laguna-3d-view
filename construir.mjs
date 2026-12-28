import { build } from 'esbuild'; import { copyFileSync, readFileSync, writeFileSync } from 'fs'; import { gunzipSync } from 'zlib';
const o = { bundle: true, minify: true, target: 'chrome140', legalComments: 'none', define: { 'import.meta.url': 'self.location.href' }, external: ['module','fs','path','url','crypto','worker_threads'] };
await build({ ...o, entryPoints: ['src/app.js'], outfile: 'ui/app.js', format: 'esm' });
await build({ ...o, entryPoints: ['src/worker.js'], outfile: 'ui/worker.js', format: 'iife' });
for (const n of ['worker-step', 'worker-juntar', 'worker-dwg', 'worker-nwc', 'worker-clash', 'worker-arestas']) await build({ ...o, entryPoints: [`src/${n}.js`], outfile: `ui/${n}.js`, format: 'iife' });
copyFileSync('node_modules/occt-import-js/dist/occt-import-js.wasm', 'ui/occt-import-js.wasm');
copyFileSync('node_modules/web-ifc/web-ifc.wasm', 'ui/web-ifc.wasm');
writeFileSync('ui/cadwasm.wasm', gunzipSync(readFileSync('dwg/cadwasm.wasm.gz')));
