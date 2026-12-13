/**
 * Server sync for one board, kept out of the editor: the editor owns the scene,
 * this owns the version number and what "saved" means.
 *
 * Two rules make it safe rather than clever:
 *  - a save always carries the version it started from, so the server can say
 *    "somebody else wrote this" instead of taking the last writer silently;
 *  - a conflict stops writing. The person chooses: keep mine, take theirs.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { BoardScene } from './scene';
import { getBoard, putBoard } from '../../services/boards/client';

export type SyncState = 'off' | 'synced' | 'saving' | 'offline' | 'conflict';

type Options = {
  id: string;
  scene: BoardScene;
  enabled: boolean;
  /** Adopt the server's scene on first load (no local edits existed). */
  adoptOnLoad: boolean;
  onRemote: (scene: BoardScene) => void;
  readScene: (value: unknown) => BoardScene | null;
};

export function useBoardSync({ id, scene, enabled, adoptOnLoad, onRemote, readScene }: Options) {
  const [state, setState] = useState<SyncState>(enabled ? 'saving' : 'off');
  const [conflict, setConflict] = useState<{ version: number; scene: unknown } | null>(null);
  /* Callbacks are read through refs so a parent re-render cannot restart the
     load effect (and re-adopt the server scene mid-edit). */
  const remoteRef = useRef(onRemote);
  remoteRef.current = onRemote;
  const readRef = useRef(readScene);
  readRef.current = readScene;
  const version = useRef(0);
  const first = useRef(true);
  const dirty = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    void getBoard(id).then((result) => {
      if (!alive) return;
      if (result.ok) {
        version.current = result.body.board.version;
        const remote = readRef.current(result.body.scene);
        if (adoptOnLoad && remote) remoteRef.current(remote);
        setState('synced');
        return;
      }
      setState(result.kind === 'offline' ? 'offline' : 'synced');
    });
    return () => {
      alive = false;
    };
  }, [adoptOnLoad, enabled, id]);

  const save = useCallback(
    async (next: BoardScene) => {
      if (!enabled) return;
      setState('saving');
      const result = await putBoard(id, next, version.current);
      if (result.ok) {
        version.current = result.body.version;
        setState('synced');
        return;
      }
      if (result.kind === 'conflict') {
        setConflict({ version: result.version ?? version.current, scene: result.scene });
        setState('conflict');
        return;
      }
      setState(result.kind === 'offline' ? 'offline' : 'synced');
    },
    [enabled, id],
  );

  /* Debounced: a board is edited continuously and a PUT per keystroke would be
     one request per arrow key. */
  useEffect(() => {
    if (!enabled) return;
    if (first.current) {
      first.current = false;
      return;
    }
    dirty.current = true;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void save(scene), 1200);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [enabled, save, scene]);

  const keepMine = useCallback(async () => {
    if (!conflict) return;
    version.current = conflict.version;
    setConflict(null);
    await save(scene);
  }, [conflict, save, scene]);

  const takeTheirs = useCallback(() => {
    if (!conflict) return;
    const remote = readRef.current(conflict.scene);
    version.current = conflict.version;
    setConflict(null);
    setState('synced');
    if (remote) onRemote(remote);
  }, [conflict]);

  return { state, conflict, keepMine, takeTheirs };
}
