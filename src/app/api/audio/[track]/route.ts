import fs from "node:fs";
import fsp from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { Readable } from "node:stream";
import { headers } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { getAuth } from "@/lib/auth";
import { PUBLIC_ARTIST_SLUG } from "@/lib/catalog";
import { getAuthorizedTrackSourceForUser } from "@/lib/server-catalog";

interface ByteRangeSpec {
  start: number;
  end: number;
}

const upstreamSizeCache = new Map<string, number>();
const inFlightDownloads = new Map<string, Promise<string>>();

function getLocalAudioCacheDir(): string | null {
  if (process.env.VERCEL === "1") {
    return null;
  }
  const configured = process.env.AUDIO_CACHE_DIR?.trim();
  if (configured) {
    return configured;
  }
  const vpsDefault = "/opt/sites/gufeng-ai-player/media-cache";
  if (fs.existsSync("/opt/sites/gufeng-ai-player")) {
    return vpsDefault;
  }
  return path.join(os.tmpdir(), "gufeng-audio-cache");
}

function parseByteRange(
  rangeHeader: string | null,
  totalSize: number
): ByteRangeSpec | "invalid" | null {
  if (!rangeHeader) return null;
  const match = /^bytes=(\d*)-(\d*)$/i.exec(rangeHeader.trim());
  if (!match) return "invalid";

  const [, rawStart, rawEnd] = match;
  if (!rawStart && !rawEnd) return "invalid";

  let start: number;
  let end: number;

  if (!rawStart && rawEnd) {
    const suffixLen = Number.parseInt(rawEnd, 10);
    if (!Number.isFinite(suffixLen) || suffixLen <= 0) return "invalid";
    start = Math.max(0, totalSize - suffixLen);
    end = totalSize - 1;
  } else {
    start = Number.parseInt(rawStart, 10);
    end = rawEnd ? Number.parseInt(rawEnd, 10) : totalSize - 1;
    if (
      !Number.isFinite(start) ||
      !Number.isFinite(end) ||
      start < 0 ||
      start >= totalSize ||
      end < start
    ) {
      return "invalid";
    }
    end = Math.min(end, totalSize - 1);
  }

  return { start, end };
}

function buildAudioHeaders(params: {
  trackId: string;
  isPublic: boolean;
  totalSize: number;
  range: ByteRangeSpec | null;
}): Headers {
  const { trackId, isPublic, totalSize, range } = params;
  const safeId = trackId.replace(/[^a-zA-Z0-9_-]/g, "_");
  const length = range ? range.end - range.start + 1 : totalSize;
  const out = new Headers({
    "Content-Type": "audio/mpeg",
    "Content-Disposition": `inline; filename="${safeId}.mp3"`,
    "Accept-Ranges": "bytes",
    "Content-Length": String(length),
    "Cache-Control": isPublic ? "public, max-age=86400" : "private, max-age=3600",
    "X-Content-Type-Options": "nosniff",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
    "Access-Control-Allow-Headers": "Range",
  });
  if (range) {
    out.set("Content-Range", `bytes ${range.start}-${range.end}/${totalSize}`);
  }
  return out;
}

async function ensureCachedFile(
  trackId: string,
  sourceUrl: string,
  cacheDir: string
): Promise<string> {
  const safeName = `${trackId.replace(/[^a-zA-Z0-9_-]/g, "_")}.mp3`;
  const finalPath = path.join(cacheDir, safeName);

  try {
    const st = await fsp.stat(/*turbopackIgnore: true*/ finalPath);
    if (st.isFile() && st.size > 100_000) {
      return finalPath;
    }
  } catch {
    // Cache miss
  }

  const existingPromise = inFlightDownloads.get(trackId);
  if (existingPromise) {
    return existingPromise;
  }

  const downloadTask = (async () => {
    await fsp.mkdir(cacheDir, { recursive: true });
    const partPath = path.join(
      cacheDir,
      `.${safeName}.${process.pid}.${Date.now()}.part`
    );
    try {
      const upstream = await fetch(sourceUrl, { redirect: "follow" });
      if (!upstream.ok || !upstream.body) {
        throw new Error(`Upstream fetch failed with status ${upstream.status}`);
      }
      const writeStream = fs.createWriteStream(/*turbopackIgnore: true*/ partPath);
      const nodeReadable = Readable.fromWeb(
        upstream.body as import("node:stream/web").ReadableStream
      );
      await new Promise<void>((resolve, reject) => {
        nodeReadable.pipe(writeStream);
        nodeReadable.on("error", reject);
        writeStream.on("error", reject);
        writeStream.on("finish", resolve);
      });
      await fsp.rename(partPath, finalPath);
      return finalPath;
    } catch (err) {
      await fsp.rm(partPath, { force: true }).catch(() => {});
      throw err;
    } finally {
      inFlightDownloads.delete(trackId);
    }
  })();

  inFlightDownloads.set(trackId, downloadTask);
  return downloadTask;
}

