import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { getAuth } from "@/lib/auth";
import { getCatalogForUser } from "@/lib/server-catalog";

export async function GET() {
  const requestHeaders = await headers();
  const session = await getAuth().api.getSession({
    headers: requestHeaders,
  });
  const catalog = getCatalogForUser(
    session?.user as { username?: string | null } | undefined
  );
  return NextResponse.json(catalog, {
    headers: {
      "Cache-Control": "private, no-store",
    },
  });
}
