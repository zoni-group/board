/**
 * Lesson format v1: what a chatbot writes to describe a lesson. It holds content only (pages
 * of blocks), never positions; `lesson-layout.ts` places it on the board. The rules for
 * chatbots live in `public/llms.txt`, which tests keep in step with these limits.
 */

export const LESSON_FORMAT = 'zoni-lesson';
export const LESSON_VERSION = 1;
export const LESSON_LIMITS = {
  inputBytes: 200_000,
  title: 100,
  pages: 30,
  blocks: 40,
  text: 2000,
  bullets: 30,
  bullet: 300,
  columns: 12,
  rows: 50,
  cell: 200,
  shapes: 12,
  label: 100,
  intervals: 20,
  spaceLines: 10,
} as const;
export const BLOCK_TYPES = [
  'text',
  'bullets',
  'table',
  'shapes',
  'numberLine',
  'axes',
  'space',
] as const;
export const COLOR_NAMES = ['graphite', 'slate', 'blue', 'green', 'amber', 'rose'] as const;
export const SHAPE_NAMES = [
  'rectangle',
  'ellipse',
  'triangle',
  'speechBubble',
  'line',
  'arrow',
] as const;
export const SIZES = ['small', 'medium', 'large'] as const;
export const TEXT_SIZES = ['small', 'normal', 'large'] as const;
export const ALIGNS = ['left', 'center', 'right'] as const;
export const FILLS = ['none', 'light', 'solid'] as const;

export type ColorName = (typeof COLOR_NAMES)[number];
export type LessonSize = (typeof SIZES)[number];

export type LessonBlock =
  | {
      type: 'text';
      text: string;
      size: (typeof TEXT_SIZES)[number];
      bold: boolean;
      align: (typeof ALIGNS)[number];
      color: ColorName;
    }
  | { type: 'bullets'; items: string[]; numbered: boolean }
  | { type: 'table'; rows: string[][]; header: boolean }
  | {
      type: 'shapes';
      items: {
        shape: (typeof SHAPE_NAMES)[number];
        label: string;
        size: LessonSize;
        color: ColorName;
        fill: (typeof FILLS)[number];
      }[];
    }
  | { type: 'numberLine'; from: number; to: number; step: number; labels: string[] | null }
  | { type: 'axes'; size: LessonSize; xLabel: string; yLabel: string }
  | { type: 'space'; label: string; lines: number };

export interface LessonPage {
  title: string;
  blocks: LessonBlock[];
}
export interface Lesson {
  title: string;
  pages: LessonPage[];
}
/** A problem in the input. `key` is an i18n key; `path` stays in JSON form for the chatbot. */
export interface LessonIssue {
  path: string;
  key: string;
  params: Record<string, string | number>;
}
export type LessonResult =
  | { ok: true; lesson: Lesson; warnings: LessonIssue[] }
  | { ok: false; issues: LessonIssue[] };

const MAX_ISSUES = 10;

/** A piece of text with the emphasis its markers gave it. */
export interface InlineSpan {
  text: string;
  bold: boolean;
  italic: boolean;
  highlight: boolean;
}
type Emphasis = Omit<InlineSpan, 'text'>;
const MARKERS = [
  ['**', 'bold'],
  ['==', 'highlight'],
  ['*', 'italic'],
] as const;

/**
 * Splits `**bold**`, `*italic*` and `==highlight==` (nestable) into spans. A marker counts only
 * when it hugs text, like Markdown: "3 * 4" and an unmatched "**" stay as written.
 */
