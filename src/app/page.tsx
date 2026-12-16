import { PlayerWorkspace } from "@/components/PlayerWorkspace";
import { getCatalog } from "@/lib/catalog";

export default function HomePage() {
  const catalog = getCatalog();
  return <PlayerWorkspace catalog={catalog} />;
}
