import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { IDBObjectStore } from 'fake-indexeddb';
import { freshLibrary, rawDatabase } from '../helpers/library-db.js';
import {
  initializeLibrary,
  getBoardLibrary,
  createBoard,
  deleteBoard,
  renameBoard,
  setActiveBoard,
  loadBoardDrawing,
  saveBoardDrawing,
  createBoardSession,
  putAssetRecord,
  getAssetRecord,
  importBoardRecords,
  emptyBoard,
  closeLibraryDatabase,
  updateBoardBackground,
  normalizeBoardDocument,
  toStoredBoard,
  boardAssetIds,
  compactBoardHistory,
  compactStoredBoard,
  pruneBoardAssets,
  setBoardTemplate,
  copyBoard,
} from '../../src/board/storage.ts';
import { textObject } from '../helpers/text-fixture.js';
let first;
beforeEach(async () => {
  first = await freshLibrary();
});
afterEach(async () => {
  await closeLibraryDatabase();
  vi.unstubAllGlobals();
});
const state = (extra = {}) => ({
  commands: [],
  redoCommands: [],
  viewport: null,
  draft: null,
  ...extra,
});
const stroke = {
  type: 'stroke',
  tool: 'pen',
  id: 's',
  size: 6,
  inkRaw: '#111827',
  points: [{ x: 20, y: 30 }],
};

