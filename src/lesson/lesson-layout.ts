/**
 * Places a parsed lesson on board pages. Chatbots describe content only; every position and
 * size is decided here, the same way each time, from the board's own fonts and presets.
 * Needs a canvas context only to measure text, so tests can pass a mock one.
 */
import type {
  AtomicCommand,
  ShapeObject,
  TableObject,
  TextObject,
  TextParagraph,
  TextRun,
} from '../board/model.ts';
import { TABLE_PADDING, layoutTable, wrapParagraphs } from '../board/content.ts';
import { layoutText, textFont } from '../board/text-layout.ts';
import { COLOR_PRESETS } from '../board/presets.ts';
import { contrastRatio } from '../board/color.ts';
import { emptyBoard, normalizeBoardDocument } from '../board/storage.ts';
import type { BoardDocument, BoardPage } from '../board/storage.ts';
import { fitViewport } from '../board/viewport.ts';
import type { BoardSize, BoardViewport } from '../board/viewport.ts';
import { parseInline, plainText } from './lesson-format.ts';
import type {
  ColorName,
  Lesson,
  LessonBlock,
  LessonIssue,
  LessonPage,
  LessonSize,
} from './lesson-format.ts';

/** The column every page is laid out in, in board units (CSS px at 100% zoom). */
export const PAGE = { left: 40, top: 40, width: 960, gap: 32 } as const;
export const TEXT_SIZE = { title: 48, small: 24, normal: 32, large: 48, detail: 24 } as const;
const STROKE = 4;
const SHAPE_WIDTH: Record<LessonSize, number> = { small: 120, medium: 200, large: 320 };
const AXES_SIZE: Record<LessonSize, number> = { small: 240, medium: 320, large: 480 };
const SPACE_LINE = 56;
/** `==highlight==`: the editor's first highlight colour, with ink that reads on it in any theme. */
const HIGHLIGHT = { highlightRaw: '#fff176', inkRaw: '#111827' } as const;
/** Taller than about two 16:9 screens at the column width: worth splitting. */
export const LONG_PAGE = 1080;

/**
 * Text keeps the colour it is stored with (the board adjusts only lines and shapes to the
 * paper), so a lesson takes the preset variant for the theme it is imported in, like text
 * typed there. Set for the duration of one synchronous `layoutLessonPage`.
 */
let darkTheme = false;
export function ink(name: ColorName): string {
  const preset = COLOR_PRESETS.find((p) => p.id === name) ?? COLOR_PRESETS[0];
  return darkTheme ? preset.dark : preset.light;
}
/** Near-black or white, whichever reads better on a solid fill. */
function labelOn(fill: string): string {
  return contrastRatio('#ffffff', fill) >= contrastRatio('#111827', fill) ? '#ffffff' : '#111827';
}

interface Placed {
  height: number;
}

type LaidOutPage = Omit<BoardPage, 'id'> & { height: number };
/**
 * Lays out one page; the commands are ordinary board objects, drawn in the board's layers.
 * `height` is how far the content reaches below the page top.
 */
export function layoutLessonPage(
  ctx: CanvasRenderingContext2D,
  page: LessonPage,
  dark = false
): LaidOutPage {
  darkTheme = dark;
  try {
    return layoutPage(ctx, page);
  } finally {
    darkTheme = false;
  }
}
function layoutPage(ctx: CanvasRenderingContext2D, page: LessonPage): LaidOutPage {
  const commands: AtomicCommand[] = [];
  let y = PAGE.top;
  const push = (placed: Placed) => {
    y += placed.height + PAGE.gap;
  };
  if (page.title)
    push(
      addText(ctx, commands, page.title, PAGE.left, y, PAGE.width, {
        size: TEXT_SIZE.title,
        bold: true,
      })
    );
  for (const block of page.blocks) push(layoutBlock(ctx, commands, block, y));
  return {
    commands,
    redoCommands: [],
    viewport: null,
    height: Math.max(0, y - PAGE.gap - PAGE.top),
  };
}

/**
 * How a page opens: the whole column fits the screen if it can (never above 100%, never
 * below the board's 50% minimum), its top just below the toolbar. A column wider than the
 * screen at that zoom starts at its left edge.
 */
