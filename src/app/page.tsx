import { Suspense } from "react";
import { headers } from "next/headers";
import { PlayerWorkspace } from "@/components/PlayerWorkspace";
import { SharedTrackPlayer } from "@/components/SharedTrackPlayer";
import { SharedTrackUnavailable } from "@/components/SharedTrackUnavailable";
import { getAuth } from "@/lib/auth";
import {
  getAuthorizedTrackSourceForUser,
  getCatalogForUser,
} from "@/lib/server-catalog";

async function DynamicPlayerPage({
  searchParams,
}: {
  searchParams: Promise<{ track?: string }>;
}) {
  const requestHeaders = await headers();
  const { track: rawTrack } = await searchParams;
  const sharedTrackId = typeof rawTrack === "string" ? rawTrack.trim() : "";

  let sessionUser: { username?: string | null } | null = null;
  try {
    const session = await getAuth().api.getSession({
      headers: requestHeaders,
    });
    sessionUser = session?.user
      ? (session.user as { username?: string | null })
      : null;
  } catch {
    sessionUser = null;
  }

  if (sharedTrackId) {
    const authorized = getAuthorizedTrackSourceForUser(sessionUser, sharedTrackId);
    if (!authorized) {
      return <SharedTrackUnavailable />;
    }
    const catalog = getCatalogForUser(sessionUser);
    const siblings = catalog.tracks.filter(
      (item) => item.artistSlug === authorized.track.artistSlug
    );
    return (
      <SharedTrackPlayer
        initialTrack={authorized.track}
        siblingTracks={siblings}
      />
    );
  }

  const initialCatalog = getCatalogForUser(sessionUser);
  return <PlayerWorkspace initialCatalog={initialCatalog} />;
}

export default function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ track?: string }>;
}) {
  const publicCatalog = getCatalogForUser(null);
  return (
    <Suspense fallback={<PlayerWorkspace initialCatalog={publicCatalog} />}>
      <DynamicPlayerPage searchParams={searchParams} />
    </Suspense>
  );
}
