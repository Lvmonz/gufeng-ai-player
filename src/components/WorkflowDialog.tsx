"use client";

import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { getArchetypeDisplay } from "@/lib/catalog";
import type { TrackItem } from "@/types/music";
import { Cpu, Gauge, Music2, ShieldCheck, Sparkles } from "lucide-react";

interface WorkflowDialogProps {
  track: TrackItem | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function WorkflowDialog({
  track,
  open,
  onOpenChange,
}: WorkflowDialogProps) {
  if (!track) return null;

  const { workflow, eval: ev } = track;
  const archetypeCn = getArchetypeDisplay(track.archetype, track.archetypeLabel);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl bg-card/95 backdrop-blur-xl border-amber-500/20 max-h-[88vh] flex flex-col">
        <DialogHeader>
          <div className="flex flex-wrap items-center gap-2">
            <Badge
              variant="secondary"
              className="bg-amber-500/15 text-amber-300 border-amber-500/25"
            >
              <Sparkles className="size-3 mr-1" />
              Pure 0→1 逆向配方
            </Badge>
            <Badge variant="outline" className="text-xs font-mono">
              {workflow.workflowId}
            </Badge>
          </div>
          <DialogTitle className="font-guofeng text-xl pt-1">
            {track.artist} ·《{track.title}》
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            {archetypeCn} · 调式 {track.key} · 速度 {Math.round(track.bpm)} BPM ·
            五声比例 {(track.pentatonicRatio * 100).toFixed(0)}%
          </DialogDescription>
        </DialogHeader>

        <Tabs defaultValue="recipe" className="flex-1 min-h-0 flex flex-col">
          <TabsList className="grid grid-cols-3 w-full">
            <TabsTrigger value="recipe">
              <Cpu className="size-3.5 mr-1.5" />
              模型与风格参数
            </TabsTrigger>
            <TabsTrigger value="lyrics">
              <Music2 className="size-3.5 mr-1.5" />
              气口分段词谱
            </TabsTrigger>
            <TabsTrigger value="eval">
              <Gauge className="size-3.5 mr-1.5" />
              三关门禁实测
            </TabsTrigger>
          </TabsList>

          <TabsContent value="recipe" className="flex-1 min-h-0 mt-3">
            <ScrollArea className="h-[46vh] pr-3">
              <div className="space-y-4 text-xs">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div className="rounded-lg border bg-muted/40 p-2.5">
                    <div className="text-muted-foreground mb-1">生成引擎</div>
                    <div className="font-mono font-medium truncate">
                      {workflow.model
                        .replace("text-music-rhart-audio-", "")
                        .replace("text-music-mureka-ai-", "")}
                    </div>
                  </div>
                  <div className="rounded-lg border bg-muted/40 p-2.5">
                    <div className="text-muted-foreground mb-1">Style Weight</div>
                    <div className="font-mono font-medium">
                      {workflow.styleWeight ?? "0.84"}
                    </div>
                  </div>
                  <div className="rounded-lg border bg-muted/40 p-2.5">
                    <div className="text-muted-foreground mb-1">Weirdness</div>
                    <div className="font-mono font-medium">
                      {workflow.weirdnessConstraint ?? "0.28"}
                    </div>
                  </div>
                  <div className="rounded-lg border bg-muted/40 p-2.5">
                    <div className="text-muted-foreground mb-1">容灾回退</div>
                    <div className="font-medium">
                      {workflow.fallbackTriggered ? "已触发 Mureka-O2" : "主线直出"}
                    </div>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="text-xs font-medium text-amber-300">
                    正向风格提示词（Style Tags）
                  </div>
                  <div className="rounded-lg border bg-background/60 p-3 font-mono text-[11px] leading-relaxed text-foreground/90">
                    {workflow.tags}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="text-xs font-medium text-rose-300">
                    否定排斥提示词（Negative Tags）
                  </div>
                  <div className="rounded-lg border bg-background/60 p-3 font-mono text-[11px] leading-relaxed text-muted-foreground">
                    {workflow.negativeTags}
                  </div>
                </div>

                <div className="flex items-center gap-2 rounded-lg border border-emerald-500/20 bg-emerald-500/5 p-3 text-emerald-300">
                  <ShieldCheck className="size-4 shrink-0" />
                  <span>
                    Doctrine Zero 已校验：全程未上传任何参考原曲音频或干声，100%
                    纯文本 0→1 生成并保持原词汉字逐字顺序一致。
                  </span>
                </div>
              </div>
            </ScrollArea>
          </TabsContent>

          <TabsContent value="lyrics" className="flex-1 min-h-0 mt-3">
            <ScrollArea className="h-[46vh] pr-3">
              <pre className="whitespace-pre-wrap font-sans text-xs leading-6 rounded-lg border bg-background/60 p-4 text-foreground/90">
                {workflow.structuredLyrics}
              </pre>
            </ScrollArea>
          </TabsContent>

          <TabsContent value="eval" className="flex-1 min-h-0 mt-3">
            <ScrollArea className="h-[46vh] pr-3">
              <div className="space-y-4 text-xs">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div className="rounded-lg border bg-muted/40 p-3">
                    <div className="text-muted-foreground">Gate 1 自然度</div>
                    <div className="text-lg font-semibold text-amber-300 mt-0.5">
                      {ev.g1Obj.toFixed(2)}
                    </div>
                  </div>
                  <div className="rounded-lg border bg-muted/40 p-3">
                    <div className="text-muted-foreground">Gate 2 音乐性</div>
                    <div className="text-lg font-semibold text-teal-300 mt-0.5">
                      {ev.g2Obj.toFixed(2)}
                    </div>
                  </div>
                  <div className="rounded-lg border bg-muted/40 p-3">
                    <div className="text-muted-foreground">Gate 3 一致性</div>
                    <div className="text-lg font-semibold text-sky-300 mt-0.5">
                      {ev.g3Obj.toFixed(2)}
                    </div>
                  </div>
                  <div className="rounded-lg border bg-muted/40 p-3">
                    <div className="text-muted-foreground">综合客观分</div>
                    <div className="text-lg font-semibold text-foreground mt-0.5">
                      {ev.compositeObj.toFixed(2)}
                    </div>
                  </div>
                </div>

                <Separator />

                <div className="grid grid-cols-2 gap-3">
                  <div className="flex justify-between rounded-md border px-3 py-2">
                    <span className="text-muted-foreground">优选音轨</span>
                    <span className="font-mono">{ev.selectedTake}</span>
                  </div>
                  <div className="flex justify-between rounded-md border px-3 py-2">
                    <span className="text-muted-foreground">输出响度对齐</span>
                    <span className="font-mono">-14.0 LUFS / -1.0 dBTP</span>
                  </div>
                  <div className="flex justify-between rounded-md border px-3 py-2">
                    <span className="text-muted-foreground">95% 高频滚降</span>
                    <span className="font-mono">{Math.round(ev.rolloff95Hz)} Hz</span>
                  </div>
                  <div className="flex justify-between rounded-md border px-3 py-2">
                    <span className="text-muted-foreground">响度动态 LRA</span>
                    <span className="font-mono">{ev.lraLu.toFixed(1)} LU</span>
                  </div>
                  <div className="flex justify-between rounded-md border px-3 py-2">
                    <span className="text-muted-foreground">原始生成响度</span>
                    <span className="font-mono">
                      {ev.lufsBefore !== null ? `${ev.lufsBefore.toFixed(1)} LUFS` : "N/A"}
                    </span>
                  </div>
                  <div className="flex justify-between rounded-md border px-3 py-2">
                    <span className="text-muted-foreground">鼓声/伴奏比</span>
                    <span className="font-mono">
                      {ev.drumsToOtherDb !== null ? `${ev.drumsToOtherDb.toFixed(1)} dB` : "N/A"}
                    </span>
                  </div>
                </div>

                <div className="rounded-lg border p-3 bg-muted/20">
                  <div className="font-medium mb-1">自动门禁状态</div>
                  {ev.vetoes.length === 0 ? (
                    <span className="text-emerald-400">
                      通过全部自动声学门禁（零削波、零断裂、无砖墙压限）
                    </span>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {ev.vetoes.map((v) => (
                        <Badge key={v} variant="destructive" className="font-mono text-[10px]">
                          {v}
                        </Badge>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </ScrollArea>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
