import { beforeEach, describe, expect, it } from 'vitest';
import {
  forgetUnsavedStrokes,
  keepUnsavedStrokes,
  takeUnsavedStrokes,
} from '../../src/board/unsaved-strokes.ts';

const pen = (id) => ({
  type: 'stroke',
  tool: 'pen',
  id,
  size: 6,
  inkRaw: '#111827',
  points: [
    { x: 10, y: 20 },
    { x: 30, y: 40 },
  ],
  z: 1,
});
const eraser = {
  type: 'stroke',
  tool: 'eraser',
  size: 20,
  inkRaw: '#000000',
  points: [{ x: 10, y: 20 }],
};

describe('strokes kept while a page closes', () => {
  beforeEach(() => localStorage.clear());

  it('gives back the strokes drawn after the saved ones, once', () => {
    const saved = [pen('a'), pen('b')];
    expect(keepUnsavedStrokes('board', 'page', [...saved, pen('c'), eraser], 2)).toBe(true);
    expect(takeUnsavedStrokes('board', 'page', structuredClone(saved))).toEqual([pen('c'), eraser]);
    expect(takeUnsavedStrokes('board', 'page', saved)).toEqual([]);
  });

  it('matches the saved history as loaded again, whatever order its keys come in', () => {
    const drawn = pen('a');
    keepUnsavedStrokes('board', 'page', [drawn, pen('b')], 1);
    // Loading builds each command afresh: same values, keys in another order.
    const { type, size, inkRaw, points, tool, id, z } = drawn;
    const loaded = { type, size, inkRaw, points, tool, id, z };
    expect(JSON.stringify(loaded)).not.toBe(JSON.stringify(drawn));
    expect(takeUnsavedStrokes('board', 'page', [loaded])).toEqual([pen('b')]);
  });

  it('keeps them for one board only, and drops them for another page', () => {
    keepUnsavedStrokes('board', 'page', [pen('a')], 0);
    expect(takeUnsavedStrokes('other', 'page', [])).toEqual([]);
    expect(takeUnsavedStrokes('board', 'page-2', [])).toEqual([]);
    // Looking at the wrong page forgets them: they belong to a history that is gone.
    expect(takeUnsavedStrokes('board', 'page', [])).toEqual([]);
  });

  it('drops them when the stored page changed since: the save landed, or another tab drew', () => {
    keepUnsavedStrokes('board', 'page', [pen('a'), pen('b')], 1);
    expect(takeUnsavedStrokes('board', 'page', [pen('a'), pen('b')])).toEqual([]);
    keepUnsavedStrokes('board', 'page', [pen('a'), pen('b')], 1);
    expect(takeUnsavedStrokes('board', 'page', [pen('x')])).toEqual([]);
  });

  it('gives back only the strokes a save that landed later did not store', () => {
    const drawn = [pen('a'), pen('b'), pen('c')];
    keepUnsavedStrokes('board', 'page', drawn, 1);
    expect(takeUnsavedStrokes('board', 'page', drawn.slice(0, 2))).toEqual([pen('c')]);
    keepUnsavedStrokes('board', 'page', drawn, 1);
    expect(takeUnsavedStrokes('board', 'page', [pen('a'), pen('x')])).toEqual([]);
    keepUnsavedStrokes('board', 'page', drawn, 1);
    expect(takeUnsavedStrokes('board', 'page', [...drawn, pen('d')])).toEqual([]);
  });

  it('keeps the strokes after an unsaved change of another kind, for when that one landed', () => {
    const history = [pen('a'), { type: 'clear' }, pen('b')];
    expect(keepUnsavedStrokes('board', 'page', history, 1)).toBe(true);
    expect(takeUnsavedStrokes('board', 'page', history.slice(0, 2))).toEqual([pen('b')]);
    keepUnsavedStrokes('board', 'page', history, 1);
    expect(takeUnsavedStrokes('board', 'page', history.slice(0, 1))).toEqual([]);
  });

  it('forgets them after a save', () => {
    keepUnsavedStrokes('board', 'page', [pen('a')], 0);
    forgetUnsavedStrokes('board');
    expect(takeUnsavedStrokes('board', 'page', [])).toEqual([]);
  });

  it('keeps only strokes, and nothing when nothing waits', () => {
    expect(keepUnsavedStrokes('board', 'page', [pen('a')], 1)).toBe(false);
    expect(keepUnsavedStrokes('board', 'page', [{ type: 'clear' }], 0)).toBe(false);
    localStorage.setItem(
      'vatio_board_unsaved_strokes:board',
      JSON.stringify({ pageId: 'page', base: 0, last: 'null', commands: [{ type: 'nope' }] })
    );
    expect(takeUnsavedStrokes('board', 'page', [])).toEqual([]);
  });
});
