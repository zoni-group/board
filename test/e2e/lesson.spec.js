import { readFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';
import { boardAction } from '../helpers/board-menu.js';

// The first example lesson from the instructions chatbots read.
const instructions = readFileSync(new URL('../../public/llms.txt', import.meta.url), 'utf8');
const examples = [...instructions.matchAll(/```json\n([\s\S]*?)```/g)].map((match) => match[1]);
const example = examples[0];
const answer = `Here is your lesson:\n\n\`\`\`json\n${example}\`\`\`\n`;

async function current(page) {
  return page.evaluate(async () => (await import('/test/helpers/board-browser.js')).activeBoard());
}
async function library(page) {
  return page.evaluate(async () => (await import('/src/board/storage.ts')).getBoardLibrary());
}
async function openImport(page) {
  await boardAction(page, 'importLesson');
  const panel = page.locator('.lesson-import-panel');
  await expect(panel).toBeVisible();
  return panel;
}

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#boards')).toBeEnabled();
});

test('imports a pasted chatbot answer as a laid-out lesson template', async ({ page }) => {
  const before = (await library(page)).boards.length;
  const panel = await openImport(page);
  const field = panel.getByRole('textbox', { name: 'Lesson from your chatbot' });
  await expect(field).toBeFocused();
  await expect(field).toHaveAttribute('placeholder', 'Paste the chatbot’s answer here');
  await expect(panel.getByRole('checkbox', { name: 'Save as template' })).toBeChecked();
  await field.fill(answer);
  await panel.getByRole('button', { name: 'Import', exact: true }).click();
  await expect(panel).toHaveCount(0);
  await expect(page.locator('#status')).toHaveText(
    'Lesson imported: Fractions: halves and quarters'
  );
  await expect(page.locator('#boardName')).toHaveText('Fractions: halves and quarters');
  await expect(page.locator('#boardTemplateBadge')).toBeVisible();
  // Its practice has gaps, so the board adds an answers page.
  const pages = JSON.parse(example).pages.length + 1;
  await expect(page.locator('#pageMenuButton')).toHaveText(`1 / ${pages}`);
  const board = await current(page);
  expect(board.template).toBe(true);
  expect(board.pages).toHaveLength(pages);
  const kinds = board.pages.flatMap((p) => p.commands.map((command) => command.type));
  expect(kinds).toContain('text-set');
  expect(kinds).toContain('shape-set');
  expect(board.pages.some((p) => p.commands.some((c) => c.object?.kind === 'table'))).toBe(true);
  expect((await library(page)).boards).toHaveLength(before + 1);
  // The page is drawn: the title's ink shows near the top left.
  const inked = await page.locator('#pad').evaluate((canvas) => {
    const data = canvas
      .getContext('2d')
      .getImageData(0, 0, Math.min(canvas.width, 600), Math.min(canvas.height, 200)).data;
    let dark = 0;
    for (let i = 0; i < data.length; i += 4) if (data[i] < 100 && data[i + 3] > 0) dark++;
    return dark;
  });
  const text = await page.locator('#textLayer').evaluate((canvas) => {
    const data = canvas.getContext('2d').getImageData(0, 0, 600, 200).data;
    let dark = 0;
    for (let i = 3; i < data.length; i += 4) if (data[i] > 0) dark++;
    return dark;
  });
  expect(inked + text).toBeGreaterThan(100);
});

