import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { renderAiPage } from '../../build/ai-page.js';
import {
  BLOCK_TYPES,
  COLOR_NAMES,
  LESSON_LIMITS,
  PAPERS,
  SHAPE_NAMES,
  parseLesson,
} from '../../src/lesson/lesson-format.ts';
import { buildLessonBoard, withAnswers } from '../../src/lesson/lesson-layout.ts';

// The instructions chatbots read must stay in step with what Import lesson… accepts.
const read = (path) => readFileSync(resolve(process.cwd(), 'public', path), 'utf8');
const instructions = read('llms.txt');
const schema = JSON.parse(read('lesson-format/v1.json'));
const examples = [...instructions.matchAll(/```json\n([\s\S]*?)```/g)].map((match) => match[1]);
const measuring = () => ({
  font: '',
  save() {},
  restore() {},
  measureText: (text) => ({ width: text.length * 12 }),
});

describe('instructions for chatbots', () => {
  it('serves the same text at /ai/ as at /llms.txt (run `npm run docs:ai` after editing)', () => {
    expect(read('ai/index.html')).toBe(renderAiPage(instructions));
  });
  it('has examples that import cleanly', () => {
    expect(examples.length).toBeGreaterThanOrEqual(3);
    for (const example of examples) {
      const result = parseLesson(example);
      expect(result.ok, JSON.stringify(result.issues)).toBe(true);
      expect(result.warnings).toEqual([]);
      const { board, warnings } = buildLessonBoard(measuring(), result.lesson, {
        fallbackName: 'Board',
        template: true,
      });
      expect(board.pages).toHaveLength(withAnswers(result.lesson).length);
      expect(warnings).toEqual([]);
    }
  });
  it('has examples that use every block type, gaps and paper', () => {
    const lessons = examples.map((example) => JSON.parse(example));
    const used = new Set(
      lessons.flatMap((l) => l.pages.flatMap((p) => p.blocks.map((b) => b.type)))
    );
    expect([...used].sort()).toEqual([...BLOCK_TYPES].sort());
    expect(examples.join('\n')).toMatch(/\{\{[^}]+\}\}/);
    expect(lessons.some((l) => l.paper === 'grid')).toBe(true);
    const all = examples.join('\n');
    for (const field of ['"points"', '"segments"', '"x": [']) expect(all).toContain(field);
  });
  it('teaches how to make a good lesson, and shows it in the examples', () => {
    expect(instructions).toContain('## How to make a good lesson');
    expect(instructions).toContain('"Answers"');
    expect(instructions).toContain('https://board.zoni.edu/lesson-format/v1.json');
    const all = examples.join('\n');
    for (const marker of [/\*\*\S/, /(^|[^*])\*[^*\s]/m, /==\S/]) expect(all).toMatch(marker);
    expect(instructions).toContain('{{goes}}');
  });
  it('documents every block type, shape and color the app accepts', () => {
    for (const name of [...BLOCK_TYPES, ...SHAPE_NAMES, ...COLOR_NAMES])
      expect(instructions).toContain(`"${name}"`);
  });
  it('has a schema with the same block types, choices and limits', () => {
    const block = schema.$defs.block;
    expect(block.properties.type.enum).toEqual([...BLOCK_TYPES]);
    expect(block.oneOf.map((variant) => variant.properties.type.const)).toEqual([...BLOCK_TYPES]);
    expect(schema.$defs.color.enum).toEqual([...COLOR_NAMES]);
    const variant = (type) => block.oneOf.find((v) => v.properties.type.const === type).properties;
    expect(variant('shapes').items.items.properties.shape.enum).toEqual([...SHAPE_NAMES]);
    expect(schema.properties.title.maxLength).toBe(LESSON_LIMITS.title);
    expect(schema.properties.pages.maxItems).toBe(LESSON_LIMITS.pages);
    expect(schema.$defs.page.properties.blocks.maxItems).toBe(LESSON_LIMITS.blocks);
    expect(variant('text').text.maxLength).toBe(LESSON_LIMITS.text);
    expect(variant('bullets').items.maxItems).toBe(LESSON_LIMITS.bullets);
    expect(variant('bullets').items.items.maxLength).toBe(LESSON_LIMITS.bullet);
    expect(variant('table').rows.maxItems).toBe(LESSON_LIMITS.rows);
    expect(variant('table').rows.items.maxItems).toBe(LESSON_LIMITS.columns);
    expect(variant('table').rows.items.items.maxLength).toBe(LESSON_LIMITS.cell);
    expect(variant('shapes').items.maxItems).toBe(LESSON_LIMITS.shapes);
    expect(variant('numberLine').labels.maxItems).toBe(LESSON_LIMITS.intervals + 1);
    expect(variant('space').lines.maximum).toBe(LESSON_LIMITS.spaceLines);
    expect(variant('dialogue').lines.maxItems).toBe(LESSON_LIMITS.dialogueLines);
    expect(variant('dialogue').lines.items.properties.speaker.maxLength).toBe(
      LESSON_LIMITS.speaker
    );
    expect(variant('matching').pairs.maxItems).toBe(LESSON_LIMITS.pairs);
    expect(variant('order').items.maxItems).toBe(LESSON_LIMITS.orderItems);
    expect(variant('numberLine').points.maxItems).toBe(LESSON_LIMITS.marks);
    expect(variant('numberLine').jumps.maxItems).toBe(LESSON_LIMITS.jumps);
    expect(variant('axes').points.maxItems).toBe(LESSON_LIMITS.marks);
    expect(variant('axes').segments.maxItems).toBe(LESSON_LIMITS.segments);
    expect(schema.$defs.range.items.maximum).toBe(LESSON_LIMITS.axisRange);
    expect(variant('parts').items.maxItems).toBe(LESSON_LIMITS.models);
    expect(variant('parts').items.items.properties.parts.maximum).toBe(LESSON_LIMITS.parts);
    expect(variant('parts').items.items.properties.rows.maximum).toBe(LESSON_LIMITS.gridSide);
    expect(schema.properties.paper.enum).toEqual([...PAPERS]);
    expect(schema.$defs.label.maxLength).toBe(LESSON_LIMITS.label);
    // The examples are valid against the schema's required fields too.
    for (const example of examples) {
      const lesson = JSON.parse(example);
      for (const field of schema.required) expect(lesson).toHaveProperty(field);
    }
  });
});
