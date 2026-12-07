import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * The /ai/ page chatbots read: the text of public/llms.txt in a plain HTML page, without
 * JavaScript, so browsing tools can read it. Regenerate after editing llms.txt:
 * `npm run docs:ai` (a unit test fails while they differ).
 */
export function renderAiPage(instructions) {
  const escaped = instructions.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Zoni Board: lesson instructions for AI assistants</title>
<meta name="description" content="How an AI assistant writes a lesson that teachers import into Zoni Board.">
<link rel="alternate" type="text/plain" href="/llms.txt">
<style>
body { margin: 0 auto; max-width: 860px; padding: 24px 16px; font: 16px/1.5 system-ui, sans-serif; color: #111827; background: #ffffff; }
pre { white-space: pre-wrap; overflow-wrap: anywhere; font: 14px/1.5 ui-monospace, monospace; }
@media (prefers-color-scheme: dark) { body { color: #e5e7eb; background: #141414; } }
</style>
</head>
<body>
<main>
<pre>${escaped}</pre>
</main>
</body>
</html>
`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = resolve(fileURLToPath(import.meta.url), '../..');
  const text = readFileSync(resolve(root, 'public/llms.txt'), 'utf8');
  writeFileSync(resolve(root, 'public/ai/index.html'), renderAiPage(text));
}
