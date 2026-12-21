export interface Game {
  id: string;
  slug?: string;
  title: string;
  summary: string;
  coverUrl: string;
  screenshotUrls: string[];
  artworkUrls?: string[];
  rating: number; // out of 100
  metacritic?: number; // Metacritic / critic aggregate score (out of 100)
  platforms: string[];
  genres: string[];
  releaseYear: number;
  firstReleaseDate?: number;
  steamAppId?: string;
  videos?: { name: string; videoId: string }[];
  developers: { name: string; logoUrl?: string }[];
  publishers: { name: string; logoUrl?: string }[];
  series?: { name: string; games: { id: string; slug?: string; title: string; coverUrl: string }[] };
  dlcs?: { id: string; slug?: string; title: string; coverUrl: string }[];
  similarGames?: { id: string; slug?: string; title: string; coverUrl: string; rating?: number; releaseYear?: number }[];
  messageCount24h?: number;
}
