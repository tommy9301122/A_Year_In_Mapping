import {readFile, mkdir, writeFile, copyFile} from 'node:fs/promises';
import {loadAssets} from './assets.mjs';

const snapshot = JSON.parse(await readFile('data/snapshot.json', 'utf8'));
const assets = await loadAssets();
const sources = await Promise.all(['analytics', 'osu', 'handler'].map(async name =>
  (await readFile('server/' + name + '.mjs', 'utf8')).replace(/^import .* from '\.\/[^']+';\r?\n/gm, '')
));
await mkdir('dist/server', {recursive:true});
await mkdir('dist/.openai', {recursive:true});
await writeFile('dist/server/index.js', sources.join('\n') + '\nexport default {fetch:createHandler('
  + JSON.stringify(snapshot) + ',' + JSON.stringify(assets) + ')};\n');
await copyFile('.openai/hosting.json', 'dist/.openai/hosting.json');
console.log('Built Worker with ' + snapshot.details.length + ' difficulties (' + snapshot.meta.release + ').');
