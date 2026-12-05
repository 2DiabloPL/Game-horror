import { execFile, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { promisify } from 'node:util';
import type { Plugin, ResolvedConfig } from 'vite';

const run = promisify(execFile);

function readNormalizedText(path: string): string {
  return readFileSync(path, 'utf8').replace(/\r\n/g, '\n');
}

function blenderExecutable(): string {
  if (process.env.BLENDER_EXECUTABLE) return process.env.BLENDER_EXECUTABLE;
  const windowsDefault = 'C:/Program Files/Blender Foundation/Blender 5.2/blender.exe';
  const steam = 'C:/Program Files (x86)/Steam/steamapps/common/Blender/blender.exe';
  if (process.platform === 'win32' && existsSync(steam)) return steam;
  const bundled = resolve('../.blender-5.2/blender-5.2.5-windows-x64/blender.exe');
  if (existsSync(bundled)) return bundled;
  return process.platform === 'win32' && existsSync(windowsDefault)
    ? windowsDefault
    : 'blender';
}

async function syncSchoolModel(root: string): Promise<boolean> {
  const source = resolve(root, 'sources/school/School Assets.blend');
  const campus = resolve(root, 'public/assets/school-campus.json');
  const geometry = resolve(root, 'public/assets/school-geometry.bin');

  if (!existsSync(source)) throw new Error(`Brak modelu szkoły: ${source}`);

  const systems = resolve(root, 'sources/school/gameplay.json');
  const fingerprint = createHash('sha256').update(readFileSync(source));

  fingerprint.update(readNormalizedText(systems));
  fingerprint.update(readNormalizedText(resolve(root, 'tools/school_export.py')));
  const locations = resolve(root, 'dev-notes/locations.json');
  if (existsSync(locations)) fingerprint.update(readNormalizedText(locations));
  const hash = fingerprint.digest('hex');
  if (existsSync(campus) && existsSync(geometry)) {
    try {
      const data = JSON.parse(readFileSync(campus, 'utf8'));
      // The bundled scene can include a temporary step proxy when Blender is absent.
      // A workstation with Blender replaces it with the authored mesh automatically.
      if (data.report?.building?.sha256 === hash) {
        const executable = blenderExecutable();
        const available = existsSync(executable) ||
          spawnSync(process.platform === 'win32' ? 'where' : 'which', [executable], { windowsHide: true }).status === 0;
        if (!data.report?.building?.stepProxy || !available) return false;
      }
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
        resolve(root, 'tools/school_export.py'),
      ],
      { cwd: root, timeout: 600_000, maxBuffer: 10 * 1024 * 1024, windowsHide: true },
    );
    const summary = stdout
      .split(/\r?\n/)
      .find((line) => line.startsWith('SCHOOL_EXPORTED'));
    if (summary) console.log(summary);
  } catch (error) {
    const failure = error as NodeJS.ErrnoException & { stdout?: string; stderr?: string };
    if (failure.code === 'ENOENT')
      throw new Error(
        'Eksport szkoły wymaga Blendera. Zainstaluj go lub ustaw BLENDER_EXECUTABLE na ścieżkę do blender.exe.',
        { cause: error },
      );
    const details = [failure.stderr, failure.stdout]
      .filter(Boolean)
      .join('\n')
      .slice(-4000);
    throw new Error(
      `Nie udało się wyeksportować modelu szkoły: ${details || failure.message}`,
    );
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
      const systems = resolve(server.config.root, 'sources/school/gameplay.json');
      const exporter = resolve(server.config.root, 'tools/school_export.py');
      server.watcher.add([source, systems, exporter]);
      let timer: ReturnType<typeof setTimeout> | undefined;
      let pending = Promise.resolve();
      server.watcher.on('all', (event, changed) => {
        if (
          resolve(changed) !== source &&
          resolve(changed) !== systems &&
          resolve(changed) !== exporter
        )
          return;
        if (!['add', 'change', 'unlink'].includes(event)) return;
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