test('lists problems for the chatbot and keeps the panel open', async ({
  page,
  context,
  browserName,
}) => {
  const before = (await library(page)).boards.length;
  const panel = await openImport(page);
  await panel.getByRole('textbox').fill(
    JSON.stringify({
      format: 'zoni-lesson',
      version: 1,
      title: 'Broken',
      pages: [{ blocks: [{ type: 'text' }, { type: 'numberLine', from: 3, to: 1 }] }],
    })
  );
  await panel.getByRole('button', { name: 'Import', exact: true }).click();
  const problems = panel.locator('.lesson-import-problems');
  await expect(problems).toBeVisible();
  await expect(problems.locator('li')).toHaveText([
    'pages[0].blocks[0].text: missing',
    'pages[0].blocks[1].to: must be greater than "from"',
  ]);
  expect((await library(page)).boards).toHaveLength(before);
  if (browserName === 'chromium') {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await problems.getByRole('button', { name: 'Copy problems' }).click();
    await expect(problems.getByRole('button', { name: 'Copied' })).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
      [
        'Please fix these problems in the lesson and send the whole lesson again:',
        '- pages[0].blocks[0].text: missing',
        '- pages[0].blocks[1].to: must be greater than "from"',
      ].join('\n')
    );
    await panel.getByRole('button', { name: 'Copy prompt' }).click();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
      'Read https://board.zoni.edu/ai and create a lesson about: '
    );
    const copyInstructions = panel.getByRole('button', { name: 'Copy instructions' });
    await copyInstructions.click();
    await expect(panel.locator('[data-i18n="copyInstructions"]')).toHaveText('Copied');
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(instructions);
  }
  // Not JSON at all.
  await panel.getByRole('textbox').fill('Sorry, I cannot make that lesson.');
  await panel.getByRole('button', { name: 'Import', exact: true }).click();
  await expect(problems.locator('li')).toHaveCount(1);
  await expect(problems.locator('li')).toContainText('This is not a lesson');
  await page.keyboard.press('Escape');
  await expect(panel).toHaveCount(0);
});

test('reads a lesson file and can import it as an ordinary board', async ({ page }) => {
  const panel = await openImport(page);
  const chooser = page.waitForEvent('filechooser');
  await panel.getByRole('button', { name: 'Choose file…' }).click();
  await (
    await chooser
  ).setFiles({ name: 'lesson.json', mimeType: 'application/json', buffer: Buffer.from(example) });
  await expect(panel.getByRole('textbox')).toHaveValue(example);
  await panel.getByRole('checkbox', { name: 'Save as template' }).uncheck();
  await panel.getByRole('button', { name: 'Import', exact: true }).click();
  await expect(panel).toHaveCount(0);
  await expect(page.locator('#boardName')).toHaveText('Fractions: halves and quarters');
  await expect(page.locator('#boardTemplateBadge')).toBeHidden();
  expect((await current(page)).template).toBeUndefined();
});

test('translates the lesson import', async ({ page }) => {
  await page.evaluate(() => localStorage.setItem('vatio_board_lang', 'es'));
  await page.reload();
  await expect(page.locator('#boards')).toBeEnabled();
  await page.locator('#boards').click();
  await expect(page.locator('#importLesson')).toHaveText('Importar lección…');
  await page.locator('#importLesson').click();
  const panel = page.locator('.lesson-import-panel');
  await expect(panel.getByRole('heading')).toHaveText('Importar una lección');
  await expect(panel.getByRole('textbox')).toHaveAttribute(
    'placeholder',
    'Pega aquí la respuesta del chatbot'
  );
  await panel.getByRole('textbox').fill('{"format":"zoni-lesson","version":1,"pages":[]}');
  await panel.getByRole('button', { name: 'Importar', exact: true }).click();
  await expect(panel.locator('.lesson-import-problems li')).toHaveText([
    'title: falta',
    'pages: vacío',
  ]);
});

test('asks before importing a lesson with skipped parts, and again after an edit', async ({
  page,
}) => {
  const before = (await library(page)).boards.length;
  const panel = await openImport(page);
  const field = panel.getByRole('textbox');
  const lessonWith = (title) =>
    JSON.stringify({
      format: 'zoni-lesson',
      version: 1,
      title,
      pages: [
        {
          title: 'One',
          blocks: [
            { type: 'video', url: 'x' },
            { type: 'text', text: 'Hi' },
          ],
        },
      ],
    });
  await field.fill(lessonWith('Skipped parts'));
  await panel.getByRole('button', { name: 'Import', exact: true }).click();
  const notices = panel.locator('.lesson-import-problems');
  await expect(notices).toContainText('Some parts need attention');
  await expect(notices.locator('li')).toHaveText([
    'pages[0].blocks[0]: "video" is not supported, skipped',
  ]);
  expect((await library(page)).boards).toHaveLength(before);
  // Editing the text asks again.
  await field.fill(lessonWith('Skipped parts, edited'));
  await expect(notices).toBeHidden();
  await expect(panel.getByRole('button', { name: 'Import', exact: true })).toBeVisible();
  await panel.getByRole('button', { name: 'Import', exact: true }).click();
  await panel.getByRole('button', { name: 'Import anyway', exact: true }).click();
  await expect(panel).toHaveCount(0);
  await expect(page.locator('#boardName')).toHaveText('Skipped parts, edited');
  expect((await library(page)).boards).toHaveLength(before + 1);
});