async function getUpstreamContentLength(
  trackId: string,
  sourceUrl: string
): Promise<number> {
  const cached = upstreamSizeCache.get(trackId);
  if (cached && cached > 0) return cached;

  const headRes = await fetch(sourceUrl, { method: "HEAD", redirect: "follow" });
  if (headRes.ok) {
    const len = Number.parseInt(headRes.headers.get("content-length") || "0", 10);
    if (Number.isFinite(len) && len > 0) {
      upstreamSizeCache.set(trackId, len);
      return len;
    }
  }

  // Fallback tiny probe if HEAD stripped content-length
  const probe = await fetch(sourceUrl, {
    headers: { Range: "bytes=0-0" },
    redirect: "follow",
  });
  await probe.body?.cancel().catch(() => {});
  const cr = probe.headers.get("content-range") || "";
  const totalMatch = /\/(\d+)$/.exec(cr);
  if (totalMatch) {
    const len = Number.parseInt(totalMatch[1], 10);
    if (Number.isFinite(len) && len > 0) {
      upstreamSizeCache.set(trackId, len);
      return len;
    }
  }
  throw new Error("Unable to determine upstream audio content length");
}

async function handleAudioRequest(
  req: NextRequest,
  context: { params: Promise<{ track: string }> },
  isHead: boolean
) {
  const requestHeaders = await headers();
  const { track: rawTrackParam } = await context.params;
  const trackId = decodeURIComponent(rawTrackParam || "").replace(/\.mp3$/i, "");
  const shareToken = req.nextUrl.searchParams.get("st");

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

  const authorized = getAuthorizedTrackSourceForUser(
    sessionUser,
    trackId,
    shareToken
  );
  if (!authorized) {
    return NextResponse.json({ error: "Track not found or unauthorized" }, { status: 404 });
  }

  const { track, sourceUrl } = authorized;
  const isPublic = track.artistSlug === PUBLIC_ARTIST_SLUG;
  const rangeHeader = req.headers.get("range");
  const cacheDir = getLocalAudioCacheDir();

  if (cacheDir) {
    try {
      const localPath = await ensureCachedFile(track.id, sourceUrl, cacheDir);
      const st = await fsp.stat(/*turbopackIgnore: true*/ localPath);
      const totalSize = st.size;
      const parsedRange = parseByteRange(rangeHeader, totalSize);

      if (parsedRange === "invalid") {
        return new NextResponse(null, {
          status: 416,
          headers: {
            "Content-Range": `bytes */${totalSize}`,
            "Accept-Ranges": "bytes",
          },
        });
      }

      const resHeaders = buildAudioHeaders({
        trackId: track.id,
        isPublic,
        totalSize,
        range: parsedRange,
      });

      if (isHead) {
        return new NextResponse(null, {
          status: parsedRange ? 206 : 200,
          headers: resHeaders,
        });
      }

      const nodeStream = parsedRange
        ? fs.createReadStream(/*turbopackIgnore: true*/ localPath, {
            start: parsedRange.start,
            end: parsedRange.end,
          })
        : fs.createReadStream(/*turbopackIgnore: true*/ localPath);
      const abortHandler = () => {
        if (!nodeStream.destroyed) {
          nodeStream.destroy();
        }
      };
      req.signal.addEventListener("abort", abortHandler, { once: true });
      nodeStream.once("close", () => {
        req.signal.removeEventListener("abort", abortHandler);
      });
      const webStream = Readable.toWeb(nodeStream) as ReadableStream;

      return new NextResponse(webStream, {
        status: parsedRange ? 206 : 200,
        headers: resHeaders,
      });
    } catch {
      // Fall through to direct upstream streaming if local cache fails
    }
  }

  // Direct streaming proxy (used on Vercel Serverless or if local cache unavailable)
  const totalSize = await getUpstreamContentLength(track.id, sourceUrl);
  const parsedRange = parseByteRange(rangeHeader, totalSize);

  if (parsedRange === "invalid") {
    return new NextResponse(null, {
      status: 416,
      headers: {
        "Content-Range": `bytes */${totalSize}`,
        "Accept-Ranges": "bytes",
      },
    });
  }

  const resHeaders = buildAudioHeaders({
    trackId: track.id,
    isPublic,
    totalSize,
    range: parsedRange,
  });

  if (isHead) {
    return new NextResponse(null, {
      status: parsedRange ? 206 : 200,
      headers: resHeaders,
    });
  }

  const upstream = await fetch(sourceUrl, {
    headers: parsedRange
      ? { Range: `bytes=${parsedRange.start}-${parsedRange.end}` }
      : undefined,
    redirect: "follow",
  });

  if (!upstream.ok || !upstream.body) {
    return NextResponse.json(
      { error: "Upstream audio unavailable" },
      { status: 502 }
    );
  }

  return new NextResponse(upstream.body, {
    status: parsedRange ? 206 : 200,
    headers: resHeaders,
  });
}

export async function HEAD(
  req: NextRequest,
  context: { params: Promise<{ track: string }> }
) {
  return handleAudioRequest(req, context, true);
}

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ track: string }> }
) {
  return handleAudioRequest(req, context, false);
}

export async function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
      "Access-Control-Allow-Headers": "Range",
    },
  });
}
