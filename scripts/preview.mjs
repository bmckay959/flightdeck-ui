// Bundle the demo into a single HTML file for offline review.
import { build } from 'vite';
import { writeFile } from 'node:fs/promises';
const { output } = await build({
  mode: 'demo',
  build: { write: false, rollupOptions: { output: { inlineDynamicImports: true } } },
});
const css = output.find((f) => f.fileName.endsWith('.css')).source;
const js = output.find((f) => f.type === 'chunk').code.replaceAll('</script', '<\\/script');
await writeFile(
  'Flightdeck.html',
  '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Flightdeck demo</title><style>body{margin:0}' +
    css +
    '</style><div id="root"></div><script type="module">' +
    js +
    '</script></html>',
);
