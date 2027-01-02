/**
 * Core Data Structures for Emmett's Board Game Shelf
 * --------------------------------------------------
 * Combines the personal local-first board game tracker (localStorage + IndexedDB)
 * with the shared Firestore (`emmettboardgames-db`) community layer:
 * profiles, community ratings, game threads, global lounge, moderation,
 * blocks, notifications, and owner audit logs.
 */

export type OwnershipStatus = 'owned' | 'wishlist' | 'previously_owned';
export type GameCondition = 'Mint' | 'Like New' | 'Good' | 'Fair' | 'Worn' | 'Unopened';
export type CoverImageSource = 'upload' | 'bgg' | 'url' | 'publisher' | 'placeholder';
export type ResourceLabel = 'Tutorial' | 'Gameplay' | 'Rulebook' | 'Review' | 'FAQ' | string;
export type UserRole = 'owner' | 'member' | 'visitor';

export interface ResourceLink {
  id: string;
  url: string;
  title: string;
  label: ResourceLabel;
  thumbnailUrl?: string;
}

export interface QuickReferenceNotes {
  setupSteps: string;
  turnStructure: string;
  scoring: string;
  commonRuleQuestions: string;
}

export interface CoverImageMeta {
  source: CoverImageSource;
  sourceUrl: string | null;
  fetchedAt: string | null;
  hasLocalImage: boolean;
  accentColor?: string;
}

/** Primary board game or linked expansion in Emmett's collection. */
export interface Game {
  id: string;
  title: string;
  publisher: string;
  designers: string[];
  yearPublished: number | null;
  shortDescription: string;
  notes: string;

  // First-class expansion support
  isExpansion: boolean;
  baseGameId: string | null;

  // Player counts
  minPlayers: number;
  maxPlayers: number;
  bestPlayerCounts: number[];

  // Ages
  boxMinAge: number | null;
  recommendedAge: number | null;

  // Playtime & complexity
  playtimeMinutes: number;
  playtimeScalesWithPlayers: boolean;
  playtimeNotes: string;
  complexity: number | null; // 1.0 to 5.0
  isCooperative: boolean;

  // Taxonomy
  mechanics: string[];
  themes: string[];
  customTags: string[];

  // Acquisition & physical shelf
  status: OwnershipStatus;
  purchaseDate: string | null;
  pricePaid: number | null;
  whereBought: string;
  isGift: boolean;
  condition: GameCondition;
  missingPieces: boolean;
  missingPiecesNotes: string;
  location: string;

  // Owner & local group ratings
  myRating: number | null; // 1 to 10
  shortReview: string;
  playerRatings: Record<string, number>;

  // BoardGameGeek & publisher metadata
  bggId: number | null;
  bggRating: number | null;
  bggRank: number | null;
  publisherUrl: string;

  // Cover art metadata (binary blobs cached in IndexedDB)
  cover: CoverImageMeta;

  // Rules & video resources
  rulesLinks: ResourceLink[];
  teachInFiveMinutes: string;
  quickReference: QuickReferenceNotes;

  // Editable personal summary
  customSummary: string;

  // Cached public community aggregates (computed & mirrored in Firestore `games`)
  communityAvgRating?: number | null;
  communityRatingCount?: number;
  commentCount?: number;

  createdAt: string;
  updatedAt: string;
}

/** Local table player profile used for play logs & group recommendations. */
export interface Player {
  id: string;
  name: string;
  color: string;
  isSelf?: boolean;
  notes?: string;
}

export interface PlayParticipant {
  playerId: string;
  score: number | null;
  placement: number | null;
  isWinner: boolean;
}

export interface PlaySession {
  id: string;
  gameId: string;
  date: string; // YYYY-MM-DD
  isPlanned: boolean;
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
  photoIds: string[]; // Stored in IndexedDB
  createdAt: string;
  updatedAt: string;
}

/** Community-uploaded snapshot of players actually playing a game on the table. */
export interface CommunityPlayPhoto {
  id: string;
  gameId: string;
  userId: string | null;
  authorName: string;
  caption: string;
  createdAt: string;
  serverUrl?: string | null;
}

/** Game Night Poll inside the Lounge so friends can vote on what hits the table next. */
export interface GameNightPoll {
  id: string;
  title: string;
  note: string;
  createdByUserId: string;
  createdByName: string;
  gameIds: string[];
  /** Map of userId -> gameId voted for (1 vote per member, changeable anytime while open). */
  votes: Record<string, string>;
  closed: boolean;
  createdAt: string;
}

/** "Want to Play" interest marker — lets friends signal excitement without ratings. */
export interface WantToPlayEntry {
  id: string; // `${userId}_${gameId}`
  userId: string;
  gameId: string;
  createdAt: string;
}

/** Friend connection / request between two accounts on Emmett's Shelf. */
export interface Friendship {
  id: string; // sorted `${uidA}_${uidB}`
  requesterId: string;
  recipientId: string;
  status: 'pending' | 'accepted';
  createdAt: string;
  updatedAt: string;
}

