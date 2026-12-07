import { describe, expect, it } from 'vitest';
import {
  extractJson,
  parseInline,
  parseLesson,
  plainText,
  LESSON_LIMITS,
} from '../../src/lesson/lesson-format.ts';

const lesson = (pages, extra = {}) =>
  JSON.stringify({ format: 'zoni-lesson', version: 1, title: 'Fractions', pages, ...extra });
const page = (...blocks) => ({ title: 'Page', blocks });
const issuesOf = (input) => {
  const result = parseLesson(input);
  expect(result.ok).toBe(false);
  return result.issues.map((issue) => `${issue.path} ${issue.key}`);
};

describe('reading a chatbot answer', () => {
  it('finds the JSON inside a fenced block or surrounding text', () => {
    const json = lesson([page({ type: 'text', text: 'Hi' })]);
    expect(extractJson(`Here is your lesson:\n\`\`\`json\n${json}\n\`\`\`\nEnjoy!`)).toBe(json);
    expect(extractJson(`Sure! ${json} Have fun.`)).toBe(json);
    expect(parseLesson(`\`\`\`\n${json}\n\`\`\``).ok).toBe(true);
  });
  it('reads every block type with defaults, ignoring unknown fields', () => {
    const result = parseLesson(
      lesson([
        page(
          { type: 'text', text: '  A whole\r\nsplit\u0007 ', extra: 1 },
          { type: 'bullets', items: ['one', 'two'], numbered: true },
          { type: 'table', rows: [['a', 'b'], ['c'], [3, null]] },
          { type: 'shapes', items: [{ shape: 'ellipse', label: 'x', fill: 'light' }] },
          { type: 'numberLine', from: '0', to: 1, step: 0.25 },
          { type: 'axes', xLabel: 'time' },
          { type: 'space' }
        ),
      ])
    );
    expect(result.ok).toBe(true);
    expect(result.warnings).toEqual([]);
    const [text, bullets, table, shapes, line, axes, space] = result.lesson.pages[0].blocks;
    expect(text).toEqual({
      type: 'text',
      text: 'A whole\nsplit',
      size: 'normal',
      bold: false,
      align: 'left',
      color: 'graphite',
    });
    expect(bullets).toEqual({ type: 'bullets', items: ['one', 'two'], numbered: true });
    // Short rows are padded so the table keeps one column count; numbers become text.
    expect(table).toEqual({
      type: 'table',
      rows: [
        ['a', 'b'],
        ['c', ''],
        ['3', ''],
      ],
      header: true,
    });
    expect(shapes.items[0]).toEqual({
      shape: 'ellipse',
      label: 'x',
      size: 'medium',
      color: 'graphite',
      fill: 'light',
    });
    expect(line).toEqual({ type: 'numberLine', from: 0, to: 1, step: 0.25, labels: null });
    expect(axes).toEqual({ type: 'axes', size: 'medium', xLabel: 'time', yLabel: '' });
    expect(space).toEqual({ type: 'space', label: '', lines: 3 });
    expect(result.lesson.title).toBe('Fractions');
  });
  it('skips unknown block types with a warning', () => {
    const result = parseLesson(
      lesson([page({ type: 'video', url: 'x' }, { type: 'text', text: 'ok' })])
    );
    expect(result.ok).toBe(true);
    expect(result.lesson.pages[0].blocks).toHaveLength(1);
    expect(result.warnings).toEqual([
      {
        path: 'pages[0].blocks[0]',
        key: 'lessonUnsupportedBlock',
        params: { path: 'pages[0].blocks[0]', type: 'video' },
      },
    ]);
  });
  it('picks a step for number lines without one', () => {
    const steps = [
      [0, 10, 1],
      [0, 100, 10],
    ].map(
      ([from, to]) =>
        parseLesson(lesson([page({ type: 'numberLine', from, to })])).lesson.pages[0].blocks[0].step
    );
    expect(steps).toEqual([1, 10]);
  });
});

