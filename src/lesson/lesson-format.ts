/**
 * Lesson format v1: what a chatbot writes to describe a lesson. It holds content only (pages
 * of blocks), never positions; `lesson-layout.ts` places it on the board. The rules for
 * chatbots live in `public/llms.txt`, which tests keep in step with these limits.
 */

import { normalizeRotation } from '../board/model.ts';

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
  dialogueLines: 12,
  speaker: 30,
  pairs: 12,
  orderItems: 10,
  marks: 12,
  jumps: 10,
  axisRange: 10,
  segments: 12,
  models: 4,
  parts: 24,
  gridSide: 12,
} as const;
export const BLOCK_TYPES = [
  'text',
  'bullets',
  'table',
  'shapes',
  'numberLine',
  'axes',
  'space',
  'dialogue',
  'matching',
  'order',
  'parts',
] as const;
export const COLOR_NAMES = ['graphite', 'slate', 'blue', 'green', 'amber', 'rose'] as const;
export const SHAPE_NAMES = [
  'rectangle',
  'ellipse',
  'triangle',
  'rightTriangle',
  'speechBubble',
  'line',
  'arrow',
] as const;
export const SIZES = ['small', 'medium', 'large'] as const;
export const TEXT_SIZES = ['small', 'normal', 'large'] as const;
export const ALIGNS = ['left', 'center', 'right'] as const;
export const FILLS = ['none', 'light', 'solid'] as const;
export const PAPERS = ['blank', 'grid', 'lined', 'dotted'] as const;
export const ORDER_UNITS = ['words', 'lines'] as const;
export const PART_SHAPES = ['bar', 'grid'] as const;
/** Title of the page the app adds for `{{answers}}`, matching and order keys. */
export const DEFAULT_ANSWERS_TITLE = 'Answers';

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
  | { type: 'bullets'; items: string[]; numbered: boolean; lettered?: boolean }
  | { type: 'table'; rows: string[][]; header: boolean }
  | {
      type: 'shapes';
      items: {
        shape: (typeof SHAPE_NAMES)[number];
        label: string;
        size: LessonSize;
        color: ColorName;
        fill: (typeof FILLS)[number];
        /** Degrees clockwise; 0 is upright. Lines and arrows ignore it. */
        rotation: number;
      }[];
    }
  | {
      type: 'numberLine';
      from: number;
      to: number;
      step: number;
      labels: string[] | null;
      points: LessonMark[];
      jumps: { from: number; to: number; label: string }[];
    }
  | {
      type: 'axes';
      size: LessonSize;
      xLabel: string;
      yLabel: string;
      /** Numbered axes: integer ranges that include 0. Null keeps plain, unnumbered axes. */
      range: { x: [number, number]; y: [number, number] } | null;
      points: (LessonMark & { y: number })[];
      /** Pairs of indexes into `points`. */
      segments: [number, number][];
    }
  | { type: 'space'; label: string; lines: number }
  | { type: 'dialogue'; lines: { speaker: string; text: string }[] }
  | {
      type: 'parts';
      shape: (typeof PART_SHAPES)[number];
      items: { rows: number; columns: number; shaded: number; label: string; color: ColorName }[];
    };

/** A labelled point: `at` on a number line, `at` as x on axes. */
export interface LessonMark {
  at: number;
  label: string;
  color: ColorName;
}
/** The key lines of one page, for the answers page. */
export interface LessonAnswers {
  pageTitle: string;
  lines: string[];
}

export interface LessonPage {
  title: string;
  blocks: LessonBlock[];
}
export interface Lesson {
  title: string;
  pages: LessonPage[];
  paper: (typeof PAPERS)[number];
  answersTitle: string;
  answers: LessonAnswers[];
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

const BLANK = /\{\{([^{}\n]*?\S[^{}\n]*?)\}\}/gu;
/**
 * `{{answer}}` gaps: `shown` has a line of underscores about as long as the answer, `filled`
 * has the answer in bold (null when there is no gap). An empty or unclosed `{{` stays as written.
 */
export function blanks(text: string): { shown: string; filled: string | null } {
  let found = false;
  const shown = text.replace(BLANK, (_, answer: string) => {
    found = true;
    return '_'.repeat(Math.min(16, Math.max(5, plainText(answer.trim()).length + 2)));
  });
  if (!found) return { shown: text, filled: null };
  return { shown, filled: text.replace(BLANK, (_, answer: string) => `**${answer.trim()}**`) };
}

/** A stable shuffle (mulberry32 seeded by the text), never the original order. */
export function shuffled<T>(items: readonly T[], seedText: string): T[] {
  let seed = 0;
  for (const char of seedText) seed = (Math.imul(seed, 31) + char.codePointAt(0)!) | 0;
  const random = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  if (result.length > 1 && result.every((item, i) => item === items[i]))
    result.push(result.shift()!);
  return result;
}
const LETTERS = 'abcdefghijklmnopqrstuvwxyz';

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
  const paper = choice(raw.paper, 'paper', PAPERS, 'blank', problems);
  const answersTitle =
    text(raw.answersTitle, 'answersTitle', LESSON_LIMITS.title, problems) || DEFAULT_ANSWERS_TITLE;
  const answers: LessonAnswers[] = [];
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
    const keys: string[] = [];
    list(page.blocks, `${path}.blocks`, LESSON_LIMITS.blocks, problems).forEach((block, b) => {
      const parsed = parseBlock(block, `${path}.blocks[${b}]`, problems, keys);
      if (parsed) blocks.push(parsed);
    });
    if (!pageTitle && !blocks.length && !problems.issues.length) problems.add(path, 'lessonEmpty');
    pages.push({ title: pageTitle, blocks });
    if (keys.length) answers.push({ pageTitle, lines: keys });
  });
  if (problems.issues.length) return { ok: false, issues: problems.issues };
  return {
    ok: true,
    lesson: { title, pages, paper, answersTitle, answers },
    warnings: problems.warnings,
  };
}

