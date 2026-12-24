import { describe, expect, it } from 'vitest';
import { parseLesson } from '../../src/lesson/lesson-format.ts';
import {
  LONG_PAGE,
  PAGE,
  buildLessonBoard,
  lessonViewport,
  layoutLessonPage,
  numberLineGeometry,
  withAnswers,
} from '../../src/lesson/lesson-layout.ts';
import { normalizeCommand } from '../../src/board/model.ts';
import { drawShape, shapeBounds } from '../../src/board/shapes.ts';
import { layoutText } from '../../src/board/text-layout.ts';
import { visibleBounds } from '../../src/board/viewport.ts';

/** Every character is 10 units wide, whatever the font; heights use the 0.9/0.2 fallbacks. */
function measuring() {
  return {
    font: '',
    save() {},
    restore() {},
    measureText: (text) => ({ width: text.length * 10 }),
  };
}
/** Records the line segments a shape draws. */
function recording() {
  const segments = [];
  let from = null;
  const target = {
    moveTo: (x, y) => (from = { x, y }),
    lineTo: (x, y) => {
      segments.push([from, { x, y }]);
      from = { x, y };
    },
  };
  const ctx = new Proxy(target, {
    get: (t, key) => (key in t ? t[key] : () => {}),
    set: () => true,
  });
  return { ctx, segments };
}
function lessonOf(pages) {
  const result = parseLesson(
    JSON.stringify({ format: 'zoni-lesson', version: 1, title: 'L', pages })
  );
  if (!result.ok) throw new Error(JSON.stringify(result.issues));
  return result.lesson;
}
const pageOf = (...blocks) => lessonOf([{ title: 'Title', blocks }]).pages[0];
const texts = (commands) => commands.filter((c) => c.type === 'text-set').map((c) => c.object);
const lineText = (paragraph) => paragraph.runs.map((r) => r.text).join('');

