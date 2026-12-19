export interface LyricLine {
  time: number;
  text: string;
}

export interface TrackItem {
  id: string;
  index: number;
  artist: string;
  artistSlug: string;
  title: string;
  album: string;
  durationSec: number;
  bpm: number;
  key: string;
  archetype: string;
  archetypeLabel?: string;
  audioUrl: string;
  shareToken?: string;
  lrc: LyricLine[];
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