/** Text that may hold `{{answer}}` gaps: returns what students see, and keeps the key. */
function gapped(value: string, keys: string[]): string {
  const gap = blanks(value);
  if (gap.filled !== null) keys.push(gap.filled);
  return gap.shown;
}

function parseBlock(
  value: unknown,
  path: string,
  problems: Problems,
  keys: string[]
): LessonBlock | null {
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
        text: gapped(text(value.text, `${path}.text`, LESSON_LIMITS.text, problems, true), keys),
        size: choice(value.size, `${path}.size`, TEXT_SIZES, 'normal', problems),
        bold: value.bold === true,
        align: choice(value.align, `${path}.align`, ALIGNS, 'left', problems),
        color: choice(value.color, `${path}.color`, COLOR_NAMES, 'graphite', problems),
      };
    case 'bullets': {
      const items = list(value.items, `${path}.items`, LESSON_LIMITS.bullets, problems, true).map(
        (item, index) =>
          gapped(text(item, `${path}.items[${index}]`, LESSON_LIMITS.bullet, problems, true), keys)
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
        // A row with gaps is one key line: its cells filled in, joined by dashes.
        rows: rows.map((row) => {
          const cells = row.map((cell) => blanks(cell));
          if (cells.some((cell) => cell.filled !== null))
            keys.push(
              cells
                .map((cell, c) => cell.filled ?? row[c])
                .filter((cell) => cell.trim())
                .join(' – ')
            );
          return [
            ...cells.map((cell) => cell.shown),
            ...Array<string>(columns - row.length).fill(''),
          ];
        }),
        header: value.header !== false,
      };
    }
    case 'shapes': {
      const items = list(value.items, `${path}.items`, LESSON_LIMITS.shapes, problems, true).map(
        (item, index) => {
          const at = `${path}.items[${index}]`;
          const source = isRecord(item) ? item : {};
          if (!isRecord(item)) problems.add(at, 'lessonNotObject');
          const given = source.rotation ?? 0,
            rotation = number(given);
          if (rotation === null) problems.add(`${at}.rotation`, 'lessonNotNumber');
          return {
            shape: choice(source.shape, `${at}.shape`, SHAPE_NAMES, null, problems) ?? 'rectangle',
            label: text(source.label, `${at}.label`, LESSON_LIMITS.label, problems),
            size: choice(source.size, `${at}.size`, SIZES, 'medium', problems),
            color: choice(source.color, `${at}.color`, COLOR_NAMES, 'graphite', problems),
            fill: choice(source.fill, `${at}.fill`, FILLS, 'none', problems),
            rotation: normalizeRotation(rotation),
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
      const inside = (n: number | null, at: string) => {
        if (n === null) problems.add(at, 'lessonNotNumber');
        else if (n < from || n > to) problems.add(at, 'lessonOutside', { min: from, max: to });
        return n ?? from;
      };
      const points = marks(value.points, `${path}.points`, problems, (mark, at) => ({
        at: inside(number(mark.at), `${at}.at`),
      }));
      const jumps = list(value.jumps, `${path}.jumps`, LESSON_LIMITS.jumps, problems).map(
        (jump, index) => {
          const at = `${path}.jumps[${index}]`;
          const source = isRecord(jump) ? jump : {};
          if (!isRecord(jump)) problems.add(at, 'lessonNotObject');
          return {
            from: inside(number(source.from), `${at}.from`),
            to: inside(number(source.to), `${at}.to`),
            label: text(source.label, `${at}.label`, LESSON_LIMITS.label, problems),
          };
        }
      );
      return { type: 'numberLine', from, to, step, labels, points, jumps };
    }
    case 'axes':
      return parseAxes(value, path, problems);
    case 'dialogue': {
      const lines = list(value.lines, `${path}.lines`, LESSON_LIMITS.dialogueLines, problems, true);
      return {
        type: 'dialogue',
        lines: lines.map((line, index) => {
          const at = `${path}.lines[${index}]`;
          const source = isRecord(line) ? line : {};
          if (!isRecord(line)) problems.add(at, 'lessonNotObject');
          return {
            speaker: text(source.speaker, `${at}.speaker`, LESSON_LIMITS.speaker, problems),
            text: gapped(
              text(source.text, `${at}.text`, LESSON_LIMITS.bullet, problems, true),
              keys
            ),
          };
        }),
      };
    }
    case 'matching': {
      // Shown as a table: numbered left side, a column to write the letter, lettered right side.
      const pairs = list(value.pairs, `${path}.pairs`, LESSON_LIMITS.pairs, problems, true).map(
        (pair, index) => {
          const at = `${path}.pairs[${index}]`;
          const sides = list(pair, at, 2, problems, true);
          if (sides.length !== 2 && sides.length) problems.add(at, 'lessonPair');
          return [0, 1].map((side) =>
            text(sides[side], `${at}[${side}]`, LESSON_LIMITS.cell, problems, true)
          );
        }
      );
      if (pairs.length === 1) problems.add(`${path}.pairs`, 'lessonTooFew', { min: 2 });
      const order = shuffled(
        pairs.map((_, index) => index),
        pairs.map((pair) => pair.join('|')).join('\n')
      );
      keys.push(
        pairs.map((_, index) => `${index + 1} – ${LETTERS[order.indexOf(index)]}`).join(', ')
      );
      return {
        type: 'table',
        header: false,
        rows: pairs.map((pair, index) => [
          `${index + 1}. ${pair[0]}`,
          '',
          `${LETTERS[index]}. ${pairs[order[index]]?.[1] ?? ''}`,
        ]),
      };
    }
    case 'order': {
      const unit = choice(value.unit, `${path}.unit`, ORDER_UNITS, 'words', problems);
      const items = list(
        value.items,
        `${path}.items`,
        LESSON_LIMITS.orderItems,
        problems,
        true
      ).map((item, index) =>
        text(item, `${path}.items[${index}]`, LESSON_LIMITS.bullet, problems, true)
      );
      const spaced = (words: string) => words.replace(/_/g, ' ');
      if (unit === 'lines') {
        // Sentences in a shuffled order, lettered; the key is the letters in the right order.
        const order = shuffled(
          items.map((_, index) => index),
          items.join('\n')
        );
        keys.push(items.map((_, index) => LETTERS[order.indexOf(index)]).join(', '));
        return {
          type: 'bullets',
          items: order.map((index) => spaced(items[index])),
          numbered: false,
          lettered: true,
        };
      }
      // Each sentence's words scrambled; final punctuation stays at the end; "_" joins words.
      const scrambled = items.map((item) => {
        const [, body, end] = /^(.*?)([.!?…]*)$/u.exec(item.trim())!;
        const words = body.split(/\s+/u).filter(Boolean);
        return `${shuffled(words, item).map(spaced).join(' / ')}${end ? ` ${end}` : ''}`;
      });
      keys.push(...items.map(spaced));
      return { type: 'bullets', items: scrambled, numbered: true };
    }
    case 'parts':
      return parseParts(value, path, problems);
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

/** Labelled points: `place` reads the position fields of each one. */
function marks<T extends object>(
  value: unknown,
  path: string,
  problems: Problems,
  place: (mark: Record<string, unknown>, at: string) => T
): (T & { label: string; color: ColorName })[] {
  return list(value, path, LESSON_LIMITS.marks, problems).map((mark, index) => {
    const at = `${path}[${index}]`;
    const source = isRecord(mark) ? mark : {};
    if (!isRecord(mark)) problems.add(at, 'lessonNotObject');
    return {
      ...place(source, at),
      label: text(source.label, `${at}.label`, LESSON_LIMITS.label, problems),
      color: choice(source.color, `${at}.color`, COLOR_NAMES, 'blue', problems),
    };
  });
}

function parseAxes(
  value: Record<string, unknown>,
  path: string,
  problems: Problems
): Extract<LessonBlock, { type: 'axes' }> {
  const limit = LESSON_LIMITS.axisRange;
  const range = (key: 'x' | 'y'): [number, number] | null => {
    const raw = value[key];
    if (raw === undefined || raw === null) return null;
    const ends = list(raw, `${path}.${key}`, 2, problems).map(number);
    const [min, max] = ends;
    if (
      ends.length !== 2 ||
      min === null ||
      max === null ||
      !Number.isInteger(min) ||
      !Number.isInteger(max) ||
      !(min <= 0 && 0 <= max && min < max) ||
      Math.max(-min, max) > limit
    ) {
      problems.add(`${path}.${key}`, 'lessonAxisRange', { max: limit });
      return null;
    }
    return [min, max];
  };
  const x = range('x'),
    y = range('y');
  const points = marks(value.points, `${path}.points`, problems, (mark, at) => {
    const px = number(mark.x),
      py = number(mark.y);
    if (px === null) problems.add(`${at}.x`, 'lessonNotNumber');
    if (py === null) problems.add(`${at}.y`, 'lessonNotNumber');
    return { at: px ?? 0, y: py ?? 0 };
  });
  // Points without a range get one that holds them all (at least -5 to 5).
  let numbered: { x: [number, number]; y: [number, number] } | null = null;
  if (x || y || points.length) {
    const reach = Math.min(
      limit,
      Math.max(5, ...points.map((p) => Math.ceil(Math.max(Math.abs(p.at), Math.abs(p.y)))))
    );
    numbered = { x: x ?? y ?? [-reach, reach], y: y ?? x ?? [-reach, reach] };
    points.forEach((p, index) => {
      const at = `${path}.points[${index}]`;
      const [xMin, xMax] = numbered!.x,
        [yMin, yMax] = numbered!.y;
      if (p.at < xMin || p.at > xMax)
        problems.add(`${at}.x`, 'lessonOutside', { min: xMin, max: xMax });
      if (p.y < yMin || p.y > yMax)
        problems.add(`${at}.y`, 'lessonOutside', { min: yMin, max: yMax });
    });
  }
  const segments = list(value.segments, `${path}.segments`, LESSON_LIMITS.segments, problems).map(
    (segment, index): [number, number] => {
      const at = `${path}.segments[${index}]`;
      const ends = list(segment, at, 2, problems).map((label) =>
        points.findIndex((p) => typeof label === 'string' && p.label === label)
      );
      if (ends.length !== 2 || ends.includes(-1)) {
        problems.add(at, 'lessonUnknownPoint');
        return [0, 0];
      }
      return [ends[0], ends[1]];
    }
  );
  return {
    type: 'axes',
    size: choice(value.size, `${path}.size`, SIZES, 'medium', problems),
    xLabel: text(value.xLabel, `${path}.xLabel`, LESSON_LIMITS.label, problems),
    yLabel: text(value.yLabel, `${path}.yLabel`, LESSON_LIMITS.label, problems),
    range: numbered,
    points,
    segments,
  };
}

function parseParts(
  value: Record<string, unknown>,
  path: string,
  problems: Problems
): Extract<LessonBlock, { type: 'parts' }> {
  const shape = choice(value.shape, `${path}.shape`, PART_SHAPES, 'bar', problems);
  const count = (raw: unknown, at: string, min: number, max: number, fallback: number) => {
    if (raw === undefined || raw === null) {
      if (fallback < 0) problems.add(at, 'lessonMissing');
      return Math.max(fallback, min);
    }
    const n = number(raw);
    if (n === null || !Number.isInteger(n) || n < min || n > max) {
      problems.add(at, 'lessonBadRange', { min, max });
      return min;
    }
    return n;
  };
  const items = list(value.items, `${path}.items`, LESSON_LIMITS.models, problems, true).map(
    (item, index) => {
      const at = `${path}.items[${index}]`;
      const source = isRecord(item) ? item : {};
      if (!isRecord(item)) problems.add(at, 'lessonNotObject');
      const side = LESSON_LIMITS.gridSide;
      // A bar is one row of `parts` cells.
      const rows = shape === 'bar' ? 1 : count(source.rows, `${at}.rows`, 1, side, -1);
      const columns =
        shape === 'bar'
          ? count(source.parts, `${at}.parts`, 1, LESSON_LIMITS.parts, -1)
          : count(source.columns, `${at}.columns`, 1, side, -1);
      return {
        rows,
        columns,
        shaded: count(source.shaded, `${at}.shaded`, 0, rows * columns, 0),
        label: text(source.label, `${at}.label`, LESSON_LIMITS.label, problems),
        color: choice(source.color, `${at}.color`, COLOR_NAMES, 'blue', problems),
      };
    }
  );
  return { type: 'parts', shape, items };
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
  // Limits count what the reader sees: no emphasis markers, gaps as their underscores.
  const visible = plainText(blanks(cleaned).shown);
  if (visible.length > max) problems.add(path, 'lessonTooLong', { max });
  else if (required && !visible.trim()) problems.add(path, 'lessonEmpty');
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