export function parseInline(
  text: string,
  style: Emphasis = { bold: false, italic: false, highlight: false }
): InlineSpan[] {
  const spans: InlineSpan[] = [];
  let plain = '';
  const flush = () => {
    if (plain) spans.push({ text: plain, ...style });
    plain = '';
  };
  let i = 0;
  while (i < text.length) {
    const found = MARKERS.find(([marker]) => text.startsWith(marker, i));
    if (found) {
      const [marker, key] = found;
      const start = i + marker.length;
      let end = -1;
      if (start < text.length && !/\s/u.test(text[start]))
        for (let j = text.indexOf(marker, start + 1); j >= 0; j = text.indexOf(marker, j + 1)) {
          // A single "*" is not half of a "**", and the text before a closing marker is not space.
          if (marker === '*' && (text[j + 1] === '*' || text[j - 1] === '*')) continue;
          if (!/\s/u.test(text[j - 1])) {
            end = j;
            break;
          }
        }
      if (end > start) {
        flush();
        spans.push(...parseInline(text.slice(start, end), { ...style, [key]: true }));
        i = end + marker.length;
        continue;
      }
    }
    plain += text[i++];
  }
  flush();
  // Neighbours with the same emphasis merge.
  return spans.reduce<InlineSpan[]>((merged, span) => {
    const last = merged.at(-1);
    if (
      last &&
      last.bold === span.bold &&
      last.italic === span.italic &&
      last.highlight === span.highlight
    )
      last.text += span.text;
    else merged.push({ ...span });
    return merged;
  }, []);
}
/** The text a reader sees, without emphasis markers. */
export function plainText(text: string): string {
  return parseInline(text)
    .map((span) => span.text)
    .join('');
}

class Problems {
  issues: LessonIssue[] = [];
  warnings: LessonIssue[] = [];
  add(path: string, key: string, params: Record<string, string | number> = {}) {
    if (this.issues.length < MAX_ISSUES)
      this.issues.push({ path, key, params: { path, ...params } });
  }
  warn(path: string, key: string, params: Record<string, string | number> = {}) {
    this.warnings.push({ path, key, params: { path, ...params } });
  }
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Removes control characters except new lines and tabs, and normalizes line endings. */
function clean(text: string): string {
  return (
    text
      .replace(/\r\n?/g, '\n')
      // eslint-disable-next-line no-control-regex
      .replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '')
      .trim()
  );
}

/** The JSON inside a chatbot's answer: code fences and text around the object are dropped. */
export function extractJson(input: string): string {
  const text = input.trim();
  const fenced = /```(?:json|JSON)?\s*\n([\s\S]*?)```/.exec(text);
  const body = fenced ? fenced[1] : text;
  const start = body.indexOf('{'),
    end = body.lastIndexOf('}');
  return start >= 0 && end > start ? body.slice(start, end + 1) : body;
}

export function parseLesson(input: string): LessonResult {
  const problems = new Problems();
  if (new TextEncoder().encode(input).length > LESSON_LIMITS.inputBytes) {
    problems.add('', 'lessonTooLarge', { max: LESSON_LIMITS.inputBytes / 1000 });
    return { ok: false, issues: problems.issues };
  }
  let raw: unknown;
  try {
    raw = JSON.parse(extractJson(input));
  } catch (error) {
    problems.add('', 'lessonNotJson', {
      detail: error instanceof Error ? error.message : String(error),
    });
    return { ok: false, issues: problems.issues };
  }
  if (!isRecord(raw)) {
    problems.add('', 'lessonNotJson', { detail: 'expected an object' });
    return { ok: false, issues: problems.issues };
  }
  if (raw.format !== LESSON_FORMAT) {
    problems.add('format', 'lessonWrongFormat', { format: LESSON_FORMAT });
    return { ok: false, issues: problems.issues };
  }
  const version = number(raw.version);
  if (version !== null && version > LESSON_VERSION) {
    problems.add('version', 'lessonNewerVersion');
    return { ok: false, issues: problems.issues };
  }
  if (version !== LESSON_VERSION) problems.add('version', 'lessonBadChoice', { choices: '1' });

  const title = text(raw.title, 'title', LESSON_LIMITS.title, problems, true);
  const pages: LessonPage[] = [];
  const rawPages = list(raw.pages, 'pages', LESSON_LIMITS.pages, problems, true);
  rawPages.forEach((page, index) => {
    const path = `pages[${index}]`;
    if (!isRecord(page)) {
      problems.add(path, 'lessonNotObject');
      return;
    }
    const pageTitle = text(page.title, `${path}.title`, LESSON_LIMITS.title, problems);
    const blocks: LessonBlock[] = [];
    list(page.blocks, `${path}.blocks`, LESSON_LIMITS.blocks, problems).forEach((block, b) => {
      const parsed = parseBlock(block, `${path}.blocks[${b}]`, problems);
      if (parsed) blocks.push(parsed);
    });
    if (!pageTitle && !blocks.length && !problems.issues.length) problems.add(path, 'lessonEmpty');
    pages.push({ title: pageTitle, blocks });
  });
  if (problems.issues.length) return { ok: false, issues: problems.issues };
  return { ok: true, lesson: { title, pages }, warnings: problems.warnings };
}

