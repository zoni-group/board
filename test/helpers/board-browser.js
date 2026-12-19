import { getBoardLibrary, loadBoardDrawing, saveBoardDrawing } from '../../src/board/storage.ts';
/**
 * Waits until the board has saved what was drawn. Pen strokes are saved once the writer
 * pauses, and `#boards[data-saving]` is set until then.
 */
export async function savedBoard(timeout = 5000) {
  const until = Date.now() + timeout;
  while (document.querySelector('#boards')?.hasAttribute('data-saving')) {
    if (Date.now() > until) throw new Error('The board did not finish saving');
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
}
// Wait for the board controls to be enabled before calling this after navigation.
// Page load can finish while IndexedDB restoration still uses a temporary board ID.
export async function activeBoard() {
  await savedBoard();
  return loadBoardDrawing(
    document.querySelector('#boards')?.dataset.boardId ?? (await getBoardLibrary()).activeBoardId
  );
}
export async function seedBoard(state) {
  for (let attempt = 0; attempt < 5; attempt++) {
    const board = await activeBoard();
    try {
      return await saveBoardDrawing(
        board.id,
        { commands: [], redoCommands: [], viewport: null, draft: null, ...state },
        board.revision
      );
    } catch (error) {
      if (error.message !== 'boardConflict') throw error;
    }
  }
  throw new Error('Could not seed a busy board');
}