describe('laying out a lesson page', () => {
  it('stacks the title and blocks top to bottom with a gap, as valid board objects', () => {
    const ctx = measuring();
    const { commands, redoCommands, viewport } = layoutLessonPage(
      ctx,
      pageOf(
        { type: 'text', text: 'First' },
        { type: 'text', text: 'Second', size: 'large', bold: true }
      )
    );
    expect(redoCommands).toEqual([]);
    expect(viewport).toBeNull();
    for (const command of commands) expect(normalizeCommand(command)).not.toBeNull();
    const [title, first, second] = texts(commands);
    expect(title.position).toEqual({ x: PAGE.left, y: PAGE.top });
    expect(title.paragraphs[0].runs[0]).toMatchObject({ fontSize: 48, bold: true });
    const titleBottom = PAGE.top + layoutText(ctx, title).bounds.height;
    expect(first.position.y).toBeCloseTo(titleBottom + PAGE.gap);
    expect(second.position.y).toBeCloseTo(
      first.position.y + layoutText(ctx, first).bounds.height + PAGE.gap
    );
    expect(second.paragraphs[0].runs[0]).toMatchObject({ fontSize: 48, bold: true });
  });
  it('wraps long text within the page column and keeps new lines', () => {
    const ctx = measuring();
    const long = 'word '.repeat(60).trim();
    const [, text] = texts(
      layoutLessonPage(ctx, pageOf({ type: 'text', text: `${long}\n\nEnd` })).commands
    );
    expect(text.paragraphs.length).toBeGreaterThan(3);
    for (const paragraph of text.paragraphs)
      expect(lineText(paragraph).length * 10).toBeLessThanOrEqual(PAGE.width);
    expect(text.paragraphs.map(lineText).join(' ').replace(/\s+/g, ' ')).toBe(`${long} End`);
    // The blank line stays, as an empty paragraph.
    expect(text.paragraphs.at(-2).runs).toEqual([]);
  });
  it('centres and right-aligns text within the column', () => {
    const ctx = measuring();
    const [, centred, right] = texts(
      layoutLessonPage(
        ctx,
        pageOf(
          { type: 'text', text: 'abcd', align: 'center' },
          { type: 'text', text: 'ab', align: 'right' }
        )
      ).commands
    );
    expect(centred.position.x).toBe(PAGE.left + (PAGE.width - 40) / 2);
    expect(right.position.x).toBe(PAGE.left + PAGE.width - 24); // layoutText's minimum width
  });
  it('indents list items after their markers', () => {
    const ctx = measuring();
    const [, dot, item, , , marker, number] = texts([
      ...layoutLessonPage(ctx, pageOf({ type: 'bullets', items: ['one', 'two'] })).commands,
      ...layoutLessonPage(ctx, {
        title: '',
        blocks: [{ type: 'bullets', items: ['x'], numbered: true }],
      }).commands,
    ]);
    expect(lineText(dot.paragraphs[0])).toBe('•');
    expect(dot.position.x).toBe(PAGE.left);
    expect(item.position.x).toBe(PAGE.left + 40);
    expect(item.position.y).toBe(dot.position.y);
    expect(lineText(marker.paragraphs[0])).toBe('1.');
    expect(lineText(number.paragraphs[0])).toBe('x');
    expect(number.position.x).toBe(PAGE.left + 64);
  });
  it('sizes table columns to their text, within limits, with a bold header', () => {
    const ctx = measuring();
    const table = (rows) =>
      layoutLessonPage(ctx, pageOf({ type: 'table', rows })).commands.find(
        (c) => c.type === 'content-set'
      ).object;
    const small = table([
      ['a', 'bb'],
      ['c', 'dd'],
    ]);
    expect(small.columnWidths).toEqual([80, 80]);
    expect(small.rows[0].cells[0][0].runs[0].bold).toBe(true);
    expect(small.rows[1].cells[0][0].runs[0].bold).toBe(false);
    expect(normalizeCommand({ type: 'content-set', object: small })).not.toBeNull();
    // A very long column stops at 480; three of them shrink to fit the page.
    const wide = table([['x'.repeat(100), 'y'.repeat(100), 'z'.repeat(100)]]);
    expect(wide.columnWidths).toEqual([320, 320, 320]);
    expect(table([['x'.repeat(100)]]).columnWidths).toEqual([480]);
  });
  it('places shapes in rows that wrap at the page width, with labels inside', () => {
    const ctx = measuring();
    const { commands } = layoutLessonPage(
      ctx,
      pageOf({
        type: 'shapes',
        items: [
          { shape: 'rectangle', size: 'large', label: 'A', fill: 'solid', color: 'blue' },
          { shape: 'ellipse', size: 'large' },
          { shape: 'arrow', size: 'large', label: 'to' },
        ],
      })
    );
    const shapes = commands.filter((c) => c.type === 'shape-set').map((c) => c.object);
    expect(shapes.map((s) => s.kind)).toEqual(['rectangle', 'ellipse', 'arrow']);
    expect(shapes[0].fill).toEqual({ color: '#2563eb', solid: true });
    // A label on a solid fill picks whichever of white or near-black reads better.
    expect(texts(commands)[1].paragraphs[0].runs[0].inkRaw).toBe('#ffffff');
    expect(shapes[1].start.x).toBe(PAGE.left + 320 + 24);
    // The third does not fit beside them, so it starts a new row.
    expect(shapes[2].start.x).toBe(PAGE.left);
    expect(shapes[2].start.y).toBeGreaterThan(shapes[0].end.y);
    const labels = texts(commands).slice(1);
    expect(lineText(labels[0].paragraphs[0])).toBe('A');
    expect(labels[0].position.y).toBeGreaterThan(shapes[0].start.y);
    expect(labels[0].position.y).toBeLessThan(shapes[0].end.y);
    // A line's label sits above it.
    expect(labels[1].position.y).toBeLessThan(shapes[2].start.y);
    // Labels on paper or light tints are near-black, whatever the outline colour.
    expect(labels[1].paragraphs[0].runs[0].inkRaw).toBe('#111827');
  });
  it('puts number-line labels exactly on the ticks the board draws', () => {
    for (const intervals of [1, 4, 10, 20]) {
      const ctx = measuring();
      const { commands } = layoutLessonPage(
        ctx,
        pageOf({ type: 'numberLine', from: 0, to: intervals, step: 1 })
      );
      const line = commands.find((c) => c.type === 'shape-set').object;
      expect(normalizeCommand({ type: 'shape-set', object: line })).not.toBeNull();
      const { ctx: pen, segments } = recording();
      drawShape(pen, line, (ink) => ink);
      const ticks = segments
        .filter(([a, b]) => Math.abs(a.x - b.x) < 1e-6 && Math.abs(a.y - b.y) > 1)
        .map(([a]) => a.x)
        .sort((a, b) => a - b);
      const labels = texts(commands).slice(1);
      expect(labels.map((label) => lineText(label.paragraphs[0]))).toEqual(
        Array.from({ length: intervals + 1 }, (_, k) => String(k))
      );
      const centres = labels.map((label) => {
        const { bounds } = layoutText(ctx, label);
        return bounds.x + bounds.width / 2;
      });
      expect(ticks).toHaveLength(intervals + 1);
      ticks.forEach((x, k) => expect(centres[k]).toBeCloseTo(x));
      expect(numberLineGeometry(intervals, 0).ticks).toEqual(ticks);
    }
  });
  it('uses given labels and formats decimal steps', () => {
    const ctx = measuring();
    const labelsOf = (block) =>
      texts(layoutLessonPage(ctx, pageOf(block)).commands)
        .slice(1)
        .map((t) => lineText(t.paragraphs[0]));
    expect(labelsOf({ type: 'numberLine', from: 0, to: 1, step: 0.1 })).toEqual([
      '0',
      '0.1',
      '0.2',
      '0.3',
      '0.4',
      '0.5',
      '0.6',
      '0.7',
      '0.8',
      '0.9',
      '1',
    ]);
    expect(
      labelsOf({ type: 'numberLine', from: 0, to: 1, step: 0.5, labels: ['0', '½', '1'] })
    ).toEqual(['0', '½', '1']);
  });
  it('draws axes with their labels and a writing space with its instruction', () => {
    const ctx = measuring();
    const { commands } = layoutLessonPage(
      ctx,
      pageOf(
        { type: 'axes', size: 'small', xLabel: 'time', yLabel: 'height' },
        { type: 'space', label: 'Write here', lines: 2 }
      )
    );
    const [axes, box] = commands.filter((c) => c.type === 'shape-set').map((c) => c.object);
    expect(axes).toMatchObject({ kind: 'axes', step: 32 });
    expect(axes.end.x - axes.start.x).toBe(240);
    expect(box).toMatchObject({ kind: 'rectangle' });
    expect(box.end.x - box.start.x).toBe(PAGE.width);
    expect(box.end.y - box.start.y).toBeCloseTo(112);
    expect(box.start.y).toBeGreaterThan(axes.end.y);
    expect(
      texts(commands)
        .slice(1)
        .map((t) => lineText(t.paragraphs[0]))
    ).toEqual(['height', 'time', 'Write here']);
  });
});

