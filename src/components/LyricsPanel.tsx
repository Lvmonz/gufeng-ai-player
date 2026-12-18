"use client";

import { useEffect, useMemo, useRef } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { formatDuration, getArchetypeDisplay } from "@/lib/catalog";
import type { TrackItem } from "@/types/music";
import { cn } from "@/lib/utils";
import { Check, Disc3, Heart, Share2 } from "lucide-react";

interface LyricsPanelProps {
  track: TrackItem | null;
  currentTime: number;
  isPlaying: boolean;
  isFavorite?: boolean;
  isShareCopied?: boolean;
  onSeek: (time: number) => void;
  onToggleFavorite?: (trackId: string) => void;
  onShareTrack?: (track: TrackItem) => void;
}

export function LyricsPanel({
  track,
  currentTime,
  isPlaying,
  isFavorite = false,
  isShareCopied = false,
  onSeek,
  onToggleFavorite,
  onShareTrack,
}: LyricsPanelProps) {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const activeLineRef = useRef<HTMLButtonElement | null>(null);
  const manualPauseUntilRef = useRef<number>(0);

  const activeIdx = useMemo(() => {
    if (!track || track.lrc.length === 0) return -1;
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

  useEffect(() => {
    manualPauseUntilRef.current = 0;
    const container = viewportRef.current;
    if (container) {
      container.scrollTo({ top: 0, behavior: "auto" });
    }
  }, [track?.id]);

  useEffect(() => {
    if (activeIdx < 0) return;
    if (Date.now() < manualPauseUntilRef.current) return;
    const container = viewportRef.current;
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

  const pauseAutoScroll = () => {
    manualPauseUntilRef.current = Date.now() + 4500;
  };

  if (!track) {
    return (
      <div className="h-full flex flex-col items-center justify-center text-center p-8 text-muted-foreground">
        <Disc3 className="size-12 mb-3 text-amber-400/50" />
        <p className="font-guofeng text-base text-foreground/80">
          择一曲而听清商
        </p>
        <p className="text-xs mt-1.5 max-w-xs">
          在左侧点击任意歌手与曲目即可开启播放，支持同步歌词滚动与点击跳转。
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full">
      <div className="p-4 border-b border-border/70 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 mb-1">
            <Disc3
              className={cn(
                "size-4 text-amber-400 shrink-0",
                isPlaying && "animate-spin"
              )}
              style={{ animationDuration: "7s" }}
            />
            <span className="text-xs text-amber-300/90 font-medium truncate">
              {track.artist}
            </span>
          </div>
          <h3 className="font-guofeng text-lg font-semibold truncate">
            {track.title}
          </h3>
          <div className="flex flex-wrap items-center gap-1.5 mt-2">
            <Badge variant="outline" className="text-[10px] font-mono">
              {track.key}
            </Badge>
            <Badge variant="outline" className="text-[10px] font-mono">
              {Math.round(track.bpm)} BPM
            </Badge>
            <Badge
              variant="secondary"
              className="text-[10px] bg-teal-500/15 text-teal-300 border-teal-500/20 max-w-[260px] truncate"
            >
              {getArchetypeDisplay(track.archetype, track.archetypeLabel, true)}
            </Badge>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {onShareTrack && (
            <Button
              variant="outline"
              size="icon-sm"
              onClick={() => onShareTrack(track)}
              aria-label={isShareCopied ? "已复制播放链接" : "分享播放链接"}
              title={isShareCopied ? "已复制播放链接" : "分享此歌曲播放链接"}
              className={cn(
                "border-border/70 hover:bg-teal-500/10 hover:text-teal-300 hover:border-teal-500/30",
                isShareCopied &&
                  "border-teal-500/40 bg-teal-500/15 text-teal-300"
              )}
            >
              {isShareCopied ? (
                <Check className="size-3.5" />
              ) : (
                <Share2 className="size-3.5" />
              )}
            </Button>
          )}
          {onToggleFavorite && (
            <Button
              variant="outline"
              size="icon-sm"
              onClick={() => onToggleFavorite(track.id)}
              aria-label={isFavorite ? "取消收藏" : "加入收藏"}
              aria-pressed={isFavorite}
              title={isFavorite ? "取消收藏 (L)" : "加入收藏 (L)"}
              className={cn(
                "border-border/70 hover:bg-rose-500/10 hover:text-rose-300 hover:border-rose-500/30",
                isFavorite &&
                  "border-rose-500/40 bg-rose-500/15 text-rose-400 hover:text-rose-300"
              )}
            >
              <Heart className={cn("size-3.5", isFavorite && "fill-current")} />
            </Button>
          )}
        </div>
      </div>

      <ScrollArea
        className="flex-1 min-h-0 px-4 py-4"
        viewportRef={viewportRef}
        onViewportWheel={pauseAutoScroll}
        onViewportTouchStart={pauseAutoScroll}
        onViewportPointerDown={pauseAutoScroll}
      >
        {track.lrc.length === 0 ? (
          <div className="text-xs text-muted-foreground text-center py-12">
            本曲目暂无时间轴歌词。
          </div>
        ) : (
          <div className="space-y-1.5 pb-12">
            {activeIdx === -1 && track.lrc[0] && currentTime < track.lrc[0].time && (
              <div className="text-[11px] text-amber-300/80 bg-amber-500/10 border border-amber-500/20 rounded-lg px-3 py-1.5 mb-2">
                前奏演奏中 · 首句将在 {formatDuration(track.lrc[0].time)} 进入
              </div>
            )}
            {track.lrc.map((line, i) => {
              const isActive = i === activeIdx;
              return (
                <button
                  key={`${line.time}-${i}`}
                  ref={isActive ? activeLineRef : null}
                  type="button"
                  onClick={() => onSeek(line.time)}
                  className={cn(
                    "w-full text-left px-3 py-1.5 rounded-lg transition-all flex items-baseline gap-2.5 group",
                    isActive
                      ? "bg-amber-500/15 text-amber-200 font-medium shadow-xs"
                      : "text-muted-foreground hover:text-foreground hover:bg-muted/50"
                  )}
                >
                  <span className="text-[10px] font-mono opacity-55 shrink-0">
                    {formatDuration(line.time)}
                  </span>
                  <span
                    className={cn(
                      "text-sm leading-relaxed transition-transform",
                      isActive && "font-guofeng text-[15px] text-amber-100"
                    )}
                  >
                    {line.text}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </ScrollArea>

      <div className="px-4 py-2.5 border-t border-border/70 bg-muted/20 flex items-center justify-between text-[11px] text-muted-foreground">
        <span className="truncate max-w-[60%]">专辑：{track.album}</span>
        <span className="font-mono">320kbps MP3</span>
      </div>
    </div>
  );
}
