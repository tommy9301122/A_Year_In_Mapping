import {readFile} from 'node:fs/promises';

export async function loadAssets() {
  const routes = [
    ['/', 'index.html', 'text/html'],
    ['/recap', 'recap.html', 'text/html'],
    ['/app.js', 'app.js', 'text/javascript'],
    ['/account.js', 'account.js', 'text/javascript'],
    ['/recap.js', 'recap.js', 'text/javascript'],
    ['/style.css', 'style.css', 'text/css'],
    ['/recap.css', 'recap.css', 'text/css'],
    ['/favicon.svg', 'favicon.svg', 'image/svg+xml'],
  ];
  return Object.fromEntries(await Promise.all(routes.map(async ([path, file, mime]) => [
    path, {body:await readFile(new URL('../web/' + file, import.meta.url), 'utf8'), type:mime + '; charset=utf-8'}
  ])));
}
