import type { Plugin } from 'vite';
import { resolve } from 'node:path';
import { readFileSync, renameSync, writeFileSync } from 'node:fs';
import { validLayout } from '../src/world/LayoutOverrides.ts';
import { DevNotesStore } from './devNotesStore.ts';

export function devNotesPlugin(): Plugin {
  return {
    name: 'school-location-notes',
    configureServer(server) {
      const store = new DevNotesStore(
        resolve(server.config.root, 'dev-notes/locations.json'),
      );
      server.watcher.add(resolve(server.config.root, 'dev-notes'));
      const layoutFile = resolve(server.config.root, 'public/assets/layout-overrides.json');
      server.middlewares.use(async (req, res, next) => {
        if ((req.url ?? '').split('?')[0] === '/__dev/layout') {
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.setHeader('Cache-Control', 'no-store');
          try {
            if (req.headers.origin && new URL(req.headers.origin).host !== req.headers.host)
              throw Error('Niedozwolone źródło zapisu.');
            if (req.method === 'GET') return void res.end(readFileSync(layoutFile, 'utf8'));
            if (req.method !== 'PUT') throw Error('Nieobsługiwana operacja.');
            let body = '';
            for await (const chunk of req) {
              body += chunk;
              if (body.length > 2_000_000) throw Error('Za duży układ.');
            }
            const data = JSON.parse(body);
            if (!validLayout(data)) throw Error('Nieprawidłowy układ.');
            writeFileSync(layoutFile + '.tmp', JSON.stringify(data, null, 1) + '\n');
            renameSync(layoutFile + '.tmp', layoutFile);
            return void res.end('{"ok":true}');
          } catch (error) {
            res.statusCode = 400;
            return void res.end(JSON.stringify({ error: String(error) }));
          }
        }
        const path = (req.url ?? '').split('?')[0];
        if (!path.startsWith('/__dev/notes')) return next();
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        try {
          if (req.headers.origin && new URL(req.headers.origin).host !== req.headers.host)
            throw Error('Niedozwolone źródło zapisu.');
          const match = /^\/__dev\/notes(?:\/([a-zA-Z0-9-]+))?$/.exec(path);
          if (!match) throw Error('Nieprawidłowa ścieżka.');
          const id = match[1];
          let result: unknown;
          if (req.method === 'GET' && !id) result = store.read();
          else {
            let body = '';
            for await (const chunk of req) {
              body += chunk;
              if (body.length > 64000) throw Error('Za duży komentarz.');
            }
            const data = body ? JSON.parse(body) : {};
            if (req.method === 'POST' && !id) result = store.add(data);
            else if (req.method === 'PUT' && id) result = store.edit(id, data.text);
            else if (req.method === 'DELETE' && id) {
              store.remove(id);
              result = { ok: true };
            } else throw Error('Nieobsługiwana operacja.');
          }
          res.end(JSON.stringify(result));
        } catch (error) {
          res.statusCode = 400;
          res.end(JSON.stringify({ error: String(error) }));
        }
      });
    },
  };
}