export function lessonViewport(height: number, size: BoardSize): BoardViewport {
  const bounds = { x: PAGE.left, y: PAGE.top, width: PAGE.width, height: Math.max(1, height) };
  const { zoom } = fitViewport(bounds, size);
  const margin = 32 / zoom;
  const x =
    PAGE.width * zoom + 64 <= size.width
      ? PAGE.left + PAGE.width / 2
      : PAGE.left - margin + size.width / 2 / zoom;
  return { center: { x, y: PAGE.top - margin + size.height / 2 / zoom }, zoom };
}

function layoutBlock(
  ctx: CanvasRenderingContext2D,
  commands: AtomicCommand[],
  block: LessonBlock,
  y: number
): Placed {
  switch (block.type) {
    case 'text':
      return addText(ctx, commands, block.text, PAGE.left, y, PAGE.width, {
        size: TEXT_SIZE[block.size],
        bold: block.bold,
        align: block.align,
        color: block.color,
      });
    case 'bullets':
      return layoutBullets(ctx, commands, block, y);
    case 'table':
      return layoutTableBlock(ctx, commands, block, y);
    case 'shapes':
      return layoutShapes(ctx, commands, block, y);
    case 'numberLine':
      return layoutNumberLine(ctx, commands, block, y);
    case 'axes':
      return layoutAxes(ctx, commands, block, y);
    case 'space':
      return layoutSpace(ctx, commands, block, y);
  }
}

interface TextStyle {
  size: number;
  bold?: boolean;
  align?: TextParagraph['align'];
  color?: ColorName;
  /** A hex colour, in place of a preset name. */
  inkRaw?: string;
}
/** A text object wrapped to `width`; `align` places it within that width. */
function makeText(
  ctx: CanvasRenderingContext2D,
  content: string,
  x: number,
  y: number,
  width: number,
  style: TextStyle
): { object: TextObject; width: number; height: number } | null {
  if (!content.trim()) return null;
  const align = style.align ?? 'left';
  const paragraphs = wrapParagraphs(
    ctx,
    content.split('\n').map((line) => ({
      align,
      runs: line.trim() ? inlineRuns(line, style) : [],
    })),
    width
  ).map((paragraph): TextParagraph => {
    // Text objects keep one line per paragraph: blank lines stay empty at the same size,
    // and the spaces a wrap leaves at the end of a line are dropped.
    const runs = paragraph.runs.filter((r) => r.text.length);
    if (!runs.some((r) => r.text.trim())) return { align, runs: [] };
    const last = runs.at(-1)!;
    runs[runs.length - 1] = { ...last, text: last.text.replace(/\s+$/u, '') };
    return { align, runs: runs.map((r) => ({ ...r, fontSize: style.size })) };
  });
  const object: TextObject = { id: crypto.randomUUID(), position: { x, y }, paragraphs };
  const { bounds } = layoutText(ctx, object);
  if (align !== 'left')
    object.position = {
      x: x + (width - bounds.width) * (align === 'center' ? 0.5 : 1),
      y,
    };
  return { object, width: bounds.width, height: bounds.height };
}
/** A line's text runs, with its `**bold**`, `*italic*` and `==highlight==` parts. */
function inlineRuns(line: string, style: TextStyle): TextRun[] {
  return parseInline(line).map((span) => ({
    text: span.text,
    fontSize: style.size,
    inkRaw: style.inkRaw ?? ink(style.color ?? 'graphite'),
    bold: Boolean(style.bold) || span.bold,
    italic: span.italic,
    ...(span.highlight ? HIGHLIGHT : {}),
  }));
}
function addText(
  ctx: CanvasRenderingContext2D,
  commands: AtomicCommand[],
  content: string,
  x: number,
  y: number,
  width: number,
  style: TextStyle
): Placed {
  const text = makeText(ctx, content, x, y, width, style);
  if (!text) return { height: 0 };
  commands.push({ type: 'text-set', object: text.object });
  return { height: text.height };
}

function layoutBullets(
  ctx: CanvasRenderingContext2D,
  commands: AtomicCommand[],
  block: Extract<LessonBlock, { type: 'bullets' }>,
  top: number
): Placed {
  // Room for the widest marker: "•", or "30." in a numbered list.
  const indent = block.numbered ? 64 : 40;
  let y = top;
  block.items.forEach((item, index) => {
    const style = { size: TEXT_SIZE.normal };
    const marker = addText(
      ctx,
      commands,
      block.numbered ? `${index + 1}.` : '•',
      PAGE.left,
      y,
      indent,
      style
    );
    const body = addText(ctx, commands, item, PAGE.left + indent, y, PAGE.width - indent, style);
    y += Math.max(marker.height, body.height) + (index < block.items.length - 1 ? 8 : 0);
  });
  return { height: y - top };
}

