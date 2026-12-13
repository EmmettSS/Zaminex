import { cp, mkdir, rm, readdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const root = fileURLToPath(new URL('../', import.meta.url));
const output = path.join(root, 'dist');
await rm(output, { recursive: true, force: true });
await mkdir(output, { recursive: true });
await cp(path.join(root, 'assets'), path.join(output, 'assets'), { recursive: true });
await cp(path.join(root, 'src'), path.join(output, 'src'), { recursive: true });
// Common static hosts do not serve .mjs with the JavaScript MIME type.
for (const name of await readdir(path.join(output, 'src'))) {
  if (!name.endsWith('.mjs')) continue;
  const source = path.join(output, 'src', name);
  const content = (await readFile(source, 'utf8')).replaceAll('.mjs', '.js');
  await writeFile(source.replace(/\.mjs$/, '.js'), content);
  await rm(source);
}
const version = Date.now().toString(36);
const html = (await readFile(path.join(root, 'index.html'), 'utf8'))
 .replaceAll('src/app.mjs', `src/app.js?v=${version}`)
 .replaceAll('src/pages.css', `src/pages.css?v=${version}`);
await writeFile(path.join(output, 'index.html'), html);
console.log('Static preview ready in dist/');
