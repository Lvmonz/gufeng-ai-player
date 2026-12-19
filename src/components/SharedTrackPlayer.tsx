"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { authClient } from "@/lib/auth-client";
import {
  PUBLIC_ARTIST_SLUG,
  formatDuration,
  isCatalogOwnerUser,
} from "@/lib/catalog";
import {
  getFavoritesServerSnapshot,
  getFavoritesSnapshot,
  subscribeFavorites,
  toggleFavoriteTrackId,
} from "@/lib/favorites";
import { cn } from "@/lib/utils";
import type { TrackItem } from "@/types/music";
import {
  Check,
  Disc3,
  Heart,
  Loader2,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Share2,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
} from "lucide-react";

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

interface SharedTrackPlayerProps {
  initialTrack: TrackItem;
  siblingTracks?: TrackItem[];
}

export function SharedTrackPlayer({
  initialTrack,
  siblingTracks = [],
}: SharedTrackPlayerProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const lyricsViewportRef = useRef<HTMLDivElement | null>(null);
  const activeLineRef = useRef<HTMLButtonElement | null>(null);
  const manualPauseUntilRef = useRef<number>(0);
  const loadedAudioUrlRef = useRef<string | null>(null);
  const attemptedAutoplayRef = useRef<boolean>(false);
  const shareTimerRef = useRef<number | null>(null);

  const queue = useMemo(() => {
    if (siblingTracks.length === 0) return [initialTrack];
    const hasInitial = siblingTracks.some((t) => t.id === initialTrack.id);
    return hasInitial ? siblingTracks : [initialTrack, ...siblingTracks];
  }, [initialTrack, siblingTracks]);

  const [track, setTrack] = useState<TrackItem>(initialTrack);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [isBuffering, setIsBuffering] = useState<boolean>(false);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [duration, setDuration] = useState<number>(
    initialTrack.durationSec || 0
  );
  const [repeatOne, setRepeatOne] = useState<boolean>(true);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [audioError, setAudioError] = useState<string | null>(null);
  const [copied, setCopied] = useState<boolean>(false);

  const { data: session } = authClient.useSession();
  const currentUserId = session?.user?.id ?? null;
  const canPersistCloudFavorite =
    Boolean(currentUserId) &&
    (track.artistSlug === PUBLIC_ARTIST_SLUG ||
      isCatalogOwnerUser(
        session?.user as { username?: string | null } | undefined
      ));
  const [cloudFavorites, setCloudFavorites] = useState<string[] | null>(null);

  const storedFavoriteIds = useSyncExternalStore(
    subscribeFavorites,
    getFavoritesSnapshot,
    getFavoritesServerSnapshot
  );

  useEffect(() => {
    if (!canPersistCloudFavorite) return;
    let cancelled = false;
    fetch("/api/favorites")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { trackIds?: string[] } | null) => {
        if (!cancelled && data && Array.isArray(data.trackIds)) {
          setCloudFavorites(data.trackIds);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [canPersistCloudFavorite]);

  const favoriteIds = canPersistCloudFavorite
    ? cloudFavorites ?? storedFavoriteIds
    : storedFavoriteIds;
  const isFavorite = favoriteIds.includes(track.id);

  const handleToggleFavorite = useCallback(() => {
    if (!canPersistCloudFavorite) {
      toggleFavoriteTrackId(track.id);
      return;
    }
    const prev = cloudFavorites ?? [];
    const exists = prev.includes(track.id);
    const optimistic = exists
      ? prev.filter((id) => id !== track.id)
      : [track.id, ...prev];
    setCloudFavorites(optimistic);
    fetch("/api/favorites", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "toggle", trackId: track.id }),
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { trackIds?: string[] } | null) => {
        if (data && Array.isArray(data.trackIds)) {
          setCloudFavorites(data.trackIds);
        }
      })
      .catch(() => {
        setCloudFavorites(prev);
      });
  }, [canPersistCloudFavorite, cloudFavorites, track.id]);

  const activeIdx = useMemo(() => {
    if (track.lrc.length === 0) return -1;
    let found = -1;
    for (let i = 0; i < track.lrc.length; i += 1) {
      if (track.lrc[i].time <= currentTime + 0.35) {
        found = i;
      } else {
        break;
      }
    }
    return found;
  }, [track, currentTime]);

  const attemptAudioPlayback = useCallback(
    (
      targetTrack: TrackItem,
      opts?: { silentAutoplay?: boolean; seekTime?: number }
    ) => {
      const el = audioRef.current;
      if (!el || !targetTrack.audioUrl) return;
      const silentAutoplay = Boolean(opts?.silentAutoplay);

      if (loadedAudioUrlRef.current !== targetTrack.audioUrl || el.error) {
        loadedAudioUrlRef.current = targetTrack.audioUrl;
        el.src = targetTrack.audioUrl;
        el.load();
      }

      if (typeof opts?.seekTime === "number") {
        try {
          if (el.readyState >= 1) {
            el.currentTime = opts.seekTime;
          }
          setCurrentTime(opts.seekTime);
        } catch {
          // Ignore seek errors before metadata finishes loading
        }
      }

      if (!silentAutoplay) {
        setIsBuffering(true);
        setAudioError(null);
      }

      try {
        const playPromise = el.play();
        if (playPromise && typeof playPromise.then === "function") {
          playPromise
            .then(() => {
              if (loadedAudioUrlRef.current !== targetTrack.audioUrl) return;
              setIsPlaying(true);
              setIsBuffering(false);
              setAudioError(null);
            })
            .catch((err: unknown) => {
              if (loadedAudioUrlRef.current !== targetTrack.audioUrl) return;
              const errName =
                err instanceof DOMException || err instanceof Error
                  ? err.name
                  : "";
              if (errName === "AbortError") {
                setIsBuffering(false);
                return;
              }
              setIsPlaying(false);
              setIsBuffering(false);
              if (errName === "NotAllowedError") {
                if (!silentAutoplay) {
                  setAudioError("请再次轻触播放按钮以启动声音");
                }
              } else {
                setAudioError(
                  `音频加载受阻（${errName || "网络或解码异常"}），请轻触重试`
                );
              }
            });
        }
      } catch {
        setIsPlaying(false);
        setIsBuffering(false);
        if (!silentAutoplay) {
          setAudioError("无法启动音频播放，请刷新重试");
        }
      }
    },
    []
  );

  // Initial audio load + gentle WeChat / browser autoplay attempt
  useEffect(() => {
    const el = audioRef.current;
    if (!el || !track.audioUrl) return;
    if (loadedAudioUrlRef.current !== track.audioUrl) {
      loadedAudioUrlRef.current = track.audioUrl;
      el.src = track.audioUrl;
      el.load();
    }
    if (!attemptedAutoplayRef.current) {
      attemptedAutoplayRef.current = true;
      const rafId = window.requestAnimationFrame(() => {
        const bridge = (
          window as unknown as { WeixinJSBridge?: WeixinJSBridgeLike }
        ).WeixinJSBridge;
        if (bridge) {
          bridge.invoke("getNetworkType", {}, () => {
            attemptAudioPlayback(track, { silentAutoplay: true });
          });
        } else {
          attemptAudioPlayback(track, { silentAutoplay: true });
        }
      });
      return () => window.cancelAnimationFrame(rafId);
    }
  }, [track, attemptAudioPlayback]);

  useEffect(() => {
    if (typeof document === "undefined") return;
    const onBridgeReady = () => {
      const el = audioRef.current;
      if (!el || !el.paused) return;
      const bridge = (
        window as unknown as { WeixinJSBridge?: WeixinJSBridgeLike }
      ).WeixinJSBridge;
      if (bridge) {
        bridge.invoke("getNetworkType", {}, () => {
          attemptAudioPlayback(track, { silentAutoplay: true });
        });
      }
    };
    document.addEventListener("WeixinJSBridgeReady", onBridgeReady, false);
    return () => {
      document.removeEventListener("WeixinJSBridgeReady", onBridgeReady, false);
    };
  }, [track, attemptAudioPlayback]);

  useEffect(() => {
    const el = audioRef.current;
    if (el) {
      el.muted = isMuted;
    }
  }, [isMuted]);

  useEffect(() => {
    manualPauseUntilRef.current = 0;
    const container = lyricsViewportRef.current;
    if (container) {
      container.scrollTo({ top: 0, behavior: "auto" });
    }
  }, [track.id]);

  useEffect(() => {
    if (activeIdx < 0) return;
    if (Date.now() < manualPauseUntilRef.current) return;
    const container = lyricsViewportRef.current;
    const el = activeLineRef.current;
    if (!container || !el) return;
    const cRect = container.getBoundingClientRect();
    const eRect = el.getBoundingClientRect();
    if (cRect.height <= 0) return;
    const targetTop =
      container.scrollTop +
      (eRect.top - cRect.top) -
      (cRect.height - eRect.height) / 2;
    container.scrollTo({
      top: Math.max(0, targetTop),
      behavior: "smooth",
    });
  }, [activeIdx]);

  useEffect(() => {
    return () => {
      if (shareTimerRef.current !== null) {
        window.clearTimeout(shareTimerRef.current);
      }
    };
  }, []);

  const switchTrack = useCallback(
    (next: TrackItem) => {
      attemptAudioPlayback(next, { seekTime: 0 });
      setTrack(next);
      setCurrentTime(0);
      setDuration(next.durationSec || 0);
      if (typeof window !== "undefined") {
        const tokenPart = next.shareToken
          ? `?st=${encodeURIComponent(next.shareToken)}`
          : "";
        window.history.replaceState(
          null,
          "",
          `/s/${encodeURIComponent(next.id)}${tokenPart}`
        );
      }
    },
    [attemptAudioPlayback]
  );

  const togglePlay = useCallback(() => {
    const el = audioRef.current;
    if (!el) return;
    if (isPlaying) {
      el.pause();
      setIsPlaying(false);
      setIsBuffering(false);
    } else {
      attemptAudioPlayback(track);
    }
  }, [attemptAudioPlayback, isPlaying, track]);

  const handlePrev = useCallback(() => {
    if (currentTime > 4 || queue.length <= 1) {
      attemptAudioPlayback(track, { seekTime: 0 });
      return;
    }
    const idx = queue.findIndex((t) => t.id === track.id);
    const prevIdx = idx <= 0 ? queue.length - 1 : idx - 1;
    switchTrack(queue[prevIdx]);
  }, [attemptAudioPlayback, currentTime, queue, switchTrack, track]);

  const handleNext = useCallback(() => {
    if (queue.length <= 1) {
      attemptAudioPlayback(track, { seekTime: 0 });
      return;
    }
    const idx = queue.findIndex((t) => t.id === track.id);
    const nextIdx = idx < 0 || idx + 1 >= queue.length ? 0 : idx + 1;
    switchTrack(queue[nextIdx]);
  }, [attemptAudioPlayback, queue, switchTrack, track]);

  const seekTo = useCallback((sec: number) => {
    const el = audioRef.current;
    if (!el) return;
    try {
      if (el.readyState >= 1) {
        el.currentTime = sec;
      }
      setCurrentTime(sec);
    } catch {
      // Ignore pre-metadata seek errors
    }
  }, []);

  const handleLyricLineClick = useCallback(
    (time: number) => {
      if (isPlaying) {
        seekTo(time);
      } else {
        attemptAudioPlayback(track, { seekTime: time });
      }
    },
    [attemptAudioPlayback, isPlaying, seekTo, track]
  );

  const copyShareUrl = useCallback(() => {
    if (typeof window === "undefined") return;
    const tokenPart = track.shareToken
      ? `?st=${encodeURIComponent(track.shareToken)}`
      : "";
    const shareUrl = `${window.location.origin}/s/${encodeURIComponent(track.id)}${tokenPart}`;

    const done = () => {
      if (shareTimerRef.current !== null) {
        window.clearTimeout(shareTimerRef.current);
      }
      setCopied(true);
      shareTimerRef.current = window.setTimeout(() => {
        setCopied(false);
        shareTimerRef.current = null;
      }, 2200);
    };

    const fallback = () => {
      try {
        const ta = document.createElement("textarea");
        ta.value = shareUrl;
        ta.setAttribute("readonly", "");
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        document.body.removeChild(ta);
        done();
      } catch {
        // Ignore clipboard failure
      }
    };

    if (navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(shareUrl).then(done).catch(fallback);
    } else {
      fallback();
    }
  }, [track.id, track.shareToken]);

  const pauseAutoScroll = () => {
    manualPauseUntilRef.current = Date.now() + 4500;
  };

  return (
    <div className="h-dvh w-full overflow-hidden flex flex-col bg-[radial-gradient(ellipse_at_top,#2a464e_0%,#1c3138_42%,#0e191e_100%)] text-white select-none">
      <audio
        ref={audioRef}
        preload="metadata"
        playsInline
        {...WECHAT_INLINE_ATTRS}
        onLoadStart={() => setAudioError(null)}
        onWaiting={() => setIsBuffering(true)}
        onPlaying={() => {
          setIsBuffering(false);
          setAudioError(null);
          setIsPlaying(true);
        }}
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) =>
          setDuration(e.currentTarget.duration || track.durationSec || 0)
        }
        onCanPlay={() => {
          setIsBuffering(false);
          setAudioError(null);
        }}
        onError={(e) => {
          setIsPlaying(false);
          setIsBuffering(false);
          const code = e.currentTarget.error?.code;
          const detail =
            code === 2
              ? "网络连接中断"
              : code === 3
              ? "音频解码异常"
              : code === 4
              ? "音频资源暂不可用"
              : "加载失败";
          setAudioError(`音频${detail}，请轻触播放重试`);
        }}
        onEnded={() => {
          if (repeatOne) {
            attemptAudioPlayback(track, { seekTime: 0 });
          } else {
            handleNext();
          }
        }}
        onPlay={() => setIsPlaying(true)}
        onPause={() => {
          setIsBuffering(false);
          setIsPlaying(false);
        }}
      />

      {/* Minimal Top Song Header */}
      <header className="shrink-0 w-full max-w-2xl mx-auto px-5 pt-4 pb-2 flex items-center justify-between gap-3">
        <div className="size-9 rounded-full bg-white/8 border border-white/10 flex items-center justify-center shrink-0">
          <Disc3
            className={cn("size-4 text-amber-300/90", isPlaying && "animate-spin")}
            style={{ animationDuration: "7s" }}
          />
        </div>

        <div className="min-w-0 flex-1 text-center">
          <h1 className="font-guofeng text-base sm:text-xl font-semibold tracking-tight text-white truncate">
            {track.title}
          </h1>
          <p className="text-xs text-white/65 truncate mt-0.5">
            {track.artist} · {track.key} · {Math.round(track.bpm)} BPM
          </p>
        </div>

        <Button
          variant="ghost"
          size="icon-sm"
          onClick={copyShareUrl}
          aria-label={copied ? "已复制分享链接" : "复制分享链接"}
          title={copied ? "已复制分享链接" : "复制分享链接"}
          className={cn(
            "size-9 rounded-full border border-white/10 bg-white/8 hover:bg-white/15 shrink-0",
            copied ? "text-teal-300 border-teal-400/40" : "text-white/80"
          )}
        >
          {copied ? <Check className="size-4" /> : <Share2 className="size-4" />}
        </Button>
      </header>

      {/* Subtle Quality & Hint Pill */}
      <div className="shrink-0 flex flex-col items-center gap-1 px-4 pt-1 pb-2">
        <div className="inline-flex items-center gap-1.5 rounded-full bg-white/8 border border-white/10 px-3 py-1 text-[11px] text-white/70">
          <span>320kbps 高音质</span>
          <span>·</span>
          <span>{track.album}</span>
        </div>
        <p className="text-[11px] text-white/50 text-center min-h-[16px]">
          {copied ? (
            <span className="text-teal-300">已复制当前歌曲分享链接</span>
          ) : audioError ? (
            <span className="text-rose-300">{audioError}</span>
          ) : isBuffering ? (
            "正在缓冲音频流..."
          ) : isPlaying ? (
            "轻触任意歌词可跳转播放"
          ) : (
            "点击下方播放按钮开始收听"
          )}
        </p>
      </div>

      {/* Centered Scrolling Lyrics Canvas */}
      <main className="flex-1 min-h-0 w-full max-w-2xl mx-auto px-4 relative">
        <div
          ref={lyricsViewportRef}
          onWheel={pauseAutoScroll}
          onTouchStart={pauseAutoScroll}
          onPointerDown={pauseAutoScroll}
          className="h-full overflow-y-auto px-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden [mask-image:linear-gradient(to_bottom,transparent_0%,black_14%,black_84%,transparent_100%)]"
        >
          {track.lrc.length === 0 ? (
            <div className="h-full flex items-center justify-center text-sm text-white/50">
              本曲目暂无时间轴歌词
            </div>
          ) : (
            <div className="py-[18vh] space-y-2.5">
              {track.lrc.map((line, i) => {
                const isActive = i === activeIdx;
                return (
                  <button
                    key={`${line.time}-${i}`}
                    ref={isActive ? activeLineRef : null}
                    type="button"
                    onClick={() => handleLyricLineClick(line.time)}
                    className={cn(
                      "w-full text-center px-3 py-2 rounded-xl transition-all duration-300 leading-relaxed",
                      isActive
                        ? "text-white font-guofeng text-lg sm:text-xl font-medium scale-[1.03] drop-shadow-[0_2px_10px_rgba(255,255,255,0.22)]"
                        : "text-white/40 text-sm sm:text-base hover:text-white/75"
                    )}
                  >
                    {line.text}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </main>

      {/* Bottom Transport Controls */}
      <footer className="shrink-0 w-full max-w-2xl mx-auto px-5 sm:px-8 pt-2 pb-6 sm:pb-8">
        <div className="flex items-center justify-end gap-3 px-1 mb-3">
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={() => setIsMuted((m) => !m)}
            aria-label={isMuted ? "取消静音" : "静音"}
            className="text-white/60 hover:text-white hover:bg-white/10"
          >
            {isMuted ? (
              <VolumeX className="size-4" />
            ) : (
              <Volume2 className="size-4" />
            )}
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={handleToggleFavorite}
            aria-label={isFavorite ? "取消收藏" : "收藏歌曲"}
            aria-pressed={isFavorite}
            className={cn(
              "hover:bg-white/10",
              isFavorite
                ? "text-rose-400 hover:text-rose-300"
                : "text-white/60 hover:text-rose-300"
            )}
          >
            <Heart className={cn("size-5", isFavorite && "fill-current")} />
          </Button>
        </div>

        <Slider
          value={[Math.min(currentTime, duration || 1)]}
          max={Math.max(duration, 1)}
          step={0.5}
          onValueChange={(val) => {
            const next = Array.isArray(val) ? val[0] : val;
            if (typeof next === "number") seekTo(next);
          }}
          className="w-full cursor-pointer"
        />

        <div className="flex items-center justify-between text-[11px] font-mono text-white/45 mt-1.5">
          <span>{formatDuration(currentTime)}</span>
          <span className="font-sans text-white/40">极高音质 · 同步歌词</span>
          <span>{formatDuration(duration)}</span>
        </div>

        <div className="flex items-center justify-between max-w-xs sm:max-w-sm mx-auto mt-4">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setRepeatOne((v) => !v)}
            aria-label={repeatOne ? "单曲循环" : "切换循环"}
            title={repeatOne ? "单曲循环" : "顺序播放"}
            className={cn(
              "text-white/65 hover:text-white hover:bg-white/10",
              repeatOne && "text-amber-300"
            )}
          >
            {repeatOne ? (
              <Repeat1 className="size-5" />
            ) : (
              <Repeat className="size-5" />
            )}
          </Button>

          <Button
            variant="ghost"
            size="icon"
            onClick={handlePrev}
            aria-label="上一首或重头播放"
            className="text-white/80 hover:text-white hover:bg-white/10"
          >
            <SkipBack className="size-6 fill-current" />
          </Button>

          <Button
            size="icon"
            onClick={togglePlay}
            aria-label={isPlaying ? "暂停" : "播放"}
            className="size-16 rounded-full bg-white text-slate-950 hover:bg-white/90 shadow-lg shadow-black/30 flex items-center justify-center transition-transform active:scale-95"
          >
            {isBuffering ? (
              <Loader2 className="size-7 animate-spin" />
            ) : isPlaying ? (
              <Pause className="size-7 fill-current" />
            ) : (
              <Play className="size-7 fill-current ml-0.5" />
            )}
          </Button>

          <Button
            variant="ghost"
            size="icon"
            onClick={handleNext}
            aria-label="下一首或重播"
            className="text-white/80 hover:text-white hover:bg-white/10"
          >
            <SkipForward className="size-6 fill-current" />
          </Button>

          <Button
            variant="ghost"
            size="icon"
            onClick={copyShareUrl}
            aria-label="复制分享链接"
            title="复制分享链接"
            className={cn(
              "text-white/65 hover:text-white hover:bg-white/10",
              copied && "text-teal-300"
            )}
          >
            {copied ? <Check className="size-5" /> : <Share2 className="size-5" />}
          </Button>
        </div>
      </footer>
    </div>
  );
}