function parseBlock(value: unknown, path: string, problems: Problems): LessonBlock | null {
  if (!isRecord(value)) {
    problems.add(path, 'lessonNotObject');
    return null;
  }
  const type = value.type;
  if (typeof type !== 'string') {
    problems.add(`${path}.type`, 'lessonMissing');
    return null;
  }
  if (!(BLOCK_TYPES as readonly string[]).includes(type)) {
    problems.warn(path, 'lessonUnsupportedBlock', { type: type.slice(0, 40) });
    return null;
  }
  switch (type as (typeof BLOCK_TYPES)[number]) {
    case 'text':
      return {
        type: 'text',
        text: text(value.text, `${path}.text`, LESSON_LIMITS.text, problems, true),
        size: choice(value.size, `${path}.size`, TEXT_SIZES, 'normal', problems),
        bold: value.bold === true,
        align: choice(value.align, `${path}.align`, ALIGNS, 'left', problems),
        color: choice(value.color, `${path}.color`, COLOR_NAMES, 'graphite', problems),
      };
    case 'bullets': {
      const items = list(value.items, `${path}.items`, LESSON_LIMITS.bullets, problems, true).map(
        (item, index) => text(item, `${path}.items[${index}]`, LESSON_LIMITS.bullet, problems, true)
      );
      return { type: 'bullets', items, numbered: value.numbered === true };
    }
    case 'table': {
      const rows = list(value.rows, `${path}.rows`, LESSON_LIMITS.rows, problems, true).map(
        (row, r) =>
          list(row, `${path}.rows[${r}]`, LESSON_LIMITS.columns, problems, true).map((cell, c) =>
            text(
              typeof cell === 'number' ? String(cell) : (cell ?? ''),
              `${path}.rows[${r}][${c}]`,
              LESSON_LIMITS.cell,
              problems
            )
          )
      );
      // Short rows are padded, so the table keeps one column count.
      const columns = Math.max(0, ...rows.map((row) => row.length));
      return {
        type: 'table',
        rows: rows.map((row) => [...row, ...Array<string>(columns - row.length).fill('')]),
        header: value.header !== false,
      };
    }
    case 'shapes': {
      const items = list(value.items, `${path}.items`, LESSON_LIMITS.shapes, problems, true).map(
        (item, index) => {
          const at = `${path}.items[${index}]`;
          const source = isRecord(item) ? item : {};
          if (!isRecord(item)) problems.add(at, 'lessonNotObject');
          return {
            shape: choice(source.shape, `${at}.shape`, SHAPE_NAMES, null, problems) ?? 'rectangle',
            label: text(source.label, `${at}.label`, LESSON_LIMITS.label, problems),
            size: choice(source.size, `${at}.size`, SIZES, 'medium', problems),
            color: choice(source.color, `${at}.color`, COLOR_NAMES, 'graphite', problems),
            fill: choice(source.fill, `${at}.fill`, FILLS, 'none', problems),
          };
        }
      );
      return { type: 'shapes', items };
    }
    case 'numberLine': {
      const from = number(value.from),
        to = number(value.to);
      if (from === null) problems.add(`${path}.from`, 'lessonNotNumber');
      if (to === null) problems.add(`${path}.to`, 'lessonNotNumber');
      if (from === null || to === null) return null;
      if (!(to > from)) {
        problems.add(`${path}.to`, 'lessonBadOrder');
        return null;
      }
      const span = to - from;
      let step = value.step === undefined || value.step === null ? null : number(value.step);
      if (value.step !== undefined && value.step !== null && (step === null || step <= 0)) {
        problems.add(`${path}.step`, 'lessonNotNumber');
        return null;
      }
      step ??= Number.isInteger(span) && span <= LESSON_LIMITS.intervals ? 1 : span / 10;
      const intervals = Math.round(span / step);
      if (intervals < 1 || Math.abs(intervals * step - span) > step * 1e-6) {
        problems.add(`${path}.step`, 'lessonStepFit');
        return null;
      }
      if (intervals > LESSON_LIMITS.intervals) {
        problems.add(`${path}.step`, 'lessonTooMany', { max: LESSON_LIMITS.intervals });
        return null;
      }
      let labels: string[] | null = null;
      if (value.labels !== undefined && value.labels !== null) {
        labels = list(value.labels, `${path}.labels`, intervals + 1, problems).map((label, i) =>
          text(
            typeof label === 'number' ? String(label) : label,
            `${path}.labels[${i}]`,
            LESSON_LIMITS.label,
            problems
          )
        );
        if (labels.length !== intervals + 1)
          problems.add(`${path}.labels`, 'lessonLabelCount', { count: intervals + 1 });
      }
      return { type: 'numberLine', from, to, step, labels };
    }
    case 'axes':
      return {
        type: 'axes',
        size: choice(value.size, `${path}.size`, SIZES, 'medium', problems),
        xLabel: text(value.xLabel, `${path}.xLabel`, LESSON_LIMITS.label, problems),
        yLabel: text(value.yLabel, `${path}.yLabel`, LESSON_LIMITS.label, problems),
      };
    case 'space': {
      let lines = value.lines === undefined || value.lines === null ? 3 : number(value.lines);
      if (
        lines === null ||
        !Number.isInteger(lines) ||
        lines < 1 ||
        lines > LESSON_LIMITS.spaceLines
      ) {
        problems.add(`${path}.lines`, 'lessonBadRange', { min: 1, max: LESSON_LIMITS.spaceLines });
        lines = 3;
      }
      return {
        type: 'space',
        label: text(value.label, `${path}.label`, LESSON_LIMITS.label, problems),
        lines,
      };
    }
  }
}

