import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { promisify } from 'node:util';
import type { Plugin, ResolvedConfig } from 'vite';

const run = promisify(execFile);

function blenderExecutable(): string {
  if (process.env.BLENDER_EXECUTABLE) return process.env.BLENDER_EXECUTABLE;
  const windowsDefault = 'C:/Program Files/Blender Foundation/Blender 4.5/blender.exe';
  return process.platform === 'win32' && existsSync(windowsDefault)
    ? windowsDefault
    : 'blender';
}

async function syncSchoolModel(root: string): Promise<boolean> {
  const source = resolve(root, 'sources/school/School Assets.blend');
  const campus = resolve(root, 'public/assets/school-campus.json');
  const geometry = resolve(root, 'public/assets/school-geometry.bin');
  const glb = resolve(root, 'public/assets/buildings/school-assets.glb');
  if (!existsSync(source)) throw new Error(`Brak modelu szkoły: ${source}`);

  const hash = createHash('sha256').update(readFileSync(source)).digest('hex');
  if (existsSync(campus) && existsSync(geometry) && existsSync(glb)) {
    try {
      const data = JSON.parse(readFileSync(campus, 'utf8'));
      if (data.report?.building?.sha256 === hash) return false;
    } catch {
      // Niekompletny eksport trzeba wygenerować ponownie.
    }
  }

  console.log('Wykryto nowy model szkoły. Eksportuję go do gry…');
  try {
    const { stdout } = await run(
      blenderExecutable(),
      [
        '--factory-startup',
        '--background',
        source,
        '--python-exit-code',
        '1',
        '--python',
        resolve(root, 'tools/export_school_blend.py'),
      ],
      { cwd: root, timeout: 600_000, maxBuffer: 10 * 1024 * 1024, windowsHide: true },
    );
    const lines = stdout.split(/\r?\n/);
    const summary = lines.find((line) => line.startsWith('SCHOOL_EXPORTED'));
    if (summary) console.log(summary);
    // Pokaż obiekty pominięte lub zachowane po nieudanym cięciu, zamiast je ukrywać.
    for (const line of lines)
      if (line.startsWith('SCHOOL_EXPORT_WARNING') || line.startsWith('SCHOOL_EXPORT_SKIP_COUNT'))
        console.warn(line);
  } catch (error) {
    const failure = error as Error & { stdout?: string; stderr?: string };
    const details = [failure.stderr, failure.stdout].filter(Boolean).join('\n').slice(-4000);
    throw new Error(`Nie udało się wyeksportować modelu szkoły: ${details || failure.message}`);
  }
  const exported = JSON.parse(readFileSync(campus, 'utf8'));
  if (exported.report?.building?.sha256 !== hash)
    throw new Error('Eksport szkoły nie odpowiada plikowi źródłowemu.');
  return true;
}

export function schoolModelPlugin(): Plugin {
  let config: ResolvedConfig;
  return {
    name: 'school-model-sync',
    configResolved(resolved) {
      config = resolved;
    },
    async buildStart() {
      if (config.command === 'build') await syncSchoolModel(config.root);
    },
    async configureServer(server) {
      const source = resolve(server.config.root, 'sources/school/School Assets.blend');
      await syncSchoolModel(server.config.root);
      server.watcher.add(source);
      let timer: ReturnType<typeof setTimeout> | undefined;
      let pending = Promise.resolve();
      server.watcher.on('all', (event, changed) => {
        if (changed !== source || (event !== 'add' && event !== 'change')) return;
        if (timer) clearTimeout(timer);
        timer = setTimeout(() => {
          pending = pending
            .then(async () => {
              if (await syncSchoolModel(server.config.root))
                server.ws.send({ type: 'full-reload' });
            })
            .catch((error) => {
              const message = String(error);
              server.config.logger.error(message);
              server.ws.send({ type: 'error', err: { message, stack: message } });
            });
        }, 700);
      });
      server.httpServer?.on('close', () => {
        if (timer) clearTimeout(timer);
      });
    },
  };
}
