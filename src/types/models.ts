/**
 * Core Data Structures for Emmett's Board Game Shelf
 * --------------------------------------------------
 * Designed upfront for all 7 phases so localStorage & IndexedDB schemas remain
 * stable as filters, rules/videos, play logging, stats, and BGG import arrive.
 */

/** Ownership status of a game or expansion in the collection. */
export type OwnershipStatus = 'owned' | 'wishlist' | 'previously_owned';

/** Physical box/component condition. */
export type GameCondition = 'Mint' | 'Like New' | 'Good' | 'Fair' | 'Worn' | 'Unopened';

/** Where a game's cover image came from (uploaded images always take priority). */
export type CoverImageSource = 'upload' | 'bgg' | 'url' | 'publisher' | 'placeholder';

/** Standard labels for rulebooks & video links (custom strings also allowed). */
export type ResourceLabel = 'Tutorial' | 'Gameplay' | 'Rulebook' | 'Review' | 'FAQ' | string;

/** External rulebook, tutorial, gameplay video, or FAQ link attached to a game. */
export interface ResourceLink {
  id: string;
  url: string;
  title: string;
  label: ResourceLabel;
  thumbnailUrl?: string;
}

/** Structured quick-reference card shown on the game detail page (Phase 3). */
export interface QuickReferenceNotes {
  setupSteps: string;
  turnStructure: string;
  scoring: string;
  commonRuleQuestions: string;
}

/**
 * Metadata for a game's cover art.
 * Actual image blobs (resized grid thumbnail + full detail image) are cached
 * offline in IndexedDB keyed by `game.id` so localStorage stays lightweight.
 */
export interface CoverImageMeta {
  source: CoverImageSource;
  /** Original remote URL if fetched from BGG, URL, or publisher page. */
  sourceUrl: string | null;
  /** ISO timestamp when the image was uploaded or fetched. */
  fetchedAt: string | null;
  /** True when a local cached copy exists in IndexedDB for offline rendering. */
  hasLocalImage: boolean;
  /** Optional warm color swatch used by the bespoke typographic placeholder. */
  accentColor?: string;
}

/**
 * Primary entity representing either a standalone board game or a first-class
 * expansion linked to a base game (`isExpansion` + `baseGameId`).
 */
export interface Game {
  id: string;
  title: string;
  publisher: string;
  designers: string[];
  yearPublished: number | null;
  shortDescription: string; // 1-3 sentences shown in cards and headers
  notes: string; // Longer personal notes

  // First-class expansion support
  isExpansion: boolean;
  baseGameId: string | null;

  // Player counts ("fits N players" checks minPlayers <= N <= maxPlayers)
  minPlayers: number;
  maxPlayers: number;
  bestPlayerCounts: number[];

  // Ages
  boxMinAge: number | null; // Printed on the box
  recommendedAge: number | null; // Emmett's / community recommendation

  // Playtime & complexity
  playtimeMinutes: number; // Typical length in minutes
  playtimeScalesWithPlayers: boolean;
  playtimeNotes: string; // e.g. "20 min per player"
  complexity: number | null; // 1.0 (light) to 5.0 (heavy)
  isCooperative: boolean;

  // Taxonomy & discovery tags
  mechanics: string[]; // e.g., deck-building, worker placement, co-op
  themes: string[]; // e.g., Nature, Sci-Fi, Medieval
  customTags: string[]; // User-defined tags e.g., "Date Night", "Gateway"

  // Ownership, acquisition, condition & shelf placement
  status: OwnershipStatus;
  purchaseDate: string | null; // YYYY-MM-DD
  pricePaid: number | null; // USD
  whereBought: string;
  isGift: boolean;
  condition: GameCondition;
  missingPieces: boolean;
  missingPiecesNotes: string;
  location: string; // Shelf, box, or room

  // Personal & group ratings
  myRating: number | null; // 1 to 10
  shortReview: string;
  /** Optional 1-10 ratings by other players (keyed by Player.id). */
  playerRatings: Record<string, number>;

  // BoardGameGeek & publisher metadata
  bggId: number | null;
  bggRating: number | null;
  bggRank: number | null;
  publisherUrl: string;

  // Cover art metadata (binary blobs stored in IndexedDB)
  cover: CoverImageMeta;

  // Rules & video resources (Phase 3)
  rulesLinks: ResourceLink[];
  teachInFiveMinutes: string;
  quickReference: QuickReferenceNotes;

  // Editable personal summary (Phase 5)
  customSummary: string;

  // Audit timestamps
  createdAt: string;
  updatedAt: string;
}

/** Saved player profile used for play logs and per-player ratings. */
export interface Player {
  id: string;
  name: string;
  color: string;
  isSelf?: boolean;
  notes?: string;
}

/** Individual participant record within a logged PlaySession (Phase 4). */
export interface PlayParticipant {
  playerId: string;
  score: number | null; // Nullable for unscored / co-op games
  placement: number | null; // 1 = 1st, etc.
  isWinner: boolean;
}

/** Logged play session (Phase 4) with co-op, expansion, and timer support. */
export interface PlaySession {
  id: string;
  gameId: string;
  date: string; // YYYY-MM-DD
  isPlanned: boolean; // Allows future dates only when marked as planned
  location: string;
  durationMinutes: number | null;
  players: PlayParticipant[];
  isCooperativePlay: boolean;
  coopWon: boolean | null;
  taughtByPlayerId: string | null;
  isFirstPlay: boolean;
  isExpansionSetup: boolean;
  expansionIds: string[];
  houseRules: string;
  moodNotes: string;
  photoIds: string[]; // Keys in IndexedDB
  createdAt: string;
  updatedAt: string;
}

/** Filter state & saved preset schema (Phase 2). */
export interface FilterState {
  search: string;
  playerCount: number | null;
  bestAtOnly: boolean;
  minPlaytime: number | null;
  maxPlaytime: number | null;
  minComplexity: number | null;
  maxComplexity: number | null;
  maxAge: number | null;
  mechanics: string[];
  themes: string[];
  customTags: string[];
  status: OwnershipStatus | 'all';
  condition: GameCondition | 'all';
  location: string | 'all';
  minRating: number | null;
  includeExpansions: boolean;
  cooperativeOnly: boolean;
}

export type SortField =
  | 'title'
  | 'myRating'
  | 'lastPlayed'
  | 'playCount'
  | 'playtimeMinutes'
  | 'complexity'
  | 'purchaseDate'
  | 'pricePaid';

export interface FilterPreset {
  id: string;
  name: string;
  filters: Partial<FilterState>;
  sortBy: SortField;
  sortDir: 'asc' | 'desc';
}

export interface AppSettings {
  theme: 'light' | 'dark';
  defaultView: 'grid' | 'list';
  savedLocations: string[];
  savedTags: string[];
  minGamesForWinRate: number;
}

/** Top-level persisted root saved to localStorage. */
export interface ShelfDatabase {
  schemaVersion: number;
  games: Game[];
  players: Player[];
  plays: PlaySession[];
  filterPresets: FilterPreset[];
  settings: AppSettings;
  lastSavedAt: string;
}

export type ActivePage =
  | 'library'
  | 'detail'
  | 'wishlist'
  | 'log-play'
  | 'stats'
  | 'settings';
