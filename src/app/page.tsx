import { Suspense } from "react";
import { headers } from "next/headers";
import { PlayerWorkspace } from "@/components/PlayerWorkspace";
import { getAuth } from "@/lib/auth";
import { getCatalogForUser } from "@/lib/server-catalog";

async function DynamicPlayerPage() {
  const requestHeaders = await headers();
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

  const initialCatalog = getCatalogForUser(sessionUser);
  return <PlayerWorkspace initialCatalog={initialCatalog} />;
}

export default function HomePage() {
  const publicCatalog = getCatalogForUser(null);
  return (
    <Suspense fallback={<PlayerWorkspace initialCatalog={publicCatalog} />}>
      <DynamicPlayerPage />
    </Suspense>
  );
}
