import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseLesson } from '../../src/lesson/lesson-format.ts';
import { buildLessonBoard } from '../../src/lesson/lesson-layout.ts';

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
    const board = buildLessonBoard(measuring(), result.lesson, {
      fallbackName: 'Board',
      template: true,
    });
    expect(board.pages).toHaveLength(result.lesson.pages.length);
    for (const page of board.pages) expect(page.commands.length).toBeGreaterThan(0);
  });
});
