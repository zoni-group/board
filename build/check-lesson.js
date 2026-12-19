import { readFileSync } from 'node:fs';
import { createServer } from 'vite';

/**
 * Checks a zoni-lesson file the way Import lesson… does, for coding agents and scripts:
 *   npm run check:lesson -- lesson.json     (or - to read standard input)
 * Exit code 0: ready to import; 1: it would be refused; 2: it imports, with notes to fix.
 * The app's own TypeScript is loaded through Vite, so the checks are exactly the app's.
 */
const [file] = process.argv.slice(2);
if (!file) {
  console.error('Usage: npm run check:lesson -- <lesson.json | ->');
  process.exit(1);
}
const input = readFileSync(file === '-' ? 0 : file, 'utf8');

// The app's i18n module reads the browser language when it loads.
globalThis.window ??= {};
const server = await createServer({
  appType: 'custom',
  logLevel: 'error',
  server: { middlewareMode: true, hmr: false, ws: false },
  optimizeDeps: { noDiscovery: true, include: [] },
});
try {
  const { checkLesson } = await server.ssrLoadModule('/src/lesson/lesson-check.ts');
  const { translate } = await server.ssrLoadModule('/src/i18n.ts');
  const { code, report } = checkLesson(input, (issue) => translate('en', issue.key, issue.params));
  console.log(report.join('\n'));
  process.exitCode = code;
} finally {
  await server.close();
}