describe('fresh board library', () => {
  it('preserves full-length names and keeps generated duplicate names within the limit', async () => {
    const name = 'n'.repeat(100),
      original = await createBoard(name),
      copy = await createBoard(name);
    expect(original.name).toBe(name);
    expect(copy.name).toHaveLength(100);
    expect(copy.name.endsWith(' (2)')).toBe(true);
  });
  it('does not advance revisions for unchanged sessions or invalidate another tab unnecessarily', async () => {
    const error = vi.fn(),
      a = createBoardSession(first, error),
      b = createBoardSession(first, error);
    expect(await a.save()).toBe(true);
    expect((await loadBoardDrawing(first.id)).revision).toBe(0);
    b.update(state({ commands: [stroke] }));
    expect(await b.save()).toBe(true);
    expect(await a.save()).toBe(true);
    expect(error).not.toHaveBeenCalled();
    a.update(state({ commands: [{ ...stroke, id: 'other' }] }));
    expect(await a.save()).toBe(false);
    expect((await loadBoardDrawing(first.id)).commands).toEqual([stroke]);
  });
  it('creates one blank current board and reopens it without migration', async () => {
    localStorage.setItem('vatio_board_drawing_v5', JSON.stringify({ commands: [stroke] }));
    expect((await initializeLibrary()).id).toBe(first.id);
    expect(first).toMatchObject({ name: 'Board 1', commands: [], redoCommands: [], revision: 0 });
    expect((await getBoardLibrary()).boards).toHaveLength(1);
  });
  it('creates, renames and reopens independent boards and their full state', async () => {
    const draft = { token: 'draft', object: textObject(), original: null };
    const saved = await saveBoardDrawing(
      first.id,
      state({
        commands: [stroke],
        redoCommands: [{ type: 'clear' }],
        viewport: { center: { x: -30, y: 50 }, zoom: 2 },
        draft,
      }),
      0
    );
    const second = await createBoard();
    expect(second.name).toBe('Board 2');
    expect(second.commands).toEqual([]);
    await renameBoard(first.id, '  Lesson A  ');
    await setActiveBoard(first.id);
    expect(await initializeLibrary()).toEqual({ ...saved, name: 'Lesson A' });
    expect((await loadBoardDrawing(second.id)).commands).toEqual([]);
  });
  it('keeps a page background per board without advancing the drawing revision', async () => {
    expect(first.background).toEqual({ pattern: 'blank', spacing: 'medium', color: 'auto' });
    const grid = { pattern: 'grid', spacing: 'small', color: 'cream' };
    expect(await updateBoardBackground(first.id, grid)).toEqual(grid);
    const loaded = await loadBoardDrawing(first.id);
    expect(loaded.background).toEqual(grid);
    expect(loaded.revision).toBe(first.revision);
    // A drawing save from an open session keeps the stored background.
    const saved = await saveBoardDrawing(first.id, state({ commands: [stroke] }), 0);
    expect(saved.background).toEqual(grid);
    const second = await createBoard();
    expect(second.background.pattern).toBe('blank');
    await expect(updateBoardBackground('missing', grid)).rejects.toThrow('boardDeleted');
  });
  it('loads boards stored without a background, or with an invalid one, using the default', () => {
    const { background, ...stored } = emptyBoard('Old');
    expect(background.pattern).toBe('blank');
    expect(normalizeBoardDocument(stored).background).toEqual({
      pattern: 'blank',
      spacing: 'medium',
      color: 'auto',
    });
    expect(
      normalizeBoardDocument({ ...stored, background: { pattern: 'stripes', color: 'black' } })
        .background
    ).toEqual({ pattern: 'blank', spacing: 'medium', color: 'black' });
  });
  it('serializes concurrent catalog updates rather than losing newly created boards', async () => {
    const boards = await Promise.all([createBoard(), createBoard(), createBoard()]);
    expect(new Set(boards.map((b) => b.name)).size).toBe(3);
    expect((await getBoardLibrary()).boards).toHaveLength(4);
  });
  it('rejects stale writes and cannot resurrect a deleted board', async () => {
    await saveBoardDrawing(first.id, state({ commands: [stroke] }), 0);
    await expect(saveBoardDrawing(first.id, state(), 0)).rejects.toThrow('boardConflict');
    expect((await loadBoardDrawing(first.id)).commands).toEqual([stroke]);
    await deleteBoard(first.id);
    await expect(saveBoardDrawing(first.id, state(), 1)).rejects.toThrow('boardDeleted');
    expect((await getBoardLibrary()).boards[0].id).not.toBe(first.id);
  });
  it('uses atomic rollback when a save fails after another record was written', async () => {
    const original = IDBObjectStore.prototype.put;
    vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(function (...args) {
      if (this.name === 'meta') throw new DOMException('Full', 'QuotaExceededError');
      return original.apply(this, args);
    });
    await expect(saveBoardDrawing(first.id, state({ commands: [stroke] }), 0)).rejects.toThrow();
    expect((await loadBoardDrawing(first.id)).commands).toEqual([]);
    expect((await getBoardLibrary()).boards[0].revision).toBe(0);
  });
  it('reports transaction aborts after a write request succeeds', async () => {
    const original = IDBObjectStore.prototype.put;
    vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(function (...args) {
      const request = original.apply(this, args);
      if (this.name === 'boards')
        request.addEventListener('success', () => this.transaction.abort());
      return request;
    });
    await expect(saveBoardDrawing(first.id, state({ commands: [stroke] }), 0)).rejects.toThrow();
    expect((await loadBoardDrawing(first.id)).commands).toEqual([]);
  });
  it('deletes only the target board and its owned media, creating a blank board when necessary', async () => {
    const second = await createBoard();
    for (const [id, boardId] of [
      ['a', first.id],
      ['b', second.id],
    ])
      await putAssetRecord({
        id,
        boardId,
        kind: 'image',
        width: 1,
        height: 1,
        blob: { bytes: new ArrayBuffer(1), type: 'image/png' },
      });
    await deleteBoard(first.id);
    expect(await getAssetRecord('a')).toBeUndefined();
    expect(await getAssetRecord('b')).toBeDefined();
    expect((await initializeLibrary()).id).toBe(second.id);
    const replacement = await deleteBoard(second.id);
    expect(replacement.id).not.toBe(second.id);
    expect(replacement.commands).toEqual([]);
    expect((await getBoardLibrary()).boards).toHaveLength(1);
    await expect(
      putAssetRecord({
        id: 'late',
        boardId: second.id,
        kind: 'image',
        width: 1,
        height: 1,
        blob: { bytes: new ArrayBuffer(1), type: 'image/png' },
      })
    ).rejects.toThrow('boardDeleted');
  });
  it('does not replace malformed documents or accept another document version', async () => {
    const db = await rawDatabase();
    await new Promise((resolve) => {
      const tx = db.transaction('boards', 'readwrite');
      tx.objectStore('boards').put({ ...first, version: 3 });
      tx.oncomplete = resolve;
    });
    db.close();
    await expect(initializeLibrary()).rejects.toThrow('invalidLibrary');
    expect((await getBoardLibrary()).boards).toHaveLength(1);
  });
  it('commits imported boards and media together and rolls back on failure or cancellation', async () => {
    const imported = emptyBoard('Board 1'),
      asset = {
        id: 'imported',
        boardId: imported.id,
        kind: 'image',
        width: 1,
        height: 1,
        blob: { bytes: new ArrayBuffer(1), type: 'image/png' },
      };
    const original = IDBObjectStore.prototype.add;
    const spy = vi.spyOn(IDBObjectStore.prototype, 'add').mockImplementation(function (...args) {
      if (this.name === 'assets') throw new Error('Full');
      return original.apply(this, args);
    });
    await expect(importBoardRecords([imported], [asset], imported.id)).rejects.toThrow();
    expect((await getBoardLibrary()).boards).toHaveLength(1);
    expect(await getAssetRecord(asset.id)).toBeUndefined();
    spy.mockRestore();
    const controller = new AbortController();
    controller.abort();
    await expect(
      importBoardRecords([imported], [asset], imported.id, controller.signal)
    ).rejects.toThrow();
    await importBoardRecords([imported], [asset], imported.id);
    expect((await initializeLibrary()).name).toBe('Board 1 (2)');
    expect(await getAssetRecord(asset.id)).toBeDefined();
  });
  it('keeps separate queues and preserves newer pending state while a save is in progress', async () => {
    const second = await createBoard(),
      a = createBoardSession(first, () => {}),
      b = createBoardSession(second, () => {});
    a.update(state({ commands: [stroke] }));
    const saving = a.save();
    a.update({ commands: [stroke, { type: 'clear' }] });
    const later = a.save();
    b.update(state({ commands: [{ type: 'text-set', object: textObject() }] }));
    expect(await b.save()).toBe(true);
    expect(await saving).toBe(true);
    expect(await later).toBe(true);
    await a.flush();
    expect((await loadBoardDrawing(first.id)).commands).toEqual([stroke, { type: 'clear' }]);
    expect((await loadBoardDrawing(second.id)).commands[0].type).toBe('text-set');
  });
});