describe('shape labels', () => {
  it('widens an arrow to keep its label on one line, up to the large size', () => {
    const ctx = measuring();
    const arrows = layoutLessonPage(
      ctx,
      pageOf({
        type: 'shapes',
        items: [
          { shape: 'arrow', size: 'small', label: 'evaporation' },
          { shape: 'arrow', size: 'small', label: 'x'.repeat(60) },
          { shape: 'arrow', size: 'small' },
        ],
      })
    )
      .commands.filter((c) => c.type === 'shape-set')
      .map((c) => c.object.end.x - c.object.start.x);
    expect(arrows).toEqual([126, 320, 120]);
  });
});

describe('theme', () => {
  it('uses the dark preset colours for a lesson imported in dark mode', () => {
    const page = pageOf({ type: 'text', text: 'x', color: 'blue' });
    const light = texts(layoutLessonPage(measuring(), page).commands);
    const dark = texts(layoutLessonPage(measuring(), page, true).commands);
    expect(light.map((t) => t.paragraphs[0].runs[0].inkRaw)).toEqual(['#111827', '#2563eb']);
    expect(dark.map((t) => t.paragraphs[0].runs[0].inkRaw)).toEqual(['#e5e7eb', '#60a5fa']);
  });
});

describe('emphasis and fitting', () => {
  it('turns markers into bold, italic and highlighted runs, readable in any theme', () => {
    for (const dark of [false, true]) {
      const [, text] = texts(
        layoutLessonPage(
          measuring(),
          pageOf({ type: 'text', text: 'She ==has lost== her **keys** *now*' }),
          dark
        ).commands
      );
      const runs = text.paragraphs[0].runs;
      expect(runs.map((r) => r.text).join('')).toBe('She has lost her keys now');
      const marked = runs.find((r) => r.text === 'has lost');
      expect(marked).toMatchObject({ highlightRaw: '#fff176', inkRaw: '#111827' });
      expect(runs.find((r) => r.text === 'keys').bold).toBe(true);
      expect(runs.find((r) => r.text === 'now').italic).toBe(true);
      expect(runs[0].inkRaw).toBe(dark ? '#e5e7eb' : '#111827');
    }
  });
  it('measures table columns and arrow labels without the markers', () => {
    const ctx = measuring();
    const { commands } = layoutLessonPage(
      ctx,
      pageOf(
        { type: 'table', rows: [['h'], [`**${'x'.repeat(30)}**`]] },
        { type: 'shapes', items: [{ shape: 'arrow', label: `**${'y'.repeat(14)}**` }] }
      )
    );
    const table = commands.find((c) => c.type === 'content-set').object;
    expect(table.columnWidths).toEqual([300 + 18]);
    expect(table.rows[1].cells[0][0].runs[0]).toMatchObject({ text: 'x'.repeat(30), bold: true });
    const arrow = commands.find((c) => c.type === 'shape-set').object;
    expect(arrow.end.x - arrow.start.x).toBe(200);
  });
  it('measures **bold** table cells in the bold font, so they do not wrap', () => {
    // Bold text is wider here: 12 units a character instead of 10.
    const ctx = {
      font: '',
      save() {},
      restore() {},
      measureText(text) {
        return { width: text.length * (/bold/.test(this.font) ? 12 : 10) };
      },
    };
    const { commands } = layoutLessonPage(
      ctx,
      pageOf({ type: 'table', header: false, rows: [[`a **${'x'.repeat(30)}**`]] })
    );
    const table = commands.find((c) => c.type === 'content-set').object;
    expect(table.columnWidths).toEqual([2 * 10 + 30 * 12 + 18]);
  });
  it('makes a shape tall enough for its label', () => {
    const ctx = measuring();
    const label = 'word '.repeat(18).trim();
    for (const shape of ['rectangle', 'ellipse', 'triangle', 'speechBubble']) {
      const { commands } = layoutLessonPage(
        ctx,
        pageOf({ type: 'shapes', items: [{ shape, label }] })
      );
      const box = commands.find((c) => c.type === 'shape-set').object;
      const [, text] = texts(commands);
      const { bounds } = layoutText(ctx, text);
      expect(box.end.y - box.start.y, shape).toBeGreaterThan(120);
      expect(bounds.y, shape).toBeGreaterThanOrEqual(box.start.y);
      expect(bounds.y + bounds.height, shape).toBeLessThanOrEqual(box.end.y);
      expect(bounds.x, shape).toBeGreaterThanOrEqual(box.start.x);
      expect(bounds.x + bounds.width, shape).toBeLessThanOrEqual(box.end.x);
    }
  });
  it('opens a page fitted to the screen, from its top', () => {
    const size = { width: 1280, height: 720 };
    const short = lessonViewport(300, size);
    expect(short.zoom).toBe(1);
    expect(short.center.x).toBe(PAGE.left + PAGE.width / 2);
    expect(visibleBounds(short, size).y).toBeCloseTo(PAGE.top - 32);
    const tall = lessonViewport(900, size);
    expect(tall.zoom).toBeLessThan(1);
    const seen = visibleBounds(tall, size);
    expect(seen.y).toBeCloseTo(PAGE.top - 32 / tall.zoom);
    expect(seen.y + seen.height).toBeGreaterThanOrEqual(PAGE.top + 900);
    // Never below the board's 50% minimum; a narrow screen starts at the column's left edge.
    expect(lessonViewport(5000, size).zoom).toBe(0.5);
    const phone = lessonViewport(300, { width: 390, height: 800 });
    expect(phone.zoom).toBe(0.5);
    expect(visibleBounds(phone, { width: 390, height: 800 }).x).toBeCloseTo(PAGE.left - 64);
  });
  it('fits each page when it knows the screen size, and warns about long pages', () => {
    const lesson = lessonOf([
      { title: 'Short', blocks: [{ type: 'text', text: 'a' }] },
      { title: 'Long', blocks: Array(4).fill({ type: 'space', lines: 10 }) },
    ]);
    const size = { width: 1280, height: 720 };
    const { board, warnings } = buildLessonBoard(measuring(), lesson, {
      fallbackName: 'Board',
      template: false,
      size,
    });
    expect(board.pages[0].viewport).toEqual(board.viewport);
    expect(board.pages[0].viewport.zoom).toBe(1);
    expect(board.pages[1].viewport.zoom).toBe(0.5);
    expect(warnings).toEqual([
      { path: 'pages[1]', key: 'lessonLongPage', params: { path: 'pages[1]' } },
    ]);
    const { height } = layoutLessonPage(measuring(), lesson.pages[1]);
    expect(height).toBeGreaterThan(LONG_PAGE);
    expect(
      buildLessonBoard(measuring(), lesson, { fallbackName: 'B', template: false }).board.pages[0]
        .viewport
    ).toBeNull();
  });
});