function layoutTableBlock(
  ctx: CanvasRenderingContext2D,
  commands: AtomicCommand[],
  block: Extract<LessonBlock, { type: 'table' }>,
  y: number
): Placed {
  const size = TEXT_SIZE.detail,
    inkRaw = ink('graphite');
  const bold = (row: number) => block.header && row === 0;
  const columns = block.rows[0]?.length ?? 0;
  if (!columns) return { height: 0 };
  // Each column fits its widest line, within limits; a table wider than the page shrinks evenly.
  ctx.save();
  let widths = Array.from({ length: columns }, (_, column) => {
    let widest = 0;
    block.rows.forEach((row, r) => {
      // Measure each span in its own font: **bold** words are wider than plain ones.
      for (const line of row[column].split('\n')) {
        let width = 0;
        for (const span of parseInline(line, { bold: bold(r), italic: false, highlight: false })) {
          ctx.font = textFont({ ...span, fontSize: size, inkRaw });
          width += ctx.measureText(span.text).width;
        }
        widest = Math.max(widest, width);
      }
    });
    return Math.min(480, Math.max(80, Math.ceil(widest) + TABLE_PADDING * 2 + 2));
  });
  ctx.restore();
  const total = widths.reduce((sum, width) => sum + width, 0);
  if (total > PAGE.width)
    widths = widths.map((width) => Math.max(60, Math.floor((width * PAGE.width) / total)));
  const table: TableObject = {
    kind: 'table',
    id: crypto.randomUUID(),
    position: { x: PAGE.left, y },
    columnWidths: widths,
    borderRaw: inkRaw,
    rows: block.rows.map((row, r) => ({
      minHeight: 44,
      cells: row.map((cell) =>
        cell.split('\n').map(
          (line): TextParagraph => ({
            align: 'left',
            runs: line.trim() ? inlineRuns(line, { size, bold: bold(r) }) : [],
          })
        )
      ),
    })),
  };
  commands.push({ type: 'content-set', object: table });
  return { height: layoutTable(ctx, table).bounds.height };
}