describe('saving only what changed', () => {
  const pen = (id) => ({ ...stroke, id });
  it('skips a save when the lists are new but hold the same commands', async () => {
    const session = createBoardSession(first, () => {});
    const a = pen('a'),
      b = pen('b');
    session.update(state({ commands: [a, b] }));
    expect(await session.save()).toBe(true);
    const revision = session.record.revision;
    session.update({ commands: [a, b], redoCommands: [] });
    expect(await session.save()).toBe(true);
    // Equal commands loaded again as new objects are not a change either.
    session.update({ commands: structuredClone([a, b]) });
    expect(await session.save()).toBe(true);
    expect(session.record.revision).toBe(revision);
  });
  it('saves a new command, a moved view, an undo, and a replaced page', async () => {
    const session = createBoardSession(first, () => {});
    const a = pen('a'),
      b = pen('b');
    const saves = async (change) => {
      const before = session.record.revision;
      session.update(change);
      expect(await session.save()).toBe(true);
      return session.record.revision > before;
    };
    expect(await saves(state({ commands: [a] }))).toBe(true);
    expect(await saves({ commands: [a, b] })).toBe(true);
    expect(await saves({ viewport: { zoom: 2, center: { x: 1, y: 2 } } })).toBe(true);
    expect(await saves({ commands: [a], redoCommands: [b] })).toBe(true);
    const page = { id: 'page-2', commands: [], redoCommands: [], viewport: null };
    const open = { id: first.pages[0].id, commands: [], redoCommands: [], viewport: null };
    expect(await saves({ pages: [open, page], pageIndex: 0 })).toBe(true);
    expect(await saves({ pages: [open, { ...page, commands: [b] }] })).toBe(true);
    expect((await loadBoardDrawing(first.id)).pages[1].commands).toEqual([b]);
    // The open page's stale entry in the page list is not a change.
    expect(await saves({ pages: [{ ...open, commands: [b] }, session.record.pages[1]] })).toBe(
      false
    );
  });
  it('saves the state as it was asked for, even if the view object is changed later', async () => {
    const session = createBoardSession(first, () => {});
    const viewport = { zoom: 2, center: { x: 1, y: 2 } };
    session.update(state({ commands: [pen('a')], viewport }));
    const saving = session.save();
    viewport.zoom = 3;
    expect(await saving).toBe(true);
    expect((await loadBoardDrawing(first.id)).viewport.zoom).toBe(2);
  });
});

