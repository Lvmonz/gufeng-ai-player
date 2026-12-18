import catalogData from "@/data/catalog.json";
import type { MusicCatalog } from "@/types/music";

export const ARCHETYPE_LABELS: Record<string, string> = {
  drumless_chamber_gufeng: "留白清雅 · 室内乐无鼓",
  cinematic_epic_gufeng: "史诗气象 · 战鼓弦乐",
  spirited_folk_gufeng: "疾走江湖 · 民谣国风",
  poetic_narrative_gufeng: "诗意叙事 · 琴箫古风",
  theatrical_opera_gufeng: "戏韵流芳 · 昆越戏腔",
  zen_chinese_folk: "禅意山水 · 清幽民乐",
};

export function getArchetypeDisplay(
  archetype: string,
  archetypeLabel?: string,
  concise = false
): string {
  const raw = archetypeLabel?.trim();
  if (raw) {
    if (!concise) return raw;
    const stripped = raw.split(/[（(]/)[0]?.trim();
    return stripped || raw;
  }
  return ARCHETYPE_LABELS[archetype] ?? archetype.replace(/_/g, " ");
}

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "00:00";
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function getCatalog(): MusicCatalog {
  return catalogData as MusicCatalog;
}