function layoutShapes(
  ctx: CanvasRenderingContext2D,
  commands: AtomicCommand[],
  block: Extract<LessonBlock, { type: 'shapes' }>,
  top: number
): Placed {
  const gap = 24;
  type Item = (typeof block.items)[number] & { width: number; height: number };
  const items: Item[] = block.items.map((item) => {
    let width = SHAPE_WIDTH[item.size];
    // A line or arrow grows (up to the large size) to keep its label on one line.
    if ((item.shape === 'line' || item.shape === 'arrow') && item.label) {
      ctx.save();
      ctx.font = textFont({
        text: '',
        fontSize: TEXT_SIZE.detail,
        inkRaw: '#000000',
        bold: false,
        italic: false,
      });
      const label = plainText(item.label);
      const widest = Math.max(...label.split(/\s+/u).map((w) => ctx.measureText(w).width));
      const whole = ctx.measureText(label).width;
      ctx.restore();
      width = Math.max(width, Math.min(SHAPE_WIDTH.large, Math.ceil(Math.max(whole, widest)) + 16));
    }
    if (item.shape === 'line' || item.shape === 'arrow') return { ...item, width, height: 48 };
    // A box grows taller until its label fits inside the part of it that can hold text.
    const room = labelRoom(item.shape, width);
    const label = makeText(ctx, item.label, 0, 0, room.width, labelStyle(item));
    const base = Math.round(width * (item.shape === 'triangle' ? 0.8 : 0.6));
    const height = label ? Math.max(base, Math.ceil((label.height + 16) / room.share)) : base;
    return { ...item, width, height };
  });
  // Rows left to right, wrapping at the page width; items are centred in their row's height.
  const rows: Item[][] = [];
  let used = 0;
  for (const item of items) {
    if (!rows.length || used + item.width > PAGE.width) {
      rows.push([]);
      used = 0;
    }
    rows.at(-1)!.push(item);
    used += item.width + gap;
  }
  let y = top;
  for (const row of rows) {
    const rowHeight = Math.max(...row.map((item) => item.height));
    let x = PAGE.left;
    for (const item of row) {
      const itemTop = y + (rowHeight - item.height) / 2;
      const inkRaw = ink(item.color);
      if (item.shape === 'line' || item.shape === 'arrow') {
        const lineY = itemTop + item.height - STROKE * 3;
        commands.push({
          type: 'shape-set',
          object: {
            id: crypto.randomUUID(),
            kind: item.shape,
            start: { x, y: lineY },
            end: { x: x + item.width, y: lineY },
            size: STROKE,
            inkRaw,
          },
        });
        // The label sits above the line.
        const label = makeText(ctx, item.label, x, itemTop, item.width, {
          size: TEXT_SIZE.detail,
          align: 'center',
        });
        if (label) {
          label.object.position.y = lineY - STROKE * 3 - label.height;
          commands.push({ type: 'text-set', object: label.object });
        }
      } else {
        const shape: ShapeObject = {
          id: crypto.randomUUID(),
          kind: item.shape,
          start: { x, y: itemTop },
          end: { x: x + item.width, y: itemTop + item.height },
          size: STROKE,
          inkRaw,
          ...(item.fill === 'none'
            ? {}
            : { fill: item.fill === 'solid' ? { color: inkRaw, solid: true } : { color: inkRaw } }),
        };
        commands.push({ type: 'shape-set', object: shape });
        // The label is centred inside the shape's body.
        const room = labelRoom(item.shape, item.width);
        const label = makeText(
          ctx,
          item.label,
          x + (item.width - room.width) / 2,
          itemTop,
          room.width,
          labelStyle(item)
        );
        if (label) {
          // A triangle's centre of mass sits lower; a speech bubble's body is its top 78%.
          const middle =
            itemTop +
            item.height *
              (item.shape === 'triangle' ? 0.62 : item.shape === 'speechBubble' ? 0.39 : 0.5);
          label.object.position.y = middle - label.height / 2;
          commands.push({ type: 'text-set', object: label.object });
        }
      }
      x += item.width + gap;
    }
    y += rowHeight + gap / 2;
  }
  return { height: y - gap / 2 - top };
}

/**
 * The part of a box shape that can hold its label: its width, and the share of the shape's
 * height it covers (a speech bubble's body is its top 78%; an ellipse or triangle narrows).
 */
function labelRoom(shape: string, width: number): { width: number; share: number } {
  if (shape === 'ellipse') return { width: width * 0.72, share: 0.72 };
  if (shape === 'triangle') return { width: width * 0.5, share: 0.45 };
  return { width: width - 24, share: shape === 'speechBubble' ? 0.78 : 1 };
}
function labelStyle(item: { color: ColorName; fill: string }): TextStyle {
  return {
    size: TEXT_SIZE.detail,
    align: 'center',
    // Near-black reads on paper and light tints alike; a solid fill picks its own.
    ...(item.fill === 'solid' ? { inkRaw: labelOn(ink(item.color)) } : {}),
  };
}

/** A number in a label: at most six decimals, without trailing zeros. */
export function formatNumber(value: number): string {
  return String(Number(value.toFixed(6)));
}

/**
 * The number line extends one tick spacing past both ends, so its own grid ticks
 * (`shapes.ts` gridTicks: ticks from one step in, clear of the arrowheads) fall exactly on
 * `from`, `from + step`, … `to`.
 */
export function numberLineGeometry(intervals: number, y: number) {
  const spacing = Math.min(80, Math.floor(PAGE.width / (intervals + 2)));
  const first = PAGE.left + spacing;
  return {
    spacing,
    start: { x: first - spacing, y },
    end: { x: first + (intervals + 1) * spacing, y },
    ticks: Array.from({ length: intervals + 1 }, (_, k) => first + k * spacing),
  };
}
function layoutNumberLine(
  ctx: CanvasRenderingContext2D,
  commands: AtomicCommand[],
  block: Extract<LessonBlock, { type: 'numberLine' }>,
  top: number
): Placed {
  const intervals = Math.round((block.to - block.from) / block.step);
  const lineY = top + 16;
  const geometry = numberLineGeometry(intervals, lineY);
  commands.push({
    type: 'shape-set',
    object: {
      id: crypto.randomUUID(),
      kind: 'numberLine',
      start: geometry.start,
      end: geometry.end,
      size: STROKE,
      inkRaw: ink('graphite'),
      step: geometry.spacing,
    },
  });
  let labelHeight = 0;
  geometry.ticks.forEach((x, k) => {
    const content = block.labels?.[k] ?? formatNumber(block.from + k * block.step);
    const label = makeText(ctx, content, x - geometry.spacing / 2, lineY + 18, geometry.spacing, {
      size: TEXT_SIZE.detail,
      align: 'center',
    });
    if (!label) return;
    commands.push({ type: 'text-set', object: label.object });
    labelHeight = Math.max(labelHeight, label.height);
  });
  return { height: 34 + labelHeight };
}

