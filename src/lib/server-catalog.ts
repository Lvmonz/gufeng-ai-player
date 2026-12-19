import catalogData from "@/data/catalog.json";
import { filterPublicCatalog, isCatalogOwnerUser } from "@/lib/catalog";
import type { MusicCatalog, TrackItem } from "@/types/music";

const rawCatalog = catalogData as MusicCatalog;

const sourceUrlByTrackId = new Map<string, string>(
  rawCatalog.tracks.map((track) => [track.id, track.audioUrl])
);

const fullCatalog: MusicCatalog = {
  ...rawCatalog,
  tracks: rawCatalog.tracks.map((track) => ({
    ...track,
    audioUrl: `/api/audio/${encodeURIComponent(track.id)}.mp3`,
  })),
};

const publicCatalog = filterPublicCatalog(fullCatalog);

const fullTrackById = new Map<string, TrackItem>(
  fullCatalog.tracks.map((track) => [track.id, track])
);
const publicTrackById = new Map<string, TrackItem>(
  publicCatalog.tracks.map((track) => [track.id, track])
);

let fullTrackIdSet: Set<string> | null = null;
let publicTrackIdSet: Set<string> | null = null;

/**
 * Return the catalog slice visible to the caller:
 * only `jackchi` receives the full library; everyone else sees only `览骅港`.
 */
export function getCatalogForUser(
  user: { username?: string | null } | null | undefined
): MusicCatalog {
  return isCatalogOwnerUser(user) ? fullCatalog : publicCatalog;
}

/** Return the set of track IDs visible to the caller for API validation. */
export function getVisibleTrackIdSetForUser(
  user: { username?: string | null } | null | undefined
): Set<string> {
  if (isCatalogOwnerUser(user)) {
    if (!fullTrackIdSet) {
      fullTrackIdSet = new Set(fullCatalog.tracks.map((t) => t.id));
    }
    return fullTrackIdSet;
  }
  if (!publicTrackIdSet) {
    publicTrackIdSet = new Set(publicCatalog.tracks.map((t) => t.id));
  }
  return publicTrackIdSet;
}

/** Return a public track for metadata without reading request headers. */
export function getPublicTrackById(trackId: string): TrackItem | null {
  return publicTrackById.get(trackId) ?? null;
}

/**
 * Resolve upstream source audio URL if and only if the track exists and is visible to `user`.
 */
export function getAuthorizedTrackSourceForUser(
  user: { username?: string | null } | null | undefined,
  trackId: string
): { track: TrackItem; sourceUrl: string } | null {
  const map = isCatalogOwnerUser(user) ? fullTrackById : publicTrackById;
  const track = map.get(trackId);
  if (!track) return null;
  const sourceUrl = sourceUrlByTrackId.get(trackId);
  if (!sourceUrl) return null;
  return { track, sourceUrl };
}
