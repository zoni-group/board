import { describe, expect, it } from 'vitest';
import {
  extractJson,
  parseInline,
  parseLesson,
  plainText,
  blanks,
  shuffled,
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
      rotation: 0,
    });
    expect(line).toEqual({
      type: 'numberLine',
      from: 0,
      to: 1,
      step: 0.25,
      labels: null,
      points: [],
      jumps: [],
    });
    expect(axes).toEqual({
      type: 'axes',
      size: 'medium',
      xLabel: 'time',
      yLabel: '',
      range: null,
      points: [],
      segments: [],
    });
    expect(space).toEqual({ type: 'space', label: '', lines: 3 });
    expect(result.lesson.title).toBe('Fractions');
    expect(result.lesson.paper).toBe('blank');
    expect(result.lesson.answersTitle).toBe('Answers');
    expect(result.lesson.answers).toEqual([]);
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

describe('gaps, keys and new blocks', () => {
  const blocksOf = (input) => {
    const result = parseLesson(input);
    expect(result.ok, JSON.stringify(result.issues)).toBe(true);
    return result;
  };
  it('turns {{answers}} into blanks and keeps the filled text as the key', () => {
    expect(blanks('Our flight is {{delayed}}.')).toEqual({
      shown: 'Our flight is _________.',
      filled: 'Our flight is **delayed**.',
    });
    // Short answers get at least 5 underscores, long ones at most 16.
    expect(blanks('{{a}}').shown).toBe('_____');
    expect(blanks(`{{${'x'.repeat(40)}}}`).shown).toBe('_'.repeat(16));
    // Empty, unclosed or multi-line gaps stay as written.
    for (const text of ['{{}}', '{{ }}', '{{open', 'no gap', '{{a\nb}}'])
      expect(blanks(text)).toEqual({ shown: text, filled: null });
  });
  it('collects the keys of each page, and counts limits on what students see', () => {
    const result = blocksOf(
      lesson(
        [
          {
            title: 'Gaps',
            blocks: [
              { type: 'text', text: 'I {{am}} here.' },
              { type: 'bullets', items: ['She {{is}} tall.', 'No gap.'] },
              {
                type: 'table',
                rows: [
                  ['Verb', 'Past'],
                  ['go', '{{went}}'],
                ],
              },
            ],
          },
          page({ type: 'text', text: 'Nothing to answer.' }),
        ],
        { paper: 'grid', answersTitle: 'Respuestas' }
      )
    );
    const [text, bullets, table] = result.lesson.pages[0].blocks;
    expect(text.text).toBe('I _____ here.');
    expect(bullets.items).toEqual(['She _____ tall.', 'No gap.']);
    expect(table.rows[1]).toEqual(['go', '______']);
    expect(result.lesson.answers).toEqual([
      { pageTitle: 'Gaps', lines: ['I **am** here.', 'She **is** tall.', 'go – **went**'] },
    ]);
    expect(result.lesson.paper).toBe('grid');
    expect(result.lesson.answersTitle).toBe('Respuestas');
    const long = `{{${'x'.repeat(LESSON_LIMITS.bullet)}}}`;
    expect(parseLesson(lesson([page({ type: 'bullets', items: [long] })])).ok).toBe(true);
    expect(issuesOf(lesson([page({ type: 'text', text: 'x' })], { paper: 'squared' }))).toEqual([
      'paper lessonBadChoice',
    ]);
  });
  it('shuffles the same way every time, never in the original order', () => {
    const items = [1, 2, 3, 4, 5];
    expect(shuffled(items, 'seed')).toEqual(shuffled(items, 'seed'));
    expect([...shuffled(items, 'seed')].sort()).toEqual(items);
    for (const seed of ['a', 'b', 'c', 'd', 'e', 'f']) {
      expect(shuffled(items, seed)).not.toEqual(items);
      expect(shuffled([1, 2], seed)).toEqual([2, 1]);
    }
  });
  it('lays out matching as a table, with the key on the answers page', () => {
    const pairs = [
      ['gate', 'door to the plane'],
      ['delayed', 'later than planned'],
      ['aisle', 'seat by the corridor'],
    ];
    const result = blocksOf(lesson([page({ type: 'matching', pairs })]));
    const [table] = result.lesson.pages[0].blocks;
    expect(table.type).toBe('table');
    expect(table.header).toBe(false);
    expect(table.rows.map((row) => row[0])).toEqual(['1. gate', '2. delayed', '3. aisle']);
    expect(table.rows.every((row) => row[1] === '')).toBe(true);
    // The key matches each left item to the letter its meaning got.
    const [key] = result.lesson.answers[0].lines;
    key.split(', ').forEach((entry, index) => {
      const letter = entry.split(' – ')[1];
      const row = table.rows.find((r) => r[2].startsWith(`${letter}. `));
      expect(row[2]).toBe(`${letter}. ${pairs[index][1]}`);
    });
    expect(issuesOf(lesson([page({ type: 'matching', pairs: [['a', 'b']] })]))).toEqual([
      'pages[0].blocks[0].pairs lessonTooFew',
    ]);
    expect(issuesOf(lesson([page({ type: 'matching', pairs: [['a'], ['b', 'c']] })]))).toEqual([
      'pages[0].blocks[0].pairs[0] lessonPair',
      'pages[0].blocks[0].pairs[0][1] lessonMissing',
    ]);
  });
  it('scrambles words or lines for ordering exercises', () => {
    const result = blocksOf(
      lesson([
        page(
          { type: 'order', items: ['I go to school every_day.', 'Where are you?'] },
          { type: 'order', unit: 'lines', items: ['First.', 'Then.', 'Last.'] }
        ),
      ])
    );
    const [words, lines] = result.lesson.pages[0].blocks;
    expect(words.numbered).toBe(true);
    expect(words.items[0].endsWith(' .')).toBe(true);
    expect(words.items[0].slice(0, -2).split(' / ').sort()).toEqual(
      ['I', 'go', 'to', 'school', 'every day'].sort()
    );
    expect(words.items[1].endsWith(' ?')).toBe(true);
    expect(lines).toMatchObject({ numbered: false, lettered: true });
    expect([...lines.items].sort()).toEqual(['First.', 'Last.', 'Then.']);
    const [first, second, order] = result.lesson.answers[0].lines;
    expect([first, second]).toEqual(['I go to school every day.', 'Where are you?']);
    // The letters, in the right order, spell out First, Then, Last.
    expect(order.split(', ').map((letter) => lines.items['abc'.indexOf(letter)])).toEqual([
      'First.',
      'Then.',
      'Last.',
    ]);
  });
  it('reads a dialogue, with gaps in its lines', () => {
    const result = blocksOf(
      lesson([
        page({
          type: 'dialogue',
          lines: [
            { speaker: 'Ana', text: 'Hi! I {{am}} Ana.' },
            { speaker: 'Tom', text: 'Nice to meet you.' },
          ],
        }),
      ])
    );
    expect(result.lesson.pages[0].blocks[0].lines).toEqual([
      { speaker: 'Ana', text: 'Hi! I _____ Ana.' },
      { speaker: 'Tom', text: 'Nice to meet you.' },
    ]);
    expect(result.lesson.answers[0].lines).toEqual(['Hi! I **am** Ana.']);
    expect(issuesOf(lesson([page({ type: 'dialogue', lines: [{ speaker: 'A' }] })]))).toEqual([
      'pages[0].blocks[0].lines[0].text lessonMissing',
    ]);
  });
  it('reads number line points and jumps inside the line', () => {
    const result = blocksOf(
      lesson([
        page({
          type: 'numberLine',
          from: 0,
          to: 10,
          points: [{ at: 2.5, label: 'A' }],
          jumps: [{ from: 2, to: 5, label: '+3' }],
        }),
      ])
    );
    const [line] = result.lesson.pages[0].blocks;
    expect(line.points).toEqual([{ at: 2.5, label: 'A', color: 'blue' }]);
    expect(line.jumps).toEqual([{ from: 2, to: 5, label: '+3' }]);
    expect(
      issuesOf(
        lesson([
          page({ type: 'numberLine', from: 0, to: 5, points: [{ at: 6 }], jumps: [{ from: -1 }] }),
        ])
      )
    ).toEqual([
      'pages[0].blocks[0].points[0].at lessonOutside',
      'pages[0].blocks[0].jumps[0].from lessonOutside',
      'pages[0].blocks[0].jumps[0].to lessonNotNumber',
    ]);
  });
  it('reads numbered axes with points and segments', () => {
    const result = blocksOf(
      lesson([
        page({
          type: 'axes',
          x: [-5, 5],
          y: [0, 6],
          points: [
            { x: 1, y: 1, label: 'A' },
            { x: 4, y: 1, label: 'B', color: 'rose' },
          ],
          segments: [['A', 'B']],
        }),
      ])
    );
    const [axes] = result.lesson.pages[0].blocks;
    expect(axes.range).toEqual({ x: [-5, 5], y: [0, 6] });
    expect(axes.points[1]).toEqual({ at: 4, y: 1, label: 'B', color: 'rose' });
    expect(axes.segments).toEqual([[0, 1]]);
    // Points alone get a range that holds them: at least -5 to 5.
    const auto = blocksOf(lesson([page({ type: 'axes', points: [{ x: 7, y: -2 }] })]));
    expect(auto.lesson.pages[0].blocks[0].range).toEqual({ x: [-7, 7], y: [-7, 7] });
    expect(
      issuesOf(
        lesson([
          page({
            type: 'axes',
            x: [1, 5],
            y: [-3, 3],
            points: [{ x: 0, y: 4, label: 'P' }],
            segments: [['P', 'Q']],
          }),
        ])
      )
    ).toEqual([
      'pages[0].blocks[0].x lessonAxisRange',
      'pages[0].blocks[0].points[0].y lessonOutside',
      'pages[0].blocks[0].segments[0] lessonUnknownPoint',
    ]);
  });
  it('reads fraction bars and grids', () => {
    const result = blocksOf(
      lesson([
        page(
          { type: 'parts', items: [{ parts: 4, shaded: 3, label: '3/4' }] },
          { type: 'parts', shape: 'grid', items: [{ rows: 3, columns: 4, shaded: 12 }] }
        ),
      ])
    );
    const [bar, grid] = result.lesson.pages[0].blocks;
    expect(bar).toEqual({
      type: 'parts',
      shape: 'bar',
      items: [{ rows: 1, columns: 4, shaded: 3, label: '3/4', color: 'blue' }],
    });
    expect(grid.items[0]).toMatchObject({ rows: 3, columns: 4, shaded: 12 });
    expect(
      issuesOf(
        lesson([
          page(
            { type: 'parts', items: [{ parts: 4, shaded: 5 }, { shaded: 1 }] },
            { type: 'parts', shape: 'grid', items: [{ rows: 13, columns: 2 }] }
          ),
        ])
      )
    ).toEqual([
      'pages[0].blocks[0].items[0].shaded lessonBadRange',
      'pages[0].blocks[0].items[1].parts lessonMissing',
      'pages[0].blocks[1].items[0].rows lessonBadRange',
    ]);
  });
});

describe('turned shapes', () => {
  const read = (item) =>
    parseLesson(
      JSON.stringify({
        format: 'zoni-lesson',
        version: 1,
        title: 'T',
        pages: [{ blocks: [{ type: 'shapes', items: [item] }] }],
      })
    );
  it('reads a right triangle and its rotation in degrees', () => {
    const { lesson } = read({ shape: 'rightTriangle', rotation: 450 });
    expect(lesson.pages[0].blocks[0].items[0]).toMatchObject({
      shape: 'rightTriangle',
      rotation: 90,
    });
  });
  it('reports a rotation that is not a number', () => {
    const result = read({ shape: 'triangle', rotation: 'left' });
    expect(JSON.stringify(result)).toContain('.rotation');
  });
});
