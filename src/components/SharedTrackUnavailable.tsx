import Link from "next/link";
import { Disc3 } from "lucide-react";

export function SharedTrackUnavailable() {
  return (
    <div className="h-dvh w-full flex flex-col items-center justify-center bg-[radial-gradient(ellipse_at_top,#2a464e_0%,#1c3138_42%,#0e191e_100%)] text-white px-6 text-center">
      <div className="size-12 rounded-full bg-white/10 border border-white/15 flex items-center justify-center mb-4">
        <Disc3 className="size-6 text-amber-300/80" />
      </div>
      <h1 className="font-guofeng text-lg font-semibold mb-1.5">
        暂无法播放该曲目
      </h1>
      <p className="text-xs text-white/60 max-w-xs leading-relaxed mb-5">
        该歌曲可能尚未公开或仅限授权账号收听，您可以收听当前公开分享的作品。
      </p>
      <Link
        href="/s/13_lanhuagang-01"
        className="inline-flex items-center justify-center rounded-full bg-white text-slate-950 px-5 py-2 text-xs font-medium hover:bg-white/90 transition-colors"
      >
        收听《览骅港（粤语版）》
      </Link>
    </div>
  );
}
