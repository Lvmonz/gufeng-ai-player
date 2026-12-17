const FAVORITES_STORAGE_KEY = "gufeng-ai-player:favorites:v1";
const EMPTY_FAVORITES: string[] = [];

let cachedRaw: string | null | undefined;
let cachedList: string[] = EMPTY_FAVORITES;
const listeners = new Set<() => void>();

function readSnapshot(): string[] {
  if (typeof window === "undefined") return EMPTY_FAVORITES;
  try {
    const raw = window.localStorage.getItem(FAVORITES_STORAGE_KEY);
    if (raw === cachedRaw) return cachedList;
    cachedRaw = raw;
    if (!raw) {
      cachedList = EMPTY_FAVORITES;
      return cachedList;
    }
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      cachedList = EMPTY_FAVORITES;
      return cachedList;
    }
    cachedList = parsed.filter((x): x is string => typeof x === "string");
    return cachedList;
  } catch {
    return EMPTY_FAVORITES;
  }
}

function notify(): void {
  for (const listener of listeners) {
    listener();
  }
}

export function subscribeFavorites(listener: () => void): () => void {
  listeners.add(listener);
  if (typeof window === "undefined") {
    return () => {
      listeners.delete(listener);
    };
  }
  const onStorage = (e: StorageEvent) => {
    if (e.key === FAVORITES_STORAGE_KEY || e.key === null) {
      cachedRaw = undefined;
      listener();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

export function getFavoritesSnapshot(): string[] {
  return readSnapshot();
}

export function getFavoritesServerSnapshot(): string[] {
  return EMPTY_FAVORITES;
}

export function toggleFavoriteTrackId(trackId: string): void {
  if (typeof window === "undefined") return;
  const current = readSnapshot();
  const next = current.includes(trackId)
    ? current.filter((id) => id !== trackId)
    : [trackId, ...current];
  try {
    const raw = JSON.stringify(next);
    window.localStorage.setItem(FAVORITES_STORAGE_KEY, raw);
    cachedRaw = raw;
    cachedList = next;
  } catch {
    cachedList = next;
  }
  notify();
}

export function clearFavoriteTrackIds(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(FAVORITES_STORAGE_KEY);
    cachedRaw = null;
    cachedList = EMPTY_FAVORITES;
  } catch {
    cachedList = EMPTY_FAVORITES;
  }
  notify();
}
