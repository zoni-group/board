import { describe, expect, it } from 'vitest';
import { checkLesson, estimatingContext } from '../../src/lesson/lesson-check.ts';
import { translate } from '../../src/i18n.ts';

const describeIssue = (issue) => translate('en', issue.key, issue.params);
const lesson = (pages, extra = {}) =>
  JSON.stringify({ format: 'zoni-lesson', version: 1, title: 'Check', pages, ...extra });

describe('checking a lesson file for coding agents', () => {
  it('reports a clean lesson with its page heights and generated answers page', () => {
    const { code, report } = checkLesson(
      lesson([{ title: 'Gaps', blocks: [{ type: 'text', text: 'I {{am}} here.' }] }]),
      describeIssue
    );
    expect(code).toBe(0);
    expect(report[0]).toBe('"Check": 2 page(s), the last one the answers made by the board');
    expect(report[2]).toMatch(/^ {2}1\. Gaps: about \d+$/);
    expect(report[3]).toMatch(/^ {2}2\. Answers: about \d+$/);
    expect(report.at(-1)).toBe('Ready to import.');
  });
  it('fails with the problems a teacher would see, in English', () => {
    const { code, report } = checkLesson(
      lesson([{ blocks: [{ type: 'axes', x: [1, 5] }] }]),
      describeIssue
    );
    expect(code).toBe(1);
    expect(report).toEqual([
      'Not importable. Fix these and check again:',
      '  - pages[0].blocks[0].x: must be two whole numbers, from -10 to 10, with 0 between them',
    ]);
    expect(checkLesson('not json', describeIssue).code).toBe(1);
  });
  it('passes with notes for skipped blocks and long pages', () => {
    const long = { type: 'space', lines: 10 };
    const { code, report } = checkLesson(
      lesson([{ title: 'Long', blocks: [long, long, { type: 'video' }] }]),
      describeIssue
    );
    expect(code).toBe(2);
    expect(report).toContain('Imports, with notes worth fixing:');
    expect(report.some((line) => line.includes('long page'))).toBe(true);
    expect(report.some((line) => line.includes('video'))).toBe(true);
  });
  it('estimates text a little wider in bold', () => {
    const ctx = estimatingContext();
    ctx.font = '20px sans-serif';
    const plain = ctx.measureText('abcd').width;
    ctx.font = 'bold 20px sans-serif';
    expect(plain).toBe(44);
    expect(ctx.measureText('abcd').width).toBe(48);
  });
});
