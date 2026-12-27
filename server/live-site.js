import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { isLocal, liveRoom } from './live-room.js';

function publicAssets(directory) {
  const manifest = JSON.parse(readFileSync(resolve(directory, '.vite/manifest.json'), 'utf8'));
  const files = new Set();
  function collect(key) {
    const { file, css = [], assets = [], imports = [] } = manifest[key];
    if (files.has(`/${file}`)) return;
    for (const asset of [file, ...css, ...assets]) files.add(`/${asset}`);
    imports.forEach(collect);
  }
  collect('live.html');
  return files;
}

function pages(remoteFiles) {
  return (request, response, next) => {
    const { pathname } = new URL(request.url, 'http://localhost');
    const local = isLocal(request);
    if (!local && (pathname === '/admin' || !remoteFiles)) {
      response.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
      response.end(pathname === '/admin' ? 'Панель ведущего доступна на компьютере с квизом.' : 'Для игры по сети запусти npm run live.');
      return;
    }
    if (['/screen', '/admin'].includes(pathname) || (!local && pathname === '/')) {
      request.url = '/live.html';
    } else if (!local && pathname !== '/live.html' && !remoteFiles.has(pathname) && !/^\/media\/[\w.-]+$/.test(pathname)) {
      response.writeHead(404).end();
      return;
    }
    next();
  };
}

export function liveSite() {
  return {
    name: 'live-quiz',
    configureServer(server) {
      server.middlewares.use(liveRoom());
      server.middlewares.use(pages());
    },
    configurePreviewServer(server) {
      const directory = resolve(server.config.root, server.config.build.outDir);
      server.middlewares.use(liveRoom());
      server.middlewares.use(pages(publicAssets(directory)));
    },
  };
}