describe('reporting problems', () => {
  it('reports text that is not a lesson, or a newer one', () => {
    expect(issuesOf('Sorry, I cannot help with that.')).toEqual([' lessonNotJson']);
    expect(issuesOf('[1, 2]')).toEqual([' lessonNotJson']);
    expect(issuesOf(JSON.stringify({ format: 'other' }))).toEqual(['format lessonWrongFormat']);
    expect(issuesOf(lesson([page()], { version: 2 }))).toEqual(['version lessonNewerVersion']);
    expect(issuesOf('x'.repeat(LESSON_LIMITS.inputBytes + 1))).toEqual([' lessonTooLarge']);
  });
  it('names the path of each problem', () => {
    expect(
      issuesOf(
        lesson([
          page(
            { type: 'text' },
            { type: 'text', text: 'x', size: 'huge' },
            { type: 'bullets', items: 'a, b' },
            { type: 'numberLine', from: 5, to: 1 },
            { type: 'numberLine', from: 0, to: 1, step: 0.3 },
            { type: 'numberLine', from: 0, to: 100, step: 1 },
            { type: 'numberLine', from: 0, to: 2, labels: ['a'] },
            { type: 'shapes', items: [{ shape: 'star' }] },
            { type: 'space', lines: 50 }
          ),
        ])
      )
    ).toEqual([
      'pages[0].blocks[0].text lessonMissing',
      'pages[0].blocks[1].size lessonBadChoice',
      'pages[0].blocks[2].items lessonNotList',
      'pages[0].blocks[3].to lessonBadOrder',
      'pages[0].blocks[4].step lessonStepFit',
      'pages[0].blocks[5].step lessonTooMany',
      'pages[0].blocks[6].labels lessonLabelCount',
      'pages[0].blocks[7].items[0].shape lessonBadChoice',
      'pages[0].blocks[8].lines lessonBadRange',
    ]);
  });
  it('enforces the limits and lists at most ten problems', () => {
    expect(issuesOf(lesson([]))).toEqual(['pages lessonEmpty']);
    expect(issuesOf(lesson(Array(31).fill(page({ type: 'text', text: 'x' }))))).toEqual([
      'pages lessonTooMany',
    ]);
    expect(issuesOf(lesson([page({ type: 'text', text: 'x'.repeat(2001) })]))).toEqual([
      'pages[0].blocks[0].text lessonTooLong',
    ]);
    expect(issuesOf(lesson([page()], { title: 'x'.repeat(101) }))).toEqual(['title lessonTooLong']);
    expect(issuesOf(lesson([page(...Array(15).fill({ type: 'text' }))]))).toHaveLength(10);
  });
  it('gives each problem its path and limits as message parameters', () => {
    const [issue] = parseLesson(
      lesson([page({ type: 'bullets', items: ['x'.repeat(301)] })])
    ).issues;
    expect(issue).toEqual({
      path: 'pages[0].blocks[0].items[0]',
      key: 'lessonTooLong',
      params: { path: 'pages[0].blocks[0].items[0]', max: 300 },
    });
  });
});

describe('inline emphasis', () => {
  const spans = (text) =>
    parseInline(text).map(
      (s) => `${s.bold ? 'B' : ''}${s.italic ? 'I' : ''}${s.highlight ? 'H' : ''}:${s.text}`
    );
  it('reads bold, italic and highlight, also nested', () => {
    expect(spans('plain')).toEqual([':plain']);
    expect(spans('She ==has lost== her **keys**, *see?*')).toEqual([
      ':She ',
      'H:has lost',
      ': her ',
      'B:keys',
      ':, ',
      'I:see?',
    ]);
    expect(spans('**==both==** and *a **b** c*')).toEqual([
      'BH:both',
      ': and ',
      'I:a ',
      'BI:b',
      'I: c',
    ]);
  });
  it('leaves markers that do not hug text as written', () => {
    expect(spans('3 * 4 = 12')).toEqual([':3 * 4 = 12']);
    expect(spans('a ** b ** c')).toEqual([':a ** b ** c']);
    expect(spans('**open')).toEqual([':**open']);
    expect(spans('== x ==')).toEqual([':== x ==']);
    expect(plainText('**bold** and ==mark==')).toBe('bold and mark');
  });
  it('counts limits without the markers', () => {
    const bullet = `**${'x'.repeat(LESSON_LIMITS.bullet)}**`;
    const result = parseLesson(lesson([page({ type: 'bullets', items: [bullet] })]));
    expect(result.ok).toBe(true);
    // Markers around nothing are not emphasis: "****" is four asterisks.
    expect(spans('****')).toEqual([':****']);
  });
  it('allows at most 12 table columns', () => {
    expect(issuesOf(lesson([page({ type: 'table', rows: [Array(13).fill('x')] })]))).toEqual([
      'pages[0].blocks[0].rows[0] lessonTooMany',
    ]);
  });
});
