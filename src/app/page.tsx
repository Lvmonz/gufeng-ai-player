import { Suspense } from "react";
import { headers } from "next/headers";
import { PlayerWorkspace } from "@/components/PlayerWorkspace";
import { SharedTrackPlayer } from "@/components/SharedTrackPlayer";
import { SharedTrackUnavailable } from "@/components/SharedTrackUnavailable";
import { getAuth } from "@/lib/auth";
import {
  getCatalogForUser,
  resolveSharedTrackForAccess,
} from "@/lib/server-catalog";

async function DynamicPlayerPage({
  searchParams,
}: {
  searchParams: Promise<{ track?: string; st?: string }>;
}) {
  const requestHeaders = await headers();
  const sp = await searchParams;
  const sharedTrackId = typeof sp?.track === "string" ? sp.track.trim() : "";
  const shareToken = typeof sp?.st === "string" ? sp.st.trim() : undefined;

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
    const resolved = resolveSharedTrackForAccess({
      user: sessionUser,
      trackId: sharedTrackId,
      shareToken,
    });
    if (!resolved) {
      return <SharedTrackUnavailable />;
    }
    return (
      <SharedTrackPlayer
        initialTrack={resolved.track}
        siblingTracks={resolved.siblings}
      />
    );
  }

  const initialCatalog = getCatalogForUser(sessionUser);
  return <PlayerWorkspace initialCatalog={initialCatalog} />;
}

export default function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ track?: string; st?: string }>;
}) {
  const publicCatalog = getCatalogForUser(null);
  return (
    <Suspense fallback={<PlayerWorkspace initialCatalog={publicCatalog} />}>
      <DynamicPlayerPage searchParams={searchParams} />
    </Suspense>
  );
}
