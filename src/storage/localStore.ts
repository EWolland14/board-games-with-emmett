import type { ShelfDatabase } from '../types/models';
import { createSampleDatabase, DEFAULT_GAME_VIDEOS } from '../data/sampleData';

export const STORAGE_KEY = 'emmetts_board_game_shelf_v1';
export const SCHEMA_VERSION = 5;

const FAKE_USER_IDS = new Set(['user-maya', 'user-liam', 'user-chloe']);
const FAKE_PLAYER_IDS = new Set(['player-maya', 'player-liam', 'player-chloe', 'player-sam']);
const FAKE_PLAY_IDS = new Set(['play-1', 'play-2', 'play-3']);
const FAKE_COMMENT_IDS = new Set(['msg-lounge-2']);

/**
 * Loads the persisted ShelfDatabase from localStorage.
 * - v1/v2 -> v5: upgrades to Emmett's 13 real games with verified Tutorial + Gameplay videos.
 * - v3/v4 -> v5: preserves Emmett's games/covers/plays/edits while merging curated videos & communityPlayPhotos.
 */
export function loadDatabase(): ShelfDatabase {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const seeded = createSampleDatabase();
      saveDatabase(seeded);
      return seeded;
    }

    const parsed = JSON.parse(raw) as Partial<ShelfDatabase>;
    if (!parsed || !Array.isArray(parsed.games)) {
      const seeded = createSampleDatabase();
      saveDatabase(seeded);
      return seeded;
    }

    const prevVersion = parsed.schemaVersion ?? 1;
    if (prevVersion < 3) {
      const fresh = createSampleDatabase();
      if (parsed.settings?.theme) fresh.settings.theme = parsed.settings.theme;
      saveDatabase(fresh);
      return fresh;
    }

    const fallback = createSampleDatabase();
    let users = Array.isArray(parsed.users) ? parsed.users : fallback.users;
    let players = Array.isArray(parsed.players) ? parsed.players : fallback.players;
    let plays = Array.isArray(parsed.plays) ? parsed.plays : [];
    let comments = Array.isArray(parsed.comments) ? parsed.comments : fallback.comments;
    let activeUserId =
      parsed.activeUserId !== undefined ? parsed.activeUserId : fallback.activeUserId;

    // Non-destructively remove seeded fake profiles/plays from v3 while keeping Emmett's games & covers
    if (prevVersion < 4) {
      users = users.filter((u) => !FAKE_USER_IDS.has(u.id));
      if (users.length === 0) users = fallback.users;
      players = players.filter((p) => !FAKE_PLAYER_IDS.has(p.id));
      if (players.length === 0) players = fallback.players;
      plays = plays.filter((p) => !FAKE_PLAY_IDS.has(p.id));
      comments = comments.filter(
        (c) => !FAKE_COMMENT_IDS.has(c.id) && !FAKE_USER_IDS.has(c.userId)
      );
      if (activeUserId && FAKE_USER_IDS.has(activeUserId)) {
        activeUserId = 'user-emmett';
      }
    }

    // Non-destructively attach curated Tutorial & Gameplay videos for v5
    const games = parsed.games.map((g) => {
      const curated = DEFAULT_GAME_VIDEOS[g.id];
      if (!curated || prevVersion >= SCHEMA_VERSION) return g;
      const existingLinks = Array.isArray(g.rulesLinks) ? g.rulesLinks : [];
      const existingUrls = new Set(existingLinks.map((l) => l.url));
      const existingIds = new Set(existingLinks.map((l) => l.id));
      const missing = curated.filter(
        (v) => !existingIds.has(v.id) && !existingUrls.has(v.url)
      );
      return missing.length > 0
        ? { ...g, rulesLinks: [...existingLinks, ...missing] }
        : g;
    });

    const upgraded: ShelfDatabase = {
      schemaVersion: SCHEMA_VERSION,
      games,
      players,
      plays,
      filterPresets: Array.isArray(parsed.filterPresets)
        ? parsed.filterPresets
        : fallback.filterPresets,
      settings: {
        ...fallback.settings,
        ...(parsed.settings ?? {}),
        lastUsedPlayerIds: (parsed.settings?.lastUsedPlayerIds ?? ['player-emmett']).filter(
          (id) => !FAKE_PLAYER_IDS.has(id)
        ),
      },
      users,
      communityRatings: [],
      communityPlayPhotos: Array.isArray(parsed.communityPlayPhotos)
        ? parsed.communityPlayPhotos
        : [],
      comments,
      reports: Array.isArray(parsed.reports) ? parsed.reports : [],
      blocks: Array.isArray(parsed.blocks) ? parsed.blocks : [],
      notifications: Array.isArray(parsed.notifications) ? parsed.notifications : [],
      auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [],
      activeUserId,
      lastSavedAt: parsed.lastSavedAt ?? new Date().toISOString(),
    };

    if (prevVersion < SCHEMA_VERSION) {
      saveDatabase(upgraded);
    }
    return upgraded;
  } catch (err) {
    console.error('Failed to read localStorage, falling back to Emmett shelf data:', err);
    return createSampleDatabase();
  }
}

export function saveDatabase(db: ShelfDatabase): { ok: boolean; error?: string } {
  try {
    const payload: ShelfDatabase = {
      ...db,
      schemaVersion: SCHEMA_VERSION,
      lastSavedAt: new Date().toISOString(),
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : 'Unable to save to localStorage (storage may be full).',
    };
  }
}
