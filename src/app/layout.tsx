import type { Metadata } from "next";
import { Noto_Serif_SC, Geist, Geist_Mono } from "next/font/google";
import { TooltipProvider } from "@/components/ui/tooltip";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const notoSerifSC = Noto_Serif_SC({
  variable: "--font-serif-sc",
  weight: ["400", "500", "600", "700"],
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "清徽雅韵 · 十二位古风女歌手 AI 逆向重制曲库",
  description:
    "基于网易云无损声学指纹拆解、hybrid-music-craft (HMC) Pure 0->1 工作流逆向与 RunningHub Suno-V6-Wild 生成的古风原创独唱云端播放器",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="zh-CN"
      className={`${geistSans.variable} ${geistMono.variable} ${notoSerifSC.variable} dark h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-background text-foreground selection:bg-amber-500/25 selection:text-amber-200">
        <TooltipProvider>{children}</TooltipProvider>
      </body>
    </html>
  );
}