describe('building the lesson board', () => {
  it('makes a valid board with one page per lesson page, optionally a template', () => {
    const lesson = lessonOf([
      { title: 'One', blocks: [{ type: 'text', text: 'a' }] },
      { title: 'Two', blocks: [] },
      { blocks: [{ type: 'space' }] },
    ]);
    const { board, warnings } = buildLessonBoard(measuring(), lesson, {
      fallbackName: 'Board',
      template: true,
    });
    expect(warnings).toEqual([]);
    expect(board).toMatchObject({
      name: 'L',
      version: 2,
      pageIndex: 0,
      template: true,
      revision: 0,
    });
    expect(board.pages).toHaveLength(3);
    expect(new Set(board.pages.map((p) => p.id)).size).toBe(3);
    expect(board.commands).toEqual(board.pages[0].commands);
    expect(board.pages[1].commands).toHaveLength(1);
    const { board: single } = buildLessonBoard(
      measuring(),
      { title: '', pages: [{ title: 'Only', blocks: [] }] },
      { fallbackName: 'Board', template: false }
    );
    expect(single).toMatchObject({ name: 'Board', version: 1 });
    expect(single).not.toHaveProperty('template');
  });
});

describe('laying out the new blocks', () => {
  const shapesOf = (commands) =>
    commands.filter((c) => c.type === 'shape-set').map((c) => c.object);
  const valid = (commands) => {
    for (const command of commands) expect(normalizeCommand(command), command.type).not.toBeNull();
  };
  const centre = (shape) => ({
    x: (shape.start.x + shape.end.x) / 2,
    y: (shape.start.y + shape.end.y) / 2,
  });

  it('adds an answers page, or puts the keys on top of the last page with that title', () => {
    const gaps = { type: 'text', text: 'I {{am}} here.' };
    const lesson = lessonOf([{ title: 'One', blocks: [gaps] }]);
    const pages = withAnswers(lesson);
    expect(pages.map((p) => p.title)).toEqual(['One', 'Answers']);
    expect(pages[1].blocks).toEqual([
      { type: 'bullets', items: ['I **am** here.'], numbered: true },
    ]);
    const merged = withAnswers(
      lessonOf([
        { title: 'One', blocks: [gaps] },
        { title: 'Two', blocks: [gaps] },
        { title: 'Answers', blocks: [{ type: 'text', text: 'Open answers.' }] },
      ])
    );
    expect(merged.map((p) => p.title)).toEqual(['One', 'Two', 'Answers']);
    // With keys from several pages, each group is headed by its page title.
    expect(merged[2].blocks.map((b) => b.text ?? b.items)).toEqual([
      'One',
      ['I **am** here.'],
      'Two',
      ['I **am** here.'],
      'Open answers.',
    ]);
    const { board } = buildLessonBoard(measuring(), lesson, { fallbackName: 'B', template: false });
    expect(board.pages).toHaveLength(2);
    expect(
      withAnswers(lessonOf([{ title: 'A', blocks: [{ type: 'text', text: 'x' }] }]))
    ).toHaveLength(1);
  });

  it('sets the lesson paper as the board background', () => {
    const lesson = lessonOf([{ title: 'A', blocks: [{ type: 'text', text: 'x' }] }]);
    const build = (paper) =>
      buildLessonBoard(measuring(), { ...lesson, paper }, { fallbackName: 'B', template: false })
        .board.background;
    expect(build('grid')).toEqual({ pattern: 'grid', spacing: 'medium', color: 'auto' });
    expect(build('blank').pattern).toBe('blank');
  });

  it('puts dialogue speakers on alternating sides, in their own colours', () => {
    const { commands } = layoutLessonPage(
      measuring(),
      pageOf({
        type: 'dialogue',
        lines: [
          { speaker: 'Ana', text: 'Hi!' },
          { speaker: 'Tom', text: 'Hello, nice to meet you. ' + 'word '.repeat(30) },
          { speaker: 'Ana', text: 'Bye!' },
        ],
      })
    );
    valid(commands);
    const bubbles = shapesOf(commands);
    expect(bubbles.map((b) => b.kind)).toEqual(['speechBubble', 'speechBubble', 'speechBubble']);
    expect(bubbles[0].start.x).toBe(PAGE.left);
    expect(bubbles[1].end.x).toBe(PAGE.left + PAGE.width);
    expect(bubbles[2].start.x).toBe(PAGE.left);
    expect(bubbles[0].inkRaw).toBe(bubbles[2].inkRaw);
    expect(bubbles[0].inkRaw).not.toBe(bubbles[1].inkRaw);
    // Bubbles stack downwards; the long line wraps inside a wide bubble's body.
    expect(bubbles[1].start.y).toBeGreaterThan(bubbles[0].end.y);
    expect(bubbles[2].start.y).toBeGreaterThan(bubbles[1].end.y);
    expect(bubbles[1].end.x - bubbles[1].start.x).toBe(600);
    const ctx = measuring();
    const body = texts(commands).find((t) => lineText(t.paragraphs[0]).startsWith('Hello'));
    const { bounds } = layoutText(ctx, body);
    expect(bounds.x).toBeGreaterThanOrEqual(bubbles[1].start.x);
    expect(bounds.x + bounds.width).toBeLessThanOrEqual(bubbles[1].end.x);
    expect(bounds.y + bounds.height).toBeLessThanOrEqual(
      bubbles[1].start.y + (bubbles[1].end.y - bubbles[1].start.y) * 0.78
    );
  });

  it('marks points and draws jumps between the right ticks of a number line', () => {
    const { commands } = layoutLessonPage(
      measuring(),
      pageOf({
        type: 'numberLine',
        from: 0,
        to: 10,
        points: [{ at: 4, label: 'A' }],
        jumps: [{ from: 2, to: 5, label: '+3' }],
      })
    );
    valid(commands);
    const line = shapesOf(commands).find((s) => s.kind === 'numberLine');
    const { ticks } = numberLineGeometry(10, line.start.y);
    const point = shapesOf(commands).find((s) => s.kind === 'ellipse');
    expect(centre(point)).toEqual({ x: ticks[4], y: line.start.y });
    expect(point.fill.solid).toBe(true);
    const strokes = commands.filter((c) => c.type === 'stroke');
    expect(strokes).toHaveLength(2);
    const arc = strokes[0].points;
    expect(arc[0].x).toBeCloseTo(ticks[2]);
    expect(arc.at(-1).x).toBeCloseTo(ticks[5]);
    expect(Math.min(...arc.map((p) => p.y))).toBeLessThan(line.start.y - 20);
    // The title, the jump and point labels all sit above the line, with room to spare.
    const labels = texts(commands).filter((t) => ['+3', 'A'].includes(lineText(t.paragraphs[0])));
    expect(labels).toHaveLength(2);
    const titleBottom = layoutText(measuring(), texts(commands)[0]).bounds;
    for (const label of labels) {
      expect(label.position.y).toBeLessThan(line.start.y);
      expect(label.position.y).toBeGreaterThanOrEqual(titleBottom.y + titleBottom.height);
    }
  });

  it('numbers axes one grid cell per unit, with points and segments', () => {
    const { commands, height } = layoutLessonPage(
      measuring(),
      pageOf({
        type: 'axes',
        x: [-3, 3],
        y: [-2, 4],
        points: [
          { x: 2, y: 3, label: 'A' },
          { x: -1, y: 0, label: 'B' },
        ],
        segments: [['A', 'B']],
      })
    );
    valid(commands);
    const axes = shapesOf(commands).find((s) => s.kind === 'axes');
    // Square around the origin, 32 per unit, reaching one cell past the farthest value (4).
    expect(axes.end.x - axes.start.x).toBe(2 * 32 * 5);
    expect(axes.end.y - axes.start.y).toBe(2 * 32 * 5);
    expect(axes.step).toBe(32);
    const origin = centre(axes);
    expect(origin.x % 32).toBe(0);
    expect(origin.y % 32).toBe(0);
    const [a, b] = shapesOf(commands).filter((s) => s.kind === 'ellipse');
    expect(centre(a)).toEqual({ x: origin.x + 64, y: origin.y - 96 });
    expect(centre(b)).toEqual({ x: origin.x - 32, y: origin.y });
    const segment = shapesOf(commands).find((s) => s.kind === 'line');
    expect(segment.start).toEqual(centre(a));
    expect(segment.end).toEqual(centre(b));
    // Tick numbers only within each range: -3..3 across, -2..4 up, none at the origin.
    const numbers = texts(commands)
      .map((t) => lineText(t.paragraphs[0]))
      .filter((t) => /^-?\d+$/.test(t));
    expect(numbers.sort()).toEqual(
      ['-3', '-2', '-1', '1', '2', '3', '-2', '-1', '1', '2', '3', '4'].sort()
    );
    expect(height).toBeGreaterThan(2 * 32 * 5);
  });

  it('draws fraction bars at one width, and arrays of grid cells', () => {
    const { commands } = layoutLessonPage(
      measuring(),
      pageOf(
        {
          type: 'parts',
          items: [
            { parts: 2, shaded: 1, label: '1/2' },
            { parts: 4, shaded: 2, label: '2/4' },
          ],
        },
        { type: 'parts', shape: 'grid', items: [{ rows: 2, columns: 3, shaded: 4, label: '4/6' }] }
      )
    );
    valid(commands);
    const cells = shapesOf(commands);
    expect(cells).toHaveLength(2 + 4 + 6);
    const [half, quarters, grid] = [cells.slice(0, 2), cells.slice(2, 6), cells.slice(6)];
    const span = (row) => [row[0].start.x, row.at(-1).end.x];
    expect(span(half)).toEqual(span(quarters));
    expect(half.filter((c) => c.fill)).toHaveLength(1);
    expect(quarters.filter((c) => c.fill)).toHaveLength(2);
    expect(grid.every((c) => c.end.x - c.start.x === 32 && c.end.y - c.start.y === 32)).toBe(true);
    expect(grid.filter((c) => c.fill)).toHaveLength(4);
    expect(grid[0].start.y).toBeGreaterThan(quarters[0].end.y);
  });

  it('letters the lines of an ordering exercise', () => {
    const { commands } = layoutLessonPage(
      measuring(),
      pageOf({ type: 'order', unit: 'lines', items: ['One.', 'Two.'] })
    );
    const markers = texts(commands).map((t) => lineText(t.paragraphs[0]));
    expect(markers).toContain('a.');
    expect(markers).toContain('b.');
  });
});

