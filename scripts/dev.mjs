import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {loadAssets} from './assets.mjs';
import {createHandler} from '../server/handler.mjs';

const snapshot = JSON.parse(await readFile(new URL('../data/snapshot.json', import.meta.url), 'utf8'));
const port = Number(process.env.PORT || 4173);
const origin = 'http://127.0.0.1:' + port;
const env = {...process.env, OSU_REDIRECT_URI:process.env.OSU_REDIRECT_URI || origin + '/auth/osu/callback'};
const server = createServer(async (req, res) => {
  try {
    const request = new Request('http://' + req.headers.host + req.url, {method:req.method, headers:req.headers});
    const response = await createHandler(snapshot, await loadAssets())(request, env);
    const headers = Object.fromEntries(response.headers);
    if (headers['set-cookie']) headers['set-cookie'] = response.headers.getSetCookie();
    res.writeHead(response.status, headers);
    res.end(Buffer.from(await response.arrayBuffer()));
  } catch { res.writeHead(500); res.end('Server error'); }
});
server.listen(port, '127.0.0.1', () => console.log('Local: ' + origin));
