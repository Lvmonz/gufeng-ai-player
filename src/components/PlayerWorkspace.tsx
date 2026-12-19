"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type MouseEvent as ReactMouseEvent,
} from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Slider } from "@/components/ui/slider";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { AccountDialog } from "@/components/AccountDialog";
import { AuthDialog } from "@/components/AuthDialog";
import { LyricsPanel } from "@/components/LyricsPanel";
import { authClient } from "@/lib/auth-client";
import {
  PUBLIC_ARTIST_SLUG,
  filterPublicCatalog,
  formatDuration,
  getArchetypeDisplay,
  isCatalogOwnerUser,
} from "@/lib/catalog";
import {
  clearFavoriteTrackIds,
  getFavoritesServerSnapshot,
  getFavoritesSnapshot,
  subscribeFavorites,
  toggleFavoriteTrackId,
} from "@/lib/favorites";
import { cn } from "@/lib/utils";
import type { MusicCatalog, TrackItem } from "@/types/music";
import {
  Check,
  CloudCheck,
  Disc3,
  Heart,
  Link2,
  ListMusic,
  Loader2,
  LogIn,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Search,
  Share2,
  Shuffle,
  SkipBack,
  SkipForward,
  Trash2,
  UserCheck,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";

type RepeatMode = "all" | "one" | "off";
type SortBy = "index" | "duration_desc" | "bpm_asc" | "bpm_desc";

const SORT_LABELS: Record<SortBy, string> = {
  index: "默认榜单序",
  duration_desc: "时长由长到短",
  bpm_asc: "节奏由慢到快",
  bpm_desc: "节奏由快到慢",
};

interface PlayerWorkspaceProps {
  initialCatalog: MusicCatalog;
}

interface WeixinJSBridgeLike {
  invoke: (
    api: string,
    params: Record<string, unknown>,
    callback: () => void
  ) => void;
}

const WECHAT_INLINE_ATTRS = {
  "webkit-playsinline": "true",
  "x5-playsinline": "true",
  "x5-video-player-type": "h5",
} as Record<string, string>;

export function PlayerWorkspace({ initialCatalog }: PlayerWorkspaceProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const { data: session, isPending: isSessionPending } = authClient.useSession();
  const isOwner = isCatalogOwnerUser(
    session?.user as { username?: string | null } | undefined
  );

  const [loadedCatalog, setLoadedCatalog] = useState<MusicCatalog>(initialCatalog);
  const [prevInitialCatalog, setPrevInitialCatalog] =
    useState<MusicCatalog>(initialCatalog);
  if (initialCatalog !== prevInitialCatalog) {
    setPrevInitialCatalog(initialCatalog);
    setLoadedCatalog(initialCatalog);
  }

  const catalog = useMemo(
    () => (isOwner ? loadedCatalog : filterPublicCatalog(loadedCatalog)),
    [isOwner, loadedCatalog]
  );

  const [selectedArtist, setSelectedArtist] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [archetypeFilter, setArchetypeFilter] = useState<string>("ALL");
  const [sortBy, setSortBy] = useState<SortBy>("index");

  const [currentTrackId, setCurrentTrackId] = useState<string | null>(
    initialCatalog.tracks[0]?.id ?? null
  );
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [duration, setDuration] = useState<number>(
    initialCatalog.tracks[0]?.durationSec ?? 0
  );
  const [audioError, setAudioError] = useState<string | null>(null);
  const [isAudioBuffering, setIsAudioBuffering] = useState<boolean>(false);
  const [volume, setVolume] = useState<number>(0.85);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [shuffle, setShuffle] = useState<boolean>(false);
  const [repeatMode, setRepeatMode] = useState<RepeatMode>("all");

  const [confirmClearFavs, setConfirmClearFavs] = useState<boolean>(false);
  const trackRowRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const loadedAudioUrlRef = useRef<string | null>(null);
  const rowClickPauseTimerRef = useRef<number | null>(null);
  const lastTrackStartRef = useRef<{ id: string; at: number } | null>(null);
  const attemptedWeixinAutoplayRef = useRef<boolean>(false);
  const pendingSharedAutoplayRef = useRef<boolean>(false);
  const sharedInitHandledRef = useRef<boolean>(false);
  const shareTimerRef = useRef<number | null>(null);
  const prevIsOwnerRef = useRef<boolean | null>(null);
  const suppressNextAutoplayRef = useRef<boolean>(false);
  const [copiedTrackId, setCopiedTrackId] = useState<string | null>(null);
  const [shareToast, setShareToast] = useState<string | null>(null);
  const [sharedBanner, setSharedBanner] = useState<
    | { status: "matched"; track: TrackItem; autoplayBlocked: boolean }
    | { status: "missing"; trackId: string }
    | null
  >(null);
  const [authDialogOpen, setAuthDialogOpen] = useState<boolean>(false);
  const [authDefaultTab, setAuthDefaultTab] = useState<
    "login" | "register" | "forgot"
  >("login");
  const [accountDialogOpen, setAccountDialogOpen] = useState<boolean>(false);
  const [cloudFavoriteMap, setCloudFavoriteMap] = useState<
    Record<string, string[]>
  >({});
  const mergedGuestForUserRef = useRef<Record<string, boolean>>({});

  const storedFavoriteIds = useSyncExternalStore(
    subscribeFavorites,
    getFavoritesSnapshot,
    getFavoritesServerSnapshot
  );

  const catalogTrackIdSet = useMemo(
    () => new Set(catalog.tracks.map((t) => t.id)),
    [catalog.tracks]
  );

  const currentUserId = session?.user?.id ?? null;

  useEffect(() => {
    if (!currentUserId) return;
    let cancelled = false;
    const guestSnapshot = getFavoritesSnapshot().filter((id) =>
      catalogTrackIdSet.has(id)
    );
    const shouldMergeGuest =
      guestSnapshot.length > 0 && !mergedGuestForUserRef.current[currentUserId];

    const run = async () => {
      try {
        const res = shouldMergeGuest
          ? await fetch("/api/favorites", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ action: "merge", trackIds: guestSnapshot }),
            })
          : await fetch("/api/favorites");
        if (!res.ok) return;
        const data = (await res.json()) as { trackIds?: string[] };
        if (cancelled) return;
        if (shouldMergeGuest) {
          mergedGuestForUserRef.current[currentUserId] = true;
          clearFavoriteTrackIds();
        }
        const nextIds = Array.isArray(data.trackIds) ? data.trackIds : [];
        setCloudFavoriteMap((prev) => ({
          ...prev,
          [currentUserId]: nextIds,
        }));
      } catch {
        // Keep UI responsive even if transient network error occurs
      }
    };

    void run();
    return () => {
      cancelled = true;
    };
  }, [currentUserId, catalogTrackIdSet]);

  const rawFavoriteIds = currentUserId
    ? cloudFavoriteMap[currentUserId] ?? storedFavoriteIds
    : storedFavoriteIds;

  const favoriteIds = useMemo(
    () => rawFavoriteIds.filter((id) => catalogTrackIdSet.has(id)),
    [rawFavoriteIds, catalogTrackIdSet]
  );

  const favoriteSet = useMemo(() => new Set(favoriteIds), [favoriteIds]);

  const toggleFavorite = useCallback(
    (trackId: string) => {
      setConfirmClearFavs(false);
      if (!currentUserId) {
        toggleFavoriteTrackId(trackId);
        return;
      }

      const prevList = cloudFavoriteMap[currentUserId] ?? [];
      const exists = prevList.includes(trackId);
      const optimistic = exists
        ? prevList.filter((id) => id !== trackId)
        : [trackId, ...prevList];

      setCloudFavoriteMap((prev) => ({
        ...prev,
        [currentUserId]: optimistic,
      }));

      void fetch("/api/favorites", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "toggle", trackId }),
      })
        .then(async (res) => {
          if (!res.ok) throw new Error("toggle failed");
          const data = (await res.json()) as { trackIds?: string[] };
          if (Array.isArray(data.trackIds)) {
            setCloudFavoriteMap((prev) => ({
              ...prev,
              [currentUserId]: data.trackIds!,
            }));
          }
        })
        .catch(() => {
          setCloudFavoriteMap((prev) => ({
            ...prev,
            [currentUserId]: prevList,
          }));
        });
    },
    [currentUserId, cloudFavoriteMap]
  );

  const clearAllFavorites = useCallback(() => {
    setConfirmClearFavs(false);
    if (!currentUserId) {
      clearFavoriteTrackIds();
      return;
    }

    const prevList = cloudFavoriteMap[currentUserId] ?? [];
    setCloudFavoriteMap((prev) => ({
      ...prev,
      [currentUserId]: [],
    }));
    void fetch("/api/favorites", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "clear" }),
    })
      .then((res) => {
        if (!res.ok) throw new Error("clear failed");
      })
      .catch(() => {
        setCloudFavoriteMap((prev) => ({
          ...prev,
          [currentUserId]: prevList,
        }));
      });
  }, [currentUserId, cloudFavoriteMap]);

  const openAuthModal = useCallback(
    (defaultTab: "login" | "register" | "forgot" = "login") => {
      setAuthDefaultTab(defaultTab);
      setAuthDialogOpen(true);
    },
    []
  );

  const effectiveSelectedArtist = useMemo(() => {
    if (selectedArtist === "ALL" || selectedArtist === "FAVORITES") {
      return selectedArtist;
    }
    return catalog.artists.some((a) => a.slug === selectedArtist)
      ? selectedArtist
      : "ALL";
  }, [selectedArtist, catalog.artists]);

  const effectiveArchetypeFilter = useMemo(() => {
    if (archetypeFilter === "ALL") return "ALL";
    return catalog.tracks.some((t) => t.archetype === archetypeFilter)
      ? archetypeFilter
      : "ALL";
  }, [archetypeFilter, catalog.tracks]);

  const filteredTracks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = catalog.tracks.filter((t) => {
      if (effectiveSelectedArtist === "FAVORITES") {
        if (!favoriteSet.has(t.id)) return false;
      } else if (
        effectiveSelectedArtist !== "ALL" &&
        t.artistSlug !== effectiveSelectedArtist
      ) {
        return false;
      }
      if (
        effectiveArchetypeFilter !== "ALL" &&
        t.archetype !== effectiveArchetypeFilter
      ) {
        return false;
      }
      if (q) {
        const hay = `${t.title} ${t.artist} ${t.album} ${t.key}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const sorted = [...list];
    if (sortBy === "duration_desc") {
      sorted.sort((a, b) => b.durationSec - a.durationSec);
    } else if (sortBy === "bpm_asc") {
      sorted.sort((a, b) => a.bpm - b.bpm);
    } else if (sortBy === "bpm_desc") {
      sorted.sort((a, b) => b.bpm - a.bpm);
    } else {
      sorted.sort((a, b) =>
        a.artistSlug === b.artistSlug
          ? a.index - b.index
          : a.artistSlug.localeCompare(b.artistSlug)
      );
    }
    return sorted;
  }, [
    catalog.tracks,
    effectiveSelectedArtist,
    favoriteSet,
    effectiveArchetypeFilter,
    searchQuery,
    sortBy,
  ]);

  const currentTrack = useMemo(
    () =>
      catalog.tracks.find((t) => t.id === currentTrackId) ??
      catalog.tracks[0] ??
      null,
    [catalog.tracks, currentTrackId]
  );

  const activeQueue = filteredTracks.length > 0 ? filteredTracks : catalog.tracks;

  const copyTrackShareUrl = useCallback((track: TrackItem) => {
    if (typeof window === "undefined") return;
    const tokenPart = track.shareToken
      ? `?st=${encodeURIComponent(track.shareToken)}`
      : "";
    const shareUrl = `${window.location.origin}/s/${encodeURIComponent(track.id)}${tokenPart}`;

    const finishCopy = (ok: boolean) => {
      if (shareTimerRef.current !== null) {
        window.clearTimeout(shareTimerRef.current);
      }
      if (ok) {
        setCopiedTrackId(track.id);
        setShareToast(`已复制《${track.title}》播放链接，任何人打开即可播放`);
      } else {
        setShareToast(`请手动复制播放链接：${shareUrl}`);
      }
      shareTimerRef.current = window.setTimeout(() => {
        setCopiedTrackId(null);
        setShareToast(null);
        shareTimerRef.current = null;
      }, 2800);
    };

    const fallbackCopy = () => {
      try {
        const textarea = document.createElement("textarea");
        textarea.value = shareUrl;
        textarea.setAttribute("readonly", "");
        textarea.style.position = "fixed";
        textarea.style.opacity = "0";
        document.body.appendChild(textarea);
        textarea.select();
        const copied = document.execCommand("copy");
        document.body.removeChild(textarea);
        finishCopy(copied);
      } catch {
        finishCopy(false);
      }
    };

    if (navigator.clipboard?.writeText) {
      void navigator.clipboard
        .writeText(shareUrl)
        .then(() => finishCopy(true))
        .catch(() => fallbackCopy());
    } else {
      fallbackCopy();
    }
  }, []);

  useEffect(() => {
    return () => {
      if (shareTimerRef.current !== null) {
        window.clearTimeout(shareTimerRef.current);
      }
      if (rowClickPauseTimerRef.current !== null) {
        window.clearTimeout(rowClickPauseTimerRef.current);
      }
    };
  }, []);

  const attemptAudioPlayback = useCallback(
    (track: TrackItem, opts?: { isSharedAutoplay?: boolean }) => {
      const el = audioRef.current;
      if (!el || !track.audioUrl) return;
      const isSharedAutoplay = Boolean(opts?.isSharedAutoplay);

      if (loadedAudioUrlRef.current !== track.audioUrl || el.error) {
        loadedAudioUrlRef.current = track.audioUrl;
        el.src = track.audioUrl;
        el.load();
      }

      setIsAudioBuffering(true);
      setAudioError(null);

      try {
        const playPromise = el.play();
        if (playPromise && typeof playPromise.then === "function") {
          playPromise
            .then(() => {
              if (loadedAudioUrlRef.current !== track.audioUrl) return;
              setIsPlaying(true);
              setIsAudioBuffering(false);
              setAudioError(null);
              if (isSharedAutoplay) {
                setSharedBanner((prev) =>
                  prev && prev.status === "matched"
                    ? { ...prev, autoplayBlocked: false }
                    : prev
                );
              }
            })
            .catch((err: unknown) => {
              if (loadedAudioUrlRef.current !== track.audioUrl) return;
              const errName =
                err instanceof DOMException || err instanceof Error
                  ? err.name
                  : "";
              if (errName === "AbortError") {
                setIsAudioBuffering(false);
                return;
              }
              setIsPlaying(false);
              setIsAudioBuffering(false);
              if (errName === "NotAllowedError") {
                if (isSharedAutoplay) {
                  setSharedBanner((prev) =>
                    prev && prev.status === "matched"
                      ? { ...prev, autoplayBlocked: true }
                      : prev
                  );
                } else {
                  setAudioError("浏览器需要再次轻触播放按钮以启动音频");
                }
              } else {
                setAudioError(
                  `音频加载受阻（${errName || "网络或解码异常"}），请重试`
                );
              }
            });
        }
      } catch {
        setIsPlaying(false);
        setIsAudioBuffering(false);
        if (isSharedAutoplay) {
          setSharedBanner((prev) =>
            prev && prev.status === "matched"
              ? { ...prev, autoplayBlocked: true }
              : prev
          );
        } else {
          setAudioError("无法启动音频播放，请刷新或更换浏览器重试");
        }
      }
    },
    []
  );

  useEffect(() => {
    if (sharedInitHandledRef.current || typeof window === "undefined") return;
    const sharedId = new URLSearchParams(window.location.search).get("track")?.trim();
    if (!sharedId) return;
    sharedInitHandledRef.current = true;

    const rafId = window.requestAnimationFrame(() => {
      const target = catalog.tracks.find((t) => t.id === sharedId);
      if (!target) {
        setSharedBanner({ status: "missing", trackId: sharedId });
        return;
      }
      pendingSharedAutoplayRef.current = true;
      setSelectedArtist("ALL");
      setArchetypeFilter("ALL");
      setSearchQuery("");
      setSortBy("index");
      setCurrentTrackId(target.id);
      setCurrentTime(0);
      setDuration(target.durationSec || 0);
      setAudioError(null);
      setSharedBanner({ status: "matched", track: target, autoplayBlocked: false });

      const bridge = (
        window as unknown as { WeixinJSBridge?: WeixinJSBridgeLike }
      ).WeixinJSBridge;
      if (bridge) {
        bridge.invoke("getNetworkType", {}, () => {
          pendingSharedAutoplayRef.current = false;
          attemptAudioPlayback(target, { isSharedAutoplay: true });
        });
      } else {
        pendingSharedAutoplayRef.current = false;
        attemptAudioPlayback(target, { isSharedAutoplay: true });
      }
    });

    return () => window.cancelAnimationFrame(rafId);
  }, [catalog.tracks, attemptAudioPlayback]);

  useEffect(() => {
    if (typeof document === "undefined") return;
    const onBridgeReady = () => {
      if (attemptedWeixinAutoplayRef.current) return;
      if (!currentTrack || sharedBanner?.status !== "matched") return;
      if (audioRef.current && !audioRef.current.paused) return;
      attemptedWeixinAutoplayRef.current = true;
      const bridge = (
        window as unknown as { WeixinJSBridge?: WeixinJSBridgeLike }
      ).WeixinJSBridge;
      if (bridge) {
        bridge.invoke("getNetworkType", {}, () => {
          attemptAudioPlayback(currentTrack, { isSharedAutoplay: true });
        });
      } else {
        attemptAudioPlayback(currentTrack, { isSharedAutoplay: true });
      }
    };
    document.addEventListener("WeixinJSBridgeReady", onBridgeReady, false);
    return () => {
      document.removeEventListener("WeixinJSBridgeReady", onBridgeReady, false);
    };
  }, [currentTrack, sharedBanner?.status, attemptAudioPlayback]);

  const sharedMatchedId =
    sharedBanner?.status === "matched" ? sharedBanner.track.id : null;

  useEffect(() => {
    if (!sharedMatchedId) return;
    const rafId = window.requestAnimationFrame(() => {
      trackRowRefs.current.get(sharedMatchedId)?.scrollIntoView({
        block: "center",
        inline: "nearest",
        behavior: "smooth",
      });
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [sharedMatchedId]);

  const playTrack = useCallback(
    (track: TrackItem) => {
      pendingSharedAutoplayRef.current = false;
      suppressNextAutoplayRef.current = false;
      lastTrackStartRef.current = { id: track.id, at: Date.now() };
      attemptAudioPlayback(track);
      setCurrentTrackId(track.id);
      setCurrentTime(0);
      setDuration(track.durationSec || 0);
      setAudioError(null);
      setIsPlaying(true);
      setSharedBanner((prev) =>
        prev && prev.status === "matched" && prev.track.id === track.id
          ? { ...prev, autoplayBlocked: false }
          : prev
      );
    },
    [attemptAudioPlayback]
  );

  const handleRowClick = useCallback(
    (e: ReactMouseEvent<HTMLButtonElement>, track: TrackItem) => {
      if (rowClickPauseTimerRef.current !== null) {
        window.clearTimeout(rowClickPauseTimerRef.current);
        rowClickPauseTimerRef.current = null;
      }
      if (e.detail >= 2) {
        return;
      }
      if (track.id !== currentTrackId) {
        playTrack(track);
        return;
      }
      const el = audioRef.current;
      if (!isPlaying || el?.paused) {
        lastTrackStartRef.current = { id: track.id, at: Date.now() };
        attemptAudioPlayback(track);
        return;
      }
      rowClickPauseTimerRef.current = window.setTimeout(() => {
        rowClickPauseTimerRef.current = null;
        const audioEl = audioRef.current;
        if (audioEl && !audioEl.paused) {
          audioEl.pause();
          setIsPlaying(false);
          setIsAudioBuffering(false);
        }
      }, 220);
    },
    [attemptAudioPlayback, currentTrackId, isPlaying, playTrack]
  );

  const handleRowDoubleClick = useCallback(
    (track: TrackItem) => {
      if (rowClickPauseTimerRef.current !== null) {
        window.clearTimeout(rowClickPauseTimerRef.current);
        rowClickPauseTimerRef.current = null;
      }
      const el = audioRef.current;
      const recent = lastTrackStartRef.current;
      const justStartedByClick1 =
        Boolean(recent) &&
        recent!.id === track.id &&
        Date.now() - recent!.at < 650;

      if (justStartedByClick1 && el && !el.paused) {
        return;
      }

      if (track.id === currentTrackId && el) {
        try {
          if (el.readyState >= 1) {
            el.currentTime = 0;
          }
          setCurrentTime(0);
        } catch {
          // Ignore seek errors before metadata finishes loading
        }
        lastTrackStartRef.current = { id: track.id, at: Date.now() };
        attemptAudioPlayback(track);
        setIsPlaying(true);
        return;
      }

      playTrack(track);
    },
    [attemptAudioPlayback, currentTrackId, playTrack]
  );

  const playNext = useCallback(
    (autoTriggered = false) => {
      if (activeQueue.length === 0) return;
      if (autoTriggered && repeatMode === "one") {
        const el = audioRef.current;
        if (el && currentTrack) {
          el.currentTime = 0;
          attemptAudioPlayback(currentTrack);
        }
        return;
      }
      if (shuffle && activeQueue.length > 1) {
        const candidates = activeQueue.filter((t) => t.id !== currentTrackId);
        const pick = candidates[Math.floor(Math.random() * candidates.length)];
        if (pick) playTrack(pick);
        return;
      }
      const idx = activeQueue.findIndex((t) => t.id === currentTrackId);
      if (idx === -1) {
        playTrack(activeQueue[0]);
        return;
      }
      if (idx + 1 < activeQueue.length) {
        playTrack(activeQueue[idx + 1]);
      } else if (repeatMode === "all" || !autoTriggered) {
        playTrack(activeQueue[0]);
      } else {
        setIsPlaying(false);
        setIsAudioBuffering(false);
      }
    },
    [
      activeQueue,
      attemptAudioPlayback,
      currentTrack,
      currentTrackId,
      playTrack,
      repeatMode,
      shuffle,
    ]
  );

  const playPrev = useCallback(() => {
    if (activeQueue.length === 0) return;
    if (currentTime > 4 && audioRef.current) {
      audioRef.current.currentTime = 0;
      return;
    }
    const idx = activeQueue.findIndex((t) => t.id === currentTrackId);
    if (idx <= 0) {
      playTrack(activeQueue[activeQueue.length - 1]);
    } else {
      playTrack(activeQueue[idx - 1]);
    }
  }, [activeQueue, currentTime, currentTrackId, playTrack]);

  const togglePlay = useCallback(() => {
    const el = audioRef.current;
    if (!el || !currentTrack) return;
    if (isPlaying) {
      el.pause();
      setIsPlaying(false);
      setIsAudioBuffering(false);
    } else {
      attemptAudioPlayback(currentTrack);
    }
  }, [attemptAudioPlayback, currentTrack, isPlaying]);

  useEffect(() => {
    if (isSessionPending) return;
    const wasOwner = prevIsOwnerRef.current;
    prevIsOwnerRef.current = isOwner;

    if (!isOwner) {
      const hasPrivateInState = loadedCatalog.tracks.some(
        (t) => t.artistSlug !== PUBLIC_ARTIST_SLUG
      );
      if (wasOwner || hasPrivateInState) {
        suppressNextAutoplayRef.current = true;
        if (audioRef.current) {
          audioRef.current.pause();
        }
        const raf = window.requestAnimationFrame(() => {
          setLoadedCatalog((prev) => filterPublicCatalog(prev));
          setSelectedArtist((prev) =>
            prev === "ALL" || prev === "FAVORITES" ? prev : "ALL"
          );
          setArchetypeFilter("ALL");
          setIsPlaying(false);
          setCurrentTime(0);
          setSharedBanner((prev) => {
            if (
              prev?.status === "matched" &&
              prev.track.artistSlug !== PUBLIC_ARTIST_SLUG
            ) {
              return null;
            }
            return prev;
          });
        });
        return () => window.cancelAnimationFrame(raf);
      }
      return;
    }

    if (loadedCatalog.artists.length > 1) return;
    let cancelled = false;
    fetch("/api/catalog", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: MusicCatalog | null) => {
        if (cancelled || !data || !Array.isArray(data.tracks)) return;
        setLoadedCatalog(data);
        const sharedId =
          typeof window !== "undefined"
            ? new URLSearchParams(window.location.search).get("track")?.trim()
            : null;
        if (sharedId) {
          const matched = data.tracks.find((t) => t.id === sharedId);
          if (matched) {
            pendingSharedAutoplayRef.current = true;
            setSelectedArtist("ALL");
            setArchetypeFilter("ALL");
            setSearchQuery("");
            setCurrentTrackId(matched.id);
            setCurrentTime(0);
            setDuration(matched.durationSec || 0);
            setAudioError(null);
            setSharedBanner({
              status: "matched",
              track: matched,
              autoplayBlocked: false,
            });
          }
        }
      })
      .catch(() => {
        // Keep available public catalog active if request fails
      });

    return () => {
      cancelled = true;
    };
  }, [isOwner, isSessionPending, loadedCatalog]);

  useEffect(() => {
    const el = audioRef.current;
    if (!el || !currentTrack?.audioUrl) return;
    const shouldSuppress = suppressNextAutoplayRef.current;
    suppressNextAutoplayRef.current = false;
    const shouldAutoPlayShared = pendingSharedAutoplayRef.current;
    pendingSharedAutoplayRef.current = false;

    if (loadedAudioUrlRef.current !== currentTrack.audioUrl) {
      loadedAudioUrlRef.current = currentTrack.audioUrl;
      el.src = currentTrack.audioUrl;
      el.load();
      if (!shouldSuppress && shouldAutoPlayShared) {
        attemptAudioPlayback(currentTrack, { isSharedAutoplay: true });
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentTrack?.id, currentTrack?.audioUrl]);

  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    el.volume = isMuted ? 0 : volume;
  }, [volume, isMuted]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.code === "Space") {
        e.preventDefault();
        togglePlay();
      } else if (e.code === "KeyL" && !e.metaKey && !e.ctrlKey && !e.altKey) {
        if (currentTrackId) {
          e.preventDefault();
          toggleFavorite(currentTrackId);
        }
      } else if (e.code === "ArrowRight" && e.altKey) {
        e.preventDefault();
        playNext(false);
      } else if (e.code === "ArrowLeft" && e.altKey) {
        e.preventDefault();
        playPrev();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [togglePlay, playNext, playPrev, currentTrackId, toggleFavorite]);

  const seekTo = useCallback(
    (sec: number) => {
      const el = audioRef.current;
      if (!el) return;
      try {
        if (el.readyState >= 1) {
          el.currentTime = sec;
        }
        setCurrentTime(sec);
      } catch {
        // Ignore seek errors while media metadata is still loading on mobile
      }
    },
    []
  );

  const cycleRepeat = () => {
    setRepeatMode((prev) =>
      prev === "all" ? "one" : prev === "one" ? "off" : "all"
    );
  };

  const { availableArchetypes, archetypeLabelMap } = useMemo(() => {
    const map = new Map<string, string>();
    for (const t of catalog.tracks) {
      if (!map.has(t.archetype)) {
        map.set(
          t.archetype,
          getArchetypeDisplay(t.archetype, t.archetypeLabel, true)
        );
      }
    }
    return {
      availableArchetypes: Array.from(map.keys()),
      archetypeLabelMap: map,
    };
  }, [catalog.tracks]);

  return (
    <div className="min-h-screen flex flex-col pb-24 lg:[@media(min-height:660px)]:h-dvh lg:[@media(min-height:660px)]:overflow-hidden lg:[@media(min-height:660px)]:pb-0">
      <audio
        ref={audioRef}
        preload="metadata"
        playsInline
        {...WECHAT_INLINE_ATTRS}
        onLoadStart={() => setAudioError(null)}
        onWaiting={() => setIsAudioBuffering(true)}
        onPlaying={() => {
          setIsAudioBuffering(false);
          setAudioError(null);
          setIsPlaying(true);
        }}
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) =>
          setDuration(e.currentTarget.duration || currentTrack?.durationSec || 0)
        }
        onCanPlay={() => {
          setIsAudioBuffering(false);
          setAudioError(null);
        }}
        onError={(e) => {
          setIsPlaying(false);
          setIsAudioBuffering(false);
          const code = e.currentTarget.error?.code;
          const detail =
            code === 2
              ? "网络连接中断"
              : code === 3
              ? "音频解码异常"
              : code === 4
              ? "音频资源暂不可用"
              : "加载失败";
          setAudioError(`音频${detail}，请点击重试或切换曲目`);
        }}
        onEnded={() => playNext(true)}
        onPlay={() => setIsPlaying(true)}
        onPause={() => {
          setIsAudioBuffering(false);
          setIsPlaying(false);
        }}
      />

      {/* Compact Top Editorial Bar */}
      <header className="shrink-0 border-b border-border/60 bg-card/50 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2.5 sm:py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="min-w-0 flex items-center gap-3">
            <h1 className="font-guofeng text-lg sm:text-xl font-bold tracking-tight bg-gradient-to-r from-amber-100 via-amber-200 to-teal-200 bg-clip-text text-transparent truncate">
              清徽雅韵 · 原创音乐典藏馆
            </h1>
            <div className="hidden xl:flex items-center gap-1.5 shrink-0">
              <Badge variant="outline" className="text-[10px] font-mono border-amber-500/30 text-amber-200/90">
                320k MP3
              </Badge>
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs shrink-0">
            <Card className="px-3 py-1.5 bg-background/60 border-border/70 flex flex-row items-center gap-3">
              <div className="flex items-baseline gap-1">
                <span className="text-muted-foreground text-[10px]">歌手</span>
                <span className="font-semibold text-sm text-amber-300">
                  {catalog.artists.length}
                </span>
              </div>
              <Separator orientation="vertical" className="h-4" />
              <div className="flex items-baseline gap-1">
                <span className="text-muted-foreground text-[10px]">曲目</span>
                <span className="font-semibold text-sm text-teal-300">
                  {catalog.totalTracks}
                </span>
              </div>
              <Separator orientation="vertical" className="h-4" />
              <button
                type="button"
                onClick={() => setSelectedArtist("FAVORITES")}
                className="flex items-center gap-1 group focus:outline-none"
                title="查看我的收藏"
              >
                <Heart
                  className={cn(
                    "size-3.5",
                    favoriteIds.length > 0
                      ? "fill-rose-400 text-rose-400"
                      : "text-rose-300"
                  )}
                />
                <span className="font-semibold text-sm text-rose-300">
                  {favoriteIds.length}
                </span>
              </button>
            </Card>

            {session?.user ? (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setAccountDialogOpen(true)}
                className="h-8 text-xs border-teal-500/35 bg-teal-500/10 text-teal-200 hover:bg-teal-500/20"
                title="打开个人账号中心"
              >
                <UserCheck className="size-3.5 mr-1.5 text-teal-300" />
                <span className="max-w-[110px] truncate">
                  {(session.user as { displayUsername?: string | null })
                    .displayUsername ||
                    (session.user as { username?: string | null }).username ||
                    session.user.name}
                </span>
              </Button>
            ) : (
              <Button
                variant="outline"
                size="sm"
                disabled={isSessionPending}
                onClick={() => openAuthModal("login")}
                className="h-8 text-xs border-amber-500/35 bg-amber-500/10 text-amber-200 hover:bg-amber-500/20"
              >
                <LogIn className="size-3.5 mr-1.5" />
                登录 / 注册
              </Button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-4 grid grid-cols-1 lg:grid-cols-12 gap-4 lg:[@media(min-height:660px)]:min-h-0">
        {/* Left Library Column */}
        <section className="lg:col-span-8 flex flex-col gap-3 min-w-0 lg:[@media(min-height:660px)]:min-h-0">
          {audioError && !sharedBanner && (
            <Card className="shrink-0 px-4 py-2.5 border border-rose-500/40 bg-rose-500/10 text-xs text-rose-200 flex items-center justify-between gap-3">
              <span>{audioError}</span>
              <div className="flex items-center gap-1.5 shrink-0">
                {currentTrack && (
                  <Button
                    size="xs"
                    variant="secondary"
                    onClick={() => attemptAudioPlayback(currentTrack)}
                    className="bg-rose-500/20 text-rose-100 hover:bg-rose-500/30"
                  >
                    重试播放
                  </Button>
                )}
                <Button
                  size="icon-xs"
                  variant="ghost"
                  onClick={() => setAudioError(null)}
                  aria-label="关闭错误提示"
                >
                  <X className="size-3.5" />
                </Button>
              </div>
            </Card>
          )}
          {sharedBanner && (
            <Card
              className={cn(
                "shrink-0 px-4 py-3 border flex flex-col sm:flex-row sm:items-center justify-between gap-3",
                sharedBanner.status === "matched"
                  ? "bg-gradient-to-r from-amber-500/12 via-card/85 to-teal-500/12 border-amber-500/35"
                  : "bg-card/75 border-border/80"
              )}
            >
              {sharedBanner.status === "matched" ? (
                <>
                  <div className="min-w-0 flex items-start sm:items-center gap-3">
                    <div className="size-9 rounded-lg bg-amber-500/20 border border-amber-500/30 flex items-center justify-center shrink-0">
                      <Link2 className="size-4 text-amber-300" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge
                          variant="outline"
                          className="text-[10px] border-amber-500/40 bg-amber-500/10 text-amber-200"
                        >
                          来自分享播放链接
                        </Badge>
                        <span className="text-sm font-semibold text-foreground truncate">
                          《{sharedBanner.track.title}》 · {sharedBanner.track.artist}
                        </span>
                      </div>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        {audioError ? (
                          <span className="text-rose-300">{audioError}</span>
                        ) : sharedBanner.autoplayBlocked ? (
                          "浏览器限制了自动播放，点击右侧「立即播放」即可收听，同步歌词已就绪。"
                        ) : isAudioBuffering && currentTrackId === sharedBanner.track.id ? (
                          "正在缓冲音频流，马上开始播放..."
                        ) : isPlaying && currentTrackId === sharedBanner.track.id ? (
                          "正在播放分享曲目，右侧可查看同步歌词。"
                        ) : (
                          "已为您定位分享曲目，点击「立即播放」即可开始收听。"
                        )}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <Button
                      size="sm"
                      onClick={() => {
                        if (currentTrack?.id === sharedBanner.track.id) {
                          togglePlay();
                          setSharedBanner((prev) =>
                            prev && prev.status === "matched"
                              ? { ...prev, autoplayBlocked: false }
                              : prev
                          );
                        } else {
                          playTrack(sharedBanner.track);
                        }
                      }}
                      className="h-8 text-xs bg-amber-500 text-zinc-950 hover:bg-amber-400"
                    >
                      {isPlaying && currentTrackId === sharedBanner.track.id ? (
                        <>
                          <Pause className="size-3.5 mr-1 fill-current" />
                          暂停播放
                        </>
                      ) : (
                        <>
                          <Play className="size-3.5 mr-1 fill-current" />
                          立即播放
                        </>
                      )}
                    </Button>
                    <Button
                      variant="outline"
                      size="icon-sm"
                      onClick={() => copyTrackShareUrl(sharedBanner.track)}
                      aria-label="复制播放链接"
                      title="复制此歌曲播放链接"
                      className="border-border/70"
                    >
                      {copiedTrackId === sharedBanner.track.id ? (
                        <Check className="size-3.5 text-teal-300" />
                      ) : (
                        <Share2 className="size-3.5" />
                      )}
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => setSharedBanner(null)}
                      aria-label="关闭分享提示"
                      title="关闭"
                    >
                      <X className="size-3.5" />
                    </Button>
                  </div>
                </>
              ) : (
                <>
                  <div className="text-xs text-muted-foreground">
                    未找到编号为 <span className="font-mono text-foreground">{sharedBanner.trackId}</span>{" "}
                    的分享曲目或该曲目暂无访问权限，已为您展示当前可见曲库。
                  </div>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => setSharedBanner(null)}
                    aria-label="关闭提示"
                  >
                    <X className="size-3.5" />
                  </Button>
                </>
              )}
            </Card>
          )}
          {/* Artist Selector Pills */}
          <Card className="p-3 bg-card/60 border-border/70">
            <div className="flex flex-wrap gap-1.5">
              <Button
                size="sm"
                variant={effectiveSelectedArtist === "ALL" ? "default" : "ghost"}
                onClick={() => setSelectedArtist("ALL")}
                className={cn(
                  "h-8 text-xs",
                  effectiveSelectedArtist === "ALL" &&
                    "bg-amber-500 text-zinc-950 hover:bg-amber-400"
                )}
              >
                全部歌手 ({catalog.totalTracks})
              </Button>
              <Button
                size="sm"
                variant={
                  effectiveSelectedArtist === "FAVORITES" ? "default" : "secondary"
                }
                onClick={() => {
                  setConfirmClearFavs(false);
                  setSelectedArtist("FAVORITES");
                }}
                className={cn(
                  "h-8 text-xs",
                  effectiveSelectedArtist === "FAVORITES"
                    ? "bg-rose-500 text-white hover:bg-rose-400"
                    : "bg-rose-500/10 text-rose-200 border border-rose-500/20 hover:bg-rose-500/20"
                )}
              >
                <Heart
                  className={cn(
                    "size-3.5 mr-1",
                    (effectiveSelectedArtist === "FAVORITES" ||
                      favoriteIds.length > 0) &&
                      "fill-current"
                  )}
                />
                我的收藏
                <span className="ml-1 opacity-85 font-mono text-[10px]">
                  {favoriteIds.length}
                </span>
              </Button>
              {catalog.artists.map((artist) => {
                const active = effectiveSelectedArtist === artist.slug;
                return (
                  <Button
                    key={artist.slug}
                    size="sm"
                    variant={active ? "default" : "secondary"}
                    onClick={() => setSelectedArtist(artist.slug)}
                    className={cn(
                      "h-8 text-xs",
                      active
                        ? "bg-amber-500 text-zinc-950 hover:bg-amber-400"
                        : "bg-secondary/70 hover:bg-secondary"
                    )}
                  >
                    {artist.name}
                    <span className="ml-1 opacity-70 font-mono text-[10px]">
                      {artist.trackCount}
                    </span>
                  </Button>
                );
              })}
            </div>
          </Card>

          {/* Search & Filter Bar */}
          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Search className="size-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="搜索歌名、歌手、专辑或调式（如 D major）..."
                className="pl-9 bg-card/60 border-border/70"
              />
            </div>
            <Select
              value={effectiveArchetypeFilter}
              onValueChange={(v) => setArchetypeFilter(v ?? "ALL")}
            >
              <SelectTrigger className="w-full sm:w-52 bg-card/60 border-border/70">
                <SelectValue placeholder="全部分类流派" className="truncate">
                  {(v: string | null) =>
                    !v || v === "ALL"
                      ? "全部配器流派"
                      : (archetypeLabelMap.get(v) ??
                        getArchetypeDisplay(v, undefined, true))
                  }
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">全部配器流派</SelectItem>
                {availableArchetypes.map((arch) => (
                  <SelectItem key={arch} value={arch}>
                    {archetypeLabelMap.get(arch) ??
                      getArchetypeDisplay(arch, undefined, true)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select
              value={sortBy}
              onValueChange={(v) => setSortBy((v as SortBy) ?? "index")}
            >
              <SelectTrigger className="w-full sm:w-36 bg-card/60 border-border/70">
                <SelectValue placeholder="排序方式">
                  {(v: string | null) =>
                    SORT_LABELS[(v as SortBy) ?? "index"] ?? "默认榜单序"
                  }
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="index">默认榜单序</SelectItem>
                <SelectItem value="duration_desc">时长由长到短</SelectItem>
                <SelectItem value="bpm_asc">节奏由慢到快</SelectItem>
                <SelectItem value="bpm_desc">节奏由快到慢</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Track List */}
          <Card className="bg-card/60 border-border/70 overflow-hidden py-0 gap-0 flex flex-col lg:[@media(min-height:660px)]:flex-1 lg:[@media(min-height:660px)]:min-h-0">
            {effectiveSelectedArtist === "FAVORITES" && favoriteIds.length > 0 && (
              <div className="px-4 py-2.5 border-b border-border/60 bg-rose-500/5 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 text-rose-200">
                  <Heart className="size-3.5 fill-rose-400 text-rose-400" />
                  <span>
                    已收藏 {favoriteIds.length} 首（本页匹配{" "}
                    {filteredTracks.length} 首
                    {session?.user
                      ? "，已云端同步"
                      : "，暂存本机浏览器"}
                    ）
                  </span>
                  {session?.user ? (
                    <span className="inline-flex items-center gap-1 text-[11px] text-teal-300">
                      <CloudCheck className="size-3" />
                      多端同步已开启
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => openAuthModal("login")}
                      className="text-[11px] text-amber-300 hover:text-amber-200 underline underline-offset-2"
                    >
                      登录同步至云端
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  {filteredTracks.length > 0 && (
                    <Button
                      size="xs"
                      variant="secondary"
                      onClick={() => playTrack(filteredTracks[0])}
                      className="bg-rose-500/20 text-rose-200 hover:bg-rose-500/30"
                    >
                      <Play className="size-3 mr-1 fill-current" />
                      播放收藏
                    </Button>
                  )}
                  {confirmClearFavs ? (
                    <div className="flex items-center gap-1">
                      <Button
                        size="xs"
                        variant="destructive"
                        onClick={clearAllFavorites}
                      >
                        确认清空
                      </Button>
                      <Button
                        size="xs"
                        variant="ghost"
                        onClick={() => setConfirmClearFavs(false)}
                      >
                        取消
                      </Button>
                    </div>
                  ) : (
                    <Button
                      size="xs"
                      variant="ghost"
                      onClick={() => setConfirmClearFavs(true)}
                      className="text-muted-foreground hover:text-rose-300"
                    >
                      <Trash2 className="size-3 mr-1" />
                      清空收藏
                    </Button>
                  )}
                </div>
              </div>
            )}
            {filteredTracks.length === 0 ? (
              <div className="py-16 text-center text-muted-foreground text-sm px-4">
                {effectiveSelectedArtist === "FAVORITES" ? (
                  <>
                    <Heart className="size-10 mx-auto mb-3 text-rose-400/40" />
                    {favoriteIds.length === 0 ? (
                      <>
                        <p>暂无收藏曲目，点击曲目右侧或播放栏的爱心即可加入收藏。</p>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setSelectedArtist("ALL")}
                          className="mt-4"
                        >
                          浏览全部曲库
                        </Button>
                      </>
                    ) : (
                      <>
                        <p>收藏列表中未找到匹配曲目，请调整搜索或配器筛选。</p>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setSearchQuery("");
                            setArchetypeFilter("ALL");
                          }}
                          className="mt-4"
                        >
                          重置筛选条件
                        </Button>
                      </>
                    )}
                  </>
                ) : (
                  <>
                    <ListMusic className="size-10 mx-auto mb-3 opacity-40" />
                    {catalog.totalTracks === 0
                      ? "曲库正在生成并上传线上资源，请稍候刷新。"
                      : "未找到匹配的曲目，请调整搜索或筛选条件。"}
                  </>
                )}
              </div>
            ) : (
              <ScrollArea className="h-[62vh] lg:[@media(min-height:660px)]:h-auto lg:[@media(min-height:660px)]:min-h-0 lg:[@media(min-height:660px)]:flex-1">
                <div className="divide-y divide-border/50">
                  {filteredTracks.map((track, idx) => {
                    const isCurrent = track.id === currentTrackId;
                    const playingThis = isCurrent && isPlaying;
                    return (
                      <div
                        key={track.id}
                        ref={(node) => {
                          if (node) {
                            trackRowRefs.current.set(track.id, node);
                          } else {
                            trackRowRefs.current.delete(track.id);
                          }
                        }}
                        onDoubleClick={() => handleRowDoubleClick(track)}
                        className={cn(
                          "px-4 py-3 flex items-center justify-between gap-3 transition-colors group hover:bg-muted/40 select-none",
                          isCurrent && "bg-amber-500/10"
                        )}
                      >
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (rowClickPauseTimerRef.current !== null) {
                              window.clearTimeout(rowClickPauseTimerRef.current);
                              rowClickPauseTimerRef.current = null;
                            }
                            if (isCurrent) {
                              togglePlay();
                            } else {
                              playTrack(track);
                            }
                          }}
                          onDoubleClick={(e) => e.stopPropagation()}
                          aria-label={playingThis ? `暂停 ${track.title}` : `播放 ${track.title}`}
                          className={cn(
                            "size-9 rounded-lg flex items-center justify-center shrink-0 transition-colors font-mono text-xs cursor-pointer",
                            isCurrent
                              ? "bg-amber-500 text-zinc-950"
                              : "bg-muted/70 text-muted-foreground group-hover:bg-amber-500/20 group-hover:text-amber-300"
                          )}
                        >
                          {playingThis && isAudioBuffering ? (
                            <Loader2 className="size-4 animate-spin" />
                          ) : playingThis ? (
                            <Pause className="size-4 fill-current" />
                          ) : isCurrent && isAudioBuffering ? (
                            <Loader2 className="size-4 animate-spin" />
                          ) : isCurrent ? (
                            <Play className="size-4 fill-current ml-0.5" />
                          ) : (
                            <span>{String(idx + 1).padStart(2, "0")}</span>
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={(e) => handleRowClick(e, track)}
                          className="min-w-0 flex-1 text-left cursor-pointer"
                        >
                          <div className="flex items-center gap-2">
                            <span
                              className={cn(
                                "font-medium truncate text-sm",
                                isCurrent && "text-amber-200 font-semibold"
                              )}
                            >
                              {track.title}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-muted-foreground mt-0.5">
                            <span className="text-foreground/80">
                              {track.artist}
                            </span>
                            <span>·</span>
                            <span className="truncate max-w-[160px]">
                              {track.album}
                            </span>
                            <span className="hidden sm:inline">·</span>
                            <span className="hidden sm:inline font-mono">
                              {track.key} / {Math.round(track.bpm)} BPM
                            </span>
                          </div>
                        </button>

                        <div
                          className="flex items-center gap-2 shrink-0"
                          onDoubleClick={(e) => e.stopPropagation()}
                        >
                          <span className="hidden md:inline-flex items-center px-2 py-0.5 rounded-md bg-background/70 text-[10px] text-muted-foreground max-w-[140px] truncate">
                            {getArchetypeDisplay(track.archetype, track.archetypeLabel, true)}
                          </span>

                          <span className="text-xs font-mono text-muted-foreground w-11 text-right">
                            {formatDuration(track.durationSec)}
                          </span>

                          <Tooltip>
                            <TooltipTrigger
                              render={
                                <Button
                                  variant="ghost"
                                  size="icon-sm"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    copyTrackShareUrl(track);
                                  }}
                                  aria-label={
                                    copiedTrackId === track.id
                                      ? "已复制播放链接"
                                      : "分享播放链接"
                                  }
                                  className={cn(
                                    copiedTrackId === track.id
                                      ? "text-teal-300 hover:text-teal-200"
                                      : "text-muted-foreground hover:text-teal-300"
                                  )}
                                />
                              }
                            >
                              {copiedTrackId === track.id ? (
                                <Check className="size-4" />
                              ) : (
                                <Share2 className="size-4" />
                              )}
                            </TooltipTrigger>
                            <TooltipContent>
                              {copiedTrackId === track.id ? "已复制播放链接" : "分享播放链接"}
                            </TooltipContent>
                          </Tooltip>

                          <Tooltip>
                            <TooltipTrigger
                              render={
                                <Button
                                  variant="ghost"
                                  size="icon-sm"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    toggleFavorite(track.id);
                                  }}
                                  aria-label={
                                    favoriteSet.has(track.id)
                                      ? "取消收藏"
                                      : "加入收藏"
                                  }
                                  aria-pressed={favoriteSet.has(track.id)}
                                  className={cn(
                                    favoriteSet.has(track.id)
                                      ? "text-rose-400 hover:text-rose-300"
                                      : "text-muted-foreground hover:text-rose-300"
                                  )}
                                />
                              }
                            >
                              <Heart
                                className={cn(
                                  "size-4",
                                  favoriteSet.has(track.id) && "fill-current"
                                )}
                              />
                            </TooltipTrigger>
                            <TooltipContent>
                              {favoriteSet.has(track.id) ? "取消收藏" : "收藏曲目"}
                            </TooltipContent>
                          </Tooltip>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </ScrollArea>
            )}
          </Card>
        </section>

        {/* Right Desktop Synced Lyrics Sidebar */}
        <aside className="hidden lg:block lg:col-span-4 lg:[@media(min-height:660px)]:min-h-0">
          <Card className="h-[72vh] sticky top-4 lg:[@media(min-height:660px)]:static lg:[@media(min-height:660px)]:h-full py-0 gap-0 bg-card/65 border-border/70 overflow-hidden flex flex-col">
            <LyricsPanel
              track={currentTrack}
              currentTime={currentTime}
              isPlaying={isPlaying}
              isFavorite={currentTrack ? favoriteSet.has(currentTrack.id) : false}
              isShareCopied={currentTrack ? copiedTrackId === currentTrack.id : false}
              onSeek={seekTo}
              onToggleFavorite={toggleFavorite}
              onShareTrack={copyTrackShareUrl}
            />
          </Card>
        </aside>
      </main>

      {/* Bottom Audio Player Bar */}
      <footer className="fixed bottom-0 inset-x-0 z-40 shrink-0 border-t border-border/80 bg-card/90 backdrop-blur-xl lg:[@media(min-height:660px)]:static">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex flex-col gap-2">
          {/* Progress Slider */}
          <div className="flex items-center gap-3">
            <span className="text-[11px] font-mono text-muted-foreground w-10 text-right">
              {formatDuration(currentTime)}
            </span>
            <Slider
              value={[Math.min(currentTime, duration || 1)]}
              max={Math.max(duration, 1)}
              step={0.5}
              onValueChange={(val) => {
                const next = Array.isArray(val) ? val[0] : val;
                if (typeof next === "number") seekTo(next);
              }}
              className="flex-1 cursor-pointer"
            />
            <span className="text-[11px] font-mono text-muted-foreground w-10">
              {formatDuration(duration)}
            </span>
          </div>

          <div className="flex items-center justify-between gap-4">
            {/* Track Info */}
            <div className="flex items-center gap-3 min-w-0 flex-1">
              <div className="size-10 rounded-lg bg-gradient-to-br from-amber-500/25 to-teal-500/20 border border-amber-500/30 flex items-center justify-center shrink-0">
                <Disc3
                  className={cn(
                    "size-5 text-amber-300",
                    isPlaying && "animate-spin"
                  )}
                  style={{ animationDuration: "6s" }}
                />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-medium truncate">
                  {currentTrack ? currentTrack.title : "未选择曲目"}
                </div>
                <div className="text-xs text-muted-foreground truncate">
                  {audioError ? (
                    <span className="text-rose-400">{audioError}</span>
                  ) : currentTrack ? (
                    `${currentTrack.artist} · ${currentTrack.key}`
                  ) : (
                    "点击列表曲目即可播放"
                  )}
                </div>
              </div>
              {currentTrack && (
                <div className="flex items-center gap-0.5 shrink-0">
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => copyTrackShareUrl(currentTrack)}
                    aria-label={
                      copiedTrackId === currentTrack.id
                        ? "已复制播放链接"
                        : "分享当前曲目链接"
                    }
                    title={
                      copiedTrackId === currentTrack.id
                        ? "已复制播放链接"
                        : "分享此曲播放链接"
                    }
                    className={cn(
                      copiedTrackId === currentTrack.id
                        ? "text-teal-300 hover:text-teal-200"
                        : "text-muted-foreground hover:text-teal-300"
                    )}
                  >
                    {copiedTrackId === currentTrack.id ? (
                      <Check className="size-4" />
                    ) : (
                      <Share2 className="size-4" />
                    )}
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => toggleFavorite(currentTrack.id)}
                    aria-label={
                      favoriteSet.has(currentTrack.id) ? "取消收藏" : "加入收藏"
                    }
                    aria-pressed={favoriteSet.has(currentTrack.id)}
                    title={
                      favoriteSet.has(currentTrack.id)
                        ? "取消收藏 (L)"
                        : "加入收藏 (L)"
                    }
                    className={cn(
                      favoriteSet.has(currentTrack.id)
                        ? "text-rose-400 hover:text-rose-300"
                        : "text-muted-foreground hover:text-rose-300"
                    )}
                  >
                    <Heart
                      className={cn(
                        "size-4",
                        favoriteSet.has(currentTrack.id) && "fill-current"
                      )}
                    />
                  </Button>
                </div>
              )}
            </div>

            {/* Playback Controls */}
            <div className="flex items-center gap-1.5 sm:gap-2">
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={() => setShuffle((s) => !s)}
                className={cn(shuffle && "text-amber-300 bg-amber-500/15")}
                title="随机播放"
              >
                <Shuffle className="size-4" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                onClick={playPrev}
                disabled={!currentTrack}
                title="上一首"
              >
                <SkipBack className="size-4" />
              </Button>
              <Button
                size="icon-lg"
                onClick={togglePlay}
                disabled={!currentTrack}
                className="rounded-full bg-amber-500 text-zinc-950 hover:bg-amber-400 shadow-md shadow-amber-500/20"
                title="播放/暂停 (Space)"
              >
                {isAudioBuffering ? (
                  <Loader2 className="size-5 animate-spin" />
                ) : isPlaying ? (
                  <Pause className="size-5 fill-current" />
                ) : (
                  <Play className="size-5 fill-current ml-0.5" />
                )}
              </Button>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => playNext(false)}
                disabled={!currentTrack}
                title="下一首"
              >
                <SkipForward className="size-4" />
              </Button>
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={cycleRepeat}
                className={cn(
                  repeatMode !== "off" && "text-teal-300 bg-teal-500/15"
                )}
                title={`循环模式: ${repeatMode}`}
              >
                {repeatMode === "one" ? (
                  <Repeat1 className="size-4" />
                ) : (
                  <Repeat className="size-4" />
                )}
              </Button>
            </div>

            {/* Volume & Mobile Lyrics Action */}
            <div className="flex items-center justify-end gap-2 flex-1">
              <div className="hidden md:flex items-center gap-2 w-28">
                <Button
                  variant="ghost"
                  size="icon-xs"
                  onClick={() => setIsMuted((m) => !m)}
                >
                  {isMuted || volume === 0 ? (
                    <VolumeX className="size-3.5" />
                  ) : (
                    <Volume2 className="size-3.5" />
                  )}
                </Button>
                <Slider
                  value={[isMuted ? 0 : Math.round(volume * 100)]}
                  max={100}
                  step={1}
                  onValueChange={(val) => {
                    const next = Array.isArray(val) ? val[0] : val;
                    if (typeof next === "number") {
                      setVolume(next / 100);
                      setIsMuted(next === 0);
                    }
                  }}
                />
              </div>

              <Sheet>
                <SheetTrigger
                  render={
                    <Button variant="outline" size="sm" className="lg:hidden text-xs">
                      <ListMusic className="size-3.5 mr-1" />
                      歌词
                    </Button>
                  }
                />
                <SheetContent side="right" className="w-full sm:max-w-md p-0">
                  <SheetHeader className="sr-only">
                    <SheetTitle>同步歌词面板</SheetTitle>
                  </SheetHeader>
                  <LyricsPanel
                    track={currentTrack}
                    currentTime={currentTime}
                    isPlaying={isPlaying}
                    isFavorite={
                      currentTrack ? favoriteSet.has(currentTrack.id) : false
                    }
                    isShareCopied={
                      currentTrack ? copiedTrackId === currentTrack.id : false
                    }
                    onSeek={seekTo}
                    onToggleFavorite={toggleFavorite}
                    onShareTrack={copyTrackShareUrl}
                  />
                </SheetContent>
              </Sheet>
            </div>
          </div>
        </div>
      </footer>

      {shareToast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-24 right-4 z-50 max-w-sm rounded-xl border border-teal-500/40 bg-card/95 backdrop-blur-md px-3.5 py-2.5 text-xs text-teal-100 shadow-xl flex items-center gap-2"
        >
          <Check className="size-4 text-teal-300 shrink-0" />
          <span className="truncate">{shareToast}</span>
        </div>
      )}

      <AuthDialog
        open={authDialogOpen}
        onOpenChange={setAuthDialogOpen}
        defaultTab={authDefaultTab}
      />

      {session?.user && (
        <AccountDialog
          open={accountDialogOpen}
          onOpenChange={setAccountDialogOpen}
          user={session.user}
          favoriteCount={favoriteIds.length}
        />
      )}
    </div>
  );
}