describe('lesson pages', () => {
  const page = (id, commands = [], viewport = null) => ({
    id,
    commands,
    redoCommands: [],
    viewport,
  });
  async function storedRecord(id) {
    const db = await rawDatabase();
    const value = await new Promise((resolve) => {
      const request = db.transaction('boards').objectStore('boards').get(id);
      request.onsuccess = () => resolve(request.result);
    });
    db.close();
    return value;
  }

  it('loads a flat board as its only page and keeps one-page boards flat', async () => {
    expect(first.pages).toEqual([page('page-1')]);
    expect(first.pageIndex).toBe(0);
    await saveBoardDrawing(first.id, state({ commands: [stroke] }), 0);
    const record = await storedRecord(first.id);
    expect(record.version).toBe(1);
    expect(record.pages).toBeUndefined();
    expect((await loadBoardDrawing(first.id)).pages[0].commands).toEqual([stroke]);
  });

  it('saves several pages as version 2, with the open page only in the flat fields', async () => {
    const other = { ...stroke, id: 'other' };
    const view = { center: { x: 10, y: 20 }, zoom: 2 };
    await saveBoardDrawing(
      first.id,
      state({
        commands: [other],
        pages: [page('page-1', [stroke], view), page('b')],
        pageIndex: 1,
      }),
      0
    );
    const record = await storedRecord(first.id);
    expect(record.version).toBe(2);
    expect(record.pageIndex).toBe(1);
    expect(record.pages).toEqual([page('page-1', [stroke], view), { id: 'b' }]);
    const loaded = await loadBoardDrawing(first.id);
    expect(loaded.commands).toEqual([other]);
    expect(loaded.pages).toEqual([page('page-1', [stroke], view), page('b', [other])]);
  });

  it('keeps the other pages when only the open page is saved', async () => {
    await saveBoardDrawing(
      first.id,
      state({ pages: [page('page-1', [stroke]), page('b')], pageIndex: 1 }),
      0
    );
    const other = { ...stroke, id: 'other' };
    await saveBoardDrawing(first.id, state({ commands: [other] }), 1);
    const loaded = await loadBoardDrawing(first.id);
    expect(loaded.pageIndex).toBe(1);
    expect(loaded.pages.map((p) => p.commands)).toEqual([[stroke], [other]]);
  });

  it('clamps the page index and rejects broken page lists', () => {
    const stored = toStoredBoard({ ...first, pages: [page('page-1'), page('b')], pageIndex: 1 });
    expect(normalizeBoardDocument({ ...stored, pageIndex: 9 }).pageIndex).toBe(1);
    expect(normalizeBoardDocument({ ...stored, pages: [] })).toBeNull();
    expect(normalizeBoardDocument({ ...stored, pages: undefined })).toBeNull();
    expect(normalizeBoardDocument({ ...stored, pages: [page('a'), page('a')] })).toBeNull();
    expect(
      normalizeBoardDocument({ ...stored, pages: [page('a', [{ type: 'nope' }]), { id: 'b' }] })
    ).toBeNull();
  });

  it('a session saves when only the page list changes', async () => {
    const session = createBoardSession(first, () => {});
    session.update({ pages: [page('page-1'), page('b')], pageIndex: 1 });
    expect(await session.save()).toBe(true);
    expect((await loadBoardDrawing(first.id)).pages).toHaveLength(2);
    expect(session.record.version).toBe(2);
  });
});

