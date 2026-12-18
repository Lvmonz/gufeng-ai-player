import catalogData from "@/data/catalog.json";
import { filterPublicCatalog, isCatalogOwnerUser } from "@/lib/catalog";
import type { MusicCatalog } from "@/types/music";

const fullCatalog = catalogData as MusicCatalog;
const publicCatalog = filterPublicCatalog(fullCatalog);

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
