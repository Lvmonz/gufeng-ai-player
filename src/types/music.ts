export interface LyricLine {
  time: number;
  text: string;
}

export interface WorkflowSummary {
  workflowId: string;
  model: string;
  archetype: string;
  fallbackTriggered: boolean;
  fallbackReason?: string | null;
  styleWeight?: number;
  weirdnessConstraint?: number;
  tags: string;
  negativeTags: string;
  structuredLyrics: string;
}

export interface EvalSummary {
  selectedTake: string;
  g1Obj: number;
  g2Obj: number;
  g3Obj: number;
  compositeObj: number;
  minSectionScore?: number;
  rolloff95Hz: number;
  lraLu: number;
  lufsBefore: number | null;
  drumsToOtherDb: number | null;
  vetoes: string[];
}

export interface TrackItem {
  id: string;
  index: number;
  artist: string;
  artistSlug: string;
  title: string;
  album: string;
  neteaseSongId: number;
  durationSec: number;
  bpm: number;
  key: string;
  pentatonicRatio: number;
  archetype: string;
  archetypeLabel?: string;
  audioUrl: string;
  lrc: LyricLine[];
  workflow: WorkflowSummary;
  eval: EvalSummary;
}

export interface ArtistProfile {
  name: string;
  slug: string;
  tagline: string;
  trackCount: number;
}

export interface MusicCatalog {
  generatedAt: string;
  totalTracks: number;
  artists: ArtistProfile[];
  tracks: TrackItem[];
}