describe('turned lesson shapes', () => {
  const place = (...items) => {
    const { commands } = layoutLessonPage(measuring(), pageOf({ type: 'shapes', items }));
    return {
      shapes: commands.filter((c) => c.type === 'shape-set').map((c) => c.object),
      label: (text) => texts(commands).find((o) => o.paragraphs.some((p) => lineText(p) === text)),
      commands,
    };
  };
  it('draws a right triangle as a triangle with its point over the left side', () => {
    const { shapes, label, commands } = place({ shape: 'rightTriangle', label: 'A' });
    expect(shapes[0]).toMatchObject({ kind: 'triangle', apex: 0 });
    // The label stays inside, below the sloping side.
    const { x, y } = label('A').position;
    const across = (x - shapes[0].start.x) / (shapes[0].end.x - shapes[0].start.x);
    const down = (y - shapes[0].start.y) / (shapes[0].end.y - shapes[0].start.y);
    expect(down).toBeGreaterThan(across);
    for (const command of commands) expect(normalizeCommand(command)).toEqual(command);
  });
  it('gives turned shapes room side by side, with level labels below them', () => {
    const { shapes, label } = place(
      { shape: 'rectangle', label: 'A', rotation: 45 },
      { shape: 'rightTriangle', label: 'B', rotation: 90 },
      { shape: 'ellipse', rotation: 30 }
    );
    expect(shapes.map((s) => s.rotation)).toEqual([45, 90, 30]);
    const [a, b, c] = shapes.map(shapeBounds);
    expect(a.x).toBeGreaterThanOrEqual(PAGE.left);
    expect(b.x).toBeGreaterThan(a.x + a.width);
    expect(c.x).toBeGreaterThan(b.x + b.width);
    expect(label('A').position.y).toBeGreaterThanOrEqual(a.y + a.height);
    expect(label('B').position.y).toBeGreaterThanOrEqual(b.y + b.height);
  });
});