/** Personal drag-ordered ranking of Emmett's games by a user (no numeric star ratings). */
export interface UserGameRanking {
  userId: string;
  /** Ordered list of game IDs from #1 favorite downward. Games omitted are "Haven't Played Yet". */
  rankedGameIds: string[];
  updatedAt: string;
}

/** Personal "Haven't Played Yet" star marker per user per game. */
export interface UnplayedMark {
  id: string; // `${userId}_${gameId}`
  userId: string;
  gameId: string;
  createdAt: string;
}

/* ==========================================================================
   Shared Community / Firestore (`emmettboardgames-db`) Collections
   ========================================================================== */

/** `users` collection — public/private member profile (never stores email publicly). */
export interface UserProfile {
  id: string;
  username: string; // unique, 3-20 chars [a-zA-Z0-9_]
  displayName: string;
  avatarUrl: string | null;
  avatarColor: string;
  bio: string; // max 280 chars
  favoriteGameIds: string[]; // up to 5
  location: string; // optional city/state only
  isPrivate: boolean; // private shows only username & avatar
  role: 'owner' | 'member';
  emailVerified: boolean;
  acceptedGuidelinesAt: string | null;
  banned: boolean;
  createdAt: string;
  updatedAt: string;
}

/** `ratings` collection — one rating per user per game (`id = ${userId}_${gameId}`). */
export interface CommunityRating {
  id: string;
  userId: string;
  gameId: string;
  score: number; // 1 to 10 (0.5 increments supported)
  shortReview: string; // max 1000 chars
  recommendedPlayers: string; // e.g. "Best at 4"
  playedBefore: boolean;
  createdAt: string;
  updatedAt: string;
}

/** `comments` collection — game discussion threads (`gameId != null`) & global lounge (`threadId = 'global-lounge'`). */
export interface ChatMessage {
  id: string;
  gameId: string | null;
  threadId: string; // 'global-lounge' or `game:${gameId}`
  userId: string;
  body: string; // max 1000 chars
  parentId: string | null;
  createdAt: string;
  editedAt: string | null;
  deleted: boolean;
  deletedByRole?: 'author' | 'owner';
  flaggedReason?: string | null;
}

export type ReportStatus = 'open' | 'reviewed' | 'dismissed' | 'actioned';

/** `reports` collection — member-submitted or auto-flagged content reports. */
export interface ModerationReport {
  id: string;
  reporterId: string; // or 'system-filter'
  targetType: 'comment' | 'profile';
  targetId: string;
  reason: string;
  status: ReportStatus;
  resolutionNote?: string;
  createdAt: string;
  resolvedAt?: string | null;
}

/** `blocks` collection — hides blocked user's messages from the blocker. */
export interface UserBlock {
  id: string; // `${blockerId}_${blockedId}`
  blockerId: string;
  blockedId: string;
  createdAt: string;
}

/** `notifications` collection — reply & rated-game comment alerts. */
export interface UserNotification {
  id: string;
  userId: string;
  actorUserId: string;
  type: 'reply' | 'game_comment' | 'mention';
  gameId: string | null;
  commentId: string;
  message: string;
  read: boolean;
  createdAt: string;
}

/** `audit_logs` collection — records owner moderation actions. */
export interface AuditLogEntry {
  id: string;
  ownerId: string;
  action:
    | 'delete_comment'
    | 'restore_comment'
    | 'ban_user'
    | 'unban_user'
    | 'resolve_report'
    | 'update_lounge_rules';
  targetId: string;
  summary: string;
  createdAt: string;
}

/** Filter state & saved presets. */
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
  minCommunityRating: number | null;
  minCommunityCount: number | null;
  highlyRatedByMembers: boolean;
  includeExpansions: boolean;
  cooperativeOnly: boolean;
}

export type SortField =
  | 'title'
  | 'myRating'
  | 'communityRating'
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
  loungeRules: string;
  lastUsedPlayerIds: string[];
}

/** Top-level persisted root saved to localStorage (and mirrored to Firestore when configured). */
export interface ShelfDatabase {
  schemaVersion: number;
  games: Game[];
  players: Player[];
  plays: PlaySession[];
  filterPresets: FilterPreset[];
  settings: AppSettings;

  // Shared community collections
  users: UserProfile[];
  communityRatings: CommunityRating[];
  communityPlayPhotos: CommunityPlayPhoto[];
  polls: GameNightPoll[];
  wantToPlay: WantToPlayEntry[];
  friendships: Friendship[];
  rankings: UserGameRanking[];
  unplayedMarks: UnplayedMark[];
  comments: ChatMessage[];
  reports: ModerationReport[];
  blocks: UserBlock[];
  notifications: UserNotification[];
  auditLogs: AuditLogEntry[];
  /** Currently active signed-in user ID in local demo mode (null = read-only visitor). */
  activeUserId: string | null;

  lastSavedAt: string;
}

export type ActivePage =
  | 'library'
  | 'detail'
  | 'wishlist'
  | 'log-play'
  | 'stats'
  | 'friends'
  | 'lounge'
  | 'profile'
  | 'moderation'
  | 'settings';
