import { randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Duplex } from 'node:stream';
import type { TLSSocket } from 'node:tls';
import type { Connect, HttpServer, Plugin } from 'vite';

const loginPath = '/__access';
const minute = 60_000;

function cookieName(request: IncomingMessage): string {
  return `school_access_${request.socket.localPort}`;
}

function isLocal(request: IncomingMessage): boolean {
  const address = request.socket.remoteAddress;
  const host = request.headers.host ?? request.headers[':authority'];
  return (
    (address === '127.0.0.1' || address === '::ffff:127.0.0.1' || address === '::1') &&
    typeof host === 'string' &&
    /^(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i.test(host) &&
    !request.headers.forwarded &&
    !request.headers['x-forwarded-for'] &&
    !request.headers['x-forwarded-host']
  );
}

function loginPage(response: ServerResponse, status: number, message = ''): void {
  response.writeHead(status, {
    'Content-Type': 'text/html; charset=utf-8',
    'Content-Security-Policy':
      "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'",
    'Referrer-Policy': 'same-origin',
    'X-Content-Type-Options': 'nosniff',
  });
  response.end(`<!doctype html>
<html lang="pl">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Dostęp do gry</title>
  <style>
    * { box-sizing: border-box }
    body { margin: 0; min-height: 100dvh; display: grid; place-items: center; padding: 1.25rem;
      font: 1rem system-ui, sans-serif; background: #101b19; color: #e8ecde; color-scheme: dark }
    main { width: min(100%, 24rem); padding: 1.75rem; border: 1px solid #57685a; border-radius: .75rem }
    h1 { margin: 0 0 1.25rem; font-size: 1.5rem }
    form { display: grid; gap: .75rem }
    input, button { min-width: 0; padding: .7rem; border-radius: .4rem; font: inherit }
    input { border: 1px solid #788978; background: #17241f; color: inherit }
    button { border: 0; background: #c8db95; color: #101b19; font-weight: 650; cursor: pointer }
    p { color: #ffd1b4 }
  </style>
</head>
<body>
  <main>
    <h1>Dostęp do gry</h1>
    ${message ? `<p role="alert">${message}</p>` : ''}
    <form method="post" action="${loginPath}">
      <label for="pin">Kod PIN od organizatora</label>
      <input id="pin" name="pin" type="password" inputmode="numeric" pattern="[0-9]{8}"
        minlength="8" maxlength="8" autocomplete="off" required autofocus>
      <button type="submit">Wejdź do gry</button>
    </form>
  </main>
</body>
</html>`);
}

export function networkAccessPlugin(): Plugin {
  const install = (middlewares: Connect.Server, server: HttpServer | null) => {
    const pin = String(randomInt(100_000_000)).padStart(8, '0');
    const token = randomBytes(32).toString('base64url');
    const attempts = new Map<string, number>();
    let resetAt = Date.now() + minute;

    const authorized = (request: IncomingMessage) =>
      isLocal(request) ||
      (request.headers.cookie
        ?.split(';')
        .some((value) => value.trim() === `${cookieName(request)}=${token}`) ??
        false);

    async function login(
      request: IncomingMessage,
      response: ServerResponse,
    ): Promise<void> {
      const host = request.headers.host ?? request.headers[':authority'];
      if (request.headers.origin && new URL(request.headers.origin).host !== host) {
        loginPage(
          response,
          403,
          'Otwórz grę bezpośrednio pod adresem podanym przez organizatora.',
        );
        return;
      }
      const now = Date.now();
      if (now >= resetAt) {
        attempts.clear();
        resetAt = now + minute;
      }
      const address = request.socket.remoteAddress ?? '';
      const failures = attempts.get(address) ?? 0;
      if (failures >= 8) {
        response.setHeader('Retry-After', String(Math.ceil((resetAt - now) / 1000)));
        loginPage(response, 429, 'Za dużo prób. Spróbuj ponownie za chwilę.');
        return;
      }
      attempts.set(address, failures + 1);
      let body = '';
      for await (const chunk of request.iterator({ destroyOnReturn: false })) {
        body += chunk;
        if (body.length > 256) {
          request.resume();
          loginPage(response, 413, 'Nieprawidłowy formularz.');
          return;
        }
      }
      const value = new URLSearchParams(body).get('pin') ?? '';
      if (
        !/^\d{8}$/.test(value) ||
        !timingSafeEqual(Buffer.from(value), Buffer.from(pin))
      ) {
        loginPage(response, 401, 'Nieprawidłowy PIN.');
        return;
      }
      attempts.delete(address);
      const secure = (request.socket as TLSSocket).encrypted ? '; Secure' : '';
      response.writeHead(303, {
        Location: '/',
        'Set-Cookie': `${cookieName(request)}=${token}; Path=/; HttpOnly; SameSite=Strict${secure}`,
      });
      response.end();
    }

    middlewares.use((request, response, next) => {
      response.setHeader('Cache-Control', 'private, no-store');
      response.setHeader('Vary', 'Origin, Cookie');
      const path = (request.url ?? '').split('?')[0];
      if (path === loginPath && request.method === 'POST') {
        void login(request, response).catch(() => {
          if (!response.destroyed && !response.headersSent)
            loginPage(response, 400, 'Nie udało się odczytać formularza.');
        });
        return;
      }
      if (authorized(request)) return next();
      if (
        request.method === 'GET' &&
        (path === '/' || request.headers.accept?.includes('text/html'))
      )
        return loginPage(response, 401);
      response.writeHead(401, { 'Content-Type': 'text/plain; charset=utf-8' });
      response.end('Wymagany PIN.');
    });

    server?.prependListener('upgrade', (request: IncomingMessage, socket: Duplex) => {
      if (!authorized(request)) socket.destroy();
    });
    server?.once('listening', () => {
      console.log(`PIN do gry dla gości z sieci: ${pin}`);
    });
  };

  return {
    name: 'school-network-access',
    enforce: 'pre',
    configureServer({ middlewares, httpServer }) {
      install(middlewares, httpServer);
    },
    configurePreviewServer({ middlewares, httpServer }) {
      install(middlewares, httpServer);
    },
  };
}
