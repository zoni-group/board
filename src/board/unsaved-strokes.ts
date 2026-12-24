import { normalizeCommand, normalizeCommands } from './model.ts';
import type { BoardCommand } from './model.ts';
import { loadJson, removeStoredValue, saveJson } from '../shared/storage.ts';

/**
 * Pen strokes are saved to IndexedDB once the writer pauses. A save started while the page is
 * closing or reloading may not finish, so the strokes not stored yet are also kept here, in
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
 * A command in the form it has once stored and loaded again: loading builds each command
 * afresh, so its keys can come in another order than in the drawing that saved it.
 */
const storedForm = (command: BoardCommand | undefined) =>
  JSON.stringify(command ? normalizeCommand(command) : null);

/**
 * Keeps the strokes after the first `stored` commands in `history`. Only pen and eraser strokes
 * are kept: after an unsaved change of another kind, only the strokes drawn since, which come
 * back if that change's own save landed.
 */
export function keepUnsavedStrokes(
  boardId: string,
  pageId: string,
  history: readonly BoardCommand[],
  stored: number
): boolean {
  let base = history.length;
  while (base > stored && history[base - 1].type === 'stroke') base--;
  const commands = history.slice(base);
  if (!commands.length) return false;
  const last = storedForm(history[base - 1]);
  const entry: UnsavedStrokes = { pageId, base, last, commands };
  return saveJson(keyOf(boardId), entry);
}

/** Forgets kept strokes once a save has stored them. */
export function forgetUnsavedStrokes(boardId: string): void {
  removeStoredValue(keyOf(boardId));
}

/**
 * The kept strokes missing from the page as it was loaded. A save that was running when they
 * were kept may have landed since and stored the first of them, or all. None come back when the
 * page changed in another way, as when another tab drew on it. Kept strokes are forgotten
 * either way.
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
    typeof entry.base !== 'number' ||
    entry.base > history.length ||
    entry.last !== storedForm(history[entry.base - 1])
  )
    return [];
  const strokes = normalizeCommands(entry.commands).filter((command) => command.type === 'stroke');
  const landed = history.slice(entry.base);
  if (landed.some((command, index) => storedForm(command) !== storedForm(strokes[index])))
    return [];
  return strokes.slice(landed.length);
}
