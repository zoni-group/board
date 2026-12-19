import { normalizeCommand, normalizeCommands } from './model.ts';
import type { BoardCommand } from './model.ts';
import { loadJson, removeStoredValue, saveJson } from '../shared/storage.ts';

/**
 * Pen strokes are saved to IndexedDB once the writer pauses. A save started while the page is
 * closing or reloading doesn't finish, so the strokes still waiting are also kept here, in
 * synchronous localStorage, and added back the next time the board opens.
 */
export interface UnsavedStrokes {
  pageId: string;
  /** How many commands the page had saved before these strokes. */
  base: number;
  /** The last of those saved commands, to tell the same history from another of equal length. */
  last: string;
  commands: BoardCommand[];
}

const keyOf = (boardId: string) => `vatio_board_unsaved_strokes:${boardId}`;
/**
 * The last saved command, in the form it has once stored and loaded again: loading builds each
 * command afresh, so its keys can come in another order than in the drawing that saved it.
 */
const lastOf = (history: readonly BoardCommand[], base: number) => {
  const command = history[base - 1];
  return JSON.stringify(command ? normalizeCommand(command) : null);
};

/** Keeps the strokes after `base` in `history`. Only pen and eraser strokes are kept. */
export function keepUnsavedStrokes(
  boardId: string,
  pageId: string,
  history: readonly BoardCommand[],
  base: number
): boolean {
  const commands = history.slice(base);
  if (!commands.length || commands.some((command) => command.type !== 'stroke')) return false;
  const entry: UnsavedStrokes = { pageId, base, last: lastOf(history, base), commands };
  return saveJson(keyOf(boardId), entry);
}

/** Forgets kept strokes once a save has stored them. */
export function forgetUnsavedStrokes(boardId: string): void {
  removeStoredValue(keyOf(boardId));
}

/**
 * The kept strokes for the page as it was loaded, or none when the stored page has changed
 * since they were kept (the save landed after all, or another tab drew on it). Kept strokes are
 * forgotten either way.
 */
export function takeUnsavedStrokes(
  boardId: string,
  pageId: string,
  history: readonly BoardCommand[]
): BoardCommand[] {
  const entry = loadJson(keyOf(boardId)) as Partial<UnsavedStrokes> | null;
  if (entry === null) return [];
  forgetUnsavedStrokes(boardId);
  if (
    !entry ||
    entry.pageId !== pageId ||
    entry.base !== history.length ||
    entry.last !== lastOf(history, history.length)
  )
    return [];
  return normalizeCommands(entry.commands).filter((command) => command.type === 'stroke');
}