function layoutAxes(
  ctx: CanvasRenderingContext2D,
  commands: AtomicCommand[],
  block: Extract<LessonBlock, { type: 'axes' }>,
  top: number
): Placed {
  const side = AXES_SIZE[block.size],
    style = { size: TEXT_SIZE.detail };
  // Room above for the y label, then the box; the x label sits right of the arrowhead.
  const yLabel = makeText(ctx, block.yLabel, PAGE.left, top, PAGE.width, style);
  const boxTop = top + (yLabel ? yLabel.height + 12 : 0);
  commands.push({
    type: 'shape-set',
    object: {
      id: crypto.randomUUID(),
      kind: 'axes',
      start: { x: PAGE.left, y: boxTop },
      end: { x: PAGE.left + side, y: boxTop + side },
      size: STROKE,
      inkRaw: ink('graphite'),
      step: 32,
    },
  });
  if (yLabel) {
    yLabel.object.position.x = PAGE.left + side / 2 - yLabel.width / 2;
    commands.push({ type: 'text-set', object: yLabel.object });
  }
  const xLabel = makeText(
    ctx,
    block.xLabel,
    PAGE.left + side + 16,
    boxTop,
    PAGE.width - side - 16,
    style
  );
  if (xLabel) {
    xLabel.object.position.y = boxTop + side / 2 - xLabel.height / 2;
    commands.push({ type: 'text-set', object: xLabel.object });
  }
  return { height: boxTop + side - top };
}

function layoutSpace(
  ctx: CanvasRenderingContext2D,
  commands: AtomicCommand[],
  block: Extract<LessonBlock, { type: 'space' }>,
  top: number
): Placed {
  const label = addText(ctx, commands, block.label, PAGE.left, top, PAGE.width, {
    size: TEXT_SIZE.detail,
    color: 'slate',
  });
  const boxTop = top + (label.height ? label.height + 8 : 0),
    height = block.lines * SPACE_LINE;
  commands.push({
    type: 'shape-set',
    object: {
      id: crypto.randomUUID(),
      kind: 'rectangle',
      start: { x: PAGE.left, y: boxTop },
      end: { x: PAGE.left + PAGE.width, y: boxTop + height },
      size: 2,
      inkRaw: ink('slate'),
    },
  });
  return { height: boxTop + height - top };
}

/**
 * A new board holding the lesson, one board page per lesson page. It goes through the same
 * checks as any stored board; a lesson that fails them is a bug here, reported as invalid.
 */
export function buildLessonBoard(
  ctx: CanvasRenderingContext2D,
  lesson: Lesson,
  options: { fallbackName: string; template: boolean; dark?: boolean; size?: BoardSize }
): { board: BoardDocument; warnings: LessonIssue[] } {
  const board = emptyBoard(lesson.title || options.fallbackName);
  const warnings: LessonIssue[] = [];
  const pages: BoardPage[] = lesson.pages.map((page, index) => {
    const { height, ...laidOut } = layoutLessonPage(ctx, page, options.dark);
    const path = `pages[${index}]`;
    if (height > LONG_PAGE) warnings.push({ path, key: 'lessonLongPage', params: { path } });
    return {
      id: index === 0 ? board.pages[0].id : crypto.randomUUID(),
      ...laidOut,
      viewport: options.size ? lessonViewport(height, options.size) : null,
    };
  });
  const first = pages[0];
  const document = normalizeBoardDocument({
    ...board,
    version: pages.length > 1 ? 2 : 1,
    commands: first.commands,
    redoCommands: first.redoCommands,
    viewport: first.viewport,
    pages,
    pageIndex: 0,
    ...(options.template ? { template: true } : {}),
  });
  if (!document) throw new Error('invalidLesson');
  return { board: document, warnings };
}