test('opens each lesson page fitted to the screen', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Phones show the column at the minimum zoom');
  await page.setViewportSize({ width: 1280, height: 720 });
  const panel = await openImport(page);
  await panel.getByRole('textbox').fill(
    JSON.stringify({
      format: 'zoni-lesson',
      version: 1,
      title: 'Fitted',
      pages: [
        {
          title: 'Tall page',
          blocks: [
            { type: 'space', lines: 6 },
            { type: 'space', lines: 4 },
          ],
        },
        { title: 'Short page', blocks: [{ type: 'text', text: 'Hello' }] },
      ],
    })
  );
  await panel.getByRole('button', { name: 'Import', exact: true }).click();
  await expect(panel).toHaveCount(0);
  const zoom = Number((await page.locator('#zoomReset').textContent()).replace('%', ''));
  expect(zoom).toBeLessThan(100);
  expect(zoom).toBeGreaterThanOrEqual(50);
  await page.locator('#nextPage').click();
  await expect(page.locator('#zoomReset')).toHaveText('100%');
});

test('lays out maths on grid paper with numbered axes and a generated answers page', async ({
  page,
}) => {
  const panel = await openImport(page);
  await panel.getByRole('textbox').fill(examples[2]);
  await panel.getByRole('button', { name: 'Import', exact: true }).click();
  await expect(panel).toHaveCount(0);
  const board = await current(page);
  expect(board.background.pattern).toBe('grid');
  const lesson = JSON.parse(examples[2]);
  expect(board.pages).toHaveLength(lesson.pages.length + 1);
  const objects = (p) => p.commands.map((c) => c.object).filter(Boolean);
  const first = objects(board.pages[0]);
  expect(first.filter((o) => o.kind === 'axes')).toHaveLength(1);
  // Three plotted points and the three sides of the triangle between them.
  expect(first.filter((o) => o.kind === 'ellipse' && o.fill?.solid)).toHaveLength(3);
  expect(first.filter((o) => o.kind === 'line')).toHaveLength(3);
  // The practice page shows blanks; the last page has the answers.
  const words = (p) =>
    objects(p)
      .flatMap((o) => o.paragraphs ?? [])
      .map((paragraph) => paragraph.runs.map((run) => run.text).join(''));
  expect(words(board.pages[1]).join(' ')).toContain('The shape ABC is a ');
  expect(words(board.pages[1]).join(' ')).not.toContain('triangle');
  expect(words(board.pages.at(-1))).toContain('Answers');
  expect(words(board.pages.at(-1)).join(' ')).toContain('The shape ABC is a triangle.');
});

test('lays out a dialogue and a matching exercise for language lessons', async ({ page }) => {
  const panel = await openImport(page);
  await panel.getByRole('textbox').fill(examples[1]);
  await panel.getByRole('button', { name: 'Import', exact: true }).click();
  await expect(panel).toHaveCount(0);
  const board = await current(page);
  expect(board.background.pattern).toBe('blank');
  const objects = (p) => p.commands.map((c) => c.object).filter(Boolean);
  const bubbles = objects(board.pages[1]).filter((o) => o.kind === 'speechBubble');
  expect(bubbles).toHaveLength(4);
  // Ana on the left, Ben on the right.
  expect(bubbles[0].start.x).toBeLessThan(bubbles[1].start.x);
  const table = objects(board.pages[2]).find((o) => o.kind === 'table');
  expect(table.rows).toHaveLength(4);
  expect(table.columnWidths).toHaveLength(3);
});
