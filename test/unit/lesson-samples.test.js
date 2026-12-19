import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseLesson } from '../../src/lesson/lesson-format.ts';
import { buildLessonBoard, withAnswers } from '../../src/lesson/lesson-layout.ts';

// Sample lessons teachers can import to try Import lesson…; they must stay valid.
const folder = resolve(process.cwd(), 'samples/lessons');
const samples = readdirSync(folder).filter((name) => name.endsWith('.json'));
const measuring = () => ({
  font: '',
  save() {},
  restore() {},
  measureText: (text) => ({ width: text.length * 12 }),
});

describe('sample lessons', () => {
  it('exist', () => expect(samples.length).toBeGreaterThanOrEqual(6));
  it.each(samples)('%s imports cleanly', (name) => {
    const result = parseLesson(readFileSync(resolve(folder, name), 'utf8'));
    expect(result.ok, JSON.stringify(result.issues)).toBe(true);
    expect(result.warnings).toEqual([]);
    const { board, warnings } = buildLessonBoard(measuring(), result.lesson, {
      fallbackName: 'Board',
      template: true,
    });
    expect(board.pages).toHaveLength(withAnswers(result.lesson).length);
    expect(warnings).toEqual([]);
    for (const page of board.pages) expect(page.commands.length).toBeGreaterThan(0);
  });
  // Samples model the guidance in llms.txt: goals first, emphasis, an answer key last.
  it.each(samples)('%s follows the lesson guidance', (name) => {
    const text = readFileSync(resolve(folder, name), 'utf8');
    const { pages } = JSON.parse(text);
    expect(JSON.stringify(pages[0])).toMatch(/By the end you can|Al final podrás/);
    expect(text).toMatch(/\*\*\S/);
    // The answer key is the board's own (from gaps, matching and order), on the last page.
    const { lesson } = parseLesson(text);
    expect(lesson.answers.length).toBeGreaterThan(0);
    expect(withAnswers(lesson).at(-1).title).toMatch(/^(Answers|Respuestas)$/);
  });
});
