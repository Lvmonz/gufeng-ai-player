import { Suspense } from "react";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { SharedTrackPlayer } from "@/components/SharedTrackPlayer";
import { SharedTrackUnavailable } from "@/components/SharedTrackUnavailable";
import { getAuth } from "@/lib/auth";
import {
  getAuthorizedTrackSourceForUser,
  getCatalogForUser,
  getPublicTrackById,
} from "@/lib/server-catalog";
import { Disc3 } from "lucide-react";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ track: string }>;
}): Promise<Metadata> {
  const { track: rawTrack } = await params;
  const trackId = decodeURIComponent(rawTrack || "");
  const publicTrack = getPublicTrackById(trackId);
  if (!publicTrack) {
    return {
      title: "清徽雅韵 · 音乐播放",
      description: "点击打开专属单曲播放页，支持高音质在线试听与同步滚动歌词。",
    };
  }
  return {
    title: `${publicTrack.title} - ${publicTrack.artist}`,
    description: `正在分享《${publicTrack.title}》（${publicTrack.key} · ${Math.round(publicTrack.bpm)} BPM），点击立即在线播放并查看同步歌词。`,
  };
}

function TrackFallbackLoading() {
  return (
    <div className="h-dvh w-full flex flex-col items-center justify-center bg-[radial-gradient(ellipse_at_top,#2a464e_0%,#1c3138_42%,#0e191e_100%)] text-white/70 gap-3">
      <Disc3 className="size-8 text-amber-300/80 animate-spin" style={{ animationDuration: "5s" }} />
      <p className="text-xs tracking-wide">正在载入歌曲与同步歌词...</p>
    </div>
  );
}

async function DynamicSharedTrack({
  params,
}: {
  params: Promise<{ track: string }>;
}) {
  const requestHeaders = await headers();
  const { track: rawTrack } = await params;
  const trackId = decodeURIComponent(rawTrack || "");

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

  const authorized = getAuthorizedTrackSourceForUser(sessionUser, trackId);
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

export default function ShareTrackPage({
  params,
}: {
  params: Promise<{ track: string }>;
}) {
  return (
    <Suspense fallback={<TrackFallbackLoading />}>
      <DynamicSharedTrack params={params} />
    </Suspense>
  );
}
