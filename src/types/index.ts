import type { NavigatorScreenParams } from '@react-navigation/native';

// ============================================================
// Mamle Core Types
// ============================================================

// --- Provider / Extension Types ---

/** Manifest entry for a single provider in a repo's manifest.json */
export interface ProviderManifest {
  name: string;
  display_name?: string; // Vega compatibility
  value: string; // folder name / ID
  version: string;
  icon: string;
  description?: string;
  type: string; // 'global' | 'regional' | 'india' | 'anime' | etc.
  language?: string;
  disabled: boolean;
  hasSettings?: boolean;
  path?: string;
  moduleFormat?: 'single' | 'vega';
}

/** A provider repo added by the user */
export interface ProviderRepo {
  id: string;
  url: string; // GitHub repo URL, direct manifest URL, or 'local://bundled'
  name: string;
  providers: ProviderManifest[];
  addedAt: number;
  sourceType?: 'github' | 'url' | 'local';
  repoFormat?: 'single' | 'vega';
}

/** Installed & active provider instance */
export interface InstalledProvider {
  id: string; // `${repoId}/${value}`
  repoId: string;
  value: string;
  name: string;
  icon: string;
  version: string;
  description?: string;
  language?: string;
  enabled: boolean;
  moduleFormat?: 'single' | 'vega';
  path?: string;
  script?: string; // loaded JS bundle
}

// --- Content Types ---

/** A content item in a listing (movie/series card) */
export interface Post {
  title: string;
  link: string;
  image: string;
  quality?: string;
  type?: 'movie' | 'series';
  provider?: string; // which provider this came from
}

/** A catalog category/tab */
export interface CatalogItem {
  title: string;
  filter: string;
}

/** Full title metadata */
export interface MediaInfo {
  title: string;
  synopsis: string;
  image: string;
  backdrop?: string;
  type: 'movie' | 'series';
  year?: string;
  genre?: string[];
  rating?: string;
  imdbId?: string;
  duration?: string;
  language?: string;
  quality?: string;
  linkList?: SeasonLink[]; // for series
  provider?: string;
}

/** Direct link item inside a Vega-style SeasonLink */
export interface DirectLink {
  title: string;
  link: string;
  type?: 'movie' | 'series';
  quality?: string;
}

/** Season / direct quality link (for series or Vega multi-quality movies) */
export interface SeasonLink {
  title: string;
  episodesLink?: string;
  quality?: string;
  directLinks?: DirectLink[];
}

/** Episode entry */
export interface Episode {
  title: string;
  link: string;
  episode: number;
  season?: number;
  image?: string;
}

/** A resolved playable stream */
export interface Stream {
  server: string;
  url: string;
  quality?: string;
  headers?: Record<string, string>;
  subtitles?: Subtitle[];
  type?: 'mp4' | 'hls' | 'dash';
  isDownloadable?: boolean;
  requiresExtraction?: boolean;
}

/** Subtitle track */
export interface Subtitle {
  lang: string;
  url: string;
}

// --- Player Types ---

export interface PlaybackState {
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  buffered: number;
  quality?: string;
}

// --- History / Watchlist ---

export interface WatchHistoryItem {
  post: Post;
  mediaInfo?: MediaInfo;
  episode?: Episode;
  position: number; // seconds
  duration: number;
  watchedAt: number; // timestamp
  provider: string;
}

export interface WatchlistItem {
  post: Post;
  mediaInfo?: MediaInfo;
  addedAt: number;
  provider: string;
}

// --- Download Types ---

export interface DownloadItem {
  id: string;
  post: Post;
  provider: string;
  episode?: Episode;
  stream: Stream;
  status: 'pending' | 'downloading' | 'completed' | 'failed' | 'paused';
  progress: number; // 0-100
  totalBytes?: number;
  downloadedBytes?: number;
  filePath?: string;
  error?: string;
  startedAt: number;
  completedAt?: number;
}

// --- Navigation Types ---

export type RootStackParamList = {
  MainTabs: NavigatorScreenParams<MainTabParamList> | undefined;
  Detail: { post: Post; provider: string };
  Category: { title: string; filter: string; providerId: string };
  Player: {
    streams: Stream[];
    title: string;
    post?: Post;
    provider?: string;
    episode?: Episode;
    initialStreamIndex?: number;
  };
  Extensions: undefined;
};

export type MainTabParamList = {
  Home: undefined;
  Search: undefined;
  Watchlist: undefined;
  Downloads: undefined;
  Settings: undefined;
};

// --- Provider Context (injected into sandbox) ---

export interface ProviderContext {
  axios: any;
  cheerio: any;
  baseUrl: string;
  commonHeaders: Record<string, string>;
  extractStreams: (url: string, referer?: string, supportedOnly?: boolean) => Promise<Stream[]>;
  crypto: {
    aesDecrypt: (data: string, key: string, iv?: string) => string;
    aesEncrypt: (data: string, key: string, iv?: string) => string;
    base64Decode: (data: string) => string;
    base64Encode: (data: string) => string;
    md5: (data: string) => string;
  };
}

// --- Provider Module Interfaces ---

export interface ProviderCatalogModule {
  catalog: CatalogItem[];
  genres?: CatalogItem[];
}

export interface ProviderPostsModule {
  getPosts: (
    args: { filter: string; page: number },
    ctx: ProviderContext,
  ) => Promise<Post[]>;
  getSearchPosts: (
    args: { searchQuery: string; page: number },
    ctx: ProviderContext,
  ) => Promise<Post[]>;
}

export interface ProviderMetaModule {
  getMeta: (
    args: { link: string },
    ctx: ProviderContext,
  ) => Promise<MediaInfo>;
}

export interface ProviderStreamModule {
  getStream: (
    args: { link: string; type: 'movie' | 'series' },
    ctx: ProviderContext,
  ) => Promise<Stream[]>;
}

export interface ProviderEpisodesModule {
  getEpisodes: (
    args: { link: string },
    ctx: ProviderContext,
  ) => Promise<Episode[]>;
}
