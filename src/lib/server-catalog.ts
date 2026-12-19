import catalogData from "@/data/catalog.json";
import { filterPublicCatalog, isCatalogOwnerUser, PUBLIC_ARTIST_SLUG } from "@/lib/catalog";
import { createTrackShareToken, verifyTrackShareToken } from "@/lib/share-token";
import type { MusicCatalog, TrackItem } from "@/types/music";

const rawCatalog = catalogData as MusicCatalog;

const sourceUrlByTrackId = new Map<string, string>(
  rawCatalog.tracks.map((track) => [track.id, track.audioUrl])
);

const fullCatalogBase: MusicCatalog = {
  ...rawCatalog,
  tracks: rawCatalog.tracks.map((track) => ({
    ...track,
    audioUrl: `/api/audio/${encodeURIComponent(track.id)}.mp3`,
  })),
};

const publicCatalog = filterPublicCatalog(fullCatalogBase);

const fullTrackById = new Map<string, TrackItem>(
  fullCatalogBase.tracks.map((track) => [track.id, track])
);
const publicTrackById = new Map<string, TrackItem>(
  publicCatalog.tracks.map((track) => [track.id, track])
);

let fullTrackIdSet: Set<string> | null = null;
let publicTrackIdSet: Set<string> | null = null;

function withOwnerShareToken(track: TrackItem): TrackItem {
  if (track.artistSlug === PUBLIC_ARTIST_SLUG) {
    return track;
  }
  return {
    ...track,
    shareToken: createTrackShareToken(track.id),
  };
}

/**
 * Return the catalog slice visible in the library list:
 * only `jackchi` receives all 194 tracks (with share tokens); everyone else sees only `览骅港`.
 */
export function getCatalogForUser(
  user: { username?: string | null } | null | undefined
): MusicCatalog {
  if (!isCatalogOwnerUser(user)) {
    return publicCatalog;
  }
  return {
    ...fullCatalogBase,
    tracks: fullCatalogBase.tracks.map(withOwnerShareToken),
  };
}

/** Return the set of track IDs visible in the library list for API validation. */
export function getVisibleTrackIdSetForUser(
  user: { username?: string | null } | null | undefined
): Set<string> {
  if (isCatalogOwnerUser(user)) {
    if (!fullTrackIdSet) {
      fullTrackIdSet = new Set(fullCatalogBase.tracks.map((t) => t.id));
    }
    return fullTrackIdSet;
  }
  if (!publicTrackIdSet) {
    publicTrackIdSet = new Set(publicCatalog.tracks.map((t) => t.id));
  }
  return publicTrackIdSet;
}

/** Return metadata-safe track info for `/s/[track]` OpenGraph tags without requiring session headers. */
export function getShareMetadataTrack(
  trackId: string,
  shareToken?: string | null
): TrackItem | null {
  const pub = publicTrackById.get(trackId);
  if (pub) return pub;
  const target = fullTrackById.get(trackId);
  if (!target) return null;
  return verifyTrackShareToken(trackId, shareToken) ? target : null;
}

export interface SharedTrackResolution {
  track: TrackItem;
  siblings: TrackItem[];
}

/**
 * Resolve a single-track view (`/s/[track]` or `/?track=`) for:
 * 1. Public `览骅港` tracks (open to everyone),
 * 2. Logged-in `jackchi` (all tracks + same-artist siblings),
 * 3. Any visitor presenting a valid HMAC `shareToken` signed for this track (single track only).
 */
export function resolveSharedTrackForAccess(params: {
  user: { username?: string | null } | null | undefined;
  trackId: string;
  shareToken?: string | null;
}): SharedTrackResolution | null {
  const { user, trackId, shareToken } = params;
  const isOwner = isCatalogOwnerUser(user);

  if (isOwner) {
    const ownedTrack = fullTrackById.get(trackId);
    if (!ownedTrack) return null;
    const siblings = fullCatalogBase.tracks
      .filter((t) => t.artistSlug === ownedTrack.artistSlug)
      .map(withOwnerShareToken);
    return {
      track: withOwnerShareToken(ownedTrack),
      siblings,
    };
  }

  const publicTrack = publicTrackById.get(trackId);
  if (publicTrack) {
    return {
      track: publicTrack,
      siblings: publicCatalog.tracks,
    };
  }

  const privateTrack = fullTrackById.get(trackId);
  if (!privateTrack || !verifyTrackShareToken(trackId, shareToken)) {
    return null;
  }

  const token = createTrackShareToken(privateTrack.id);
  const sharedTrack: TrackItem = {
    ...privateTrack,
    audioUrl: `${privateTrack.audioUrl}?st=${encodeURIComponent(token)}`,
    shareToken: token,
  };
  return {
    track: sharedTrack,
    siblings: [sharedTrack],
  };
}

/**
 * Resolve upstream source audio URL if the caller is `jackchi`, the track is public,
 * or the caller presents a valid HMAC share token for that track.
 */
export function getAuthorizedTrackSourceForUser(
  user: { username?: string | null } | null | undefined,
  trackId: string,
  shareToken?: string | null
): { track: TrackItem; sourceUrl: string } | null {
  const isAllowed =
    isCatalogOwnerUser(user) ||
    publicTrackById.has(trackId) ||
    verifyTrackShareToken(trackId, shareToken);
  if (!isAllowed) return null;

  const track = fullTrackById.get(trackId);
  if (!track) return null;
  const sourceUrl = sourceUrlByTrackId.get(trackId);
  if (!sourceUrl) return null;
  return { track, sourceUrl };
}
