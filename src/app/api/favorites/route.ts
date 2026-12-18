import { NextRequest, NextResponse } from "next/server";
import { and, desc, eq } from "drizzle-orm";
import { headers } from "next/headers";
import { getDb } from "@/db";
import { userFavorite } from "@/db/schema";
import { getAuth } from "@/lib/auth";
import { getVisibleTrackIdSetForUser } from "@/lib/server-catalog";

async function listUserFavoriteIds(
  userId: string,
  visibleIds: Set<string>
): Promise<string[]> {
  const rows = await getDb()
    .select({ trackId: userFavorite.trackId })
    .from(userFavorite)
    .where(eq(userFavorite.userId, userId))
    .orderBy(desc(userFavorite.createdAt));
  return rows.map((r) => r.trackId).filter((id) => visibleIds.has(id));
}

export async function GET() {
  const requestHeaders = await headers();
  const session = await getAuth().api.getSession({
    headers: requestHeaders,
  });
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const visibleIds = getVisibleTrackIdSetForUser(
    session.user as { username?: string | null }
  );
  const trackIds = await listUserFavoriteIds(session.user.id, visibleIds);
  return NextResponse.json({ trackIds });
}

interface FavoriteMutationBody {
  action?: "toggle" | "merge" | "clear";
  trackId?: string;
  trackIds?: string[];
}

export async function POST(req: NextRequest) {
  const requestHeaders = await headers();
  const session = await getAuth().api.getSession({
    headers: requestHeaders,
  });
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: FavoriteMutationBody;
  try {
    body = (await req.json()) as FavoriteMutationBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const db = getDb();
  const userId = session.user.id;
  const validIds = getVisibleTrackIdSetForUser(
    session.user as { username?: string | null }
  );
  const action = body.action ?? "toggle";

  if (action === "clear") {
    await db.delete(userFavorite).where(eq(userFavorite.userId, userId));
    return NextResponse.json({ trackIds: [] });
  }

  if (action === "merge") {
    const incoming = Array.isArray(body.trackIds)
      ? Array.from(
          new Set(
            body.trackIds.filter(
              (id): id is string => typeof id === "string" && validIds.has(id)
            )
          )
        )
      : [];
    if (incoming.length > 0) {
      await db
        .insert(userFavorite)
        .values(incoming.map((trackId) => ({ userId, trackId })))
        .onConflictDoNothing();
    }
    const trackIds = await listUserFavoriteIds(userId, validIds);
    return NextResponse.json({ trackIds });
  }

  const trackId = body.trackId;
  if (typeof trackId !== "string" || !validIds.has(trackId)) {
    return NextResponse.json({ error: "Invalid trackId" }, { status: 400 });
  }

  const existing = await db
    .select({ trackId: userFavorite.trackId })
    .from(userFavorite)
    .where(
      and(eq(userFavorite.userId, userId), eq(userFavorite.trackId, trackId))
    )
    .limit(1);

  if (existing.length > 0) {
    await db
      .delete(userFavorite)
      .where(
        and(eq(userFavorite.userId, userId), eq(userFavorite.trackId, trackId))
      );
  } else {
    await db
      .insert(userFavorite)
      .values({ userId, trackId })
      .onConflictDoNothing();
  }

  const trackIds = await listUserFavoriteIds(userId, validIds);
  return NextResponse.json({ trackIds });
}