describe('unused media clean-up', () => {
  const image = (assetId, id = assetId) => ({
    type: 'content-set',
    object: {
      id,
      kind: 'image',
      assetId,
      position: { x: 0, y: 0 },
      width: 10,
      height: 10,
      title: 'x',
    },
  });
  const media = (id, boardId = first.id) => ({
    id,
    boardId,
    kind: 'image',
    width: 1,
    height: 1,
    blob: { bytes: new ArrayBuffer(1), type: 'image/png' },
  });
  const page = (id, commands = [], redoCommands = []) => ({
    id,
    commands,
    redoCommands,
    viewport: null,
  });
  const stored = async (ids) =>
    (await Promise.all(ids.map((id) => getAssetRecord(id)))).map(Boolean);

  it('finds media in history, redo, batches and closed pages', () => {
    const board = {
      ...first,
      commands: [image('a'), { type: 'batch', commands: [image('b')] }],
      redoCommands: [image('c')],
      pages: [page('page-1'), page('two', [image('d')], [image('e')])],
      pageIndex: 0,
    };
    expect([...boardAssetIds(board)].sort()).toEqual(['a', 'b', 'c', 'd', 'e']);
  });

  it('compacting keeps what follows the last Clear and drops redo', () => {
    const after = { ...stroke, id: 'after' };
    expect(compactBoardHistory({ commands: [stroke], redoCommands: [] })).toBeNull();
    expect(
      compactBoardHistory({
        commands: [image('a'), { type: 'clear' }, stroke, { type: 'clear' }, after],
        redoCommands: [image('b')],
      })
    ).toEqual({ commands: [after], redoCommands: [] });
    expect(compactBoardHistory({ commands: [stroke], redoCommands: [image('b')] })).toEqual({
      commands: [stroke],
      redoCommands: [],
    });
  });

  it('deletes only media that no page uses, and keeps the protected ones', async () => {
    const other = await createBoard('Other');
    for (const id of ['open', 'closed', 'redo', 'orphan', 'kept']) await putAssetRecord(media(id));
    await putAssetRecord(media('elsewhere', other.id));
    await saveBoardDrawing(
      first.id,
      state({
        commands: [image('open')],
        redoCommands: [image('redo')],
        pages: [page('page-1'), page('two', [image('closed')])],
        pageIndex: 0,
      }),
      0
    );
    expect(await pruneBoardAssets(first.id, new Set(['kept']))).toBe(1);
    expect(await stored(['open', 'closed', 'redo', 'orphan', 'kept', 'elsewhere'])).toEqual([
      true,
      true,
      true,
      false,
      true,
      true,
    ]);
  });

  it('compacts a stored board, bumps its revision and frees media before the Clear', async () => {
    await putAssetRecord(media('before'));
    await putAssetRecord(media('after'));
    await saveBoardDrawing(
      first.id,
      state({ commands: [image('before'), { type: 'clear' }, image('after')] }),
      0
    );
    expect(await compactStoredBoard(first.id)).toBe(1);
    const board = await loadBoardDrawing(first.id);
    expect(board.revision).toBe(2);
    expect(board.commands).toEqual([image('after')]);
    expect(await stored(['before', 'after'])).toEqual([false, true]);
    // Nothing left to compact: the revision stays.
    expect(await compactStoredBoard(first.id)).toBe(0);
    expect((await loadBoardDrawing(first.id)).revision).toBe(2);
  });
});
describe('lesson templates', () => {
  const image = (assetId, id = assetId) => ({
    type: 'content-set',
    object: {
      id,
      kind: 'image',
      assetId,
      position: { x: 0, y: 0 },
      width: 10,
      height: 10,
      title: 'x',
    },
  });
  const media = (id, boardId = first.id) => ({
    id,
    boardId,
    kind: 'image',
    width: 1,
    height: 1,
    blob: { bytes: new Uint8Array([7]).buffer, type: 'image/png' },
  });
  const summaryOf = async (id) => (await getBoardLibrary()).boards.find((b) => b.id === id);

  it('marks and unmarks a template without a new revision, and drawing saves keep the mark', async () => {
    await saveBoardDrawing(first.id, state({ commands: [stroke] }), 0);
    expect(await setBoardTemplate(first.id, true)).toMatchObject({ id: first.id, template: true });
    expect(await loadBoardDrawing(first.id)).toMatchObject({ template: true, revision: 1 });
    expect(await summaryOf(first.id)).toMatchObject({ template: true });
    await saveBoardDrawing(first.id, state({ commands: [stroke, { ...stroke, id: 't' }] }), 1);
    expect((await loadBoardDrawing(first.id)).template).toBe(true);
    await setBoardTemplate(first.id, false);
    expect(await loadBoardDrawing(first.id)).not.toHaveProperty('template');
    expect(await summaryOf(first.id)).not.toHaveProperty('template');
    await expect(setBoardTemplate('missing', true)).rejects.toThrow('boardDeleted');
  });
  it('keeps only a true template mark when loading', () => {
    const record = toStoredBoard(first);
    expect(normalizeBoardDocument({ ...record, template: true }).template).toBe(true);
    for (const template of ['yes', 1, false, null])
      expect(normalizeBoardDocument({ ...record, template })).not.toHaveProperty('template');
  });
  it('starts a clean copy with its own media and leaves the master untouched', async () => {
    await putAssetRecord(media('kept'));
    await putAssetRecord(media('cleared'));
    await putAssetRecord(media('redo'));
    await saveBoardDrawing(
      first.id,
      state({
        commands: [image('cleared'), { type: 'clear' }, stroke, image('kept')],
        redoCommands: [image('redo')],
        draft: null,
        pages: [
          { id: 'page-1', commands: [], redoCommands: [], viewport: null },
          { id: 'two', commands: [image('kept', 'again')], redoCommands: [stroke], viewport: null },
        ],
        pageIndex: 0,
      }),
      0
    );
    await updateBoardBackground(first.id, { pattern: 'grid', color: '#fef3c7' });
    await setBoardTemplate(first.id, true);
    const master = await loadBoardDrawing(first.id);

    const copy = await copyBoard(first.id, 'Fractions · 3 Dec');
    expect(copy).toMatchObject({ name: 'Fractions · 3 Dec', revision: 0, draft: null });
    expect(copy).not.toHaveProperty('template');
    expect(copy.id).not.toBe(first.id);
    expect(copy.background).toEqual(master.background);
    expect(copy.redoCommands).toEqual([]);
    expect(copy.pages[1].redoCommands).toEqual([]);
    // History hidden by the last Clear is dropped; only media still on the board is copied.
    expect(copy.commands.map((c) => c.type)).toEqual(['stroke', 'content-set']);
    const ids = [...boardAssetIds(copy)];
    expect(ids).toHaveLength(1);
    expect(ids[0]).not.toBe('kept');
    expect(copy.pages[1].commands[0].object.assetId).toBe(ids[0]);
    expect(await getAssetRecord(ids[0])).toMatchObject({ boardId: copy.id, kind: 'image' });
    expect((await getBoardLibrary()).activeBoardId).toBe(copy.id);
    expect(await summaryOf(copy.id)).toMatchObject({ name: 'Fractions · 3 Dec' });
    expect(await loadBoardDrawing(first.id)).toEqual(master);

    // A second copy the same day gets a unique name; deleting the master keeps copies' media.
    expect((await copyBoard(first.id, 'Fractions · 3 Dec')).name).toBe('Fractions · 3 Dec (2)');
    await deleteBoard(first.id);
    expect(await getAssetRecord('kept')).toBeFalsy();
    expect(new Uint8Array((await getAssetRecord(ids[0])).blob.bytes)).toEqual(new Uint8Array([7]));
    await expect(copyBoard(first.id, 'Gone')).rejects.toThrow('boardDeleted');
  });
});
