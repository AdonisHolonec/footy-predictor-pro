import { useCallback, useEffect, useRef, type Dispatch, type SetStateAction } from "react";
import {
  WATCHLIST_LIMIT,
  addToWatchlist,
  fetchWatchlist,
  mergeWatchlist,
  removeFromWatchlist
} from "../services/watchlistService";

export type WatchlistService = {
  fetch: (userId: string) => Promise<number[] | null>;
  add: (userId: string, fixtureIds: number[]) => Promise<boolean>;
  remove: (userId: string, fixtureIds: number[]) => Promise<boolean>;
};

export type WatchlistStorage = {
  get: (key: string) => string | null;
  set: (key: string, value: string) => void;
};

const DEFAULT_SERVICE: WatchlistService = {
  fetch: (userId) => fetchWatchlist(userId),
  add: (userId, ids) => addToWatchlist(userId, ids),
  remove: (userId, ids) => removeFromWatchlist(userId, ids)
};

const DEFAULT_STORAGE: WatchlistStorage = {
  get: (key) => {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  set: (key, value) => {
    try {
      localStorage.setItem(key, value);
    } catch {
      /* ignore quota / private mode */
    }
  }
};

/** Set once this device has uploaded its local list for that user. */
const migratedKey = (userId: string) => `footy:watchlist:migrated:${userId}`;

type Op = { fixtureId: number; add: boolean };

/** Uncapped: the caller splits the result into what it keeps and what it evicts. */
function applyOp(list: number[], op: Op): number[] {
  const rest = list.filter((id) => id !== op.fixtureId);
  return op.add ? [op.fixtureId, ...rest] : rest;
}

const undoOp = (list: number[], op: Op): number[] =>
  applyOp(list, { fixtureId: op.fixtureId, add: !op.add }).slice(0, WATCHLIST_LIMIT);

type Options = {
  userId: string | null | undefined;
  ids: number[];
  setIds: Dispatch<SetStateAction<number[]>>;
  service?: WatchlistService;
  storage?: WatchlistStorage;
};

/**
 * Keeps the local watchlist (useUiPrefs, localStorage) and the account copy
 * (user_watchlist) in step, and returns the toggle the UI calls.
 *
 * - Signed out: local only, exactly as before.
 * - First sync of a user on this device: local-only ids are uploaded once (the
 *   migration of existing local watchlists) and merged. From then on the ACCOUNT is
 *   authoritative on load, so a removal made on another device is not resurrected
 *   from this device's stale copy.
 * - Sync is armed only after the first read succeeds. If it fails — e.g. the app
 *   deploys before migration 072 is applied — the list stays local-only.
 * - Toggles made before sync is armed are queued and replayed on top of the account.
 * - Writes are serialised (add then remove of one id cannot land reversed), a failed
 *   write is undone only while the same user session is current, and ids evicted
 *   past the 80 the UI keeps are deleted from the account as well.
 */
export function useWatchlistSync({
  userId,
  ids,
  setIds,
  service = DEFAULT_SERVICE,
  storage = DEFAULT_STORAGE
}: Options) {
  const idsRef = useRef(ids);
  const armedForRef = useRef<string | null>(null);
  const pendingRef = useRef<Op[]>([]);
  const chainRef = useRef<Promise<unknown>>(Promise.resolve());
  const generationRef = useRef(0);

  useEffect(() => {
    idsRef.current = ids;
  }, [ids]);

  /** Serialised write; undone on failure only if the session that made it is current. */
  const write = useCallback(
    (uid: string, op: Op, generation: number) => {
      chainRef.current = chainRef.current.then(async () => {
        const ok = op.add ? await service.add(uid, [op.fixtureId]) : await service.remove(uid, [op.fixtureId]);
        if (!ok && generationRef.current === generation) setIds((current) => undoOp(current, op));
      }).catch(() => undefined); // a throwing write must not stall every later one
    },
    [service, setIds]
  );

  /** Best-effort cleanup of ids the UI no longer keeps; nothing to undo locally. */
  const evict = useCallback(
    (uid: string, fixtureIds: number[]) => {
      if (fixtureIds.length === 0) return;
      chainRef.current = chainRef.current.then(() => service.remove(uid, fixtureIds)).catch(() => undefined);
    },
    [service]
  );

  useEffect(() => {
    const generation = ++generationRef.current;
    armedForRef.current = null;
    pendingRef.current = [];
    if (!userId) return undefined;
    let cancelled = false;
    void (async () => {
      const remote = await service.fetch(userId);
      if (cancelled || remote === null) return;

      let base = remote;
      if (storage.get(migratedKey(userId)) !== "1") {
        const local = idsRef.current;
        const missing = local.filter((id) => !remote.includes(id));
        const uploaded = missing.length === 0 || (await service.add(userId, missing));
        if (cancelled) return;
        if (uploaded) storage.set(migratedKey(userId), "1");
        base = mergeWatchlist(local, remote);
      }

      const pending = pendingRef.current;
      pendingRef.current = [];
      const next = pending.reduce(applyOp, base);
      armedForRef.current = userId;
      setIds(next.slice(0, WATCHLIST_LIMIT));
      for (const op of pending) write(userId, op, generation);
      evict(userId, next.slice(WATCHLIST_LIMIT));
    })();
    return () => {
      cancelled = true;
    };
  }, [userId, service, storage, setIds, write, evict]);

  return useCallback(
    (fixtureId: number) => {
      const op: Op = { fixtureId, add: !idsRef.current.includes(fixtureId) };
      const next = applyOp(idsRef.current, op);
      idsRef.current = next.slice(0, WATCHLIST_LIMIT);
      setIds((current) => applyOp(current, op).slice(0, WATCHLIST_LIMIT));

      if (!userId) return;
      if (armedForRef.current !== userId) {
        pendingRef.current.push(op);
        return;
      }
      write(userId, op, generationRef.current);
      evict(userId, next.slice(WATCHLIST_LIMIT));
    },
    [userId, setIds, write, evict]
  );
}