function number(value: unknown): number | null {
  const n = typeof value === 'string' && value.trim() ? Number(value) : value;
  return typeof n === 'number' && Number.isFinite(n) ? n : null;
}
function text(
  value: unknown,
  path: string,
  max: number,
  problems: Problems,
  required = false
): string {
  if (value === undefined || value === null) {
    if (required) problems.add(path, 'lessonMissing');
    return '';
  }
  if (typeof value !== 'string') {
    problems.add(path, 'lessonNotText');
    return '';
  }
  const cleaned = clean(value);
  // Limits count what the reader sees, not emphasis markers.
  if (plainText(cleaned).length > max) problems.add(path, 'lessonTooLong', { max });
  else if (required && !plainText(cleaned).trim()) problems.add(path, 'lessonEmpty');
  return cleaned;
}
function list(
  value: unknown,
  path: string,
  max: number,
  problems: Problems,
  required = false
): unknown[] {
  if (value === undefined || value === null) {
    if (required) problems.add(path, 'lessonMissing');
    return [];
  }
  if (!Array.isArray(value)) {
    problems.add(path, 'lessonNotList');
    return [];
  }
  if (value.length > max) {
    problems.add(path, 'lessonTooMany', { max });
    return [];
  }
  if (required && !value.length) problems.add(path, 'lessonEmpty');
  return value;
}
function choice<T extends string, D extends T | null>(
  value: unknown,
  path: string,
  options: readonly T[],
  fallback: D,
  problems: Problems
): T | D {
  if (value === undefined || value === null) {
    if (fallback === null) problems.add(path, 'lessonMissing');
    return fallback;
  }
  if (typeof value === 'string' && (options as readonly string[]).includes(value))
    return value as T;
  problems.add(path, 'lessonBadChoice', { choices: options.join(', ') });
  return fallback;
}
